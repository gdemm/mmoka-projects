#!/bin/sh
# 重新打包并部署动态博客 Worker bfmoka-blog（文章存在 KV，不受影响）
set -e; cd "$(dirname "$0")"
npx esbuild src/index.js --bundle --format=esm --minify --loader:.css=text --outfile=dist/worker.js
NS=$(cat kv_id)
curl -s -X PUT https://api.cloudflare.com/client/v4/accounts/24ff8b96267678ac0930727f5f9bc558/workers/scripts/bfmoka-blog -F "metadata={\"main_module\":\"worker.js\",\"compatibility_date\":\"2026-10-01\",\"bindings\":[{\"type\":\"kv_namespace\",\"name\":\"KV\",\"namespace_id\":\"$NS\"}]};type=application/json" -F 'worker.js=@dist/worker.js;type=application/javascript+module' | python3 -c 'import sys,json;print("deployed:",json.load(sys.stdin)["success"])'
