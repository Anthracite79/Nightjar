package app.nightjar.charts

import android.annotation.SuppressLint
import android.app.Activity
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.OpenableColumns
import android.view.WindowInsets
import android.view.WindowManager
import android.view.Gravity
import android.view.ViewGroup.LayoutParams.MATCH_PARENT
import android.view.ViewGroup.LayoutParams.WRAP_CONTENT
import android.widget.Button
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.Toast
import android.webkit.WebViewClient
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebView
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.util.zip.ZipInputStream

// ponytail: the whole app is assets/index.html + app.js in a WebView; this file only does storage and files
class MainActivity : Activity() {
    private lateinit var web: WebView
    private lateinit var frame: FrameLayout
    private var browser: WebView? = null
    private var browserBox: LinearLayout? = null
    private var pendingSave: String? = null
    private val lib get() = File(filesDir, "library.json")
    private val ua by lazy { android.webkit.WebSettings.getDefaultUserAgent(this) }
    private val sync by lazy { BandSync(this) { line -> runOnUiThread { js("onSync(${JSONObject.quote(line)})") } } }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON) // never sleep mid-song
        web = WebView(this)
        web.settings.javaScriptEnabled = true
        web.settings.domStorageEnabled = true
        web.settings.mediaPlaybackRequiresUserGesture = false
        web.webChromeClient = WebChromeClient() // enables confirm()/prompt()
        web.addJavascriptInterface(Bridge(), "Native")
        // SDK 35 draws edge-to-edge: pad a frame by the system bars + keyboard so nothing hides under them
        frame = FrameLayout(this).apply { addView(web); setBackgroundColor(0xFF16130F.toInt()) }
        frame.setOnApplyWindowInsetsListener { v, insets ->
            val b = if (Build.VERSION.SDK_INT >= 30) insets.getInsets(WindowInsets.Type.systemBars() or WindowInsets.Type.ime())
                    .let { intArrayOf(it.left, it.top, it.right, it.bottom) }
                else @Suppress("DEPRECATION") intArrayOf(insets.systemWindowInsetLeft, insets.systemWindowInsetTop, insets.systemWindowInsetRight, insets.systemWindowInsetBottom)
            v.setPadding(b[0], b[1], b[2], b[3])
            insets
        }
        setContentView(frame)
        web.loadUrl("file:///android_asset/index.html")
    }

    inner class Bridge {
        @JavascriptInterface fun load(): String = if (lib.exists()) lib.readText() else ""

        @JavascriptInterface fun save(json: String) {
            val tmp = File(filesDir, "library.json.tmp")
            tmp.writeText(json)
            tmp.renameTo(lib) // atomic: a crash mid-write never leaves a half library
        }

        @JavascriptInterface fun pick() = runOnUiThread {
            startActivityForResult(Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                .setType("*/*").putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true), PICK)
        }

        @JavascriptInterface fun saveFile(name: String, text: String) = runOnUiThread {
            pendingSave = text
            startActivityForResult(Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                .setType("application/json").putExtra(Intent.EXTRA_TITLE, name), SAVE)
        }

        @JavascriptInterface fun openWeb(url: String) = runOnUiThread { showBrowser(url) }

        // Band sync (see BandSync.kt)
        @JavascriptInterface fun syncInfo(): String { sync.listen(); return sync.info() }
        @JavascriptInterface fun syncLead(name: String) = try { sync.lead(name); true } catch (e: Exception) { false }
        @JavascriptInterface fun syncFollow(ip: String, port: Int) = sync.follow(ip, port)
        @JavascriptInterface fun syncStop() = sync.stop()
        @JavascriptInterface fun syncSend(json: String) = sync.send(json)
        @JavascriptInterface fun deviceName(): String =
            android.provider.Settings.Global.getString(contentResolver, "device_name") ?: Build.MODEL

        // Full-screen reading: hide status + navigation bars (swipe from the edge brings them back briefly)
        @JavascriptInterface fun immersive(on: Boolean) = runOnUiThread {
            if (Build.VERSION.SDK_INT >= 30) window.insetsController?.let {
                it.systemBarsBehavior = android.view.WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
                if (on) it.hide(WindowInsets.Type.systemBars()) else it.show(WindowInsets.Type.systemBars())
            }
        }

        // Fetch an Ultimate Guitar page for the in-app search (only that site); answers via onFetched(id, body)
        @JavascriptInterface fun fetch(id: String, url: String) {
            Thread {
                val body = try {
                    val u = java.net.URL(url)
                    require(u.protocol == "https" && (u.host == "ultimate-guitar.com" || u.host.endsWith(".ultimate-guitar.com")))
                    (u.openConnection() as java.net.HttpURLConnection).run {
                        setRequestProperty("User-Agent", ua); connectTimeout = 15000; readTimeout = 20000
                        inputStream.use { it.readBytes().toString(Charsets.UTF_8) }
                    }
                } catch (e: Exception) { "" }
                runOnUiThread { js("onFetched(${JSONObject.quote(id)}, ${JSONObject.quote(body)})") }
            }.start()
        }
    }

    // In-app browser for Ultimate Guitar (or any chord site): find the song, tap Import
    @SuppressLint("SetJavaScriptEnabled")
    private fun showBrowser(url: String) {
        closeBrowser()
        val wv = WebView(this).apply {
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            webViewClient = object : WebViewClient() { // keep web links inside this view, ignore app-only links
                override fun shouldOverrideUrlLoading(view: WebView, req: android.webkit.WebResourceRequest) =
                    req.url.scheme != "http" && req.url.scheme != "https"
            }
            loadUrl(url)
        }
        fun btn(label: String, primary: Boolean = false, onClick: () -> Unit) = Button(this).apply {
            text = label; isAllCaps = false; textSize = 16f; setTextColor(0xFFF3EDE2.toInt())
            setBackgroundColor(if (primary) 0xFF7F9A63.toInt() else 0xFF2A231B.toInt())
            setPadding(32, 0, 32, 0); setOnClickListener { onClick() }
            layoutParams = LinearLayout.LayoutParams(WRAP_CONTENT, 120).apply { marginEnd = 16 }
        }
        val bar = LinearLayout(this).apply {
            setBackgroundColor(0xFF1F1A14.toInt()); setPadding(24, 16, 8, 16); gravity = Gravity.CENTER_VERTICAL
            addView(btn("Close") { closeBrowser() })
            addView(btn("‹ Back") { if (wv.canGoBack()) wv.goBack() })
            addView(TextView(this@MainActivity).apply {
                text = "Open the song's Chords page, then tap Import"; setTextColor(0xFFA3967F.toInt()); textSize = 15f
                gravity = Gravity.CENTER; layoutParams = LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f)
            })
            addView(btn("Import this song", true) { wv.evaluateJavascript(GRAB) { r -> grabbed(r) } })
        }
        browserBox = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL; setBackgroundColor(0xFF14110D.toInt())
            addView(bar, LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT))
            addView(wv, LinearLayout.LayoutParams(MATCH_PARENT, 0, 1f))
        }
        frame.addView(browserBox, FrameLayout.LayoutParams(MATCH_PARENT, MATCH_PARENT))
        browser = wv
    }

    private fun grabbed(r: String?) {
        if (r == null || r == "null") {
            Toast.makeText(this, "No chords found on this page. Open a song's Chords page first.", Toast.LENGTH_LONG).show()
            return
        }
        closeBrowser()
        js("onWebImport($r)") // r is already a JS string literal
    }

    private fun closeBrowser() {
        browserBox?.let { frame.removeView(it) }
        browser?.destroy()
        browser = null; browserBox = null
    }

    @Deprecated("Activity result API needs androidx; plain Activity keeps zero dependencies")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        if (resultCode != RESULT_OK || data == null) return
        if (requestCode == SAVE) {
            val text = pendingSave ?: return
            try {
                contentResolver.openOutputStream(data.data!!)!!.use { it.write(text.toByteArray()) }
                js("toast('Backup saved')")
            } catch (e: Exception) { js("toast(${JSONObject.quote("Backup failed: " + e.message)})") }
            pendingSave = null
            return
        }
        val uris = data.clipData?.let { c -> (0 until c.itemCount).map { c.getItemAt(it).uri } } ?: listOfNotNull(data.data)
        Thread {
            val out = JSONArray()
            for (uri in uris) try { readInto(uri, out) } catch (e: Exception) { android.util.Log.e("Nightjar", "read $uri", e) }
            runOnUiThread { js("onFiles($out)") }
        }.start()
    }

    private fun readInto(uri: Uri, out: JSONArray) {
        val bytes = contentResolver.openInputStream(uri)!!.use { it.readBytes() }
        val name = contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)
            ?.use { if (it.moveToFirst()) it.getString(0) else null } ?: "song"
        if (bytes.size > 3 && bytes[0] == 'P'.code.toByte() && bytes[1] == 'K'.code.toByte()) {
            ZipInputStream(bytes.inputStream()).use { z ->
                generateSequence { z.nextEntry }.filter { !it.isDirectory }.forEach {
                    out.put(JSONObject().put("name", it.name.substringAfterLast('/')).put("text", z.readBytes().toString(Charsets.UTF_8)))
                }
            }
        } else out.put(JSONObject().put("name", name).put("text", bytes.toString(Charsets.UTF_8)))
    }

    private fun js(code: String) = web.evaluateJavascript(code, null)

    override fun onDestroy() { sync.stop(); super.onDestroy() }

    @Deprecated("Fine on targetSdk 35 without enableOnBackInvokedCallback")
    override fun onBackPressed() {
        browser?.let { if (it.canGoBack()) it.goBack() else closeBrowser(); return }
        web.evaluateJavascript("goBack()") { handled -> if (handled != "true") super.onBackPressed() }
    }

    companion object {
        const val PICK = 1; const val SAVE = 2
        // Chord sheet = the <pre> holding chord spans (UG marks them data-name), else the longest <pre>
        const val GRAB = """(function(){var ps=[].slice.call(document.querySelectorAll('pre'));
var p=ps.filter(function(x){return x.querySelector('[data-name]')})[0]||ps.sort(function(a,b){return b.innerText.length-a.innerText.length})[0];
if(!p||p.innerText.trim().length<20)return null;
return JSON.stringify({title:document.title,text:p.innerText,page:document.body.innerText.slice(0,20000),url:location.href});})()"""
    }
}
