#!/bin/bash
# 新版（3.5.67）特效截图：逐个模式把 fx_demo 偏好种进应用，强停应用和桌面进程后启动截图。
# 每轮先强停 nexuslauncher：它的无响应弹窗会盖住界面，让截图流程等不到首页。
for spec in "HEAVY_SNOW false 07-fx-snow" "CLEAR_DAY true 08-fx-ice" "MODERATE_RAIN false 09-fx-rain" "THUNDER_SHOWER false 10-fx-thunder" "FOG false 11-fx-fog"; do
  set -- $spec
  printf '<?xml version="1.0" encoding="utf-8" standalone="yes" ?><map><string name="skycon">%s</string><boolean name="ice" value="%s" /></map>' "$1" "$2" > fx_demo.xml
  timeout 30 adb push fx_demo.xml /data/local/tmp/fx_demo.xml
  timeout 20 adb shell run-as com.skypulse.weather.windtest cp /data/local/tmp/fx_demo.xml shared_prefs/fx_demo.xml
  timeout 20 adb shell am force-stop com.skypulse.weather.windtest
  timeout 20 adb shell am force-stop com.google.android.apps.nexuslauncher
  find "$HOME/.maestro" -name "07-fx.png" -delete
  timeout 300 "$HOME/.maestro/bin/maestro" test .maestro/skypulse-fx.yaml || true
  find "$HOME/.maestro" -name "07-fx.png" -exec cp {} "shots-out/$3.png" \;
done
true
