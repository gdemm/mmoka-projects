/* ---------- playground extension (fac4) ---------- */
function fac4(){const X0=WW1,gm=(L.gy0+L.gy1)/2;WW1=Math.round(WW1+W*2.5);if(!S.fl)WW=WW1;
 L.carou={x:X0+W*.4,y:gm+4*s};L.sand={x:X0+W*.95,y:L.gy1-18*s};L.rock={x:X0+W*1.4,y:L.gy0+34*s};L.train={x:X0+W*1.95,y:gm+6*s,rx:110*s,ry:26*s};L.cast=L.cast||0}
function drawCarou(c){const {x,y}=L.carou,a=ham.mode==='carou'?T*2.2:T*.25;pshadow(c,x,y+8*s,92*s);
 ell(c,x,y,86*s,22*s,'#E5677B');ell(c,x,y-4*s,80*s,19*s,'#FFE3EA');
 c.fillStyle='#C98B4C';c.fillRect(x-4*s,y-150*s,8*s,146*s);
 const cols=['#FFD36E','#7EB6FF','#9BD770','#F2A7C8'];for(let i=0;i<4;i++){const q=a+i*1.5708,px=x+Math.cos(q)*64*s,py=y-4*s+Math.sin(q)*14*s,bob=Math.sin(T*3+i)*6*s;if(Math.sin(q)>0)continue;c.strokeStyle='#bbb';c.lineWidth=2*s;c.beginPath();c.moveTo(px,y-140*s);c.lineTo(px,py-20*s+bob);c.stroke();c.font=`${26*s}px ${EMO}`;c.textAlign='center';c.textBaseline='bottom';c.fillText('🐴',px,py+bob)}
 c.beginPath();c.moveTo(x-96*s,y-130*s);c.quadraticCurveTo(x,y-200*s,x+96*s,y-130*s);c.closePath();c.fillStyle='#E5677B';c.fill();
 for(let i=0;i<8;i++){c.fillStyle=cols[i%4];c.beginPath();c.arc(x-84*s+i*24*s,y-130*s,8*s,0,Math.PI);c.fill()}
 c.font=`${18*s}px ${EMO}`;c.textAlign='center';c.textBaseline='bottom';c.fillText('🚩',x,y-188*s);
 for(let i=0;i<4;i++){const q=a+i*1.5708,px=x+Math.cos(q)*64*s,py=y-4*s+Math.sin(q)*14*s,bob=Math.sin(T*3+i)*6*s;if(Math.sin(q)<=0)continue;c.strokeStyle='#bbb';c.lineWidth=2*s;c.beginPath();c.moveTo(px,y-140*s);c.lineTo(px,py-20*s+bob);c.stroke();c.font=`${30*s}px ${EMO}`;c.textAlign='center';c.textBaseline='bottom';c.fillText('🐴',px,py+bob)}}
function drawSand(c){const {x,y}=L.sand;pshadow(c,x,y+6*s,80*s);rr(c,x-76*s,y-30*s,152*s,36*s,12*s);c.fillStyle='#E0A458';c.fill();ell(c,x,y-14*s,68*s,13*s,'#F6D99A');
 c.font=`${20*s}px ${EMO}`;c.textAlign='center';c.textBaseline='bottom';c.fillText('🪣',x+56*s,y-14*s);
 if(L.cast>0){c.font=`${(22+L.cast*6)*s}px ${EMO}`;c.fillText('🏰',x-18*s,y-12*s)}else{ell(c,x-18*s,y-16*s,14*s,5*s,'#E9C27A')}}
function drawRock(c){const {x,y}=L.rock,ang=ham.mode==='rock'?Math.sin(T*4.5)*.28:Math.sin(T*.8)*.04;pshadow(c,x,y+6*s,56*s);
 c.save();c.translate(x,y);c.rotate(ang);c.strokeStyle='#A8703F';c.lineWidth=7*s;c.lineCap='round';c.beginPath();c.moveTo(-56*s,-8*s);c.quadraticCurveTo(0,10*s,56*s,-8*s);c.stroke();
 c.strokeStyle='#8B5A2B';c.lineWidth=5*s;c.beginPath();c.moveTo(-30*s,-2*s);c.lineTo(-24*s,-34*s);c.moveTo(30*s,-2*s);c.lineTo(24*s,-34*s);c.stroke();
 rr(c,-40*s,-50*s,80*s,20*s,10*s);c.fillStyle='#FFB3C8';c.fill();ell(c,40*s,-62*s,16*s,14*s,'#FFB3C8');c.fillStyle='#3A2E3F';c.beginPath();c.arc(46*s,-66*s,2.5*s,0,7);c.fill();
 c.strokeStyle='#E5677B';c.lineWidth=4*s;c.beginPath();c.moveTo(-40*s,-44*s);c.lineTo(-54*s,-30*s);c.stroke();c.fillStyle='#FFD36E';c.beginPath();c.moveTo(30*s,-72*s);c.lineTo(36*s,-84*s);c.lineTo(42*s,-72*s);c.fill();c.restore()}
