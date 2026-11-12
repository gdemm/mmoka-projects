#!/bin/sh
cd /workspace/work/hamster
P=/workspace/work/pi.sh
C="读 cg_spec.md（玩法规格）和 cg_contract.md（命名约定，必须严格遵守）。旧版参考 cg_old.js。可直接用全局 rnd clamp EMO SP S ui save add hearts confetti SFX toast openM closeM sheet。只写本段文件，代码完整不省略，不写注释以外的说明。写完用 write 工具保存后回复 DONE。"
run(){ n=$1; shift; timeout 900 $P --session-id cgbig2 --thinking low -p "$C 现在写第${n}段 cg_p${n}.js：$*" </dev/null > s$n.log 2>&1; echo "p$n exit $? size $(wc -c < cg_p$n.js 2>/dev/null)" >> stages.log; }
run 1 "按 contract 的 p1 部分：以 function chickenGame(){ 开头，创建 root/cv/ctx/resize 与全部按钮元素（中文、白字、半透明深色背景、圆角、字号>=13px、用 safe-area），按钮初始：carBtn 隐藏，jumpBtn 显示。"
run 2 "按 contract 的 p2 部分：常量 M GUNS ARM HELM ZR，地图生成 roads river towns houses walls rocks trees（6 镇每镇4-6栋，墙厚8，每栋一面留宽40门口；石头约80，树约170，避开房子）。"
run 3 "按 contract 的 p3 部分：PE、me、all（49 个 bot，emoji 用 ['🐰','🐻','🐼','🦊','🐨','🐯','🦁','🐮','🐷','🐸','🐵','🐧','🦝','🐺','🦔'] 循环，name 为 emoji+编号）、items（约 400 个，房子内 60%）、cars、drops、bul、Z（初始 round0 等待，nx ny nr 为第1轮目标）、plane（随机穿越地图的航线，bot.jumpAt 随机 0.5~7.5 秒）、状态变量与全部辅助函数。"
run 4 "按 contract 的 p4 部分：zoneStep moveActor pickUp useItem medStep carStep。carStep：me.car 存在时摇杆转向加速 520，撞墙停，车 hp<=0 爆炸 say 并对车上人 hurt 60。"
run 5 "按 contract 的 p5 部分：nearestEnemy shoot bulletStep hurt dropLoot airdropStep。hurt 先护甲减伤再头盔，击杀 say 播报并 dropLoot；打中车上的人一半伤害给车。"
run 6 "按 contract 的 p6 部分：aliveN botStep step。plane 阶段：plane.t 推进，到 dur 或玩家点跳伞（jumpBtn 事件在 p8 设置 me.phase='fall'）。fall 4 秒后 ground。bot 难度：对玩家散布更大。玩家死或只剩1人 900ms 后 finish(rank)，用 end 防重复。"
run 7 "按 contract 的 p7 部分：drawWorld。只画屏幕附近物体，emoji 用 EMO 字体，墙深棕，屋顶在 me 不在该屋内时画半透明深棕盖住。"
run 8 "按 contract 的 p8 部分：drawUI、全部事件、cleanup、finish（奖励按 spec，结算弹窗照旧版改为 /50）、loop、启动，最后 } 闭合。完成后执行 cat cg_p1.js cg_p2.js cg_p3.js cg_p4.js cg_p5.js cg_p6.js cg_p7.js cg_p8.js > cg_big.js && node --check cg_big.js，报错就改对应段文件并重新拼接直到通过。"
