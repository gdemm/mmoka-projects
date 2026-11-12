# X滤（userscript）

- 源码：src/meta.txt（元数据）、src/data.js（extract_data.py 从上游仓库抽的词库/变体表/评语）、src/lib.js（纯函数）、src/app.js（页面层）。
- 构建：`python3 build.py` → xsieve-lite.user.js + worker.js + test/lib.bundle.cjs。不要直接改 xsieve-lite.user.js。
- 测试：`cd /workspace/work/feedsieve && node /workspace/work/xsieve/test/test.cjs`（与上游源码逐项对比，需要 test/upstream.bundle.cjs，用 esbuild 从上游重新打包，见 test/upstream-entry.ts）；
  `NODE_PATH=/tmp/eb/node_modules node test/dom.cjs`（jsdom 冒烟）。
- 部署：curl PUT workers/scripts/xsieve（见记忆 xsieve-userscript），然后确认 https://xs.mmoka.cc.cd/xsieve-lite.meta.js 的 @version。
