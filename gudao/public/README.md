<p align="center">
  <img src="docs/banner.png" alt="孤岛吃鸡" width="100%">
</p>

> 一个跑在浏览器里的大逃杀游戏：跳伞、搜屋、开镜、缩圈，1 v 23 AI 决出吃鸡。原生 ES Modules + Three.js，零构建、零 CDN，`pnpm start` 即玩。

与 [天际5](https://github.com/zexadev/tianjie5) 同源的第二个实验：同一套「浏览器 + Three.js + 无打包器」的做法，从开放世界 RPG 换成完整的 BR 循环。单机对抗 23 个 AI 机器人，从安-2 运输机跳出到最后一圈，全流程在本地跑完。

![跳伞](docs/screenshots/freefall.png)

## 特性

- **完整 BR 循环**：安-2 运输机航线跳伞（自由落体 / 开伞两段）→ 落地搜物资 → 交战 → 6 阶段缩圈 → 决赛圈吃鸡，结算后可一键再来一局（不刷新页面）
- **程序化海岛**：固定种子（4242）生成的海岛地形，5 个 POI——海滨小镇、军事基地、农场、渔村、雷达站——建筑可进入，门窗承重全按 AABB 碰撞解算
- **五枪一镜**：手枪 / 冲锋枪 / 步枪 / 霰弹枪 / 狙击枪，射线弹道、后座与散布各有脾气；狙击枪自带光学瞄具——米尔分划、倍率显示、Shift 屏息稳镜
- **23 个 AI 机器人**：各有中文代号，近距离真刀真枪索敌开火；250 米外的机器人互殴走统计学模拟，持续喂出击杀播报，营造满图活人的错觉
- **装备系统**：双武器槽、三级防弹衣、绷带与急救包、弹药上限，地面物资按 POI 品质加权刷新
- **毒圈**：6 阶段收缩，圈外持续掉血伴心跳音效，全屏地图（M）与小地图实时画圈
- **程序化音效**：枪声、风声、心跳全部 WebAudio 实时合成，无音频资源文件

## 截图

| | |
|---|---|
| ![开伞](docs/screenshots/parachute.png) 开伞 | ![海滨小镇](docs/screenshots/town.png) 海滨小镇 |
| ![军事基地](docs/screenshots/military_base.png) 军事基地 | ![狙击开镜](docs/screenshots/sniper_scope.png) 狙击开镜 |
| ![全屏地图](docs/screenshots/island_map.png) 岛屿地图 | |

## 快速开始

需要 Node.js ≥ 18 与 [pnpm](https://pnpm.io/)。

```bash
pnpm install
pnpm start
```

打开 http://localhost:5521 ，大吉大利。

没有构建步骤：Three.js 直接 vendor 在 `lib/` 下，经 import map 以原生 ES Modules 加载，改完源码刷新即生效。

## 操作

| 按键 | 作用 | 按键 | 作用 |
|---|---|---|---|
| W A S D | 移动 | 左键 | 开火 |
| Shift | 疾跑 · 屏息（开镜时） | 右键 | 开镜 |
| 空格 | 跳跃 · 跳伞 | R | 装填 |
| E | 拾取 | 1 2 | 切换武器 |
| F | 提前开伞 | 3 4 | 绷带 / 急救包 |
| M | 地图 | Esc | 暂停 |

## 项目结构

```
index.html          入口（import map 在此）
server.mjs          静态文件服务器（端口 5521）
lib/                vendored Three.js 0.160 及 addons
assets/models/      CC0 士兵/枪械/运输机/场景 GLB 模型
src/
  main.js           Game 实例：子系统装配与主循环
  core/             资产库（GLB 加载、动画状态机、枪械 PBR）、确定性噪声
  world/            海岛地形、POI 建筑与碰撞、天空、海面、植被、毒圈、跳伞阶段
  player/           玩家控制、相机、跳伞/开伞/游泳、开镜
  combat/           枪械弹道与伤害、粒子特效
  entities/         23 个 AI 机器人（索敌/走位/远程统计学交战）
  systems/          物资刷新与拾取、对局流程
  ui/               HUD（小地图/击杀播报/瞄准镜光学）、菜单
  audio/            WebAudio 程序化音效
```

调试入口：游戏实例挂在 `window.game`，控制台里可以直接传送（`game.player.group.position`）、改毒圈（`game.zone`）或查看任意子系统。

## 资产致谢

所有 3D 模型均为 CC0 / Public Domain：

- [Quaternius](https://quaternius.com/)（经 [Poly Pizza](https://poly.pizza/)） — 士兵、Ultimate Guns 枪械包、瞭望塔、沙袋、松树与岩石
- [Mehozavr @ OpenGameArt](https://opengameart.org/content/an-2-airplane-lowpoly) — 安-2 运输机

清单及逐文件来源见 `assets/manifest.json`。

## License

代码以 [MIT](LICENSE) 发布；`assets/models/` 下的模型遵循其原始 CC0 授权。
