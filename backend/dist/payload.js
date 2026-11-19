// 推车模式：中路一辆车，哪方英雄单独在车旁就往对方基地推；双方都在则停。推到对方水晶即获胜。
const R=260,BASE=26,PER=.12,BACK=8;
export function initPayload(g){const n=[0,1].map(t=>g.units.find(u=>u.kind==='nexus'&&u.team===t));if(!n[0]||!n[1])return;
 g.payload={a:{x:n[0].x,y:n[0].y},b:{x:n[1].x,y:n[1].y},t:.5,x:(n[0].x+n[1].x)/2,y:(n[0].y+n[1].y)/2,r:R,push:-1,contested:false,count:[0,0]};}
export function updatePayload(g,dt){const p=g.payload;if(!p||g.winner!==null)return;
 const c=[0,0];for(const u of g.units)if(u.kind==='hero'&&u.alive&&!u.fountain&&Math.hypot(u.x-p.x,u.y-p.y)<=R)c[u.team]++;
 p.count=c;p.contested=c[0]>0&&c[1]>0;const len=Math.hypot(p.b.x-p.a.x,p.b.y-p.a.y)||1;
 let v=0;if(!p.contested&&(c[0]||c[1])){const team=c[0]?0:1,n=c[team];v=(BASE*(1+PER*Math.min(4,n-1)))*(team?-1:1);p.push=team;}
 else if(!c[0]&&!c[1]){p.push=-1;const d=.5-p.t;if(Math.abs(d)>.002)v=Math.sign(d)*BACK;}
 else p.push=-1;
 const last=p.t;p.t=Math.max(0,Math.min(1,p.t+v*dt/len));p.x=p.a.x+(p.b.x-p.a.x)*p.t;p.y=p.a.y+(p.b.y-p.a.y)*p.t;
 const goal=170/len;if(p.t>=1-goal){g.winner=0;g.payloadWin=true;}else if(p.t<=goal){g.winner=1;g.payloadWin=true;}
 if(last<.75&&p.t>=.75)g.banner('蓝方运载目标逼近红方基地');if(last>.25&&p.t<=.25)g.banner('红方运载目标逼近蓝方基地');}
