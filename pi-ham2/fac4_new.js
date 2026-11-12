/* ---------- playground extension (fac4) ---------- */
function fac4(){const X0=WW1,gm=(L.gy0+L.gy1)/2;WW1=Math.round(WW1+W*3.7);if(!S.fl)WW=WW1;
 L.park={x0:X0,x1:WW1};
 L.carou={x:X0+W*.45,y:gm+4*s};L.sand={x:X0+W*1.0,y:L.gy1-18*s};L.rock={x:X0+W*1.42,y:L.gy0+34*s};L.train={x:X0+W*1.95,y:gm+6*s,rx:110*s,ry:26*s};L.cast=L.cast||0;L.cshape=L.cshape||0;
 L.ferris={x:X0+W*2.6,y:L.gy0+36*s,r:104*s,a:0};
 L.bump={x:X0+W*3.28,y:gm+14*s,w:230*s,h:84*s,cars:[{x:-60,y:0,vx:46,vy:24,c:'#FF7A90'},{x:40,y:-16,vx:-40,vy:30,c:'#6FB7FF'},{x:10,y:22,vx:34,vy:-26,c:'#FFD36E'},{x:70,y:10,vx:-30,vy:-20,c:'#9BD770'}]}}
const BULB=['#FFD36E','#FF7A90','#7EB6FF','#9BD770','#F2A7C8'];
function bulb(c,x,y,r,i){const on=((T*3+i)|0)%2===0;c.fillStyle=on?BULB[i%5]:'#E9DCCB';c.beginPath();c.arc(x,y,r,0,7);c.fill();if(on){c.globalAlpha=.28;c.beginPath();c.arc(x,y,r*2.2,0,7);c.fill();c.globalAlpha=1}}
/* park decor: entrance arch, bunting, lamps, paving */
function drawPark(c){const p=L.park;if(!p)return;const y0=L.gy0,y1=L.gy1;
 for(let x=p.x0+30*s;x<p.x1-20*s;x+=46*s){if(x<camX-60*s||x>camX+W+60*s)continue;const k=((x-p.x0)/(46*s))|0;rr(c,x-20*s,y0+(k%2?18:30)*s,40*s,22*s,8*s);c.fillStyle=k%2?'rgba(255,214,150,.35)':'rgba(255,179,200,.25)';c.fill()}
 const ax=p.x0+W*.1;c.fillStyle='#E5677B';c.fillRect(ax-110*s,y0-170*s,16*s,176*s);c.fillRect(ax+94*s,y0-170*s,16*s,176*s);
 c.beginPath();c.moveTo(ax-120*s,y0-160*s);c.quadraticCurveTo(ax,y0-250*s,ax+120*s,y0-160*s);c.lineTo(ax+120*s,y0-136*s);c.quadraticCurveTo(ax,y0-222*s,ax-120*s,y0-136*s);c.closePath();c.fillStyle='#FFD36E';c.fill();
 for(let i=0;i<9;i++){const t=i/8,bx=ax-112*s+t*224*s,by=y0-150*s-Math.sin(t*Math.PI)*78*s;bulb(c,bx,by,4.5*s,i)}
 c.font=`bold ${22*s}px sans-serif`;c.textAlign='center';c.textBaseline='middle';c.fillStyle='#8C3A4A';c.fillText('🎪 仓鼠乐园',ax,y0-178*s);
 const poles=[];for(let x=p.x0+W*.4;x<p.x1;x+=W*.62)poles.push(x);
 for(let i=0;i<poles.length;i++){const x=poles[i];if(x<camX-W||x>camX+W*2)continue;c.fillStyle='#7A6A5A';c.fillRect(x-3*s,y0-150*s,6*s,156*s);ell(c,x,y0+4*s,10*s,4*s,'#5A4A3A');
  ell(c,x,y0-156*s,13*s,13*s,'#FFF3C4');c.globalAlpha=.25+.1*Math.sin(T*2+i);ell(c,x,y0-156*s,30*s,30*s,'#FFE38A');c.globalAlpha=1;
  if(i<poles.length-1){const x2=poles[i+1];c.strokeStyle='#C9A27A';c.lineWidth=1.5*s;c.beginPath();c.moveTo(x,y0-140*s);c.quadraticCurveTo((x+x2)/2,y0-100*s,x2,y0-140*s);c.stroke();
   for(let j=1;j<12;j++){const t=j/12,fx=x+(x2-x)*t,fy=y0-140*s+Math.sin(t*Math.PI)*40*s+Math.sin(T*3+j)*1.5*s;c.fillStyle=BULB[j%5];c.beginPath();c.moveTo(fx-7*s,fy);c.lineTo(fx+7*s,fy);c.lineTo(fx,fy+14*s);c.closePath();c.fill()}}}}
