# 单机离线 + 手机操作版（私有，不公开部署）
- 构建：`npm ci && npm run build && node scripts/build-offline.mjs`，产物在 `dist-offline/`（纯静态，无需服务器）。
- 线上（不公开、不加密码、noindex）：https://hx7k2.mmoka.cc.cd ，推 aram-offline 分支即自动部署。
- 本地玩：`node qa/static.mjs dist-offline 18200` 或任意静态服务器，打开 http://127.0.0.1:18200/ → 创建房间 → 快速添加 → 开始对局。
- 原理：`frontend/offline/transport.js` 用假 WebSocket 把前端连到 Web Worker（`frontend/offline/worker.js`），Worker 里跑原后端 `AramArena`。
- 手机：`frontend/mobile-touch.js`（左摇杆、攻击、QWER 点按/拖动瞄准、D/F、升级 +、商店、停、画质 高/中/低 + 低帧自动降档、小地图移到左上）。
- 素材归 Riot/第三方所有（见 ASSET_LICENSE.md），仅限私人使用。
