#!/bin/bash
# 旧版（线上 3.5.66）对比截图：下载线上 APK 降级安装，用旧版自带的开发者预设强制天气模式。
# 预设键在 notification_prefs 里：developer_mode_enabled + debug_weather_preset（枚举名）。
curl -fsSL --max-time 180 --retry 1 -o old.apk https://xibu.mokaa.ccwu.cc/tianqi/v1/tianqi-3.5.66-1077.apk && ls -la old.apk && timeout 120 adb install -r -d old.apk
for spec in "HEAVY_SNOW 07-old-snow" "SUNNY_NOON 08-old-ice" "MODERATE_RAIN 09-old-rain" "THUNDER_SHOWER 10-old-thunder" "FOG 11-old-fog"; do
  set -- $spec
  timeout 20 adb shell run-as com.skypulse.weather.windtest cat shared_prefs/notification_prefs.xml > notif.xml
  python3 - "$1" <<'PYEOF'
import re, sys
preset = sys.argv[1]
try:
    s = open("notif.xml").read()
except OSError:
    s = ""
s = re.sub(r'<string name="debug_weather_preset">[^<]*</string>', "", s)
s = re.sub(r'<boolean name="developer_mode_enabled"[^/]*/>', "", s)
if "</map>" not in s:
    s = '<?xml version="1.0" encoding="utf-8" standalone="yes" ?><map></map>'
s = s.replace("</map>", '<boolean name="developer_mode_enabled" value="true" /><string name="debug_weather_preset">' + preset + "</string></map>")
open("notif.xml", "w").write(s)
PYEOF
  timeout 30 adb push notif.xml /data/local/tmp/notif.xml
  timeout 20 adb shell run-as com.skypulse.weather.windtest cp /data/local/tmp/notif.xml shared_prefs/notification_prefs.xml
  timeout 20 adb shell am force-stop com.skypulse.weather.windtest
  timeout 20 adb shell am force-stop com.google.android.apps.nexuslauncher
  find "$HOME/.maestro" -name "07-fx.png" -delete
  timeout 300 "$HOME/.maestro/bin/maestro" test .maestro/skypulse-fx.yaml || true
  find "$HOME/.maestro" -name "07-fx.png" -exec cp {} "shots-out/$2.png" \;
done
true