function drawCarou(c){const {x,y}=L.carou,on=ham.mode==='carou',a=on?T*2.2:T*.25;pshadow(c,x,y+8*s,96*s);
 ell(c,x,y+2*s,90*s,24*s,'#C94F66');ell(c,x,y-4*s,84*s,20*s,'#FFE3EA');for(let i=0;i<12;i++){const q=i/12*6.283;bulb(c,x+Math.cos(q)*86*s,y-1*s+Math.sin(q)*22*s,3*s,i)}
 c.fillStyle='#D9A441';c.fillRect(x-5*s,y-150*s,10*s,146*s);
 const rides=['🐴','🦄','🦓','🐴','🦄','🦓'];const ride=(front)=>{for(let i=0;i<6;i++){const q=a+i*1.0472,px=x+Math.cos(q)*64*s,py=y-4*s+Math.sin(q)*14*s,bob=Math.sin(T*3+i)*6*s;if((Math.sin(q)>0)!==front)continue;c.strokeStyle='#E8C56A';c.lineWidth=2.5*s;c.beginPath();c.moveTo(px,y-140*s);c.lineTo(px,py-20*s+bob);c.stroke();c.font=`${(front?30:24)*s}px ${EMO}`;c.textAlign='center';c.textBaseline='bottom';c.fillText(rides[i],px,py+bob)}};ride(false);
 c.beginPath();c.moveTo(x-100*s,y-130*s);c.quadraticCurveTo(x,y-205*s,x+100*s,y-130*s);c.closePath();c.fillStyle='#E5677B';c.fill();
 c.save();c.clip();for(let i=-5;i<=5;i+=2){c.fillStyle='#FFF6E8';c.beginPath();c.moveTo(x,y-205*s);c.lineTo(x+i*20*s,y-130*s);c.lineTo(x+(i+1)*20*s,y-130*s);c.closePath();c.fill()}c.restore();
 for(let i=0;i<9;i++){c.fillStyle=BULB[i%4];c.beginPath();c.arc(x-88*s+i*22*s,y-130*s,8*s,0,Math.PI);c.fill();bulb(c,x-88*s+i*22*s,y-124*s,2.6*s,i)}
 c.font=`${18*s}px ${EMO}`;c.textAlign='center';c.textBaseline='bottom';c.fillText('🚩',x,y-194*s);ride(true);
 if(on&&Math.random()<.06)emit({k:'e',e:Math.random()<.5?'🎵':'🎶',x:x+rnd(-80,80)*s,y:y-120*s,vy:-35*s,r:12*s,life:1.2})}
