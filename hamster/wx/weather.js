/* 天气系统 WX（Hark 编写） */
var WX=(function(){
var KINDS=[{k:'sun',n:'晴天',e:'☀️'},{k:'cloud',n:'多云',e:'⛅'},{k:'rain',n:'下雨',e:'🌧️'},{k:'storm',n:'雷雨',e:'⛈️'},{k:'snow',n:'下雪',e:'❄️'},{k:'rainbow',n:'彩虹',e:'🌈'}];
var BY={};KINDS.forEach(function(d){BY[d.k]=d});
var SKY={sun:['#8FD3FF','#D8F1FF'],cloud:['#A9C6DE','#E3EEF6'],rain:['#7E93A8','#B9C7D3'],storm:['#4A5568','#7A8796'],snow:['#C9D6E3','#F1F5FA'],rainbow:['#9ED8FF','#E6F7FF']};
var NSKY={sun:['#1E2456','#3B3A78'],cloud:['#262B55','#45457A'],rain:['#1F2638','#3A4558'],storm:['#141A28','#2E3646'],snow:['#2E3A5E','#56658C'],rainbow:['#1E2456','#3B3A78']};
var MSG={sun:['今天太阳好暖和～','晒晒太阳，毛毛都香香的！','好想出去玩呀！'],cloud:['云朵像棉花糖！','那朵云像一颗瓜子～','天上的云在跑步呢'],rain:['滴答滴答，下雨啦～','还好在家里，不会淋湿','雨声好好听，想睡觉了'],storm:['轰隆隆！有点怕怕…','打雷啦，抱紧我！','闪电好亮呀！'],snow:['哇，下雪啦！','雪花一片一片飘～','想堆一个雪仓鼠！'],rainbow:['看！彩虹！','彩虹有七种颜色哦','下完雨就有彩虹啦']};
var RN=[],SN=[],DR=[],ST=[],i;
for(i=0;i<120;i++)RN.push({x:Math.random(),y:Math.random(),v:1.2+Math.random()*.8});
for(i=0;i<80;i++)SN.push({x:Math.random(),y:Math.random(),v:.05+Math.random()*.06,p:Math.random()*6.28,r:1.5+Math.random()*1.5});
for(i=0;i<8;i++)DR.push({x:Math.random(),y:Math.random(),v:.05+Math.random()*.15});
for(i=0;i<12;i++)ST.push({x:Math.random(),y:Math.random()*.55,p:Math.random()*6.28});
function rnd(a,b){return a+Math.random()*(b-a)}
function pick(a){return a[Math.floor(Math.random()*a.length)]}
var api={KINDS:KINDS,k:'sun',flash:0,onThunder:null},timer=rnd(180,360),bolt=rnd(4,9);
api.set=function(k){if(!BY[k])return;api.k=k;timer=k==='rainbow'?60:rnd(180,360);api.flash=0;bolt=rnd(2,5)};
function next(p){if(p==='rain'||p==='storm'){if(Math.random()<.5)return'rainbow'}if(p==='rainbow')return pick(['sun','cloud']);var o=['sun','cloud','rain','storm','snow'].filter(function(x){return x!==p});return pick(o)}
api.update=function(dt){timer-=dt;if(timer<=0)api.set(next(api.k));
 var k=api.k,j,q;
 if(k==='rain'||k==='storm'){for(j=0;j<RN.length;j++){q=RN[j];q.y+=q.v*dt*(k==='storm'?1.3:1);q.x+=q.v*dt*.18;if(q.y>1){q.y-=1;q.x=Math.random()}if(q.x>1)q.x-=1}
  for(j=0;j<DR.length;j++){q=DR[j];q.y+=q.v*dt;if(q.y>1){q.y=-.05;q.x=Math.random();q.v=.05+Math.random()*.15}}}
 if(k==='snow'){for(j=0;j<SN.length;j++){q=SN[j];q.y+=q.v*dt;q.p+=dt*1.5;if(q.y>1){q.y-=1;q.x=Math.random()}}}
 if(k==='storm'){bolt-=dt;if(bolt<=0){bolt=rnd(4,9);api.flash=1;if(typeof api.onThunder==='function')try{api.onThunder()}catch(e){}}}
 if(api.flash>0)api.flash=Math.max(0,api.flash-dt/.35)};
api.isNight=function(){var h=new Date().getHours();return h>=19||h<6};
api.label=function(){var d=BY[api.k];return d.e+' '+d.n};
api.msg=function(){return pick(MSG[api.k])};
function ellipse(c,x,y,rx,ry){c.beginPath();c.ellipse(x,y,rx,ry,0,0,6.2832);c.fill()}
function cloud(c,x,y,sz){ellipse(c,x,y,sz,sz*.42);ellipse(c,x+sz*.45,y-sz*.25,sz*.6,sz*.42);ellipse(c,x-sz*.45,y-sz*.1,sz*.5,sz*.32)}
function rainbow(c,cx,cy,R,w,a){var col=['#FF6B6B','#FFA94D','#FFE066','#69DB7C','#4DABF7','#9775FA'];c.save();c.globalAlpha=a;c.lineWidth=w;for(var j=0;j<6;j++){c.strokeStyle=col[j];c.beginPath();c.arc(cx,cy,R-j*w,Math.PI,0);c.stroke()}c.restore()}
api.drawView=function(c,x,y,w,h,s,t){var k=api.k,n=api.isNight(),j,q,g;
 c.save();c.beginPath();c.rect(x,y,w,h);c.clip();
 var sk=(n?NSKY:SKY)[k];g=c.createLinearGradient(0,y,0,y+h);g.addColorStop(0,sk[0]);g.addColorStop(1,sk[1]);c.fillStyle=g;c.fillRect(x,y,w,h);
 if(n&&k!=='rain'&&k!=='storm'&&k!=='snow'){c.fillStyle='#FFF6C8';for(j=0;j<ST.length;j++){q=ST[j];c.globalAlpha=.4+.6*Math.abs(Math.sin(t*1.5+q.p));ellipse(c,x+q.x*w,y+q.y*h*.7,1.4*s,1.4*s)}c.globalAlpha=1;c.fillStyle='#FFF3B0';ellipse(c,x+w*.72,y+h*.16,Math.min(w,h)*.09,Math.min(w,h)*.09);c.fillStyle=sk[0];ellipse(c,x+w*.72+Math.min(w,h)*.04,y+h*.16-Math.min(w,h)*.02,Math.min(w,h)*.08,Math.min(w,h)*.08)}
 if(!n&&(k==='sun'||k==='rainbow')){var R=Math.min(w,h)*.1;c.fillStyle='rgba(255,236,140,.35)';ellipse(c,x+w*.75,y+h*.15,R*1.6,R*1.6);c.fillStyle='#FFE27A';ellipse(c,x+w*.75,y+h*.15,R,R)}
 if(k==='rainbow')rainbow(c,x+w*.5,y+h*.78,w*.62,Math.max(3*s,w*.035),n?.35:.6);
 var nc=k==='sun'?2:k==='rainbow'?2:(k==='cloud'||k==='snow')?3:4;c.fillStyle=(k==='rain'||k==='storm')?(n?'#4A5262':'#9AA6B2'):(n?'#6B6F9A':'#FFFFFF');
 for(j=0;j<nc;j++){var cxp=((j*.37+t*.012*(1+j*.3))%1.4-.2);cloud(c,x+cxp*w,y+h*(.12+(j%3)*.1),Math.min(w,h)*(.11+(j%2)*.04))}
 /* 山丘 */
 var snow=k==='snow';c.fillStyle=snow?'#E3EBF2':(n?'#3E6B4A':'#7CC25C');ellipse(c,x+w*.75,y+h*.98,w*.6,h*.22);c.fillStyle=snow?'#F4F8FB':(n?'#4E7F58':'#9ED67A');ellipse(c,x+w*.2,y+h*1.0,w*.65,h*.2);
 /* 树 */
 for(j=0;j<2;j++){var tx=x+w*(j?.78:.22),ty=y+h*(j?.8:.84),tr=Math.min(w,h)*(j?.07:.09);c.fillStyle='#8C5A2B';c.fillRect(tx-tr*.15,ty-tr*.3,tr*.3,tr*1.1);c.fillStyle=n?'#2F5E3A':'#4FA84A';ellipse(c,tx,ty-tr*.8,tr,tr);if(snow){c.fillStyle='#FFFFFF';ellipse(c,tx,ty-tr*1.35,tr*.75,tr*.35)}}
 if(k==='rain'||k==='storm'){c.strokeStyle='rgba(220,235,255,.8)';c.lineWidth=1.2*s;c.beginPath();var L=Math.max(8*s,h*.05);for(j=0;j<RN.length;j+=(w*h<40000*s*s?2:1)){q=RN[j];var px=x+q.x*w,py=y+q.y*h;c.moveTo(px,py);c.lineTo(px+L*.25,py+L)}c.stroke();
  c.fillStyle='rgba(190,225,255,.7)';for(j=0;j<DR.length;j++){q=DR[j];ellipse(c,x+q.x*w,y+q.y*h,2.2*s,3.4*s)}}
 if(snow){c.fillStyle='#FFFFFF';for(j=0;j<SN.length;j++){q=SN[j];ellipse(c,x+(q.x+Math.sin(q.p)*.02)*w,y+q.y*h,q.r*s,q.r*s)}}
 if(api.flash>0){c.fillStyle='rgba(255,255,255,'+(api.flash*.8).toFixed(3)+')';c.fillRect(x,y,w,h)}
 c.restore()};
api.drawOverlay=function(c,W,H,s,t){var k=api.k,j,q;
 if(api.isNight()){c.fillStyle='rgba(20,25,70,.25)';c.fillRect(0,0,W,H)}
 if(k==='cloud'){c.fillStyle='rgba(120,130,140,.06)';c.fillRect(0,0,W,H)}
 if(k==='rainbow')rainbow(c,W*.5,H*.75,W*.6,Math.max(6*s,W*.025),.35);
 if(k==='rain'||k==='storm'){c.fillStyle=k==='storm'?'rgba(60,75,100,.30)':'rgba(60,75,100,.18)';c.fillRect(0,0,W,H);c.strokeStyle='rgba(220,235,255,.75)';c.lineWidth=1.5*s;c.beginPath();var L=18*s;for(j=0;j<RN.length;j++){q=RN[j];var px=q.x*W,py=q.y*H;c.moveTo(px,py);c.lineTo(px+L*.25,py+L)}c.stroke()}
 if(k==='snow'){c.fillStyle='rgba(255,255,255,.08)';c.fillRect(0,0,W,H);c.fillStyle='#FFFFFF';for(j=0;j<SN.length;j++){q=SN[j];ellipse(c,(q.x+Math.sin(q.p)*.02)*W,q.y*H,q.r*1.4*s,q.r*1.4*s)}}
 if(api.flash>0){c.fillStyle='rgba(255,255,255,'+(api.flash*.7).toFixed(3)+')';c.fillRect(0,0,W,H)}};
return api;})();
