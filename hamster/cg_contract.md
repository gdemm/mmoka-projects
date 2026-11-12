# 共享命名约定（所有段必须严格使用这些名字，不得改名）

最终文件 = cg_p1.js … cg_p8.js 直接拼接，成为一个 function chickenGame(){ … }。
p1 以 `function chickenGame(){` 开头；只有 p8 以 `}` 结尾闭合；其余段都不闭合函数、不重复声明已有名字。

## p1 DOM（全屏）
const root（全屏 div，fixed inset:0 z-index:2147483000）, cv（canvas）, ctx, let CW, CH, DPR;
function resize() 设置 cv 尺寸，window.addEventListener('resize',resize)。
按钮/元素（都是 root 内的绝对定位元素）：
hudEl（顶部中间一行状态）, feedEl（左上击杀播报）, exitBtn（左上“✖ 退出”）, mapBtn（右上小地图点击区，120x120 透明 div，位置与小地图重合）,
fireBtn（右下大圆“💦 开火”）, swapBtn（“🔁 换枪”）, bandBtn（🩹）, medBtn（💊）, drinkBtn（🥤）, carBtn（“🚗 上车”/“下车”）, jumpBtn（中下“🪂 跳伞”）, gunBar（底部中间显示两把枪）。
小地图画在 canvas 右上：位置 MMX=CW-128, MMY=顶部安全区+8，尺寸 120（在 p8 计算，mapBtn 用 CSS right:8px;top:calc(env(safe-area-inset-top)+8px) 对齐）。

## p2 常量与地图
const M=4000;
const GUNS=[ [名,间隔,伤害,射程,弹速,发数,散布] ×5 ]（顺序：泡泡手枪、水枪冲锋枪、霰弹水枪、水炮步枪、狙击水枪，数值见 spec）;
const ARM=[0,.3,.45,.6], HELM=[0,.1,.15,.2];
const ZR=[[2800,1800,40,30,2],[1800,1100,35,25,4],[1100,600,30,20,7],[600,300,25,15,10],[300,0,20,15,15]]（起半径,终半径,等待秒,收缩秒,每秒伤害）;
const roads=[{x,y,w,h}...], river={x,y,w,h}（竖向或横向一条）, towns=[{x,y,name}], houses=[{x,y,w,h,door}], walls=[{x,y,w,h}]（所有房子墙段）, rocks=[{x,y}], trees=[{x,y,e}]。

## p3 实体与辅助
const PE={ham:'🐹',cat:'🐱',dog:'🐶'}[SP]||'🐹';
角色对象字段：{x,y,hp:100,arm:0,armHp:0,helm:0,guns:[0,-1](枪编号,-1空),cur:0,cool:0,alive:1,kills:0,name,e,bot,phase:'plane'|'fall'|'ground',fallT,band:0,med:0,drink:0,useT:0,useK:null,boostT:0,car:null,dir:1, bot 专用 tx,ty,think,jumpAt}
const me=…; const all=[me,...49 个 bot];
const items=[{x,y,k:'gun'|'arm'|'helm'|'band'|'med'|'drink',v:等级或枪编号,n:数量}]（随机撒，房子内更多）;
const cars=[{x,y,a:角度,hp:300,e,driver:null}] 12 辆;
const drops=[]（空投 {x,y,t:下落剩余秒,items:[…]}）; const bul=[];
const Z={x:M/2,y:M/2,r:2800,nx,ny,nr,round:0,state:'wait'|'shrink',timer,sx,sy,sr}（sx/sy/sr 是收缩起点）;
const plane={x0,y0,x1,y1,t:0,dur:8};
let on=true,last=0,joy=null,fire=0,end=0,bigMap=0,camZ=1;
辅助：dist(a,b)、rectHit(x,y,r,o) 圆与矩形相交、hitWall(x,y,r) 返回是否撞墙或石头(石头半径18)、los(a,b) 线段采样每 20px 检查 hitWall(…,2)、inHouse(x,y) 返回所在 house 或 null、say(t) 往 feedEl 加一行（最多4行，3.5秒后消失）、gun(a) 返回 GUNS[a.guns[a.cur]] 或 null。

## p4 移动/毒圈/拾取
function zoneStep(dt), function moveActor(a,mx,my,sp,dt)（带墙碰撞、河减速、边界）, function pickUp(a), function useItem(a,k), function medStep(a,dt), function carStep(dt)。

## p5 战斗
function nearestEnemy(a,range) 只算可见(los)且活着且不在下落, function shoot(a,tx,ty), function bulletStep(dt), function hurt(t,d,by), function dropLoot(t), function airdropStep(dt)（每轮 shrink 开始时生成一个）。

## p6 AI 与 step
function botStep(b,dt), function step(dt)（总调度：plane/fall 阶段、zoneStep、me 移动与开火、medStep、carStep、bots、bulletStep、airdropStep、胜负：活人数 aliveN()；结束调用 finish(rank)）, function aliveN()。

## p7 画世界
function drawWorld()（镜头跟随 me，camZ 开车 0.8；草地、路、河、树石、房子墙与屋顶、物资、车、空投、角色、子弹、毒圈与下一圈、飞机航线）。

## p8 UI/事件/结束
function drawUI()（小地图、大地图、摇杆、圈外紫边、下落提示、HUD 文字、按钮显隐/数量/灰色、gunBar）, 事件绑定（左半屏摇杆在 cv 上 pointerdown 且 x<CW/2；fireBtn 按住；其他按钮 click）, function cleanup(), function finish(rank), function loop(t), 启动 resize(); requestAnimationFrame(loop); 最后 `}` 闭合。