const CSH=['🏰','🏯','🗼','🛕','⛩️'];
function drawSand(c){const {x,y}=L.sand;pshadow(c,x,y+6*s,84*s);rr(c,x-80*s,y-32*s,160*s,38*s,14*s);c.fillStyle='#C98B4C';c.fill();rr(c,x-74*s,y-28*s,148*s,30*s,12*s);c.fillStyle='#F6D99A';c.fill();
 for(let i=0;i<6;i++)ell(c,x-60*s+i*24*s,y-8*s-(i%2)*6*s,3*s,2*s,'#E2BE78');
 c.font=`${20*s}px ${EMO}`;c.textAlign='center';c.textBaseline='bottom';c.fillText('🪣',x+58*s,y-14*s);c.font=`${14*s}px ${EMO}`;c.fillText('🐚',x+30*s,y-6*s);c.fillText('⭐',x-56*s,y-8*s);c.fillText('🦀',x+44*s,y+2*s);
 if(L.cast>0){c.font=`${(22+L.cast*7)*s}px ${EMO}`;c.fillText(CSH[L.cshape%CSH.length],x-18*s,y-12*s);if(L.cast>=3){c.font=`${14*s}px ${EMO}`;c.fillText('🚩',x-18*s,y-56*s-Math.sin(T*3)*2*s)}}else{ell(c,x-18*s,y-16*s,14*s,5*s,'#E9C27A')}}
function drawRock(c){const {x,y}=L.rock,on=ham.mode==='rock',ang=on?Math.sin(T*4.5)*.28:Math.sin(T*.8)*.04;pshadow(c,x,y+6*s,60*s);
 ell(c,x,y+2*s,46*s,8*s,'#9BD770');
 c.save();c.translate(x,y);c.rotate(ang);c.strokeStyle='#A8703F';c.lineWidth=7*s;c.lineCap='round';c.beginPath();c.moveTo(-56*s,-8*s);c.quadraticCurveTo(0,10*s,56*s,-8*s);c.stroke();
 c.strokeStyle='#8B5A2B';c.lineWidth=5*s;c.beginPath();c.moveTo(-30*s,-2*s);c.lineTo(-24*s,-34*s);c.moveTo(30*s,-2*s);c.lineTo(24*s,-34*s);c.stroke();
 rr(c,-42*s,-52*s,84*s,22*s,11*s);c.fillStyle='#FFB3C8';c.fill();for(let i=0;i<4;i++){c.fillStyle=BULB[i];c.beginPath();c.arc(-26*s+i*16*s,-41*s,3*s,0,7);c.fill()}
 ell(c,42*s,-64*s,17*s,15*s,'#FFB3C8');c.fillStyle='#3A2E3F';c.beginPath();c.arc(48*s,-68*s,2.6*s,0,7);c.fill();ell(c,52*s,-58*s,4*s,2.5*s,'#FF8FAB');
 c.fillStyle='#B57BE0';for(let i=0;i<4;i++){c.beginPath();c.arc(30*s-i*5*s,-76*s+i*6*s,5*s,0,7);c.fill()}
 c.strokeStyle='#E5677B';c.lineWidth=4*s;c.beginPath();c.moveTo(-42*s,-46*s);c.quadraticCurveTo(-60*s,-40*s,-56*s,-24*s);c.stroke();c.fillStyle='#FFD36E';c.beginPath();c.moveTo(32*s,-74*s);c.lineTo(38*s,-88*s);c.lineTo(44*s,-74*s);c.fill();c.restore();
 if(on&&Math.random()<.05)emit({k:'e',e:'✨',x:x+rnd(-40,40)*s,y:y-70*s,vy:-30*s,r:10*s,life:.9})}
