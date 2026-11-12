Write ONE file: /workspace/work/hamster/wx/weather.js  (plain browser JavaScript, no imports, no modules, ES2017). Do not touch any other file. Keep it under 260 lines. Comments in Chinese or English.

It is a weather system for a cute 2D canvas pet game (kids, pastel colours). Define a single global:  var WX = (function(){ ... return {...}; })();

API (exact names):
- WX.KINDS : array of {k, n, e}  = sun 晴天 ☀️, cloud 多云 ⛅, rain 下雨 🌧️, storm 雷雨 ⛈️, snow 下雪 ❄️, rainbow 彩虹 🌈
- WX.k : current kind key (string). Start 'sun'.
- WX.set(k) : switch immediately (resets particles).
- WX.update(dt) : dt seconds. Advances particles/animation. Auto-change weather every 180–360 s at random (rain or storm is followed by rainbow 50% of the time; rainbow lasts 60 s then goes to sun or cloud). In 'storm' trigger a lightning flash every 4–9 s: set WX.flash=1 decaying to 0 in 0.35 s, and call WX.onThunder() if it is a function (game sets it).
- WX.isNight() : true if local hour >= 19 or < 6.
- WX.drawView(c, x, y, w, h, s, t) : draw the outside view inside the rectangle (x,y,w,h) on canvas context c. s = UI scale factor (multiply all sizes by s), t = time in seconds. Must c.save(), clip to the rect, c.restore(). Draw: sky gradient by weather and night (night: dark navy with a few twinkling stars and a moon when sun/cloud/rainbow); sun disc in sun/rainbow by day; 2-4 drifting clouds (grey and more for rain/storm, few for sun); rolling green hills at the bottom 30% (white-capped and pale for snow); two simple round trees; rain streaks (slanted lines) for rain/storm; snowflakes (small white circles, swaying) for snow; rainbow arc for rainbow; white flash overlay when WX.flash>0. Particles are in normalized 0..1 coordinates so any window size works. Also draw a few raindrops sliding down the glass (small light-blue ovals) during rain/storm.
- WX.drawOverlay(c, W, H, s, t) : full-screen effect for OUTDOOR scenes: rain/storm streaks over the whole screen plus a dark blue-grey tint (alpha 0.18 rain, 0.30 storm), snow flakes with slight white tint, lightning flash, rainbow arc in the upper sky with alpha 0.5. Sun/cloud: nothing (cloud: very light grey tint 0.06). Night: navy tint alpha 0.25.
- WX.label() : e.g. '🌧️ 下雨'
- WX.msg() : a short cute Chinese line the pet says when looking out the window for the current weather (2-3 random lines per kind), e.g. rain: '滴答滴答，下雨啦～'.

Performance: at most 120 rain particles and 80 snow particles, reuse arrays, no allocations per frame, no shadows/filters. Do not use emoji in drawView/drawOverlay (shapes only).

When done, run:  node -e "global.window={};eval(require('fs').readFileSync('/workspace/work/hamster/wx/weather.js','utf8')+';WX.update(1);console.log(WX.k,WX.label(),WX.msg())'"  and fix any error. Then stop.
