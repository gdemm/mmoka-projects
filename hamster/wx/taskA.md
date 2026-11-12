Create the file /workspace/work/hamster/wx/weather.js using the write tool, in ONE write call, then stop. Plain browser JS, ES2017, about 150 lines. Do not run anything else except the final node check below.

Define: var WX=(function(){ ... return api; })();
- KINDS=[{k:'sun',n:'晴天',e:'☀️'},{k:'cloud',n:'多云',e:'⛅'},{k:'rain',n:'下雨',e:'🌧️'},{k:'storm',n:'雷雨',e:'⛈️'},{k:'snow',n:'下雪',e:'❄️'},{k:'rainbow',n:'彩虹',e:'🌈'}]
- api.k='sun'; api.flash=0; api.onThunder=null;
- set(k): api.k=k, reset timer to random 180-360s (rainbow: 60s).
- update(dt): count down timer; when it hits 0 pick next kind (after rain/storm: 50% rainbow; after rainbow: sun or cloud; otherwise random of sun,cloud,rain,storm,snow). Move particle arrays (rain: 120 items {x,y,v} normalized 0..1 falling fast & slanted, wrap; snow: 80 items {x,y,v,p} falling slow with sine sway; drops: 8 items sliding down glass). In storm: lightning every 4-9 s sets flash=1 and calls onThunder(); flash decays to 0 over 0.35 s.
- isNight(): local hour>=19||<6.
- label(): emoji+' '+name. msg(): random of 3 cute Chinese lines per kind.
- drawView(c,x,y,w,h,s,t): save, clip rect; sky linear gradient (day sun:#8FD3FF->#D8F1FF, cloud:#A9C6DE->#E3EEF6, rain:#7E93A8->#B9C7D3, storm:#4A5568->#7A8796, snow:#C9D6E3->#F1F5FA, rainbow:#9ED8FF->#E6F7FF; night: #1E2456->#3B3A78); night: 12 small twinkling stars + pale yellow moon circle if not rain/storm/snow; day sun/rainbow: yellow sun circle top-right; clouds: 3 drifting white (grey #9AA6B2 when rain/storm) ellipse clusters moving with t; rainbow: 6 concentric colored arcs alpha .6; hills: two green ellipses at bottom (#9ED67A,#7CC25C; snow: #F4F8FB,#E3EBF2); two round trees (brown trunk + green circle; snow: white top); rain/storm: draw rain particles as short slanted lines rgba(220,235,255,.8); drops on glass as small light-blue ovals; snow: white circles radius 1.5-3 *s; if flash>0 fill white with alpha flash*0.8. restore.
- drawOverlay(c,W,H,s,t): night: rgba(20,25,70,.25) fill. cloud: rgba(120,130,140,.06). rain/storm: tint rgba(60,75,100, .18 or .30) then rain lines over full screen. snow: rgba(255,255,255,.08) then flakes. rainbow: arcs centered (W*.5,H*.75) radius ~W*.6 alpha .35. flash: white alpha flash*.7.
No emoji drawn on canvas.

Final check: node -e "eval(require('fs').readFileSync('/workspace/work/hamster/wx/weather.js','utf8')+';WX.update(1);console.log(WX.label(),WX.msg())')"
