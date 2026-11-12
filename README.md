# ARAM Classic Eight

一个八角色网页联机项目：**Node.js 权威后端 + Three.js 前端 + Nginx 入口**。

> 代码采用 MIT；游戏素材不在 MIT 范围内。维护者已确认本次完整包的公开分发授权，下载不代表获得素材的额外商用或再授权权利，详见 ASSET_LICENSE.md。
>
> 素材包请在获得官方授权的情况下仅供学习下载，禁止用于商业用途，由此产生的一切后果自负。

## 包含什么

- 八个可选角色：艾希、拉克丝、阿狸、伊泽瑞尔、盖伦、金克丝、亚索、瑟提。
- 完整嚎哭深渊地图，以及运行所需的模型、动画、贴图、字体、UI、音效和语音。
- 可创建/加入房间、联机战斗、人机、商店、海克斯选择、队伍/全体聊天与计分板。
- 前后端都限制为这八个角色，不能通过伪造选人请求选择被移除的角色。
- 同源部署，不依赖维护者的生产域名、API、CDN或私人文件路径。

## 交流群与作者

- 交流群：535515721
- 作者地址：[lol.hanyue.io](https://lol.hanyue.io)

## Docker 一键部署

需要 Docker Engine 与 Compose v2。首次构建需要访问官方基础镜像和 npm；**游戏素材已经在包内，不需要另找或下载素材包**。

```sh
docker compose up -d --build
```

仓库： https://github.com/475519905/aram-classic-eight

浏览器打开 `http://服务器地址:8080`。本机测试打开 `http://localhost:8080`。

修改端口：

```sh
cp .env.example .env
# 将 HTTP_PORT=8080 改为所需端口
docker compose up -d --build
```

后端仅在 Compose 内网暴露，公网入口由 Nginx 提供。部署公网 HTTPS 时，在入口前配置自己的域名/TLS；不要复制别人的证书或密钥。

## 使用完整预构建镜像（Linux amd64）

Release 中的镜像包包含游戏、所有素材和运行依赖。安装 Docker 后，不需要 npm 安装或重新构建：

```sh
docker load -i aram-classic-eight-images-linux-amd64.tar.gz
docker compose -f compose.prebuilt.yaml up -d
```

ARM64 机器建议使用前面的源码构建方式，原生选择对应架构基础镜像。

## 本机 Node.js 运行

需要 Node.js 24 或更新的受支持版本：

```sh
npm ci
npm run build
npm start
```

默认只监听 `127.0.0.1:3000`。要让局域网访问：

```sh
HOST=0.0.0.0 PORT=3000 npm start
```

游戏操作：右键移动，QWER 技能，D/F 召唤师技能，P 商店，Tab 计分板，Enter 聊天。升级技能使用界面按钮，不要按浏览器关闭标签页快捷键 Ctrl+W。

## 验证

```sh
npm test
npm run verify:assets
```

`ASSETS.sha256.json` 校验包内静态文件。改过前端并重新构建后，需要由维护者重新生成该清单。
已完成八角色浏览器入场、资源请求闭合、双人入场/购买/聊天，以及 Docker + Nginx 实际部署验收。

`tests/` 覆盖八角色白名单、伪造选人拒绝、八角色权威游戏推进、HTTP 和跨源边界。

## 目录

- `frontend/`：前端源码。
- `backend/server/`：Node.js 房间、网络、快照与人机逻辑。
- `backend/dist/`：服务端战斗规则；与前端共用的模块通过重新导出复用同一份源码。
- `shared/roster.js`：前后端共享八角色名单。
- `public/`：已构建前端和完整运行素材。
- `deploy/nginx.conf`、`Dockerfile`、`compose.yaml`：可移植部署配置。

## 数据与安全

会话、房间和聊天默认只存在内存，重启不会恢复正在进行的对局。默认不保存玩家访问统计。不包含生产密钥、证书、玩家数据库或实际服务配置。

本项目的行为、反作弊边界或游戏平衡不应视为现代生产安全保证。依赖 `ws` 的版本为 8.22.2。

## 许可

代码：见 `LICENSE`（MIT，范围说明以文件为准）。第三方依赖见 `THIRD_PARTY_NOTICES.md`。素材不在 MIT 范围内，见 `ASSET_LICENSE.md`。
