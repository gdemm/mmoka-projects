# 任务：评论区「折叠疑似 AI 评论」（X滤 userscript）

只改 src/lib.js 和 src/app.js（以及 src/meta.txt 的版本号）。不要改 xsieve-lite.user.js / worker.js（它们由 `python3 build.py` 生成）。

## 1. src/lib.js —— 新增纯函数 `aiReplyScore(text)`
放在「AI 味」区块里 `judgeAi` 之后。复用已有的 AI_SKELETON_HEAD / AI_SKELETON_BODY / AI_CASUAL / LEADING_MENTIONS / TCO / isPureEmojiText。
输入一条回复文本，返回 `{ score: 0..1, reasons: string[] }`（reasons 为中文短语，如「先肯定再升华」「不是…而是…句式」「结尾反问」「工整长句」「排比/分点」「破折号/冒号总结」）。
规则（只做可解释的本地特征，宁可漏判不要误判）：
- 先去掉开头 @提及 和 t.co 链接，trim。去掉后字符数 < 20 → score 0（短回复不判）。
- 含 AI_CASUAL 或纯表情 → score 直接乘 0.3。
- +0.30 AI_SKELETON_HEAD 命中；+0.30 AI_SKELETON_BODY 命中（两者都命中再 +0.1）。
- +0.15 以 ？/? 结尾且全文 ≥ 30 字（AI 爱以反问收尾）。
- +0.10 结尾是完整标点（。！.!）且长度 ≥ 40。
- +0.15 出现「首先/其次/最后」「第一/第二」「1. 2.」或 ≥3 个顿号/逗号并列的排比结构（≥2 个分点标记即可）。
- +0.10 含「——」或中文冒号后总结（如「一句话：」「总之」「总的来说」「综上」）。
- +0.10 套话词：「值得一提」「不得不说」「非常有价值」「受益匪浅」「深有同感」「很有启发」「点赞」「学到了」「干货」「great insight」「thanks for sharing」「this is a great」「couldn't agree more」。
- 最终 clamp 到 0..1。

## 2. src/app.js
- cfg 默认值加 `foldAi: true, aiThreshold: 0.6`。
- render() 里，在 spam 处理之后：如果 `cfg.foldAi && t.inReplyTo && u && 不是自己(myName()) && 不是 following(cfg.skipFollowing && u.following) && 不在 LS 'white' 白名单 && 没被 spam 黄框处理` 时，计算 `aiReplyScore(t.text)`；
  另外若 `ai[u.sn.toLowerCase()]?.verdict === 'ai'`（之前对该账号做过 AI 味检测判为 AI）则直接视为命中。
  命中（score ≥ cfg.aiThreshold 或账号判 AI）且 `a.dataset.xsopen !== id`：
  - `a.classList.add('xs-fold')`（复用现有折叠样式），
  - 在 tweetText 前插入 `el('div','xs-r xs-x xs-ai', '🤖 疑似 AI 评论 ' + Math.round(score*100) + '% · ' + reasons.slice(0,2).join('、'))`（账号判 AI 时文案写「🤖 该账号 AI 味检测：AI」），
  - 附三个按钮，样式同 spam 那一段：「展开」（设 a.dataset.xsopen=id 后 a.dataset.xs='' 并 schedule()）、「误报」（把 u.uid 加进 LS 'white'，bumpRev()）、「拉黑」（复用 block(u.uid)）。
  - 计数：模块级 `let aiFolded = 0`，每条首次折叠 +1（用 Set 记 id 去重）。
- 设置面板（约 1059 行 foldSpam 那行之后）加一行：
  `<label><input type="checkbox" id="xs-fa" ${cfg.foldAi ? 'checked' : ''}> 折叠评论区里疑似 AI 生成的回复（本地规则判断，可点展开 / 标误报）</label> <span class="xs-sm">本次已折叠 ${aiFolded} 条</span><br>`
  并绑定 onchange：`cfg.foldAi = e.target.checked; saveCfg();`
  再加一个阈值下拉 `#xs-at`：选项 0.5 宽松 / 0.6 默认 / 0.75 严格，onchange 写 cfg.aiThreshold 并 saveCfg()。
- CSS（约 381 行那段样式字符串）加 `.xs-r.xs-ai{border-color:#8b5cf6;color:#8b5cf6}`（如果 .xs-r 有背景色就配一个淡紫背景）。

## 3. src/meta.txt
@version 改为 0.4.0；@description 末尾加「、折叠疑似 AI 评论」。

## 4. 验证
- `python3 build.py` 必须成功。
- `node -e "const L=require('./test/lib.bundle.cjs'); for (const s of ['确实如此，这个观点非常有价值。关键在于我们要持续学习，不是追求速度而是追求深度。你怎么看？','哈哈笑死我了','今天天气不错','Great point! The key is consistency. It\'s not about speed, it\'s about depth. What do you think?','我昨天在楼下买了个煎饼，老板多给了个蛋，开心']) console.log(L.aiReplyScore(s).score.toFixed(2), s)"`
  前两条 AI 样例分数应 ≥ 0.6，「哈哈笑死」「天气」「煎饼」应 < 0.3。
- `node --check xsieve-lite.user.js`。
做完把改了什么写进 CHANGES-ai-fold.md。不要部署、不要 git push。