function drawTrain(c){const {x,y,rx,ry}=L.train,on=ham.mode==='train';pshadow(c,x,y+10*s,rx+14*s);
 const sx=x+rx*.55,sy=y-ry-10*s;rr(c,sx-40*s,sy-8*s,80*s,14*s,4*s);c.fillStyle='#C9B79C';c.fill();c.fillStyle='#8B6B4A';c.fillRect(sx-34*s,sy-58*s,5*s,50*s);c.fillRect(sx+29*s,sy-58*s,5*s,50*s);
 c.beginPath();c.moveTo(sx-44*s,sy-56*s);c.lineTo(sx,sy-76*s);c.lineTo(sx+44*s,sy-56*s);c.closePath();c.fillStyle='#5C9ED6';c.fill();c.font=`bold ${12*s}px sans-serif`;c.textAlign='center';c.textBaseline='middle';c.fillStyle='#fff';c.fillText('🚉 仓鼠站',sx,sy-48*s);
 c.lineWidth=10*s;c.strokeStyle='#8B6B4A';c.beginPath();c.ellipse(x,y,rx,ry,0,0,6.283);c.stroke();c.lineWidth=2*s;c.strokeStyle='#D9D2C5';c.beginPath();c.ellipse(x,y,rx-4*s,ry-3*s,0,0,6.283);c.stroke();c.beginPath();c.ellipse(x,y,rx+4*s,ry+3*s,0,0,6.283);c.stroke();
 ell(c,x,y,rx-18*s,ry-9*s,'#9BD770');c.font=`${18*s}px ${EMO}`;c.textAlign='center';c.textBaseline='bottom';c.fillText('🌳',x-30*s,y+2*s);c.fillText('🌷',x+34*s,y+4*s);c.fillText('🌼',x+2*s,y+6*s);
 const q0=on?ham.tq:T*.15;const car=(q,loco)=>{const px=x+Math.cos(q)*rx,py=y+Math.sin(q)*ry;c.save();c.translate(px,py);if(-Math.sin(q)<0)c.scale(-1,1);
  if(loco){rr(c,-22*s,-26*s,44*s,22*s,6*s);c.fillStyle='#E5677B';c.fill();rr(c,-18*s,-42*s,16*s,18*s,4*s);c.fillStyle='#5C9ED6';c.fill();c.fillStyle='#3A2E3F';c.fillRect(10*s,-38*s,7*s,12*s);c.fillStyle='#FFD36E';c.beginPath();c.arc(22*s,-16*s,3.5*s,0,7);c.fill()}
  else{rr(c,-17*s,-22*s,34*s,18*s,5*s);c.fillStyle=loco===0?'#FFD36E':'#9BD770';c.fill();c.fillStyle='rgba(255,255,255,.6)';c.fillRect(-12*s,-19*s,24*s,4*s)}
  for(const wx of loco?[-12,12]:[-9,9]){c.beginPath();c.arc(wx*s,-4*s,(loco?6:5)*s,0,7);c.fillStyle='#333';c.fill()}c.restore();return [px,py]};
 const back=[[q0-.62,false],[q0-.34,0],[q0,true]];for(const [q,l] of back)if(Math.sin(q)<0)car(q,l);for(const [q,l] of back)if(Math.sin(q)>=0)car(q,l);
 const px=x+Math.cos(q0)*rx,py=y+Math.sin(q0)*ry;if(Math.random()<(on?.12:.03))emit({k:'e',e:'💨',x:px,y:py-50*s,vy:-30*s,r:10*s,life:.8})}
function drawFerris(c){const k=L.ferris,{x,y,r}=k,H=r+30*s,hy=y-H,a=ham.mode==='ferris'?k.a:T*.12;pshadow(c,x,y+6*s,70*s);
 c.strokeStyle='#8C7AA8';c.lineWidth=8*s;c.lineCap='round';c.beginPath();c.moveTo(x-56*s,y);c.lineTo(x,hy);c.lineTo(x+56*s,y);c.stroke();
 c.strokeStyle='#C7B8E6';c.lineWidth=2*s;for(let i=0;i<8;i++){const q=a+i*.7854;c.beginPath();c.moveTo(x,hy);c.lineTo(x+Math.cos(q)*r,hy+Math.sin(q)*r);c.stroke()}
 c.lineWidth=6*s;c.strokeStyle='#F2A7C8';c.beginPath();c.arc(x,hy,r,0,7);c.stroke();c.lineWidth=2*s;c.strokeStyle='#FFE3EA';c.beginPath();c.arc(x,hy,r-10*s,0,7);c.stroke();
 for(let i=0;i<24;i++){const q=a+i*.2618;bulb(c,x+Math.cos(q)*r,hy+Math.sin(q)*r,2.8*s,i)}
 ell(c,x,hy,12*s,12*s,'#FFD36E');ell(c,x,hy,5*s,5*s,'#C98B4C');
 for(let i=0;i<8;i++){const q=a+Math.PI/2+i*.7854,gx=x+Math.cos(q)*r,gy=hy+Math.sin(q)*r,sw=Math.sin(T*1.5+i)*2*s;c.strokeStyle='#8C7AA8';c.lineWidth=2*s;c.beginPath();c.moveTo(gx,gy);c.lineTo(gx+sw,gy+8*s);c.stroke();
  rr(c,gx-17*s+sw,gy+8*s,34*s,24*s,8*s);c.fillStyle=BULB[i%5];c.fill();rr(c,gx-12*s+sw,gy+12*s,24*s,9*s,4*s);c.fillStyle='rgba(255,255,255,.65)';c.fill()}
 c.font=`bold ${15*s}px sans-serif`;c.textAlign='center';c.textBaseline='middle';rr(c,x-46*s,y-22*s,92*s,22*s,11*s);c.fillStyle='#FFF6E8';c.fill();c.fillStyle='#8C5A7A';c.fillText('🎡 摩天轮',x,y-11*s)}
