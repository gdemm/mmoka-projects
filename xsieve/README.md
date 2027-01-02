# X滤（userscript）

- 源码：src/meta.txt（元数据）、src/data.js（extract_data.py 从上游仓库抽的词库/变体表/评语）、src/lib.js（纯函数）、src/app.js（页面层，末尾含合并的 X广告过滤模块）。
- 构建：`python3 build.py` → xsieve-lite.user.js + worker.js + test/lib.bundle.cjs。不要直接改 xsieve-lite.user.js。
- 1.6.0（2027-01-02）：X广告过滤 1.1.0 并入（广告多信号兜底 + 营销号引流帖组合判定 + 矩阵复制文案判定），开关在设置面板「隐藏官方广告 / 隐藏营销号引流帖」，加载时左下角标记「X滤 v1.6.0」显示 3 秒。独立版 xads 仍在线，装了 1.6.0 可卸掉独立版。
- 测试：`node ~/workspace/projects/xsieve/test-merged-1.6.mjs`（Playwright 真浏览器：广告/营销隐藏、反诈不误伤、开关放出、标记消失）。
- 部署：push main 改 xsieve/worker.js，Actions deploy-xsieve 自动上线；然后确认 https://xs.mokaa.ccwu.cc/xsieve-lite.meta.js 的 @version 与线上 user.js SHA。
