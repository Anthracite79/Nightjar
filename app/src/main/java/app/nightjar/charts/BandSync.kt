package app.nightjar.charts

import android.content.Context
import android.net.wifi.WifiManager
import org.json.JSONArray
import org.json.JSONObject
import java.io.BufferedReader
import java.io.BufferedWriter
import java.io.InputStreamReader
import java.io.OutputStreamWriter
import java.net.DatagramPacket
import java.net.DatagramSocket
import java.net.InetAddress
import java.net.InetSocketAddress
import java.net.NetworkInterface
import java.net.ServerSocket
import java.net.Socket
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.CopyOnWriteArrayList
import java.util.concurrent.Executors

/**
 * Band sync over the local Wi-Fi.
 * Leader: shouts a UDP beacon every second ("I'm leading, connect to port 47232") and streams
 * one JSON message per line over TCP to every follower. A late joiner gets the current song + position at once.
 * Follower: listens for beacons, connects to the chosen leader, hands each line to the page. Reconnects by itself.
 * ponytail: no auth or encryption; it is a closed band network. Add a join code if venues ever share Wi-Fi with strangers.
 */
class BandSync(private val ctx: Context, private val deliver: (String) -> Unit) {
    companion object { const val BEACON_PORT = 47231; const val TCP_PORT = 47232 }

    @Volatile var role = ""  // "", "lead", "follow"
        private set
    private val myId = java.util.UUID.randomUUID().toString().take(8)
    private val leaders = ConcurrentHashMap<String, JSONObject>()
    private val clients = CopyOnWriteArrayList<Pair<Socket, BufferedWriter>>()
    private val out = Executors.newSingleThreadExecutor()
    @Volatile private var lastSong: String? = null
    @Volatile private var lastPos: String? = null
    @Volatile private var server: ServerSocket? = null
    @Volatile private var follow: Socket? = null
    @Volatile private var name = "Tablet"
    private var listening = false
    private val lock: WifiManager.MulticastLock by lazy {
        (ctx.applicationContext.getSystemService(Context.WIFI_SERVICE) as WifiManager)
            .createMulticastLock("nightjar-sync").apply { setReferenceCounted(false) }
    }

    /** Hear leaders' beacons (needs the multicast lock: Android drops broadcasts to save battery otherwise). */
    @Synchronized fun listen() {
        if (listening) return
        listening = true
        lock.acquire()
        Thread {
            try {
                DatagramSocket(null).use { s ->
                    s.reuseAddress = true; s.broadcast = true; s.bind(InetSocketAddress(BEACON_PORT))
                    val buf = ByteArray(2048)
                    while (true) {
                        val p = DatagramPacket(buf, buf.size)
                        s.receive(p)
                        try {
                            val o = JSONObject(String(p.data, 0, p.length, Charsets.UTF_8))
                            if (o.optString("app") == "nightjar" && o.optString("id") != myId)
                                leaders[o.getString("id")] = o.put("ip", p.address.hostAddress).put("seen", System.currentTimeMillis())
                        } catch (_: Exception) { }
                    }
                }
            } catch (_: Exception) { listening = false }
        }.start()
    }

    fun info(): String {
        val now = System.currentTimeMillis()
        val found = JSONArray()
        leaders.values.filter { now - it.optLong("seen") < 4000 }.sortedBy { it.optString("name") }.forEach {
            found.put(JSONObject().put("id", it.optString("id")).put("name", it.optString("name")).put("ip", it.optString("ip")).put("port", it.optInt("port")))
        }
        return JSONObject().put("role", role).put("followers", clients.size).put("leaders", found).toString()
    }

    @Synchronized fun lead(deviceName: String) {
        stop()
        name = deviceName; role = "lead"
        val ss = ServerSocket().apply { reuseAddress = true; bind(InetSocketAddress(TCP_PORT)) }
        server = ss
        Thread { // accept followers
            while (role == "lead" && !ss.isClosed) {
                try {
                    val sock = ss.accept().apply { tcpNoDelay = true }
                    val w = BufferedWriter(OutputStreamWriter(sock.getOutputStream(), Charsets.UTF_8))
                    clients.add(sock to w)
                    out.execute { listOfNotNull(lastSong, lastPos).forEach { line -> write(sock to w, line) } }
                } catch (_: Exception) { }
            }
        }.start()
        Thread { // beacon + heartbeat every second
            val sock = DatagramSocket().apply { broadcast = true }
            while (role == "lead") {
                val beacon = JSONObject().put("app", "nightjar").put("v", 1).put("id", myId).put("name", name).put("port", TCP_PORT)
                    .toString().toByteArray(Charsets.UTF_8)
                broadcastAddresses().forEach { addr -> try { sock.send(DatagramPacket(beacon, beacon.size, addr, BEACON_PORT)) } catch (_: Exception) { } }
                out.execute { clients.forEach { write(it, """{"t":"hb"}""") } } // also prunes dead followers
                Thread.sleep(1000)
            }
            sock.close()
        }.start()
    }

    /** Leader → every follower. Keeps the latest song and position for late joiners. */
    fun send(json: String) {
        if (role != "lead") return
        if (json.contains("\"t\":\"song\"")) lastSong = json else if (json.contains("\"t\":\"pos\"")) lastPos = json
        out.execute { clients.forEach { write(it, json) } }
    }

    private fun write(c: Pair<Socket, BufferedWriter>, line: String) {
        try { c.second.write(line); c.second.write("\n"); c.second.flush() }
        catch (_: Exception) { clients.remove(c); try { c.first.close() } catch (_: Exception) { } }
    }

    @Synchronized fun follow(ip: String, port: Int) {
        stop()
        role = "follow"
        Thread {
            while (role == "follow") {
                try {
                    val s = Socket().apply { connect(InetSocketAddress(ip, port), 3000); soTimeout = 5000; tcpNoDelay = true }
                    follow = s
                    deliver("""{"t":"connected"}""")
                    BufferedReader(InputStreamReader(s.getInputStream(), Charsets.UTF_8)).use { r ->
                        while (role == "follow") { val line = r.readLine() ?: break; deliver(line) }
                    }
                } catch (_: Exception) { }
                if (role == "follow") { deliver("""{"t":"lost"}"""); Thread.sleep(2000) }
            }
        }.start()
    }

    @Synchronized fun stop() {
        role = ""
        try { server?.close() } catch (_: Exception) { }
        try { follow?.close() } catch (_: Exception) { }
        clients.forEach { try { it.first.close() } catch (_: Exception) { } }
        clients.clear(); server = null; follow = null; lastSong = null; lastPos = null
    }

    /** Every Wi-Fi / hotspot interface's broadcast address (works when this tablet IS the hotspot too). */
    private fun broadcastAddresses(): List<InetAddress> = try {
        NetworkInterface.getNetworkInterfaces().toList().filter { it.isUp && !it.isLoopback }
            .flatMap { i -> i.interfaceAddresses.mapNotNull { it.broadcast } }
    } catch (_: Exception) { emptyList() }.ifEmpty { listOf(InetAddress.getByName("255.255.255.255")) }
}