function drawBump(c){const k=L.bump,{x,y,w,h}=k;pshadow(c,x,y+h/2,w*.55);
 rr(c,x-w/2-8*s,y-h/2-8*s,w+16*s,h+16*s,20*s);c.fillStyle='#E5677B';c.fill();
 for(let i=0;i<14;i++){c.fillStyle='#FFF6E8';c.fillRect(x-w/2+i*w/14,y+h/2+2*s,w/28,5*s)}
 rr(c,x-w/2,y-h/2,w,h,14*s);c.fillStyle='#8E97A6';c.fill();c.strokeStyle='rgba(255,255,255,.15)';c.lineWidth=1*s;for(let i=1;i<6;i++){c.beginPath();c.moveTo(x-w/2+i*w/6,y-h/2);c.lineTo(x-w/2+i*w/6,y+h/2);c.stroke()}
 const cs=[...k.cars].sort((p,q)=>p.y-q.y);for(const cr of cs){const cx=x+cr.x*s,cy=y+cr.y*s,d=cr.vx>=0?1:-1;ell(c,cx,cy+3*s,24*s,7*s,'rgba(0,0,0,.18)');rr(c,cx-22*s,cy-16*s,44*s,20*s,9*s);c.fillStyle=cr.c;c.fill();rr(c,cx-24*s,cy-2*s,48*s,7*s,3*s);c.fillStyle='#3A2E3F';c.fill();
  c.strokeStyle='#666';c.lineWidth=2*s;c.beginPath();c.moveTo(cx-d*12*s,cy-16*s);c.lineTo(cx-d*12*s,cy-58*s);c.stroke();if(((T*6+cr.x)|0)%3===0){c.font=`${12*s}px ${EMO}`;c.textAlign='center';c.textBaseline='bottom';c.fillText('⚡',cx-d*12*s,cy-56*s)}}
 c.strokeStyle='#555';c.lineWidth=1*s;c.beginPath();c.rect(x-w/2,y-h/2-48*s,w,2*s);c.stroke();
 c.font=`bold ${15*s}px sans-serif`;c.textAlign='center';c.textBaseline='middle';rr(c,x-46*s,y-h/2-70*s,92*s,22*s,11*s);c.fillStyle='#FFF6E8';c.fill();c.fillStyle='#C94F66';c.fillText('🚗 碰碰车',x,y-h/2-59*s)}