function drawTrain(c){const {x,y,rx,ry}=L.train;pshadow(c,x,y+10*s,rx+14*s);c.lineWidth=10*s;c.strokeStyle='#8B6B4A';c.beginPath();c.ellipse(x,y,rx,ry,0,0,6.283);c.stroke();c.lineWidth=2*s;c.strokeStyle='#D9D2C5';c.beginPath();c.ellipse(x,y,rx-4*s,ry-3*s,0,0,6.283);c.stroke();c.beginPath();c.ellipse(x,y,rx+4*s,ry+3*s,0,0,6.283);c.stroke();
 ell(c,x,y,rx-18*s,ry-9*s,'#9BD770');c.font=`${18*s}px ${EMO}`;c.textAlign='center';c.textBaseline='bottom';c.fillText('🌳',x-30*s,y+2*s);c.fillText('🌷',x+34*s,y+4*s);
 const q=ham.mode==='train'?ham.tq:T*.15,px=x+Math.cos(q)*rx,py=y+Math.sin(q)*ry,d=-Math.sin(q)>=0?1:-1,fl=Math.cos(q+1.5708)>0;c.save();c.translate(px,py);if(-Math.sin(q)<0)c.scale(-1,1);
 rr(c,-22*s,-26*s,44*s,22*s,6*s);c.fillStyle='#E5677B';c.fill();rr(c,-18*s,-42*s,16*s,18*s,4*s);c.fillStyle='#5C9ED6';c.fill();c.fillStyle='#3A2E3F';c.fillRect(10*s,-38*s,7*s,12*s);for(const wx of[-12,12]){c.beginPath();c.arc(wx*s,-4*s,6*s,0,7);c.fillStyle='#333';c.fill()}c.restore();
 if(ham.mode!=='train'&&Math.sin(T*1.3)>.9)emit({k:'e',e:'💨',x:px,y:py-50*s,vy:-30*s,r:10*s,life:.8})}
FAC.push(['carou',()=>L.carou.y,drawCarou],['sand',()=>L.sand.y,drawSand],['rock',()=>L.rock.y,drawRock],['train',()=>L.train.y+L.train.ry,drawTrain]);
Object.assign(FACX,{carou:()=>L.carou.x,sand:()=>L.sand.x,rock:()=>L.rock.x,train:()=>L.train.x});
function useCarou(){const k=L.carou;goTo(k.x+70*s,k.y+10*s,()=>{ham.on='carou';SFX.whee&&SFX.whee();startM('carou',6,()=>{ham.x=k.x+70*s;ham.y=k.y+10*s;ham.jump=1;hearts(4);add('happy',18);reward('play')})})}
function useSand(){const k=L.sand;goTo(k.x-18*s,k.y+8*s,()=>{ham.on='sand';SFX.rustle&&SFX.rustle();startM('dig',3,()=>{L.cast=Math.min(3,L.cast+1);hearts(3);add('happy',14);add('clean',-8);reward('play');ftext(L.cast>=3?'超大城堡！':'堆城堡！',ham.x,ham.y-hr()*2.4,'#C98B4C');clearTimeout(useSand.t);useSand.t=setTimeout(()=>{L.cast=0},240000)})})}
function useRock(){const k=L.rock;goTo(k.x,k.y+6*s,()=>{ham.on='rock';ham.dir=1;startM('rock',4.5,()=>{ham.jump=1;hearts(3);add('happy',14);reward('play')})})}
function useTrain(){const k=L.train;goTo(k.x,k.y+k.ry+6*s,()=>{ham.on='train';ham.tq=1.5708;tone(880,.2,'square',0,.08);setTimeout(()=>tone(660,.3,'square',0,.08),220);startM('train',7,()=>{ham.x=k.x;ham.y=k.y+k.ry+8*s;ham.jump=1;hearts(4);add('happy',18);reward('play');ftext('呜呜～到站啦',ham.x,ham.y-hr()*2.4,'#E5677B')})})}
function upFac4(dt){const m=ham.mode,p=ham.dur?clamp(1-ham.t/ham.dur,0,1):0;
 if(m==='carou'){const k=L.carou,q=1.5708+p*6.283*2;ham.x=k.x+Math.cos(q)*64*s;ham.y=k.y-4*s+Math.sin(q)*14*s+.5;ham.z=26*s+Math.sin(T*3)*6*s;ham.dir=Math.sin(q)>0?-1:1;if(ham.snd<=0){ham.snd=.5;tone([523,659,784,659][(T*2|0)%4],.2,'triangle',0,.08)}}
 else if(m==='rock'){const k=L.rock,a=Math.sin(T*4.5)*.28;ham.x=k.x-2*s;ham.y=k.y+1;ham.z=48*s+a*20*s}
 else if(m==='train'){const k=L.train;ham.tq=1.5708+p*6.283*2;ham.x=k.x+Math.cos(ham.tq)*k.rx;ham.y=k.y+Math.sin(ham.tq)*k.ry+1;ham.z=22*s;ham.dir=-Math.sin(ham.tq)>=0?1:-1;if(ham.snd<=0){ham.snd=.35;emit({k:'e',e:'💨',x:ham.x-ham.dir*20*s,y:ham.y-40*s,vy:-30*s,r:10*s,life:.8})}}}
Object.assign(window.__h,{useCarou,useSand,useRock,useTrain});
function hitFac4(wx,wy){const a=L.carou,b=L.sand,r=L.rock,t=L.train;if(!a)return null;
 if(Math.abs(wx-a.x)<96*s&&wy>a.y-200*s&&wy<a.y+24*s)return useCarou;
 if(Math.abs(wx-b.x)<78*s&&wy>b.y-44*s&&wy<b.y+10*s)return useSand;
 if(Math.abs(wx-r.x)<60*s&&wy>r.y-90*s&&wy<r.y+12*s)return useRock;
 if(Math.abs(wx-t.x)<t.rx+14*s&&Math.abs(wy-t.y)<t.ry+40*s)return useTrain;return null}
