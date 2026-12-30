#!/usr/bin/env python3
"""Add SkyPulse medium widget on Pixel launcher and screenshot. Best-effort."""
import subprocess, time, re, os, sys
os.makedirs("shots-out", exist_ok=True)
def sh(*a, timeout=60):
    return subprocess.run(a, capture_output=True, text=True, timeout=timeout)
def shot(name):
    sh("adb", "shell", "screencap", "-p", f"/sdcard/{name}.png")
    sh("adb", "pull", f"/sdcard/{name}.png", f"shots-out/{name}.png")
    print("shot", name, flush=True)
def dump():
    sh("adb", "shell", "uiautomator", "dump", "/sdcard/ui.xml")
    r = sh("adb", "shell", "cat", "/sdcard/ui.xml")
    return r.stdout or ""
def find(xml, texts):
    for m in re.finditer(r'text="([^"]*)"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', xml):
        if m.group(1) in texts:
            x1,y1,x2,y2 = map(int, m.groups()[1:])
            return ((x1+x2)//2, (y1+y2)//2, m.group(1))
    return None
def tap(x,y):
    sh("adb","shell","input","tap",str(x),str(y)); time.sleep(2)
def swipe(x1,y1,x2,y2,ms=400):
    sh("adb","shell","input","swipe",str(x1),str(y1),str(x2),str(y2),str(ms)); time.sleep(2)

# launch app first so cache/location seed loads, then home
sh("adb","shell","am","start","-n","com.skypulse.weather.windtest/com.skypulse.weather.MainActivity")
time.sleep(20); shot("widget-00-app")
sh("adb","shell","input","keyevent","3"); time.sleep(2)  # HOME
shot("widget-01-home")
# long press empty area (upper middle)
sh("adb","shell","input","swipe","540","700","540","700","900"); time.sleep(2)
shot("widget-02-longpress")
xml=dump(); print(xml[:2000])
hit=find(xml, {"Widgets","小部件","Widget"})
if not hit:
    print("no Widgets entry"); sys.exit(0)
tap(hit[0],hit[1]); shot("widget-03-picker")
# find app 天气 in picker list, scroll if needed
for i in range(8):
    xml=dump()
    hit=find(xml, {"天气·4×2","天气·时钟","天气·小"})
    if hit: break
    hit=find(xml, {"天气"})
    if hit:
        tap(hit[0],hit[1]); shot("widget-04-app-widgets"); continue
    swipe(540,1800,540,700)
else:
    print("widget entry not found"); shot("widget-04-notfound"); sys.exit(0)
print("tapping", hit)
tap(hit[0],hit[1]); shot("widget-05-placement")
xml=dump()
hit=find(xml, {"Add","添加","ADD"})
if hit:
    tap(hit[0],hit[1])
time.sleep(3); shot("widget-06-home-widget")
# wait for data refresh then final
time.sleep(15); shot("widget-07-home-widget-data")
print("done")

# trigger