FAC.push(['park',()=>L.gy0-1,drawPark],['carou',()=>L.carou.y,drawCarou],['sand',()=>L.sand.y,drawSand],['rock',()=>L.rock.y,drawRock],['train',()=>L.train.y+L.train.ry,drawTrain],['ferris',()=>L.ferris.y,drawFerris],['bump',()=>L.bump.y+L.bump.h/2,drawBump]);
Object.assign(FACX,{park:()=>camX+W/2,carou:()=>L.carou.x,sand:()=>L.sand.x,rock:()=>L.rock.x,train:()=>L.train.x,ferris:()=>L.ferris.x,bump:()=>L.bump.x});
function useCarou(){const k=L.carou;goTo(k.x+70*s,k.y+10*s,()=>{ham.on='carou';SFX.whee&&SFX.whee();startM('carou',6,()=>{ham.x=k.x+70*s;ham.y=k.y+10*s;ham.jump=1;hearts(4);add('happy',18);reward('play')})})}
function useSand(){const k=L.sand;goTo(k.x-18*s,k.y+8*s,()=>{ham.on='sand';SFX.rustle&&SFX.rustle();startM('dig',3,()=>{if(L.cast===0)L.cshape=(Math.random()*CSH.length)|0;L.cast=Math.min(3,L.cast+1);hearts(3);add('happy',14);add('clean',-8);reward('play');if(L.cast>=3)confetti&&confetti();ftext(L.cast>=3?'超大'+['城堡','天守阁','铁塔','神殿','鸟居'][L.cshape%5]+'！':'堆沙子！',ham.x,ham.y-hr()*2.4,'#C98B4C');clearTimeout(useSand.t);useSand.t=setTimeout(()=>{L.cast=0},240000)})})}
function useRock(){const k=L.rock;goTo(k.x,k.y+6*s,()=>{ham.on='rock';ham.dir=1;startM('rock',4.5,()=>{ham.jump=1;hearts(3);add('happy',14);reward('play')})})}
function useTrain(){const k=L.train;goTo(k.x,k.y+k.ry+6*s,()=>{ham.on='train';ham.tq=1.5708;tone(880,.2,'square',0,.08);setTimeout(()=>tone(660,.3,'square',0,.08),220);startM('train',7,()=>{ham.x=k.x;ham.y=k.y+k.ry+8*s;ham.jump=1;hearts(4);add('happy',18);reward('play');ftext('呜呜～到站啦',ham.x,ham.y-hr()*2.4,'#E5677B')})})}
function useFerris(){const k=L.ferris;goTo(k.x,k.y+8*s,()=>{ham.on='ferris';k.a=0;tone(659,.2,'triangle',0,.08);startM('ferris',9,()=>{ham.x=k.x;ham.y=k.y+8*s;ham.jump=1;hearts(5);add('happy',20);reward('play');ftext('看得好远！',ham.x,ham.y-hr()*2.4,'#7EB6FF')})})}
function useBump(){const k=L.bump;goTo(k.x-k.w/2-14*s,k.y+6*s,()=>{ham.on='bump';const c0=k.cars[0];c0.x=-k.w/2/s+30;c0.y=0;c0.vx=90;c0.vy=50;k.hits=0;startM('bump',7,()=>{ham.x=k.x-k.w/2-14*s;ham.y=k.y+6*s;ham.jump=1;hearts(4);add('happy',16);reward('play');ftext(`砰砰砰！撞了 ${k.hits} 次`,ham.x,ham.y-hr()*2.4,'#E5677B')})})}
function upBump(dt){const k=L.bump;if(!k)return;const bx=k.w/2/s-24,by=k.h/2/s-12,cs=k.cars,drive=ham.mode==='bump';
 cs.forEach((c,i)=>{const sp=drive&&i===0?1.6:1;c.x+=c.vx*dt*sp;c.y+=c.vy*dt*sp;let hit=0;if(c.x>bx){c.x=bx;c.vx=-Math.abs(c.vx);hit=1}if(c.x<-bx){c.x=-bx;c.vx=Math.abs(c.vx);hit=1}if(c.y>by){c.y=by;c.vy=-Math.abs(c.vy);hit=1}if(c.y<-by){c.y=-by;c.vy=Math.abs(c.vy);hit=1}if(hit&&drive&&i===0)tone(160,.06,'square',0,.05)});
 for(let i=0;i<cs.length;i++)for(let j=i+1;j<cs.length;j++){const a=cs[i],b=cs[j],dx=b.x-a.x,dy=(b.y-a.y)*2;if(dx*dx+dy*dy<44*44){const t1=a.vx,t2=a.vy;a.vx=b.vx;a.vy=b.vy;b.vx=t1;b.vy=t2;const n=Math.hypot(dx,dy)||1;b.x+=dx/n*6;a.x-=dx/n*6;
  if(Math.abs(k.x+a.x*s-camX-W/2)<W){emit({k:'e',e:'💥',x:k.x+(a.x+b.x)/2*s,y:k.y+(a.y+b.y)/2*s-20*s,vy:-20*s,r:12*s,life:.5});if(drive&&(i===0||j===0)){k.hits=(k.hits||0)+1;tone(120,.12,'sawtooth',0,.09);hearts(1)}}}}}
