#!/bin/sh
# Builds test/preview.html: the app with sample data, for desktop browser checks. Not shipped.
cd "$(dirname "$0")"
sed -e 's|<script src="core.js">|<script src="sample-data.js"></script><script src="../app/src/main/assets/core.js">|' -e 's|<script src="app.js">|<script src="../app/src/main/assets/app.js">|' -e 's|url(fonts/|url(../app/src/main/assets/fonts/|' ../app/src/main/assets/index.html > preview.html