function upFac4(dt){const m=ham.mode,p=ham.dur?clamp(1-ham.t/ham.dur,0,1):0;upBump(dt);
 if(m==='carou'){const k=L.carou,q=1.5708+p*6.283*2;ham.x=k.x+Math.cos(q)*64*s;ham.y=k.y-4*s+Math.sin(q)*14*s+.5;ham.z=26*s+Math.sin(T*3)*6*s;ham.dir=Math.sin(q)>0?-1:1;if(ham.snd<=0){ham.snd=.5;tone([523,659,784,659][(T*2|0)%4],.2,'triangle',0,.08)}}
 else if(m==='rock'){const k=L.rock,a=Math.sin(T*4.5)*.28;ham.x=k.x-2*s;ham.y=k.y+1;ham.z=48*s+a*20*s}
 else if(m==='train'){const k=L.train;ham.tq=1.5708+p*6.283*2;ham.x=k.x+Math.cos(ham.tq)*k.rx;ham.y=k.y+Math.sin(ham.tq)*k.ry+1;ham.z=22*s;ham.dir=-Math.sin(ham.tq)>=0?1:-1;if(ham.snd<=0){ham.snd=.35;emit({k:'e',e:'💨',x:ham.x-ham.dir*20*s,y:ham.y-40*s,vy:-30*s,r:10*s,life:.8})}}
 else if(m==='ferris'){const k=L.ferris,H=k.r+30*s,e=p<.5?2*p*p:1-Math.pow(-2*p+2,2)/2;k.a=e*6.283;const q=k.a+Math.PI/2;ham.x=k.x+Math.cos(q)*k.r;ham.y=k.y+1;ham.z=Math.max(0,H-Math.sin(q)*k.r-30*s);ham.dir=1;if(ham.snd<=0&&ham.z>k.r*1.6){ham.snd=1.2;emit({k:'e',e:'✨',x:ham.x,y:ham.y-ham.z-40*s,vy:-20*s,r:12*s,life:1})}}
 else if(m==='bump'){const k=L.bump,c0=k.cars[0];ham.x=k.x+c0.x*s;ham.y=k.y+c0.y*s+1;ham.z=12*s;ham.dir=c0.vx>=0?1:-1}}
Object.assign(window.__h,{useCarou,useSand,useRock,useTrain,useFerris,useBump});
function hitFac4(wx,wy){const a=L.carou,b=L.sand,r=L.rock,t=L.train,f=L.ferris,u=L.bump;if(!a)return null;
 if(Math.abs(wx-a.x)<100*s&&wy>a.y-205*s&&wy<a.y+26*s)return useCarou;
 if(Math.abs(wx-b.x)<80*s&&wy>b.y-46*s&&wy<b.y+10*s)return useSand;
 if(Math.abs(wx-r.x)<62*s&&wy>r.y-92*s&&wy<r.y+12*s)return useRock;
 if(Math.abs(wx-t.x)<t.rx+14*s&&Math.abs(wy-t.y)<t.ry+40*s)return useTrain;
 if(f&&Math.abs(wx-f.x)<f.r+24*s&&wy>f.y-2*f.r-60*s&&wy<f.y+10*s)return useFerris;
 if(u&&Math.abs(wx-u.x)<u.w/2+10*s&&wy>u.y-u.h/2-70*s&&wy<u.y+u.h/2+10*s)return useBump;return null}
