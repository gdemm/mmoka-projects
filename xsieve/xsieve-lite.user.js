// ==UserScript==
// @name         X滤
// @namespace    https://github.com/realchendahuang/feedsieve
// @version      1.6.0
// @description  X/Twitter 增强：可疑评论黄框+一键原生拉黑、帖子流速/破圈/爆款倍数、热帖、博主主页分析、发帖节奏与草稿队列、文章 Markdown 粘贴、本地 AI 味检测、隐藏广告、隐藏营销号引流帖、折叠引流评论、折叠疑似 AI 评论。只读页面已加载的数据，不上传。
// @match        https://x.com/*
// @match        https://twitter.com/*
// @match        https://mobile.twitter.com/*
// @run-at       document-start
// @grant        unsafeWindow
// @grant        GM_xmlhttpRequest
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_registerMenuCommand
// @connect      api.feedsieve.win
// @inject-into  page
// @sandbox      JavaScript
// @license      MIT
// @downloadURL  https://xs.mokaa.ccwu.cc/xsieve-lite.user.js
// @updateURL    https://xs.mokaa.ccwu.cc/xsieve-lite.meta.js
// ==/UserScript==
/*
 * X滤 — MIT License。
 * 检测、指标、Markdown 转换、发帖节奏与 AI 味档位等算法移植自
 * github.com/realchendahuang/feedsieve（MIT License, Copyright (c) 2026 FeedSieve contributors），
 * 内置的关键词词库、变体映射表和评语也来自该仓库的开源数据。本脚本与原项目及其作者无关联。
 * 源码与构建：src/{meta.txt,data.js,lib.js,app.js}，python3 build.py 生成本文件。
 */
(() => {
  'use strict';
// 由 extract_data.py 生成：上游开源词库 / 变体映射 / AI 味评语（MIT）
const XS_DATA = {"packVersion":"2026.11.08.1","packs":[{"id":"adult_gray_traffic","name":"黄推 / 成人引流","rules":["99bb","AV女优","AV男优","SM全明星","SM舞会","SM虐恋","SM调教","a4y","gay片","g片","h动漫","h动画","incest","secom","sexinsex","sm女王","tokyohot","xiao77","xing伴侣","yin荡","一ye情","一夜情","一夜欢","一本道","三级片","三陪","上门约炮","专业牵线","丝诱","两性知识","中年美妇","主页自取福利","主页领取福利","买春","乱伦","乱伦小","乱伦类","乱奸","乳交","乳房","乳沟","乳爆","乳神","亚情","人体摄影","人兽","人妻熟女","仓井空","伦图","伦理大","伦理毛","伦理片","伦理电影","体奸","偷欢","免费A片","全国1-5线覆盖","全国空降","兽交","兽奸","兽性","兽欲","凌辱","几吧","前凸后翘","包二奶","厕奴","原味内衣","双乳","双峰","双臀","发浪","口射","口活","口淫","叫床","吃精",["同城 + 上门",["同城","上门"],12],["同城 + 私约",["同城","私约"],12],["同城 + 空降",["同城","空降"],10],["同城 + 约炮",["同城","约炮"],12],"同城上门约炮","同城可约","同城私约","同城空降","同城约炮","后庭","后穴","吞精","品香堂","喷精","四房色播","国产av","夏川纯","多人轮","多人运动","夜勤病栋","大乳","大力抽送","奈美","套弄","奸情","好嫩",["妹 + 上门",["妹","上门"],8],"妹上门","妹按摩","婬","嫩B","嫩女","嫩逼","学生妹",["学生妹 + 上门",["学生妹","上门"],10],"学生妹上门","寂寞女","寂寞少妇","寂寞男","密穴","封面女郎","射爽","射颜","小xue","小逼","少修正","少妇上门","少妇自慰","少年阿宾","少男少女","就去日","巨奶","巨屌","干死你","干穴","幼b","幼交","幼女","幼师","幼男","幼逼","幼齿","应召","开苞","张筱雨","强jian","强奸处女","强暴","性交图片","性交易","性交视频","性伙伴","性器官","性奴","性奴集中营","性息","性感妖娆","性感少","性感沙滩","性感诱惑","性技巧","性服务","性爱动态图","性爱动漫","性爱图","性爱图片","性爱姿势","性爱小电影","性爱插图","性爱电影","性爱视","性爱贴图","性福情","性虎","性虐","性虐待","性饥渴","性高潮","情欲","情色图片","情色小说","情色成人","情色电影","情色视频","情趣内衣","情趣用品","惹火身材","成人dv","成人卡通","成人图","成人小","成人小说","成人文","成人文学","成人杂志","成人游戏","成人漫画","成人片","成人用品","成人电","成人电影","成人网站","成人聊","成人色情","成人视","成人论坛","成年片","我就色","扌由插","抓胸","抽一插","拉拉香港","招妓","招鸡","拳交","按摩棒","捏弄","换妻","换妻俱乐部","换媳","揉乳","插b","插我","插暴","插比","插逼","插阴","援交","援助交际","摸奶","摸奶门","摸胸","操烂","操黑","放尿","文学情色","无修正","无偿约","无码","无码AV","日本AV女优","日本SM调教","日本拉拉","日本淫电影","日本淫荡美少女","日烂","日逼","春宫","暴乳","暴奸","暴干","暴淫","未满","杨思敏","松岛枫","校鸡","梦幻西游性爱版","欧美BT","欲仙欲死","欲女","欲火","死逼","母奸","汤加丽","流淫","浑圆","浪叫","浪女","浪妇","浪逼","淫书","淫乱熟女","淫乳","淫亵","淫兽","淫兽学","淫兽学园","淫叫","淫声","淫声浪语","淫女","淫妇","淫妻","淫姐","淫威","淫娃","淫媚","淫情","淫情女","淫教师","淫术炼金士","淫样","淫母","淫水","淫河","淫流","淫浪","淫液","淫照","淫电影","淫穴","淫糜","淫肉","淫色","淫荡照片","淫荡笑话","淫荡美女","淫荡视频","淫蕩","淫虐","淫虫","淫虫电影","淫贱","淫赶","淫靡","淫騷妹","淫魔","淫魔舞","漏乳","潮喷","激情打炮","点击头像看福利","熟女","熟妇","熟母","爆草","爱女人","爱情岛论坛","爱液","爱爱视频","爽死我了","爽片","狂插","狂操","狼友","玉乳","玉女心经","玉穴","玉蒲团","现代情色","电影色情","男公关","男女公关","男奴","白嫩","盗撮","相奸","真人上门","砲友","破处","禁室培欲",["福利 + 主页",["福利","主页"],12],["福利 + 简介",["福利","简介"],12],"福利合集在主页","福利在主页","福利在简介","福利视频在主页","福利视频在简介","福利链接在主页","福利链接在简介","私信发福利视频","私信看福利视频","秘唇","穴口","穴图",["空姐 + 上门",["空姐","上门"],10],"粉嫩","粉穴","素质男","线下私约","美乳",["美女 + 上门",["美女","上门"],10],"美女上门","美女写真","美女图片","美女斗地主","美女裸体","美女裸聊","美少妇","美幼","美穴","美腿","美艳少妇","美逼","羞羞","聊性","肉具","肉唇","肉弹","肉棍","肉欲","肉洞","肉穴","肉缝","肉茎","肉逼","肏你","肏死","肛洞","肛门喷水","肥逼","背德","胸推","脚交","脱内裤","腋毛女","舔阴","舞女","色b","色妹妹","色小说","色情图片","色情小说","色情影片","色情服务","色情电影","色情表演","色狼","色猫","色电影","色界","色盟","色视频","色诱","色逼","艳情小说","艳照","艳舞女郎","花花公子","荡女","菊穴","菊花洞","菊门","蜜液","蜜穴","被插","被操","裙中性运动","裸体写真","裸体照片","裸聊","裸聊网","裸聊视频","裸舞视","裸陪","裹本","要射了","视频合集在主页","视频美女","视频聊天","诱奸","豪乳","轮操","轮暴","进主页看福利","迷奸","逼奸","酒瓶插入","酥痒","释欲","金鳞岂是池中物","金麟岂是池中物","铃木麻","阴b","阴唇","阴囊","阴户","阴核","阴毛","阴精","阴茎助勃","阴茎勃起","阴茎增大","阴道","阴道口","阴阜",["附近 + 上门",["附近","上门"],12],["附近 + 可约",["附近","可约"],12],"附近可约","陰唇","陰戶","陰核","陰道","集体淫","露b","颜射","风月大陆","食精","骚嘴","骚女","骚妇","骚比","骚水","骚浪","骚穴","骚货","骚逼","高清性愛","鬼畜抄","魅惑","鸡奸","黄色网站","黑逼","没人比她骚","没人比我骚","主页能打","上门约pao","上门约pào","上门约pa0","上门yue炮","上门yuē炮","同城上门约pao","同城上门约pào","同城上门约pa0","同城上门yue炮","同城上门yuē炮","同城可yue","同城可yuē","同城私yue","同城私yuē","同城约pao","同城约pào","同城约pa0","同城yue炮","同城yuē炮","cao烂","cǎo烂","ca0烂","cao黑","cǎo黑","ca0黑","无偿yue","无偿yuē","激情打pao","激情打pào","激情打pa0","狂cao","狂cǎo","狂ca0","线下私yue","线下私yuē","被cao","被cǎo","被ca0","轮cao","轮cǎo","轮ca0","附近可yue","附近可yuē","sao嘴","sǎo嘴","sa0嘴","sao女","sǎo女","sa0女","sao妇","sǎo妇","sa0妇","sao比","sǎo比","sa0比","sao水","sǎo水","sa0水","sao浪","sǎo浪","sa0浪","sao穴","sǎo穴","sa0穴","sao货","sǎo货","sa0货","sao逼","sǎo逼","sa0逼","没人比她sao","没人比她sǎo","没人比她sa0","没人比我sao","没人比我sǎo","没人比我sa0"]},{"id":"crypto_giveaway_scams","name":"Crypto scam giveaway","rules":["usdt giveaway","usdc giveaway","btc giveaway","eth giveaway","sol giveaway","trx giveaway","tron giveaway","crypto giveaway","bitcoin giveaway","giweaway","giv3away","claim on tron","claim on tron network","instant claim on tron","claim your share now","times ticking","act fast","500 usdt","follow to claim","airdrop claim now","free crypto now","no kyc","win usdt","dm to claim","repost to claim"]}],"variants":{"pairs":"1l𜳲2𝟐2𝟚2𝟤2𝟮2𝟸2🯲2Ꝛ2Ƨ2Ϩ2Ꙅ2ᒿ2ꛯ2𝈆3३3૩3𜳳3𝟑3𝟛3𝟥3𝟯3𝟹3🯳3Ɜ3Ȝ3Ʒ3Ꝫ3Ⲝ3Ⳅ3Ⳍ3З3Ӡ3𖼻3𑣊3𜳴4𝟒4𝟜4𝟦4𝟰4𝟺4🯴4Ꮞ4𑢯4𜳵5𝟓5𝟝5𝟧5𝟱5𝟻5🯵5Ƽ5𑢻5𜳶6𝟔6𝟞6𝟨6𝟲6𝟼6🯶6ⳓ6Ⳓ6Ϭ6Ⳝ6б6Ꮾ6𑣕6𝈒7𜳷7𝟕7𝟟7𝟩7𝟳7𝟽7🯷7𐓒7𑣆7ଃ8৪8੪8𞣋8𜳸8𝟖8𝟠8𝟪8𝟴8𝟾8🯸8ȣ8Ȣ8𐌚8੧9୨9৭9൭9𜳹9𝟗9𝟡9𝟫9𝟵9𝟿9🯹9Ꝯ9ⳋ9Ⳋ9𑣌9𑢬9𑣖9⍺aａa𝐚a𝑎a𝒂a𝒶a𝓪a𝔞a𝕒a𝖆a𝖺a𝗮a𝘢a𝙖a𝚊aɑaαa𝛂a𝛼a𝜶a𝝰a𝞪aаa𝐛b𝑏b𝒃b𝒷b𝓫b𝔟b𝕓b𝖇b𝖻b𝗯b𝘣b𝙗b𝚋bƄbЬbᏏbᑲbᖯb𖺶bｃcⅽc𝐜c𝑐c𝒄c𝒸c𝓬c𝔠c𝕔c𝖈c𝖼c𝗰c𝘤c𝙘c𝚌cᴄcϲcⲥcсcငcၚcꮯc𐐽cⅾdⅆd𝐝d𝑑d𝒅d𝒹d𝓭d𝔡d𝕕d𝖉d𝖽d𝗱d𝘥d𝙙d𝚍dԁdᏧdᑯdꓒd℮eｅeℯeⅇe𝐞e𝑒e𝒆e𝓮e𝔢e𝕖e𝖊e𝖾e𝗲e𝘦e𝙚e𝚎eꬲeеeҽe𝐟f𝑓f𝒇f𝒻f𝓯f𝔣f𝕗f𝖋f𝖿f𝗳f𝘧f𝙛f𝚏fꬵfꞙfƒfſfẝfքfｇgℊg𝐠g𝑔g𝒈g𝓰g𝔤g𝕘g𝖌g𝗀g𝗴g𝘨g𝙜g𝚐gɡgᶃgƍgցgｈhℎh𝐡h𝒉h𝒽h𝓱h𝔥h𝕙h𝖍h𝗁h𝗵h𝘩h𝙝h𝚑hһhհhᏂh˛i⍳iｉiⅰiℹiⅈi𝐢i𝑖i𝒊i𝒾i𝓲i𝔦i𝕚i𝖎i𝗂i𝗶i𝘪i𝙞i𝚒iıi𝚤iɪiɩiιiιiͺi𝛊i𝜄i𝜾i𝝸i𝞲iⲓiіiꙇiւiꭵiᎥi𑣃iｊjⅉj𝐣j𝑗j𝒋j𝒿j𝓳j𝔧j𝕛j𝖏j𝗃j𝗷j𝘫j𝙟j𝚓jϳjјj𝐤k𝑘k𝒌k𝓀k𝓴k𝔨k𝕜k𝖐k𝗄k𝗸k𝘬k𝙠k𝚔k׀l|l∣l⏽l￨l١l۱l𐌠l𞣇l𜳱l𝟏l𝟙l𝟣l𝟭l𝟷l🯱lIlＩlⅠlℐlℑl𜳞l𝐈l𝐼l𝑰l𝓘l𝕀l𝕴l𝖨l𝗜l𝘐l𝙄l𝙸lƖlｌlⅼlℓl𝐥l𝑙l𝒍l𝓁l𝓵l𝔩l𝕝l𝖑l𝗅l𝗹l𝘭l𝙡l𝚕lǀlΙl𝚰l𝛪l𝜤l𝝞l𝞘lⲒlІlӏlӀlוlןlاl𞸀l𞺀lﺎlﺍlߊlⵏlᛁlꓲl𖼨l𐊊l𐌉l𑷚l𑷡l𖺪l𝐧n𝑛n𝒏n𝓃n𝓷n𝔫n𝕟n𝖓n𝗇n𝗻n𝘯n𝙣n𝚗nոnռnంoಂoംoංo०o০o੦o૦o୦o௦o౦o൦o๐o໐o၀o០o𑓐o٥o۵oｏoℴo𝐨o𝑜o𝒐o𝓸o𝔬o𝕠o𝖔o𝗈o𝗼o𝘰o𝙤o𝚘oᴏoᴑoꬽoοo𝛐o𝜊o𝝄o𝝾o𝞸oσo𝛔o𝜎o𝝈o𝞂o𝞼oⲟoϭoоoჿoօoסoهo𞸤o𞹤o𞺄oﻫoﻬoﻪoﻩoھoﮬoﮭoﮫoﮪoہoﮨoﮩoﮧoﮦoەoഠoဝo𐓪o𑣈o𑣗o𐐬o⍴pｐp𝐩p𝑝p𝒑p𝓅p𝓹p𝔭p𝕡p𝖕p𝗉p𝗽p𝘱p𝙥p𝚙pþpƿpρpϱp𝛒p𝛠p𝜌p𝜚p𝝆p𝝔p𝞀p𝞎p𝞺p𝟈pϸpⲣpⳏpрp𝐪q𝑞q𝒒q𝓆q𝓺q𝔮q𝕢q𝖖q𝗊q𝗾q𝘲q𝙦q𝚚qԛqգqզq𝐫r𝑟r𝒓r𝓇r𝓻r𝔯r𝕣r𝖗r𝗋r𝗿r𝘳r𝙧r𝚛rꭇrꭈrᴦrⲅrгrꮁrｓs𝐬s𝑠s𝒔s𝓈s𝓼s𝔰s𝕤s𝖘s𝗌s𝘀s𝘴s𝙨s𝚜sꜱsƽsѕsടsꮪs𑣁s𐑈s𝐭t𝑡t𝒕t𝓉t𝓽t𝔱t𝕥t𝖙t𝗍t𝘁t𝘵t𝙩t𝚝t𝐮u𝑢u𝒖u𝓊u𝓾u𝔲u𝕦u𝖚u𝗎u𝘂u𝘶u𝙪u𝚞uꞟuᴜuꭎuꭒuʋuυu𝛖u𝜐u𝝊u𝞄u𝞾uսu𐓶u𑣘u∨v⋁vｖvⅴv𝐯v𝑣v𝒗v𝓋v𝓿v𝔳v𝕧v𝖛v𝗏v𝘃v𝘷v𝙫v𝚟vᴠvνv𝛎v𝜈v𝝂v𝝼v𝞶vѵvטv𑜆vꮩv𑣀vɯw𝐰w𝑤w𝒘w𝓌w𝔀w𝔴w𝕨w𝖜w𝗐w𝘄w𝘸w𝙬w𝚠wᴡwⲽwѡwшwԝwաw𑜊w𑜎w𑜏wꮃw᙮x×x⤫x⤬x⨯xｘxⅹx𝐱x𝑥x𝒙x𝓍x𝔁x𝔵x𝕩x𝖝x𝗑x𝘅x𝘹x𝙭x𝚡xхxᕁxᕽxɣyᶌyｙy𝐲y𝑦y𝒚y𝓎y𝔂y𝔶y𝕪y𝖞y𝗒y𝘆y𝘺y𝙮y𝚢yʏyỿyꭚyγyℽy𝛄y𝛾y𝜸y𝝲y𝞬yⲩyуyүyყy𑣜y𝐳z𝑧z𝒛z𝓏z𝔃z𝔷z𝕫z𝖟z𝗓z𝘇z𝘻z𝙯z𝚣zᴢzꮓz𑣄z⼀一⼁丨⼂丶⼃丿⼄乙⼅亅⼆二⼇亠⼈人⼉儿⼊入⼋八⼌冂⼍冖⼎冫⼏几⼐凵⼑刀⼒力⼓勹⼔匕⼕匚⼖匸⼗十⼘卜⼙卩⼚厂⼛厶⼜又⼝口⼞囗⼟土⼠士⼡夂⼢夊⼣夕⼤大⼥女⼦子⼧宀⼨寸⼩小⼪尢⼫尸⼬屮⼭山⼮巛⼯工⼰己⼱巾⼲干⼳幺⼴广⼵廴⼶廾⼷弋⼸弓⼹彐⼺彡⼻彳⼼心⼽戈⼾戶⼿手⽀支⽁攴⽂文⽃斗⽄斤⽅方⽆无⽇日⽈曰⽉月⽊木⽋欠⽌止⽍歹⽎殳⽏毋⽐比⽑毛⽒氏⽓气⽔水⽕火⽖爪⽗父⽘爻⽙爿⺦丬⽚片⽛牙⽜牛⽝犬⽞玄⽟玉⽠瓜⽡瓦⽢甘⽣生⽤用⽥田⽦疋⽧疒⽨癶⽩白⽪皮⽫皿⽬目⽭矛⽮矢⽯石⽰示⽱禸⽲禾⽳穴⽴立⽵竹⽶米⽷糸⺰纟⽸缶⽹网⽺羊⽻羽⽼老⽽而⽾耒⽿耳⾀聿⾁肉⾂臣⾃自⾄至⾅臼⾆舌⾇舛⾈舟⾉艮⾊色⾋艸⾌虍⾍虫⾎血⾏行⾐衣⾑襾⾒見⻅见⾓角⾔言⻈讠⾕谷⾖豆⾗豕⾘豸⾙貝⻉贝⾚赤⾛走⾜足⾝身⾞車⻋车⾟辛⾠辰⾡辵⾢邑⾣酉⾤釆⾥里⾦金⻐钅⾧長⻓长⾨門⻔门⾩阜⾪隶⾫隹⾬雨⾭靑⾮非⾯面⾰革⾱韋⻙韦⾲韭⾳音⾴頁⻚页⾵風⻛风⾶飛⻜飞⾷食⻠饣⾸首⾹香⾺馬⻢马⾻骨⾼高⾽髟⾾鬥⾿鬯⿀鬲⿁鬼⿂魚⻥鱼⿃鳥⻦鸟⿄鹵⻧卤⿅鹿⿆麥⻨麦⿇麻⿈黃⻩黄⿉黍⿊黑⿋黹⿌黽⻪黾⿍鼎⿎鼓⿏鼠⿐鼻⿑齊⻬齐⻫斉⿒齒⻮齿⻭歯⿓龍⻰龙⻯竜⿔龜⻳龟⻲亀⿕龠㑯㑔㑳㑇㑶㐹㓨刾㗲𠵾㘚㘎㜄㚯㜏㛣㜢𡞱㠏㟆㠣𫵷㥮㤘㩜㨫㩳㧐㩵擜㺏𤠋䁪𥇢䁻䀥䃮鿎䊷䌶䋙䌺䋚䌻䋹䌿䋻䌾䍦䍠䎱䎬䓣𬜯䙡䙌䜀䜧䝼䞍䡵𫟦䥇䦂䥑鿏䥕𬭯䥱䥾䦛䦶䦟䦷䧢𨸟䮄𫠊䯀䯅䰾鲃䱷䲣䱽䲝䲁鳚䲘鳤䴉鹮丟丢並并乾干亂乱亙亘亞亚佇伫佈布佔占併并來来侖仑侶侣侷局俁俣係系俔伣俠侠俥伡俬私倀伥倆俩倈俫倉仓個个們们倖幸倫伦倲㑈偉伟偑㐽側侧偵侦偽伪傌㐷傑杰傖伧傘伞備备傢家傭佣傯偬傳传傴伛債债傷伤傾倾僂偻僅仅僉佥僑侨僕仆僞伪僤𫢸僥侥僨偾僱雇價价儀仪儁俊儂侬億亿儈侩儉俭儎傤儐傧儔俦儕侪儘尽償偿優优儲储儷俪儸㑩儺傩儻傥儼俨兇凶兌兑兒儿兗兖內内兩两冊册冑胄冪幂凈净凍冻凜凛凱凯別别刪删剄刭則则剋克剎刹剗刬剛刚剝剥剮剐剴剀創创剷铲劃划劄札劇剧劉刘劊刽劌刿劍剑劏㓥劑剂劚㔉勁劲動动務务勛勋勝胜勞劳勢势勣𪟝勩勚勱劢勳勋勵励勸劝勻匀匭匦匯汇匱匮區区協协卹恤卻却卽即厙厍厠厕厤历厭厌厲厉厴厣參参叄叁叢丛吒咤吳吴吶呐呂吕咼呙員员唄呗唸念問问啓启啞哑啟启啢唡喎㖞喚唤喪丧喫吃喬乔單单喲哟嗆呛嗇啬嗊唝嗎吗嗚呜嗩唢嗰𠮶嗶哔嘆叹嘍喽嘓啯嘔呕嘖啧嘗尝嘜唛嘩哗嘮唠嘯啸嘰叽嘵哓嘸呒嘽啴噁恶噓嘘噚㖊噝咝噠哒噥哝噦哕噯嗳噲哙噴喷噸吨噹当嚀咛嚇吓嚌哜嚐尝嚕噜嚙啮嚥咽嚦呖嚧𠰷嚨咙嚮向嚲亸嚳喾嚴严嚶嘤囀啭囁嗫囂嚣囅冁囈呓囉啰囌苏囑嘱囪囱圇囵國国圍围園园圓圆圖图團团垻坝埡垭埨𫭢埰采執执堅坚堊垩堖垴堝埚堯尧報报場场塊块塋茔塏垲塒埘塗涂塚冢塢坞塤埙塵尘塸𫭟塹堑塿𪣻墊垫墜坠墠𫮃墮堕墰坛墳坟墶垯墻墙墾垦壇坛壋垱壎埙壓压壗𡋤壘垒壙圹壚垆壜坛壞坏壟垄壠垅壢坜壩坝壪塆壯壮壺壶壼壸壽寿夠够夢梦夥伙夾夹奐奂奧奥奩奁奪夺奬奖奮奋奼姹妝妆姍姗姦奸娙𫰛娛娱婁娄婦妇婭娅媧娲媯妫媰㛀媼媪媽妈嫋袅嫗妪嫵妩嫺娴嫻娴嫿婳嬀妫嬃媭嬈娆嬋婵嬌娇嬙嫱嬡嫒嬤嬷嬪嫔嬰婴嬸婶孃娘孋㛤孌娈孫孙學学孻𡥧孿孪宮宫寀采寢寝實实寧宁審审寫写寬宽寵宠寶宝將将專专尋寻對对導导尷尴屆届屍尸屓屃屜屉屢屡層层屨屦屬属岡冈峯峰峴岘島岛峽峡崍崃崑昆崗岗崙仑崢峥崬岽嵐岚嵗岁嵽𫶇嵾㟥嶁嵝嶄崭嶇岖嶔嵚嶗崂嶠峤嶢峣嶧峄嶨峃嶮崄嶸嵘嶺岭嶼屿嶽岳巋岿巒峦巔巅巖岩巘𪩘巰巯巹卺帥帅師师帳帐帶带幀帧幃帏幓㡎幗帼幘帻幟帜幣币幫帮幬帱幷并幹干幾几庫库廁厕廂厢廄厩廈厦廎庼廕荫廚厨廝厮廞𫷷廟庙廠厂廡庑廢废廣广廩廪廬庐廳厅弒弑弔吊弳弪張张強强彄𫸩彆别彈弹彌弥彎弯彔录彙汇彠彟彥彦彫雕彲彨彿佛後后徑径從从徠徕復复徵征徹彻恆恒恥耻悅悦悞悮悵怅悶闷悽凄惡恶惱恼惲恽惻恻愛爱愜惬愨悫愴怆愷恺愾忾慄栗態态慍愠慘惨慚惭慟恸慣惯慤悫慪怄慫怂慮虑慳悭慶庆慺㥪慼戚慾欲憂忧憊惫憐怜憑凭憒愦憖慭憚惮憤愤憫悯憮怃憲宪憶忆懇恳應应懌怿懍懔懞蒙懟怼懣懑懤㤽懨恹懲惩懶懒懷怀懸悬懺忏懼惧懾慑戀恋戇戆戔戋戧戗戩戬戰战戱戯戲戏戶户扞捍拋抛拚拼挩捝挱挲挾挟捨舍捫扪捱挨捲卷掃扫掄抡掆㧏掗挜掙挣掛挂採采揀拣揚扬換换揮挥揯搄損损搖摇搗捣搧扇搵揾搶抢摑掴摜掼摟搂摯挚摳抠摶抟摺折摻掺撈捞撏挦撐撑撓挠撝㧑撟挢撣掸撥拨撫抚撲扑撳揿撻挞撾挝撿捡擁拥擄掳擇择擊击擋挡擓㧟擔担據据擠挤擡抬擣捣擬拟擯摈擰拧擱搁擲掷擴扩擷撷擺摆擻擞擼撸擽㧰擾扰攄摅攆撵攏拢攔拦攖撄攙搀攛撺攜携攝摄攢攒攣挛攤摊攪搅攬揽敎教敓敚敗败敘叙敵敌數数斂敛斃毙斆敩斕斓斬斩斷断於于旂旗旣既昇升時时晉晋晛𬀪晝昼暈晕暉晖暐𬀩暘旸暢畅暫暂曄晔曆历曇昙曉晓曏向曖暧曠旷曥𣆐曨昽曬晒書书會会朥𦛨朧胧朮术東东枴拐柵栅柺拐査查桱𣐕桿杆梔栀梘枧梜𬂩條条梟枭梲棁棄弃棊棋棖枨棗枣棟栋棡㭎棧栈棲栖棶梾椏桠椲㭏楊杨楓枫楨桢業业極极榘矩榦干榪杩榮荣榲榅榿桤構构槍枪槓杠槤梿槧椠槨椁槮椮槳桨槶椢槼椝樁桩樂乐樅枞樑梁樓楼標标樞枢樢㭤樣样樧榝樫㭴樳桪樸朴樹树樺桦樿椫橈桡橋桥機机橢椭橫横橯𣓿檁檩檉柽檔档檜桧檟槚檢检檣樯檮梼檯台檳槟檸柠檻槛櫃柜櫍𬃊櫓橹櫚榈櫛栉櫝椟櫞橼櫟栎櫥橱櫧槠櫨栌櫪枥櫫橥櫬榇櫱蘖櫳栊櫸榉櫻樱欄栏欅榉權权欏椤欒栾欓𣗋欖榄欞棂欽钦歎叹歐欧歟欤歡欢歲岁歷历歸归歿殁殘残殞殒殤殇殨㱮殫殚殭僵殮殓殯殡殰㱩殲歼殺杀殻壳殼壳毀毁毆殴毿毵氂牦氈毡氌氇氣气氫氢氬氩氳氲氾泛汎泛汙污決决沒没沖冲況况泝溯洩泄洶汹浹浃浿𬇙涇泾涗涚涼凉淒凄淚泪淥渌淨净淩凌淪沦淵渊淶涞淺浅渙涣減减渢沨渦涡測测渾浑湊凑湋𣲗湞浈湧涌湯汤溈沩準准溝沟溫温溮浉溳涢溼湿滄沧滅灭滌涤滎荥滙汇滬沪滯滞滲渗滷卤滸浒滻浐滾滚滿满漁渔漊溇漍𬇹漚沤漢汉漣涟漬渍漲涨漵溆漸渐漿浆潁颍潑泼潔洁潕𣲘潙沩潚㴋潛潜潤润潯浔潰溃潷滗潿涠澀涩澆浇澇涝澐沄澗涧澠渑澤泽澦滪澩泶澫𬇕澮浍澱淀澾㳠濁浊濃浓濄㳡濆𣸣濕湿濘泞濚溁濛蒙濜浕濟济濤涛濧㳔濫滥濰潍濱滨濺溅濼泺濾滤瀂澛瀅滢瀆渎瀇㲿瀉泻瀋沈瀏浏瀕濒瀘泸瀝沥瀟潇瀠潆瀦潴瀧泷瀨濑瀰弥瀲潋瀾澜灃沣灄滠灑洒灒𪷽灕漓灘滩灙𣺼灝灏灡㳕灣湾灤滦灧滟灩滟災灾為为烏乌烴烃無无煉炼煒炜煙烟煢茕煥焕煩烦煬炀煱㶽熅煴熒荧熗炝熰𬉼熱热熲颎熾炽燀𬊤燁烨燈灯燉炖燒烧燖𬊈燙烫燜焖營营燦灿燬毁燭烛燴烩燶㶶燻熏燼烬燾焘爍烁爐炉爛烂爭争爲为爺爷爾尔牀床牆墙牘牍牴抵牽牵犖荦犛牦犢犊犧牺狀状狹狭狽狈猙狰猶犹猻狲獁犸獃呆獄狱獅狮獎奖獨独獪狯獫猃獮狝獰狞獱㺍獲获獵猎獷犷獸兽獺獭獻献獼猕玀猡現现琱雕琺珐琿珲瑋玮瑒玚瑣琐瑤瑶瑩莹瑪玛瑲玱璉琏璊𫞩璕𬍤璗𬍡璡琎璣玑璦瑷璫珰璯㻅環环璵玙璸瑸璽玺璿璇瓅𬍛瓊琼瓏珑瓔璎瓚瓒瓛𤩽甌瓯甕瓮產产産产畝亩畢毕畫画異异畵画當当疇畴疊叠痙痉痠酸痾疴瘂痖瘋疯瘍疡瘓痪瘞瘗瘡疮瘧疟瘮瘆瘲疭瘺瘘瘻瘘療疗癆痨癇痫癉瘅癒愈癘疠癟瘪癡痴癢痒癤疖癥症癧疬癩癞癬癣癭瘿癮瘾癰痈癱瘫癲癫發发皁皂皚皑皰疱皸皲皺皱盃杯盜盗盞盏盡尽監监盤盘盧卢盪荡眞真眥眦眾众睍𪾢睏困睜睁睞睐瞘眍瞜䁖瞞瞒瞶瞆瞼睑矇蒙矓眬矚瞩矯矫硃朱硜硁硤硖硨砗硯砚碕埼碩硕碭砀碸砜確确碼码碽䂵磑硙磚砖磠硵磣碜磧碛磯矶磽硗磾䃅礄硚礎础礐𬒈礙碍礦矿礪砺礫砾礬矾礱砻祕秘祿禄禍祸禎祯禕祎禡祃禦御禪禅禮礼禰祢禱祷禿秃秈籼稅税稈秆稏䅉稜棱稟禀種种稱称穀谷穇䅟穌稣積积穎颖穠秾穡穑穢秽穩稳穫获穭穞窩窝窪洼窮穷窯窑窵窎窶窭窺窥竄窜竅窍竇窦竈灶竊窃竪竖競竞筆笔筍笋筧笕筴䇲箇个箋笺箏筝箚札節节範范築筑篋箧篔筼篠筿篢𬕂篤笃篩筛篳筚篸𥮾簀箦簍篓簑蓑簞箪簡简簣篑簫箫簹筜簽签簾帘籃篮籅𥫣籌筹籔䉤籙箓籛篯籜箨籟籁籠笼籤签籩笾籪簖籬篱籮箩籲吁粵粤糉粽糝糁糞粪糧粮糰团糲粝糴籴糶粜糹纟糾纠紀纪紂纣紃𬘓約约紅红紆纡紇纥紈纨紉纫紋纹納纳紐纽紓纾純纯紕纰紖纼紗纱紘纮紙纸級级紛纷紜纭紝纴紞𬘘紡纺紬䌷紮扎細细紱绂紲绁紳绅紵纻紹绍紺绀紼绋紿绐絀绌終终絃弦組组絅䌹絆绊絎绗結结絕绝絛绦絝绔絞绞絡络絢绚給给絨绒絪𬘡絰绖統统絲丝絳绛絶绝絹绢絺𫄨綁绑綃绡綄𬘫綆绠綈绨綉绣綌绤綎𬘩綏绥綐䌼綑捆經经綖𫄧綜综綝𬘭綞缍綠绿綡𫟅綢绸綣绻綧𬘯綪𬘬綫线綬绶維维綯绹綰绾綱纲網网綳绷綴缀綵彩綸纶綹绺綺绮綻绽綽绰綾绫綿绵緄绲緇缁緊紧緋绯緑绿緒绪緓绬緔绱緗缃緘缄緙缂線线緝缉緞缎締缔緡缗緣缘緦缌編编緩缓緬缅緯纬緱缑緲缈練练緶缏緹缇緻致緼缊縈萦縉缙縊缢縋缒縐绉縑缣縕缊縗缞縛缚縝缜縞缟縟缛縣县縧绦縫缝縭缡縮缩縯𬙂縱纵縲缧縳䌸縴纤縵缦縶絷縷缕縹缥總总績绩繃绷繅缫繆缪繒缯織织繕缮繚缭繞绕繡绣繢缋繩绳繪绘繫系繭茧繮缰繯缳繰缲繳缴繶𫄷繸䍁繹绎繻𦈡繼继繽缤繾缱繿䍀纁𫄸纆𬙊纇颣纈缬纊纩續续纍累纏缠纓缨纔才纕𬙋纖纤纘缵纜缆缽钵罃䓨罈坛罌罂罎坛罰罚罵骂罷罢羅罗羆罴羈羁羋芈羣群羥羟羨羡義义羶膻習习翫玩翬翚翹翘翽翙耬耧耮耢聖圣聞闻聯联聰聪聲声聳耸聵聩聶聂職职聹聍聽听聾聋肅肃脅胁脈脉脛胫脣唇脩修脫脱脹胀腎肾腖胨腡脶腦脑腫肿腳脚腸肠膃腽膕腘膚肤膞䏝膠胶膢𦝼膩腻膽胆膾脍膿脓臉脸臍脐臏膑臘腊臚胪臟脏臠脔臢臜臥卧臨临臺台與与興兴舉举舊旧舖铺舘馆艙舱艤舣艦舰艫舻艱艰艷艳芻刍苧苎茲兹荊荆莊庄莖茎莢荚莧苋華华菴庵菸烟萇苌萊莱萬万萴荝萵莴葉叶葒荭葤荮葦苇葯药葷荤蒍𫇭蒐搜蒓莼蒔莳蒕蒀蒞莅蒼苍蓀荪蓆席蓋盖蓮莲蓯苁蓴莼蓽荜蔄𬜬蔔卜蔘参蔞蒌蔣蒋蔥葱蔦茑蔭荫蔯𫈟蔿𫇭蕁荨蕆蒇蕎荞蕒荬蕓芸蕕莸蕘荛蕢蒉蕩荡蕪芜蕭萧蕷蓣薀蕰薈荟薊蓟薌芗薑姜薔蔷薘荙薟莶薦荐薩萨薳䓕薴苧薵䓓薹苔薺荠藍蓝藎荩藝艺藥药藪薮藭䓖藴蕴藶苈藹蔼藺蔺蘀萚蘄蕲蘆芦蘇苏蘊蕴蘋苹蘚藓蘞蔹蘟𦻕蘢茏蘭兰蘺蓠蘿萝虆蔂虉𬟁處处虛虚虜虏號号虧亏虯虬蛺蛱蛻蜕蜆蚬蝀𬟽蝕蚀蝟猬蝦虾蝨虱蝸蜗螄蛳螞蚂螢萤螮䗖螻蝼螿螀蟄蛰蟈蝈蟎螨蟣虮蟬蝉蟯蛲蟲虫蟳𫊻蟶蛏蟻蚁蠁蚃蠅蝇蠆虿蠍蝎蠐蛴蠑蝾蠔蚝蠟蜡蠣蛎蠨蟏蠱蛊蠶蚕蠻蛮衆众衊蔑術术衕同衚胡衛卫衝冲袞衮袷夹裊袅裏里補补裝装裡里製制複复褌裈褘袆褲裤褳裢褸褛褻亵襀𫌀襇裥襉裥襏袯襖袄襝裣襠裆襤褴襪袜襬摆襯衬襲袭襴襕覈核見见覎觃規规覓觅視视覘觇覡觋覥觍覦觎親亲覬觊覯觏覲觐覷觑覺觉覽览覿觌觀观觴觞觶觯觸触訁讠訂订訃讣計计訊讯訌讧討讨訏𬣙訐讦訒讱訓训訕讪訖讫託托記记訛讹訝讶訟讼訢䜣訣诀訥讷訩讻訪访設设許许訴诉訶诃診诊註注証证詀𧮪詁诂詆诋詎讵詐诈詒诒詔诏評评詖诐詗诇詘诎詛诅詝𬣞詞词詠咏詡诩詢询詣诣試试詩诗詪𬣳詫诧詬诟詭诡詮诠詰诘話话該该詳详詵诜詷𫍣詼诙詿诖誄诔誅诛誆诓誇夸誌志認认誑诳誒诶誕诞誘诱誚诮語语誠诚誡诫誣诬誤误誥诰誦诵誨诲說说説说誰谁課课誶谇誹诽誼谊誾訚調调諂谄諄谆談谈諉诿請请諍诤諏诹諑诼諒谅諓𬣡論论諗谂諛谀諜谍諝谞諞谝諟𬤊諡谥諢诨諤谔諦谛諧谐諫谏諭谕諮咨諱讳諲𬤇諳谙諴𫍯諶谌諷讽諸诸諺谚諼谖諾诺謀谋謁谒謂谓謄誊謅诌謊谎謎谜謏𫍲謐谧謔谑謖谡謗谤謙谦謚谥講讲謝谢謠谣謡谣謨谟謫谪謬谬謭谫謳讴謹谨謾谩譁哗證证譎谲譏讥譓𬤝譖谮識识譙谯譚谭譜谱譞𫍽譟噪譫谵譭毁譯译議议譴谴護护譸诪譽誉譾谫讀读讅谉變变讋詟讌䜩讎雠讒谗讓让讕谰讖谶讚赞讜谠讞谳谿溪豈岂豎竖豐丰豔艳豬猪豶豮貍狸貓猫貙䝙貝贝貞贞貟贠負负財财貢贡貧贫貨货販贩貪贪貫贯責责貯贮貰贳貲赀貳贰貴贵貶贬買买貸贷貺贶費费貼贴貽贻貿贸賀贺賁贲賂赂賃赁賄贿賅赅資资賈贾賊贼賑赈賒赊賓宾賕赇賙赒賚赉賜赐賞赏賠赔賡赓賢贤賣卖賤贱賦赋賧赕質质賫赍賬账賭赌賰䞐賴赖賵赗賺赚賻赙購购賽赛賾赜贄贽贅赘贇赟贈赠贊赞贋赝贍赡贏赢贐赆贓赃贔赑贖赎贗赝贛赣贜赃赬赪趕赶趙赵趨趋趲趱跡迹踐践踰逾踴踊蹌跄蹕跸蹟迹蹠跖蹣蹒蹤踪蹺跷躂跶躉趸躊踌躋跻躍跃躎䟢躑踯躒跞躓踬躕蹰躚跹躡蹑躥蹿躦躜躪躏軀躯車车軋轧軌轨軍军軏𫐄軑轪軒轩軔轫軛轭軝𬨂軟软軤轷軫轸軲轱軸轴軹轵軺轺軻轲軼轶軾轼較较輄𨐈輅辂輇辁輈辀載载輊轾輋𪨶輒辄輓挽輔辅輕轻輗𫐐輛辆輜辎輝辉輞辋輟辍輥辊輦辇輩辈輪轮輬辌輮𫐓輯辑輳辏輶𬨎輸输輻辐輼辒輾辗輿舆轀辒轂毂轄辖轅辕轆辘轉转轍辙轎轿轔辚轟轰轡辔轢轹轤轳辦办辭辞辮辫辯辩農农迴回逕径這这連连週周進进遊游運运過过達达違违遙遥遜逊遞递遠远遡溯適适遲迟遶绕遷迁選选遺遗遼辽邁迈還还邇迩邊边邏逻邐逦郟郏郵邮鄆郓鄉乡鄒邹鄔邬鄖郧鄧邓鄩𬩽鄭郑鄰邻鄲郸鄳𫑡鄴邺鄶郐鄺邝酇酂酈郦醃腌醖酝醜丑醞酝醟蒏醣糖醫医醬酱醱酦醲𬪩釀酿釁衅釃酾釅酽釋释釐厘釒钅釓钆釔钇釕钌釗钊釘钉釙钋針针釣钓釤钐釦扣釧钏釩钒釴𬬩釵钗釷钍釹钕釺钎釾䥺釿𬬱鈀钯鈁钫鈃钘鈄钭鈅钥鈇𫓧鈈钚鈉钠鈍钝鈎钩鈐钤鈑钣鈒钑鈔钞鈕钮鈞钧鈡钟鈣钙鈥钬鈦钛鈧钪鈮铌鈰铈鈳钶鈴铃鈷钴鈸钹鈹铍鈺钰鈽钸鈾铀鈿钿鉀钾鉅巨鉆钻鉈铊鉉铉鉊𬬿鉋铇鉍铋鉑铂鉕钷鉗钳鉚铆鉛铅鉝𫟷鉞钺鉢钵鉤钩鉥𬬸鉦钲鉧𬭁鉬钼鉭钽鉮𬬹鉳锫鉶铏鉷𫟹鉸铰鉺铒鉻铬鉿铪銀银銃铳銅铜銈𫓯銍铚銑铣銓铨銖铢銘铭銚铫銛铦銜衔銠铑銣铷銥铱銦铟銨铵銩铥銪铕銫铯銬铐銱铞銳锐銶𨱇銷销銹锈銻锑銼锉鋁铝鋃锒鋅锌鋇钡鋌铤鋏铗鋐𬭎鋒锋鋗𫓶鋙铻鋝锊鋟锓鋣铘鋤锄鋥锃鋦锔鋨锇鋩铓鋪铺鋭锐鋮铖鋯锆鋰锂鋱铽鋶锍鋸锯鋹𬬮鋼钢錀𬬭錁锞錄录錆锖錇锫錈锩錏铔錐锥錒锕錕锟錘锤錙锱錚铮錛锛錞𬭚錟锬錠锭錡锜錢钱錤𫓹錦锦錨锚錩锠錫锡錮锢錯错録录錳锰錶表錸铼錼镎鍀锝鍁锨鍃锪鍅钫鍆钔鍇锴鍈锳鍊炼鍋锅鍍镀鍔锷鍘铡鍚钖鍛锻鍠锽鍤锸鍥锲鍩锘鍬锹鍭𬭤鍰锾鍵键鍶锶鍺锗鍼针鍾钟鎂镁鎄锿鎇镅鎊镑鎌镰鎓𬭩鎔镕鎖锁鎘镉鎚锤鎛镈鎝𨱏鎡镃鎢钨鎣蓥鎦镏鎧铠鎩铩鎪锼鎬镐鎭镇鎮镇鎰镒鎲镋鎳镍鎵镓鎶鿔鎸镌鎿镎鏃镞鏇旋鏈链鏌镆鏍镙鏏𬭬鏐镠鏑镝鏗铿鏘锵鏜镗鏝镘鏞镛鏟铲鏡镜鏢镖鏤镂鏨錾鏰镚鏵铧鏷镤鏹镪鏺䥽鏻𬭸鏽锈鐃铙鐄𨱑鐇𫔍鐋铴鐍𫔎鐏𨱔鐐镣鐒铹鐓镦鐔镡鐘钟鐙镫鐝镢鐠镨鐥䦅鐦锎鐧锏鐨镄鐩𬭼鐫镌鐮镰鐯䦃鐲镯鐳镭鐵铁鐶镮鐸铎鐺铛鐽𫟼鐿镱鑄铸鑊镬鑌镔鑑鉴鑒鉴鑔镲鑕锧鑞镴鑠铄鑣镳鑥镥鑪𬬻鑭镧鑰钥鑱镵鑲镶鑷镊鑹镩鑼锣鑽钻鑾銮鑿凿钁镢钂镋長长門门閂闩閃闪閆闫閈闬閉闭開开閌闶閎闳閏闰閑闲閒闲間间閔闵閘闸閡阂閣阁閤合閥阀閨闺閩闽閫阃閬阆閭闾閱阅閲阅閶阊閹阉閻阎閼阏閽阍閾阈閿阌闃阒闆板闇暗闈闱闉𬮱闊阔闋阕闌阑闍阇闐阗闑𫔶闒阘闓闿闔阖闕阙闖闯關关闞阚闠阓闡阐闢辟闤阛闥闼陘陉陝陕陞升陣阵陰阴陳陈陸陆陽阳隉陧隊队階阶隑𬮿隕陨際际隤𬯎隨随險险隮𬯀隯陦隱隐隴陇隸隶隻只雋隽雖虽雙双雛雏雜杂雞鸡離离難难雲云電电霑沾霢霡霧雾霽霁靂雳靄霭靆叇靈灵靉叆靚靓靜静靝靔靦腼靨靥鞏巩鞝绱鞦秋鞽鞒韁缰韃鞑韆千韉鞯韋韦韌韧韍韨韓韩韙韪韜韬韝鞲韞韫韻韵響响頁页頂顶頃顷項项順顺頇顸須须頊顼頌颂頍𫠆頎颀頏颃預预頑顽頒颁頓顿頔𬱖頗颇領领頜颌頠𬱟頡颉頤颐頦颏頫𫖯頭头頮颒頰颊頲颋頴颕頵𫖳頷颔頸颈頹颓頻频頽颓顆颗題题額额顎颚顏颜顒颙顓颛顔颜顗𫖮願愿顙颡顛颠類类顢颟顥颢顧顾顫颤顬颥顯显顰颦顱颅顳颞顴颧風风颭飐颮飑颯飒颱台颳刮颶飓颸飔颺飏颻飖颼飕飀飗飄飘飆飙飈飚飛飞飠饣飢饥飣饤飥饦飩饨飪饪飫饫飭饬飯饭飱飧飲饮飴饴飼饲飽饱飾饰飿饳餃饺餄饸餅饼餈糍餉饷養养餌饵餎饹餏饻餑饽餒馁餓饿餕馂餖饾餗𫗧餘余餚肴餛馄餜馃餞饯餡馅館馆餬糊餱糇餳饧餵喂餶馉餷馇餸𩠌餺馎餼饩餾馏餿馊饁馌饃馍饅馒饈馐饉馑饊馓饋馈饌馔饑饥饒饶饗飨饘𫗴饜餍饞馋饢馕馬马馭驭馮冯馱驮馳驰馴驯馹驲馼𫘜駁驳駃𫘝駉𬳶駐驻駑驽駒驹駓𬳵駔驵駕驾駘骀駙驸駛驶駝驼駟驷駡骂駢骈駪𬳽駭骇駰骃駱骆駸骎駼𬳿駿骏騁骋騂骍騄𫘧騅骓騊𫘦騌骔騍骒騎骑騏骐騑𬴂騖骛騙骗騞𬴃騠𫘨騤骙騧䯄騫骞騭骘騮骝騰腾騱𫘬騵𫘪騶驺騷骚騸骟騾骡驀蓦驁骜驂骖驃骠驄骢驅驱驊骅驌骕驍骁驎𬴊驏骣驕骄驗验驚惊驛驿驟骤驢驴驤骧驥骥驦骦驪骊驫骉骯肮髏髅髒脏體体髕髌髖髋髮发鬆松鬍胡鬚须鬢鬓鬥斗鬧闹鬨哄鬩阋鬮阄鬱郁鬹鬶魎魉魘魇魚鱼魛鱽魟𫚉魢鱾魨鲀魯鲁魴鲂魷鱿魺鲄鮀𬶍鮁鲅鮃鲆鮆𫚖鮈𬶋鮊鲌鮋鲉鮍鲏鮎鲇鮐鲐鮑鲍鮒鲋鮓鲊鮚鲒鮜鲘鮝鲞鮞鲕鮟𩽾鮠𬶏鮡𬶐鮣䲟鮦鲖鮪鲔鮫鲛鮭鲑鮮鲜鮳鲓鮶鲪鮸𩾃鮺鲝鯀鲧鯁鲠鯇鲩鯉鲤鯊鲨鯒鲬鯔鲻鯕鲯鯖鲭鯗鲞鯛鲷鯝鲴鯡鲱鯢鲵鯤鲲鯧鲳鯨鲸鯪鲮鯫鲰鯰鲶鯴鲺鯷鳀鯻𬶟鯽鲫鯿鳊鰁鳈鰂鲗鰃鳂鰆䲠鰈鲽鰉鳇鰊𬶠鰌䲡鰍鳅鰏鲾鰐鳄鰒鳆鰓鳃鰛鳁鰜鳒鰟鳑鰠鳋鰣鲥鰤𫚕鰥鳏鰧䲢鰨鳎鰩鳐鰭鳍鰮鳁鰱鲢鰲鳌鰳鳓鰵鳘鰶𬶭鰷鲦鰹鲣鰺鲹鰻鳗鰼鳛鰾鳔鱀𬶨鱂鳉鱅鳙鱇𩾌鱈鳕鱉鳖鱒鳟鱔鳝鱖鳜鱗鳞鱘鲟鱚𬶮鱝鲼鱟鲎鱠鲙鱣鳣鱤鳡鱧鳢鱨鲿鱭鲚鱯鳠鱲𫚭鱷鳄鱸鲈鱺鲡鳥鸟鳧凫鳩鸠鳬凫鳲鸤鳳凤鳴鸣鳶鸢鳾䴓鴆鸩鴇鸨鴉鸦鴒鸰鴕鸵鴛鸳鴝鸲鴞鸮鴟鸱鴣鸪鴦鸯鴨鸭鴯鸸鴰鸹鴴鸻鴷䴕鴻鸿鴿鸽鵁䴔鵂鸺鵃鸼鵏𬷕鵐鹀鵑鹃鵒鹆鵓鹁鵜鹈鵝鹅鵟𫛭鵠鹄鵡鹉鵪鹌鵬鹏鵮鹐鵯鹎鵰雕鵲鹊鵷鹓鵾鹍鶄䴖鶇鸫鶉鹑鶊鹒鶓鹋鶖鹙鶘鹕鶚鹗鶠𬸘鶡鹖鶥鹛鶩鹜鶪䴗鶬鸧鶯莺鶱𬸣鶲鹟鶴鹤鶹鹠鶺鹡鶻鹘鶼鹣鶿鹚鷀鹚鷁鹢鷂鹞鷄鸡鷉䴘鷊鹝鷓鹧鷖鹥鷗鸥鷙鸷鷚鹨鷟𬸦鷥鸶鷦鹪鷫鹔鷭𬸪鷯鹩鷲鹫鷳鹇鷴鹇鷸鹬鷹鹰鷺鹭鷽鸴鸂㶉鸇鹯鸊䴙鸌鹱鸏鹲鸑𬸚鸕鸬鸘鹴鸚鹦鸛鹳鸝鹂鸞鸾鹵卤鹹咸鹺鹾鹼碱鹽盐麗丽麥麦麩麸麪面麫面麬𤿲麯曲麳𪎌麴曲麵面麼么麽么黃黄黌黉點点黨党黲黪黴霉黶黡黷黩黽黾黿鼋鼂鼌鼉鼍鼕冬鼴鼹齊齐齋斋齎赍齏齑齒齿齔龀齕龁齗龂齘𬹼齙龅齜龇齟龃齠龆齡龄齣出齦龈齧啮齪龊齬龉齮𬺈齯𫠜齲龋齶腭齷龌齼𬺓龍龙龎厐龐庞龑䶮龔龚龕龛龜龟鿁䜤鿓鿒","multi":{"ꜳ":"aa","æ":"ae","ӕ":"ae","ꜵ":"ao","ꜷ":"au","ꜹ":"av","ꜻ":"av","ꜽ":"ay","Ы":"bl","ǳ":"dz","ʣ":"dz","ﬀ":"ff","ﬃ":"ffi","ﬄ":"ffl","ﬁ":"fi","ﬂ":"fl","ⅱ":"ii","ⅲ":"iii","ĳ":"ij","ⅳ":"iv","ⅸ":"ix","ǉ":"lj","‖":"ll","∥":"ll","Ⅱ":"ll","ǁ":"ll","װ":"ll","Ⅲ":"lll","ʪ":"ls","₶":"lt","ʫ":"lz","ǌ":"nj","œ":"oe","∞":"oo","ꝏ":"oo","ꚙ":"oo","𑣣":"rn","m":"rn","ⅿ":"rn","𝐦":"rn","𝑚":"rn","𝒎":"rn","𝓂":"rn","𝓶":"rn","𝔪":"rn","𝕞":"rn","𝖒":"rn","𝗆":"rn","𝗺":"rn","𝘮":"rn","𝙢":"rn","𝚖":"rn","𑜀":"rn","🝜":"sss","ﬆ":"st","ꝷ":"tf","ʦ":"ts","ᵫ":"ue","ꭣ":"uo","ⅵ":"vi","ⅶ":"vii","ⅷ":"viii","ⅺ":"xi","ⅻ":"xii"}},"roasts":{"aiMax":["车轱辘话满天飞，满嘴顺口溜，换个话题照样套","每条回复都像从同一个模板里抽出来的","先夸后捧再升华，最后一定反问你一句","这不是在聊天，是在批量生产评论","话题天南海北，句式一模一样","赞美、总结、反问，一套打完收工","回复工整得像标准答案，就是不像人说的","不管你发什么，TA 都能“深表认同”","看似走心，实则走流程","一条比一条通顺，一条比一条空","金句密度超标，人味浓度见底","“不是……而是……”的含量已严重超标","永远在升华，从不跑题，也从不说具体的事","评论区复读机，换了皮肤照样复读","读完十条，记不住任何一句具体的话","礼貌、正确、圆满，然后什么都没说","文字很满，内容很空","每条都能原封不动贴到任何一个帖子下面","情绪零波动，观点零风险","句句都是总结陈词，没有一句是闲聊","这个文风，提示词都快写在脸上了","不像在回复你，像在完成今天的 KPI","把“说得很对”写出了一百种排列组合","经验之谈一大堆，具体经历一条没有","人设很完整，细节一个都没有","每条都在“补充一个角度”，补完还是那个角度","回复像说明书，准确但没人想读","整齐到让人怀疑 TA 有没有手"],"aiStrong":["每条都像同一个模板，先夸一句再升华，最后反问你","措辞在变，套路没变","结构整齐得像开会纪要","偶尔装作随意，句子还是太工整","结尾问号的出现频率有点高","认真得不太正常，一句废话都没有","话术感很重，聊天感很轻","每条都很有道理，每条都差不多","读起来顺，回味起来空","总说“这个思路很好”，从不说哪里好","观点四平八稳，立场从不冒险","换个账号发，也完全看不出区别","句式骨架太眼熟了","夸人有固定配方","爱说“关键在于”，从不说关键是什么","回复像样板间，好看但没人住","有点像真人，又有点像客服","没有错别字，也没有脾气","很会接话，不太会聊天","每条都在总结，没有一条在闲聊","热情是统一配发的","标点比情绪还稳定"],"aiBit":["说得挺像人，就是工整得不像随手打的","大部分像本人，偶尔冒出几句模板话","有人味，但打了一层蜡","可能是认真的人，也可能用了点工具","平时挺正常，一客套就像换了个人","偶尔出现标准答案式的回复","句子太顺了，顺得有点可疑","能看出性格，也能看出套路","半手工，半自动","像先写了草稿，再让 AI 润了色","多数时候在聊天，少数时候在交作业","语气挺自然，结构有点板","情绪是真的，措辞是修过的","像真人在上班状态下回复","有观点，表达方式有点模板","偶尔说人话，偶尔说官话","底色是人，滤镜是 AI","手打和代写混着来"],"unsure":["要么是 AI，要么是特别爱说场面话的真人","模型也挠头了，建议你看看 TA 的回复自己判断","可能只是礼貌过头的真人","一半像客套，一半像套路","场面话很多，证据不太够","像人，又不完全像人","话少又客气，看不太出来","可能只是比较会说话","有嫌疑，但不敢下结论","这个账号的边界有点模糊","社区投票说了算，你来投一票","再观察观察，下次测也许就清楚了"],"humanMostly":["偶尔客套，但看得出是本人在打字","有长有短，有认真有敷衍，很正常","能看出脾气，也能看出口头禅","回复里有具体经历，不是空话","客气是客气，但能听出是本人在说话","偶尔废话，偶尔金句，很真实","像个正常网友：时而认真，时而划水","话题一变，语气也跟着变","回复长短全看心情","会说“哈哈”，也会说“我不同意”","有自己的观点，也敢说出来","回得不整齐，但很真诚","偶尔打错字，人味加分","会接梗，也会跑题","看得出在认真看帖","有温度，有态度","不完美，但很人类","偶尔营业，主要还是本人"],"humanMax":["长短随心，有情绪有废话，纯手工打字","这种回复，AI 写不出来","纯天然手打，无任何添加","想到哪说到哪，活人本人","情绪起伏比 K 线还大","回复全凭心情，非常真实","敢抬杠、会玩梗、不装","一会儿认真一会儿发癫，标准碳基生物","废话含量充足，人味拉满","每条都带着本人的口音","错别字和表情包都很真诚","这种乱中有序的风格，模型模仿不来","说话不打草稿，也不打官腔","抬杠、玩梗、夸人都很有个人风格","活人认证，盖章","有梗有刺有温度","打字速度跟着情绪走","短到只剩语气词，非常人类","一看就是本人，连标点都很随性","网感十足，模板免疫","认真起来很长，懒起来一个字","可能偶尔嘴硬，但绝对是人"],"clockwork":["回复间隔准得像闹钟，比上班打卡还守时","几乎每隔几分钟准时冒一条，像定了闹钟","发言节奏比地铁时刻表还稳","回复间隔整整齐齐，像排过班","准时准点，风雨无阻","回复像流水线，几分钟出一件","节奏规律得不像在刷手机","不吃饭不喝水，按时回复"],"uniform":["每条长度都差不多，像拿尺子量过","字数整齐划一，像按模板填空","长度分毫不差，像有字数要求","每条都是标准长度，不多一句不少一句","篇幅稳定得像在写作业","长度工整得像排过版"]}};
  // ======================================================================
  // 纯函数库：指标 / 检测 / Markdown / 发帖节奏 / AI 味。
  // 算法移植自开源项目 github.com/realchendahuang/feedsieve（MIT License，
  // Copyright (c) 2026 FeedSieve contributors）。此处不依赖 DOM，可在 node 里测试。
  // ======================================================================

  // ---------------- 指标（packages/metrics） ----------------
  const HOUR_MS = 3600e3, DAY_MS = 864e5, MINUTE_MS = 60e3;
  const MCFG = {
    velocityMaxAgeHours: 48, velocityMinGapMs: 10 * 60e3, decayHalfLifeHours: 8, decayFloorHours: 0.5,
    projectionWindowHours: 24, velocityShowAtLeast: 10, velocityHotPerHour: 1000, velocityRocketPerHour: 10000,
    breakoutMinFollowers: 100, breakoutShowAtLeast: 3, heatDecayHours: 12, heatDecayPower: 1.5,
    heatBreakoutWeight: 0.5, heatBreakoutLogCap: 2,
    engagementWeights: { like: 0.66, reply: 5, retweet: 1, quote: 5 },
    viralCaps: { projectedViews: 1e6, weightedEngagement: 0.05, breakout: 10 },
    viralWeights: { projectedViews: 45, weightedEngagement: 35, breakout: 20 },
    replyWindowHours: 24, replyCompetitionSmoothing: 20,
    coldStartFollowerCap: 50000, coldStartMaxAgeHours: 2, coldStartImpressions: 200,
    tierFollowerFloors: [100, 1e3, 5e3, 1e4, 3e4, 1e5, 3e5, 1e6, 5e6],
  };
  const isCount = v => typeof v === 'number' && Number.isFinite(v) && v >= 0;
  const LAMBDA = Math.LN2 / MCFG.decayHalfLifeHours;
  function ageHours(createdAt, now) {
    if (!isCount(createdAt) || !Number.isFinite(now) || now < createdAt) return null;
    return (now - createdAt) / HOUR_MS;
  }
  const elapsedShare = age => 1 - Math.exp(-LAMBDA * Math.max(age, MCFG.decayFloorHours));
  function projectedViews(views, age) {
    if (!isCount(views) || age === null || age === undefined) return null;
    if (age >= MCFG.projectionWindowHours) return views;
    const sat = 1 - Math.exp(-LAMBDA * MCFG.projectionWindowHours);
    return Math.max(views, (views * sat) / elapsedShare(age));
  }
  /** 当前流速（浏览/小时）：有间隔够长的前一次观测用差分，否则按衰减模型 V'(t)。 */
  function velocityPerHour({ createdAt, views, now, previous }) {
    const age = ageHours(createdAt, now);
    if (age === null || !isCount(views) || age > MCFG.velocityMaxAgeHours) return null;
    if (previous && isCount(previous.views) && isCount(previous.at) &&
        now - previous.at >= MCFG.velocityMinGapMs && views >= previous.views)
      return (views - previous.views) / ((now - previous.at) / HOUR_MS);
    const t = Math.max(age, MCFG.decayFloorHours);
    const total = views / elapsedShare(age);
    return total * LAMBDA * Math.exp(-LAMBDA * t);
  }
  function velocityLevel(v) {
    if (v === null || v === undefined) return 'none';
    return v >= MCFG.velocityRocketPerHour ? 'rocket' : v >= MCFG.velocityHotPerHour ? 'hot' : 'none';
  }
  function breakoutRatio(views, followers) {
    if (!isCount(views) || !isCount(followers)) return null;
    return views / Math.max(followers, MCFG.breakoutMinFollowers);
  }
  function engagementRate(p) {
    if (!isCount(p.views) || p.views === 0) return null;
    const w = MCFG.engagementWeights, n = v => (isCount(v) ? v : 0);
    return (w.like * n(p.likes) + w.reply * n(p.replies) + w.retweet * n(p.retweets) + w.quote * n(p.quotes)) / p.views;
  }
  function heatScore({ velocityPerHour: v, breakout, ageHours: age }) {
    if (v === null || v === undefined || age === null || age === undefined) return null;
    const vt = Math.log10(1 + Math.max(0, v));
    const bt = 1 + MCFG.heatBreakoutWeight * Math.min(Math.log10(1 + Math.max(0, breakout || 0)), MCFG.heatBreakoutLogCap);
    const decay = 1 / Math.pow(1 + Math.max(0, age) / MCFG.heatDecayHours, MCFG.heatDecayPower);
    return vt * bt * decay;
  }
  function viralScore(p) {
    if (!isCount(p.views) || p.views === 0) return null;
    const caps = MCFG.viralCaps, w = MCFG.viralWeights, clamp = x => Math.min(Math.max(x, 0), 1);
    const proj = projectedViews(p.views, p.ageHours) ?? p.views;
    const vp = clamp((Math.log10(Math.max(proj, 1)) - 3) / (Math.log10(caps.projectedViews) - 3));
    const ep = clamp((engagementRate(p) ?? 0) / caps.weightedEngagement);
    const b = breakoutRatio(p.views, p.followers);
    const bp = b === null ? 0 : clamp(b / caps.breakout);
    return Math.min(100, Math.round(vp * w.projectedViews + ep * w.weightedEngagement + bp * w.breakout));
  }
  function replyOpportunity({ velocityPerHour: v, ageHours: age, replies }) {
    if (v === null || v === undefined || age === null || age === undefined) return null;
    const hoursLeft = MCFG.replyWindowHours - age;
    if (hoursLeft <= 0) return null;
    const remainingViews = (Math.max(0, v) / LAMBDA) * (1 - Math.exp(-LAMBDA * hoursLeft));
    const competition = isCount(replies) ? replies : 0;
    return { hoursLeft, remainingViews, competition, score: remainingViews / (competition + MCFG.replyCompetitionSmoothing) };
  }
  function isColdStartWindow({ followers, ageHours: age, views }) {
    return isCount(followers) && followers <= MCFG.coldStartFollowerCap && age !== null && age !== undefined &&
      age <= MCFG.coldStartMaxAgeHours && isCount(views) && views < MCFG.coldStartImpressions;
  }
  const TIER_NAMES = ['', '微光', '新芽', '新锐', '星火', '人气', '达人', '知名', '影响力', '头部', '顶流'];
  function accountTier(followers) {
    if (!isCount(followers)) return null;
    let t = 1;
    for (const f of MCFG.tierFollowerFloors) if (followers >= f) t += 1;
    return Math.min(t, 10);
  }
  function followRatio(following, followers) {
    if (!isCount(following) || !isCount(followers)) return null;
    return following / Math.max(followers, 1);
  }
  /** 中文紧凑计数：12345 → 1.2万 */
  function formatCountZh(value) {
    if (!Number.isFinite(value) || value < 0) return '';
    const trim = v => (Number.isInteger(v) ? String(v) : v.toFixed(1));
    if (value < 10000) return String(Math.round(value));
    const wan = value / 10000;
    const ws = wan >= 100 ? Math.round(wan) : Math.floor(wan * 10) / 10;
    if (ws < 10000) return trim(ws) + '万';
    const yi = value / 1e8;
    return trim(yi >= 100 ? Math.round(yi) : Math.max(1, Math.floor(yi * 10) / 10)) + '亿';
  }
  // 热帖门槛（自适应）
  const HOT_EXIT_RATIO = 0.7, ADAPTIVE_FLOOR_PER_HOUR = 300;
  function hotThreshold(velocities, base = MCFG.velocityHotPerHour) {
    if (velocities.length < 20) return base;
    if (velocities.filter(v => v >= base).length >= 5) return base;
    const s = [...velocities].sort((a, b) => a - b);
    return Math.min(base, Math.max(ADAPTIVE_FLOOR_PER_HOUR, s[Math.floor(s.length * 0.9)]));
  }

  // ---------------- 主页洞察（packages/metrics/profile.ts） ----------------
  const PROFILE_MIN_SAMPLE = 10, PROFILE_MATURE_HOURS = 24, OUTLIER_MULTIPLE = 3, BOOST_VIEWS_MULTIPLE = 5;
  const PROFILE_GROUP_MIN = 5, HEATMAP_SLOT_HOURS = 4, HEATMAP_SLOTS = 6;
  function median(values) {
    if (!values.length) return null;
    const s = [...values].sort((a, b) => a - b), m = s.length >> 1;
    return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
  }
  function quantile(values, q) {
    if (!values.length) return null;
    const s = [...values].sort((a, b) => a - b);
    return s[Math.min(s.length - 1, Math.floor(s.length * q))];
  }
  const isBaselinePost = p => p.kind !== 'reply' && isCount(p.views) && isCount(p.createdAt);
  const isMature = (p, now) => { const a = ageHours(p.createdAt, now); return a !== null && a >= PROFILE_MATURE_HOURS; };
  function profileBaseline(posts, now) {
    const mature = posts.filter(p => isBaselinePost(p) && isMature(p, now));
    if (mature.length < PROFILE_MIN_SAMPLE) return null;
    const medianViews = median(mature.map(p => p.views));
    if (medianViews <= 0) return null;
    return { medianViews, medianLikes: median(mature.map(p => (isCount(p.likes) ? p.likes : 0))), sample: mature.length };
  }
  function outlierMultiple(post, baseline, now) {
    if (!baseline || !isCount(post.views)) return null;
    const age = ageHours(post.createdAt, now);
    if (age === null) return null;
    if (age >= PROFILE_MATURE_HOURS) return { value: post.views / baseline.medianViews, estimated: false };
    const proj = projectedViews(post.views, age) ?? post.views;
    return { value: proj / baseline.medianViews, estimated: true };
  }
  function formatOf(p) {
    if (p.kind === 'quote') return 'quote';
    if (p.media === 'photo') return 'photo';
    if (p.media === 'video' || p.media === 'gif' || p.media === 'mixed') return 'video';
    return 'text';
  }
  const FORMAT_NAMES = { text: '纯文字', photo: '图片', video: '视频', quote: '引用' };
  function analyzeProfile(posts, now, localParts = ts => { const d = new Date(ts); return { day: d.getDay(), hour: d.getHours() }; }) {
    const baseline = profileBaseline(posts, now);
    const scores = new Map();
    const mature = posts.filter(p => isBaselinePost(p) && isMature(p, now));
    for (const p of posts) {
      const r = outlierMultiple(p, baseline, now);
      scores.set(p.postId, { multiple: r ? r.value : null, estimated: r ? r.estimated : false });
    }
    if (!baseline) return { baseline, scores, outlierRate: null, formats: [], heatmap: null };
    const organic = mature;
    const outliers = organic.filter(p => scores.get(p.postId).multiple >= OUTLIER_MULTIPLE);
    const outlierRate = organic.length ? outliers.length / organic.length : null;
    const byFormat = new Map();
    for (const p of organic) { const f = formatOf(p); byFormat.set(f, [...(byFormat.get(f) || []), scores.get(p.postId).multiple]); }
    const formats = [...byFormat.entries()].filter(([, v]) => v.length >= PROFILE_GROUP_MIN)
      .map(([format, v]) => ({ format, count: v.length, medianMultiple: median(v) }))
      .sort((a, b) => b.medianMultiple - a.medianMultiple);
    const grid = Array.from({ length: 7 }, () => Array.from({ length: HEATMAP_SLOTS }, () => []));
    for (const p of organic) {
      const { day, hour } = localParts(p.createdAt);
      grid[day]?.[Math.floor(hour / HEATMAP_SLOT_HOURS)]?.push(scores.get(p.postId).multiple);
    }
    const counts = grid.map(r => r.map(c => c.length));
    const cells = grid.map(r => r.map(c => (c.length >= 2 ? median(c) : null)));
    const colored = cells.flat().filter(c => c !== null).length;
    return { baseline, scores, outlierRate, formats, heatmap: colored >= 4 ? { cells, counts } : null };
  }
  function highLikesThreshold(baseline) {
    const raw = baseline ? baseline.medianLikes * 5 : 0;
    if (raw < 10) return 10;
    const mag = 10 ** Math.floor(Math.log10(raw));
    return Math.round(raw / mag) * mag;
  }
  /** 热力图里表现最好的几个时段（跨 7 天取各段平均中位倍数），供「哪个时段最好」。 */
  function bestSlots(cells, count = 2) {
    const out = [];
    for (let s = 0; s < HEATMAP_SLOTS; s++) {
      const v = cells.map(r => r[s]).filter(x => typeof x === 'number');
      if (v.length) out.push({ slot: s, score: v.reduce((a, b) => a + b, 0) / v.length, days: v.length });
    }
    return out.sort((a, b) => b.score - a.score || a.slot - b.slot).slice(0, count);
  }
  const TWITTER_EPOCH = 1288834974657;
  function snowflakeMs(id) {
    if (!/^\d{1,20}$/.test(String(id))) return null;
    try { const ms = Number((BigInt(id) >> 22n) + BigInt(TWITTER_EPOCH)); return ms > TWITTER_EPOCH ? ms : null; } catch { return null; }
  }

  // ---------------- 检测（packages/detector + extension keyword-rules） ----------------
  const DCFG = {
    garbledHandle: { minLetterRun: 12, trailingDigits: 2, rareLetterCount: 2, maxConsonantRun: 4 },
    digitAnchorWeights: { digitCluster5: 2, alternation: 3, digitRatio: 1, minLength12: 1, noVowelLetters: 2, threshold: 3 },
    wordSalad: { minTokens: 5, maxTokens: 9, strongMinWords: 4, weakMinTokens: 4, weakMinWords: 2, weakMinSymbols: 2, weakMaxTokens: 12 },
    combo: { minNameEmoji: 2 },
    freshAccount: { maxAgeDays: 30, maxFollowers: 50, followRatio: 10 },
  };
  function applyDetectorConfig(raw) { // 词库包附带的 detector_config 覆写（只接受已知数字字段）
    if (!raw || typeof raw !== 'object') return;
    for (const [sec, vals] of Object.entries(raw)) {
      if (!DCFG[sec] || !vals || typeof vals !== 'object') continue;
      for (const [k, v] of Object.entries(vals)) if (k in DCFG[sec] && Number.isInteger(v) && v >= 0 && v <= 1e6) DCFG[sec][k] = v;
    }
  }
  const normalizeHandle = h => String(h || '').trim().replace(/^@+/, '').toLowerCase();

  // 变体映射：confusable → 部首正字 → 简体（后者覆盖前者，与上游 Map 写入顺序一致）
  const VARIANT = new Map();
  (function buildVariant() {
    const chars = Array.from(XS_DATA.variants.pairs);
    for (let i = 0; i + 1 < chars.length; i += 2) VARIANT.set(chars[i].codePointAt(0), chars[i + 1]);
    for (const [k, v] of Object.entries(XS_DATA.variants.multi)) VARIANT.set(k.codePointAt(0), v);
  })();
  function applyVariantMaps(value) {
    let prev = value;
    for (let r = 0; r < 3; r++) {
      let m = '';
      for (const ch of prev) m += VARIANT.get(ch.codePointAt(0)) ?? ch;
      if (m === prev) break;
      prev = m;
    }
    return prev;
  }
  const NORM_CACHE = new Map();
  function normalizeKeywordPhrase(value) {
    const c = NORM_CACHE.get(value);
    if (c !== undefined) return c;
    const out = applyVariantMaps(applyVariantMaps(value.trim()).normalize('NFKC').replace(/[\p{Cf}\u{FE00}-\u{FE0F}]/gu, ''))
      .replace(/[\p{Mn}\u{3164}\u{115F}\u{1160}]/gu, '').toLocaleLowerCase();
    if (NORM_CACHE.size >= 2048) NORM_CACHE.clear();
    NORM_CACHE.set(value, out);
    return out;
  }
  const textForMatch = v => normalizeKeywordPhrase(v).replace(/[\p{P}\p{S}\s]+/gu, '');
  function asciiWordRegExp(phrase) {
    const n = normalizeKeywordPhrase(phrase);
    if (!/^[a-z0-9][a-z0-9'&\-\s]*$/.test(n)) return null;
    const body = n.split(/\s+/).filter(Boolean).map(t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\W+');
    return new RegExp(`(?<![a-z0-9])${body}(?![a-z0-9])`, 'i');
  }
  /** 关键词规则：{id, phrase, source:'official'|'custom', category, terms?, maxGap?} → 带预编译匹配器 */
  function compileKeywordRules(rules) {
    return rules.map(r => {
      const needles = r.terms && r.terms.length ? r.terms.map(textForMatch) : null;
      return { ...r, needles, phraseText: textForMatch(r.phrase), ascii: needles ? null : asciiWordRegExp(r.phrase) };
    }).filter(r => r.needles || r.ascii || r.phraseText);
  }
  function orderedMatch(haystack, needles, maxGap) {
    let ends = [];
    let i = haystack.indexOf(needles[0]);
    while (i >= 0) { ends.push(i + needles[0].length); i = haystack.indexOf(needles[0], i + 1); }
    for (const n of needles.slice(1)) {
      const next = new Set();
      for (const pe of ends) {
        let j = haystack.indexOf(n, pe);
        while (j >= 0 && j - pe <= maxGap) { next.add(j + n.length); j = haystack.indexOf(n, j + 1); }
      }
      if (!next.size) return false;
      ends = [...next];
    }
    return ends.length > 0;
  }
  const FIELD_LABELS = ['昵称', '账号', '正文', '简介'];
  /** 返回首个命中的 {rule, field}；字段顺序昵称/账号/正文/简介，与上游一致 */
  function matchKeywords(input, compiled) {
    const fields = [input.displayName, input.handle, input.text, input.bio];
    const prepared = fields.map(v => {
      if (!v) return null;
      const normalized = normalizeKeywordPhrase(v);
      return { normalized, compact: normalized.replace(/[\p{P}\p{S}\s]+/gu, '') };
    });
    for (const rule of compiled) {
      for (let f = 0; f < 4; f++) {
        const p = prepared[f];
        if (!p) continue;
        const hit = rule.needles ? orderedMatch(p.compact, rule.needles, rule.maxGap ?? 12)
          : rule.ascii ? rule.ascii.test(p.normalized) : p.compact.includes(rule.phraseText);
        if (hit) {
          // 官方短词（≤2 字）首个命中在简介里不算（上游 0.18 降误伤）
          if (f === 3 && rule.source === 'official' && rule.phraseText.length <= 2) break;
          return { rule, field: f };
        }
      }
    }
    return null;
  }

  // --- 启发式（heuristics.ts） ---
  const WORD_SALAD_TOKEN_RE = /^[a-z]{2,12}$/;
  const WORD_SALAD_SYMBOL_RE = /^[\p{S}]{1,3}$/u;
  const WORD_SALAD_TRAFFIC_HINT_RE = /主页|简介|牵线|福利|同城|上门|全国|空降|约炮|约啪|私信|私聊|私我/i;
  function wordSaladShapeStrength(text) {
    const t = text?.trim();
    if (!t) return null;
    const tokens = t.split(/\s+/).filter(Boolean);
    const c = DCFG.wordSalad;
    if (tokens.length < c.weakMinTokens || tokens.length > c.weakMaxTokens) return null;
    let words = 0, symbols = 0;
    for (const tok of tokens) {
      if (WORD_SALAD_TOKEN_RE.test(tok)) { words++; continue; }
      if (WORD_SALAD_SYMBOL_RE.test(tok)) { symbols++; continue; }
      return null;
    }
    if (words >= c.strongMinWords && symbols >= 1 && tokens.length <= c.maxTokens) return 'strong';
    if (words >= c.weakMinWords && symbols >= c.weakMinSymbols) return 'weak';
    return null;
  }
  const isWordSaladShape = t => wordSaladShapeStrength(t) === 'strong';
  function maxConsonantRun(h) { let max = 0, run = 0; for (const ch of h) { if (/[aeiou]/.test(ch)) run = 0; else { run++; max = Math.max(max, run); } } return max; }
  function isGarbledBatchHandle(handle) {
    const n = normalizeHandle(handle), g = DCFG.garbledHandle;
    if (!new RegExp(`^[a-z]{${g.minLetterRun},}\\d{0,${g.trailingDigits}}$`).test(n)) return false;
    const rare = (n.match(/[jqvxz]/g) || []).length;
    return rare >= g.rareLetterCount && maxConsonantRun(n) >= g.maxConsonantRun;
  }
  function isDigitPatternBatchHandle(handle) {
    const n = normalizeHandle(handle);
    if (!n || !/\d/.test(n)) return false;
    const w = DCFG.digitAnchorWeights;
    let s = 0;
    const clusters = n.match(/\d+/g) || [];
    if (Math.max(...clusters.map(d => d.length)) >= 5) s += w.digitCluster5;
    if (/^(?:[a-z]\d){4,}$|^(?:\d[a-z]){4,}$/.test(n)) s += w.alternation;
    if (clusters.reduce((a, d) => a + d.length, 0) / n.length > 0.45) s += w.digitRatio;
    if (n.length >= 12) s += w.minLength12;
    const letters = n.replace(/\d+/g, '');
    if (letters.length >= 5 && !/[aeiou]/.test(letters)) s += w.noVowelLetters;
    return s >= w.threshold;
  }
  const hasBatchHandleAnchor = h => isGarbledBatchHandle(h) || isDigitPatternBatchHandle(h);
  const PORN_BAIT_FU_RE = /福不黑|(?:批评|评价|点评|看看|欣赏|指导)(?:一下)?我的福|我的福(?:嘛|呢)|福利(?:在主页|在简介|已备好|自取)/;
  const EROGENOUS_MARKERS = [
    [/涩|色色/, '涩'], [/没[我她你他]骚|比[我她你他][^。]{0,8}骚/, '骚'], [/玩[得的]{1,2}更?开/, '玩得开'],
    [/顶不住/, '顶不住'], [/主页能打/, '主页能打'], [/🍑|🍒|🍆|💧|💋|🌹|✈️/u, '擦边emoji'],
  ];
  const EMOJI_CHAR_RE = /\p{Extended_Pictographic}/gu;
  const EMOJI_SEQUENCE_RE = /\p{Extended_Pictographic}[\u{FE0E}\u{FE0F}\u{200D}]*/gu;
  const LEFTOVER_SYMBOL_RE = /[\p{S}\u{200B}-\u{200F}\u{2060}\u{FEFF}\s]/gu;
  const URL_STRIP_RE = /https?:\/\/\S+|\b[\w-]+(?:\.[\w-]+)+\/\S*/gi;
  const REPEATED_CHAR_RE = /([^\s\p{P}\p{S}])\1{3,}/u;
  const countEmoji = t => (t.match(EMOJI_CHAR_RE) || []).length;
  const isPureEmojiText = t => countEmoji(t) > 0 && t.replace(EMOJI_SEQUENCE_RE, '').replace(LEFTOVER_SYMBOL_RE, '').trim() === '';
  const hasRepeatedChars = t => REPEATED_CHAR_RE.test(t.replace(URL_STRIP_RE, ' '));
  const fieldsOf = input => [input.text, input.bio].filter(v => typeof v === 'string' && v.length > 0);

  const H = {};
  H.pornBaitZh = { id: 'porn-bait-zh', check(input) {
    const text = [input.text, input.bio].filter(Boolean).join('\n');
    if (!text) return null;
    if (PORN_BAIT_FU_RE.test(text)) return '「福利」引流域黄推话术';
    const hits = [];
    for (const [re, label] of EROGENOUS_MARKERS) if (re.test(text)) { hits.push(label); if (hits.length >= 2) return `擦边引流组合话术（${hits.join('+')}）`; }
    return null;
  } };
  H.weakSignalCombo = { id: 'weak-signal-combo', check(input) {
    if (!hasBatchHandleAnchor(input.handle)) return null;
    const ev = [], fields = fieldsOf(input);
    if (fields.length) {
      const marker = EROGENOUS_MARKERS.find(([re]) => fields.some(f => re.test(f)));
      if (marker) ev.push(`擦边特征（${marker[1]}）`); else if (fields.some(isPureEmojiText)) ev.push('纯 emoji 正文');
      if (fields.some(isWordSaladShape)) ev.push('英文单词沙拉形状');
      else if (fields.some(f => wordSaladShapeStrength(f) === 'weak')) ev.push('英文单词沙拉弱形状');
      if (fields.some(hasRepeatedChars)) ev.push('重复灌水字符');
    }
    const ne = countEmoji(input.displayName?.trim() ?? '');
    if (ev.length && ne >= DCFG.combo.minNameEmoji) ev.push(`装饰昵称（${ne} 个 emoji）`);
    return ev.length ? `批量注册特征 + ${ev.join(' + ')}` : null;
  } };
  function isFreshThrowawayAccount(author, observedAt) {
    const c = DCFG.freshAccount;
    if (!author || typeof author.createdAt !== 'number' || typeof author.followers !== 'number') return null;
    const ageDays = (observedAt - author.createdAt) / DAY_MS;
    if (ageDays < 0 || ageDays > c.maxAgeDays || author.followers > c.maxFollowers) return null;
    const followHeavy = typeof author.following === 'number' && author.following >= c.followRatio * Math.max(author.followers, 1);
    if (author.defaultAvatar !== true && !followHeavy) return null;
    return { ageDays: Math.floor(ageDays), followers: author.followers };
  }
  H.freshAccountCombo = { id: 'fresh-account-combo', check(input) {
    if (hasBatchHandleAnchor(input.handle)) return null;
    const anchor = isFreshThrowawayAccount(input.author, input.observedAt ?? Date.now());
    if (!anchor) return null;
    const ev = [], fields = fieldsOf(input);
    const marker = EROGENOUS_MARKERS.find(([re]) => fields.some(f => re.test(f)));
    if (marker) ev.push(`擦边特征（${marker[1]}）`); else if (fields.some(isPureEmojiText)) ev.push('纯 emoji 正文');
    if (fields.some(isWordSaladShape)) ev.push('英文单词沙拉形状');
    const pt = [input.displayName, input.bio].filter(Boolean).join('\n');
    if (pt && WORD_SALAD_TRAFFIC_HINT_RE.test(pt)) ev.push('昵称 / 简介引流隐语');
    return ev.length ? `新注册小号（${anchor.ageDays} 天、${anchor.followers} 粉丝）+ ${ev.join(' + ')}` : null;
  } };
  const PAYLOAD_DIGITS_RE = /(?<![\d.])\d{11,}(?![\d.])/;
  const CONTACT_HINT_RE = /看我简介|看简介|我主页|私信|加我|威信|微信|薇信|vx|vx号|wx|tg|telegram|看头像/i;
  const normalizedContactPayload = v => v.normalize('NFKC').replace(/\p{Cf}/gu, '').replace(URL_STRIP_RE, ' ').replace(/(?<=\d)[\s\p{P}\p{S}]*(?=\d)/gu, '');
  H.contactNumberBait = { id: 'contact-number-bait', check(input) {
    if (!PAYLOAD_DIGITS_RE.test(normalizedContactPayload(input.text ?? ''))) return null;
    const hints = [input.text, input.bio, input.displayName].filter(Boolean).join('\n').normalize('NFKC').replace(/\p{Cf}/gu, '');
    return CONTACT_HINT_RE.test(hints) ? '正文数字载荷（≥11 位）+ 简介钩子话术' : null;
  } };
  H.profileInvitation = { id: 'keyword:profile:adult-invitation', check(input) {
    const raw = input.displayName;
    if (!raw || raw.length > 160) return null;
    const name = normalizeKeywordPhrase(raw).replace(/[\p{P}\p{S}\s]+/gu, '');
    if (/警惕|谨防|举报|曝光|辟谣|反诈|不要信|别信|不要看|别看|拒绝|不找|不约|不招/.test(name)) return null;
    const cta = /(?:看|见)(?:我)?(?:简介|主页|置顶)/.test(name);
    const partner = /(?:找|招|寻|约)(?:个|位)?单(?:男|女)/.test(name);
    const coded = /🈷/u.test(raw);
    let pair = null;
    if (partner && cta) pair = '招揽单男/单女 + 资料导流';
    else if (coded && /(?:真实|线下)(?:约见|见面)/.test(name)) pair = '🈷暗号 + 真实/线下约见';
    else if (coded && cta && /(?:想|求)月|月主人|真实月|线下月/.test(name)) pair = '🈷招揽组合 + 资料导流';
    return pair ? `命中官方规则：${pair} · 昵称` : null;
  } };
  H.mentionInvitation = { id: 'keyword:profile:mention-invitation', check(input) {
    const raw = input.text;
    if (!raw || raw.length > 240 || /[“”「」『』«»"‘’]/u.test(raw)) return null;
    const text = raw.normalize('NFKC');
    const mentions = [...text.matchAll(/(?<![a-z0-9_@])@([a-z0-9_]{1,15})(?![a-z0-9_])/gi)];
    if (!mentions.some(m => m[1].toLowerCase() !== String(input.handle).toLowerCase())) return null;
    const body = normalizeKeywordPhrase(text.replace(/(?<![a-z0-9_@])@[a-z0-9_]{1,15}(?![a-z0-9_])/gi, '')).replace(/[\p{P}\p{S}\s]/gu, '');
    if (/引用|这句话|话术|广告|垃圾|举报|反诈|骗子|别信|不要信|谎称|造谣|辟谣/.test(body)) return null;
    if (!/^(?:她|他)(?:也|真)?太[涩色骚]了[a-z0-9]{0,6}我(?:真|真的|实在)?(?:顶不住|受不了)[a-z0-9]{0,6}$/u.test(body)) return null;
    return '命中官方规则：擦边招徕表述 + 第三方账号提及 · 正文';
  } };
  // 站外引流评论：推某平台某博主/作品（例：「都上热搜了，这姑娘快 手叫《xx》作品全是…真6啊」）
  const SEP = '[\\s\\p{P}\\p{S}\\p{Cf}]{0,3}';
  const PLAT_SPACED_RE = new RegExp(['快手', '抖音', '斗音', '抖阴', '小红书', '红薯', '视频号', '某音', '某手', 'b站'].map(w => [...w].join('[\\s\\p{P}\\p{S}\\p{Cf}]{1,3}')).join('|'), 'iu');
  const PLAT_RE = new RegExp(['快手', '抖音', '斗音', '抖阴', '某音', '某手', '小红书', '红薯', '视频号', 'b站', '哔哩', '微博', '推特外', '🎵'].map(w => [...w].join(SEP)).join('|'), 'iu');
  const DRAIN_NAME_RE = /《[^》]{1,20}》|(?:叫|(?<!热)搜索?|账号|id[:：]?)\s*[「“"']?[\p{L}\p{N}]{2,12}|作品|主页|直播间/iu;
  const DRAIN_HYPE_RE = /热搜|真6|真牛|太6|绝了|太顶|顶不住|这姑娘|这妹子|小姐姐|这女的|主人|遥控|任务|剧情|尺度|福利|全集|合集|一期|每期|大胆|刺激|上头/u;
  const DRAIN_SKIP_RE = /举报|骗子|反诈|别信|不要信|广告号|引流号|水军|拉黑|屏蔽/u;
  H.offsiteDrain = { id: 'offsite-drain', check(input) {
    const raw = input.text;
    if (!raw || raw.length > 280) return null;
    const t = raw.normalize('NFKC');
    if (DRAIN_SKIP_RE.test(t) || !PLAT_RE.test(t)) return null;
    const spaced = PLAT_SPACED_RE.test(t);
    const name = DRAIN_NAME_RE.test(t), hype = (t.match(new RegExp(DRAIN_HYPE_RE.source, 'gu')) || []).length;
    if ((spaced && (name || hype)) || (name && hype >= 1 && /《|叫|(?<!热)搜/.test(t)) || (name && hype >= 2)) return '站外平台引流（推博主/作品' + (spaced ? '，平台名拆字躲审核' : '') + '）';
    return null;
  } };
  // 评论区 @第三方 引流模板（例：「比她好看的没她听话，比她听话的没她好看 @ChangRosy382152」）
  const MENTION_RE = /(?<![a-z0-9_@])@([a-z0-9_]{1,15})(?![a-z0-9_])/gi;
  const replySkeleton = t => String(t || '').normalize('NFKC').replace(URL_STRIP_RE, ' ').replace(MENTION_RE, ' ').replace(/[\p{P}\p{S}\p{Cf}\s\p{Extended_Pictographic}]/gu, '').toLowerCase();
  const isNameDigitsHandle = h => /^[a-z]{4,15}\d{4,8}$/.test(normalizeHandle(h));
  const COMPARE_TEMPLATE_RE = /比(?:她|他|我|你)[\p{L}]{1,6}的没(?:她|他|我|你)[\p{L}]{1,6}/u;
  const PRAISE_LURE_RE = /(?:她|他|这个|这位|这妹|姐姐|妹妹|宝宝)[\p{L}]{0,6}(?:好看|漂亮|好美|真美|乖|听话|身材|骚|涩|色|可爱|顶|绝)/u;
  H.mentionTemplate = { id: 'mention-template', check(input) {
    const raw = input.text;
    if (!raw || raw.length > 200) return null;
    const t = raw.normalize('NFKC');
    const self = String(input.handle || '').toLowerCase();
    const all = [...t.matchAll(MENTION_RE)].map(m => m[1].toLowerCase());
    const others = all.filter(h => h !== self && h !== String(input.replyTo || '').toLowerCase());
    const body = replySkeleton(t);
    if (!body || body.length > 40 || DRAIN_SKIP_RE.test(body)) return null;
    if (COMPARE_TEMPLATE_RE.test(body) && (others.length || all.includes(self))) return '评论区 @第三方账号 引流模板（「比她…的没她…」）';
    if (others.length && isNameDigitsHandle(input.handle) && body.length <= 24 && PRAISE_LURE_RE.test(body)) return '批量号（名字+数字）+ 夸人短句 @第三方账号 引流';
    return null;
  } };
  const RUNTIME_HEURISTICS = [H.weakSignalCombo, H.freshAccountCombo, H.contactNumberBait, H.offsiteDrain, H.mentionTemplate];
  const HOT_LIST_HEURISTICS = [H.pornBaitZh, H.contactNumberBait];

  // --- 社区指纹（fingerprint.ts / simhash.ts） ---
  const FP_URL_RE = /\b(?:https?:\/\/|www\.)\S+|\b[\w-]+(?:\.[\w-]+)+(?:\/\S*)?/gi;
  const normalizeForFingerprint = t => t.toLowerCase().replace(FP_URL_RE, 'fsurl').replace(/@[A-Za-z0-9_]{1,15}/g, 'fsmention').replace(/[^\p{L}\p{N}]/gu, '');
  const STOP_CHARS = new Set('的了是在我你他她它们有和就都而及与着或也不很还没什吗嘛啊吧呢');
  const STOP_WORDS_EN = new Set('a an am is are was were be been being the and or of to for with in on at by from it he she we you me my your this that these those not so but as if then than'.split(' '));
  const isStopOnly = g => STOP_WORDS_EN.has(g) || [...g].every(ch => STOP_CHARS.has(ch));
  function ngramsOf(n) { const g = []; for (let k = 2; k <= 4; k++) for (let i = 0; i <= n.length - k; i++) g.push(n.slice(i, i + k)); return g; }
  const MASK_64 = 0xffffffffffffffffn;
  function hashTokenLegacy(tok) { let h = 0x35b5e5a7n; for (let i = 0; i < tok.length; i++) { h ^= BigInt(tok.charCodeAt(i)) * 0x100000001b3n; h = (h >> 8n) | (h << 56n); } return h & MASK_64; }
  function hashTokenV1(tok) {
    let h = 0xcbf29ce484222325n;
    for (let i = 0; i < tok.length; i++) { h ^= BigInt(tok.charCodeAt(i)); h = (h * 0x100000001b3n) & MASK_64; }
    h = ((h ^ (h >> 30n)) * 0xbf58476d1ce4e5b9n) & MASK_64;
    h = ((h ^ (h >> 27n)) * 0x94d049bb133111ebn) & MASK_64;
    return (h ^ (h >> 31n)) & MASK_64;
  }
  function voteBits(tokens, hash) {
    if (!tokens.length) return null;
    const counts = new Map();
    for (const t of tokens) counts.set(t, (counts.get(t) || 0) + 1);
    const bits = new Array(64).fill(0);
    for (const [tok, c] of counts) {
      const w = Math.min(c, 8), h = hash(tok);
      for (let b = 0; b < 64; b++) bits[b] += ((h >> BigInt(b)) & 1n) ? w : -w;
    }
    let r = 0n;
    for (let b = 63; b >= 0; b--) r = (r << 1n) | (bits[b] > 0 ? 1n : 0n);
    return r;
  }
  function fingerprintText(text) {
    const n = normalizeForFingerprint(text);
    if (n.length < 12) return null;
    const v = voteBits(ngramsOf(n), hashTokenLegacy);
    return v === null ? null : v.toString(16).padStart(16, '0');
  }
  function fingerprintTextV1(text) {
    const n = normalizeForFingerprint(text.normalize('NFKC'));
    if (n.length < 8) return null;
    const grams = ngramsOf(n).filter(g => !isStopOnly(g));
    if (grams.length < 12) return null;
    const v = voteBits(grams, hashTokenV1);
    return v === null ? null : ((v & 0x0fffffffffffffffn) | (3n << 60n)).toString(16).padStart(16, '0');
  }
  function hamming(a, b) { let d = a ^ b, c = 0; while (d) { d &= d - 1n; c++; } return c; }
  /** fpIndex: {set:Set<hex>, bits:[[BigInt, hex, isV1]]} */
  function matchFingerprint(text, fpIndex) {
    if (!text || !fpIndex || !fpIndex.set.size) return null;
    const v0 = fingerprintText(text), v1 = fingerprintTextV1(text);
    if (v0 && fpIndex.set.has(v0)) return { hex: v0, exact: true };
    if (v1 && fpIndex.set.has(v1)) return { hex: v1, exact: true };
    const b0 = v0 ? BigInt('0x' + v0) : null, b1 = v1 ? BigInt('0x' + v1) : null;
    if (b0 === null && b1 === null) return null;
    for (const [bits, hex, isV1] of fpIndex.bits) {
      const local = isV1 ? b1 : b0;
      if (local !== null && hamming(local, bits) <= 2) return { hex, exact: false };
    }
    return null;
  }
  function buildFpIndex(hexes) {
    const set = new Set(hexes.filter(h => /^[0-9a-f]{16}$/i.test(h)));
    return { set, bits: [...set].map(h => [BigInt('0x' + h), h, h.startsWith('3')]) };
  }

  /**
   * 统一检测（对齐上游 detection-pipeline 的运行时分层）：
   * 白名单豁免 → 社区名单（handle / x_user_id）→ 社区指纹（仅「大扫除」）→ 关键词词库 → 组合层启发式。
   * 返回 {reason, ruleId, source} 或 null。
   */
  function detectSpam(input, ctx) {
    const handle = normalizeHandle(input.handle);
    if (!handle) return null;
    if (ctx.whitelist && ctx.whitelist.has(handle)) return null;
    if (ctx.list) {
      const hit = ctx.list.byHandle.get(handle) || (input.uid && ctx.list.byUid.get(String(input.uid)));
      if (hit) return { source: 'community-list', ruleId: 'list', reason: '社区名单命中' + (hit.cat ? `（${CATEGORY_NAMES[hit.cat] || hit.cat}）` : '') };
    }
    if (ctx.deepClean && ctx.fp) {
      const text = input.text?.trim() ? input.text : input.bio;
      const m = matchFingerprint(text, ctx.fp);
      if (m) return { source: 'fingerprint', ruleId: m.exact ? 'community-fingerprint' : 'community-fingerprint-sim', reason: m.exact ? '已知垃圾模板 · 社区指纹命中' : '已知垃圾模板 · 话术变体（SimHash）' };
    }
    const full = { ...input, handle };
    if (ctx.keywords && ctx.keywords.length) {
      const m = matchKeywords(full, ctx.keywords);
      if (m) {
        const base = m.rule.source === 'custom' ? `命中你的关键词：${m.rule.phrase}` : `命中官方规则：${m.rule.phrase}`;
        return { source: 'heuristic', ruleId: 'keyword:' + m.rule.id, reason: `${base} · ${FIELD_LABELS[m.field]}` };
      }
    }
    const extra = ctx.adult ? [H.profileInvitation, H.mentionInvitation] : [];
    for (const rule of [...extra, ...RUNTIME_HEURISTICS]) {
      let r = null;
      try { r = rule.check(full); } catch (e) { r = null; }
      if (r) return { source: 'heuristic', ruleId: rule.id, reason: rule.id.startsWith('keyword:') ? r : `启发式：${r}` };
    }
    return null;
  }
  const CATEGORY_NAMES = { copy_paste: '复制粘贴/模板号', other: '其他', scam_phishing: '诈骗钓鱼', adult_gray_traffic: '黄推引流', bot_spam: '机器人', ai_slop: 'AI 灌水' };
  function isHotListExcluded(input) {
    if (input.sensitive) return true;
    for (const r of HOT_LIST_HEURISTICS) if (r.check({ ...input, handle: normalizeHandle(input.handle) })) return true;
    return false;
  }

  // ---------------- Markdown → X 文章（compose/markdown-article.ts） ----------------
  const MD_CJK = /[\u2e80-\u9fff\uf900-\ufaff\uff00-\uffef\u3000-\u303f]/;
  const escapeHtml = v => v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  function mdSafeUrl(raw) { const u = raw.trim().replace(/^<|>$/g, ''); return /^(https?:\/\/|mailto:)/i.test(u) ? u : null; }
  function inlineFormat(html) {
    return html
      .replace(/\*\*\*(?=\S)([\s\S]*?\S)\*\*\*/g, '<strong><em>$1</em></strong>')
      .replace(/\*\*(?=\S)([\s\S]*?\S)\*\*/g, '<strong>$1</strong>')
      .replace(/__(?=\S)([\s\S]*?\S)__/g, '<strong>$1</strong>')
      .replace(/~~(?=\S)([\s\S]*?\S)~~/g, '<s>$1</s>')
      .replace(/(^|[^*\w])\*(?=[^\s*])([^*\n]*?[^\s*])\*(?!\*)/g, '$1<em>$2</em>')
      .replace(/(^|[^\w])_(?=[^\s_])([^_\n]*?[^\s_])_(?![\w])/g, '$1<em>$2</em>');
  }
  function inlineToHtml(source, onLocalImage) {
    const slots = [];
    const hold = html => { slots.push(html); return `\ue000${slots.length - 1}\ue001`; };
    let text = source.replace(/[\ue000\ue001]/g, '');
    text = text.replace(/`([^`]+)`/g, (_m, code) => hold(escapeHtml(code)));
    text = text.replace(/!\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g, (_m, alt, src) => {
      const url = mdSafeUrl(src), label = `🖼 ${alt.trim() || '图片'}`;
      if (url) return hold(`<a href="${escapeHtml(url)}">${escapeHtml(label)}</a>`);
      return hold(escapeHtml(onLocalImage ? onLocalImage(alt, src) : label));
    });
    text = text.replace(/!\[\[([^\]]+)\]\]/g, (_m, raw) => {
      const parts = raw.split('|'), src = (parts[0] || '').trim(), alt = (parts[1] || '').trim();
      if (!/\.(?:png|jpe?g|gif|webp|avif|bmp|svg)$/i.test(src)) return _m;
      if (onLocalImage) return hold(escapeHtml(onLocalImage(alt, src)));
      return hold(escapeHtml(`🖼 ${alt || src.split(/[\\/]/).pop() || '图片'}`));
    });
    text = text.replace(/\[([^\]]+)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g, (_m, label, href) => {
      const url = mdSafeUrl(href), inner = inlineFormat(escapeHtml(label));
      return hold(url ? `<a href="${escapeHtml(url)}">${inner}</a>` : inner);
    });
    text = text.replace(/<(https?:\/\/[^>\s]+)>/g, (_m, href) => hold(`<a href="${escapeHtml(href)}">${escapeHtml(href)}</a>`));
    let html = inlineFormat(escapeHtml(text));
    return html.replace(/\ue000(\d+)\ue001/g, (_m, i) => slots[Number(i)] ?? '');
  }
  const mdPlain = html => html.replace(/<br>/g, '\n').replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&');
  function joinLines(lines) {
    let out = '';
    for (const raw of lines) {
      const hard = /( {2,}|\\)$/.test(raw);
      const line = raw.replace(/( {2,}|\\)$/, '').trim();
      if (!out) out = line;
      else if (out.endsWith('\n')) out += line;
      else if (MD_CJK.test(out.slice(-1)) || MD_CJK.test(line.charAt(0))) out += line;
      else out += ` ${line}`;
      if (hard) out += '\n';
    }
    return out;
  }
  const mdParagraph = (lines, cb) => joinLines(lines).split('\n').map(p => inlineToHtml(p, cb)).join('<br>');
  const MD_FENCE = /^\s{0,3}(`{3,}|~{3,})/, MD_HEADING = /^\s{0,3}(#{1,6})\s+(.*?)\s*#*\s*$/, MD_HR = /^\s{0,3}((\*\s*){3,}|(-\s*){3,}|(_\s*){3,})$/;
  const MD_QUOTE = /^\s{0,3}>\s?(.*)$/, MD_LIST = /^(\s*)([-*+]|\d{1,9}[.)])\s+(.*)$/, MD_TABLE_SEP = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/;
  const mdSplitRow = line => line.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map(c => c.trim().replace(/\\\|/g, '|'));
  function stripFrontmatter(lines) {
    if (lines[0]?.trim() !== '---') return { title: null, rest: lines };
    const end = lines.findIndex((l, i) => i > 0 && /^(---|\.\.\.)\s*$/.test(l));
    if (end < 0) return { title: null, rest: lines };
    let title = null;
    for (const l of lines.slice(1, end)) { const m = /^title\s*:\s*(.+)$/i.exec(l.trim()); if (m) title = m[1].trim().replace(/^["']|["']$/g, ''); }
    return { title, rest: lines.slice(end + 1) };
  }
  function markdownToArticle(source) {
    const all = source.replace(/\r\n?/g, '\n').replace(/\t/g, '    ').split('\n');
    const front = stripFrontmatter(all);
    let title = front.title;
    const lines = front.rest, blocks = [], images = [];
    const collect = (alt, src) => { images.push({ index: images.length + 1, src: src.trim(), alt: alt.trim() }); return `🖼 图片 ${images.length}：${src.trim()}${alt.trim() ? ' · ' + alt.trim() : ''}`; };
    let i = 0, sawContent = false;
    const isBlank = l => l === undefined || l.trim() === '';
    const startsBlock = (l, next) => MD_FENCE.test(l) || MD_HEADING.test(l) || MD_HR.test(l) || MD_QUOTE.test(l) || MD_LIST.test(l) || (l.includes('|') && next !== undefined && MD_TABLE_SEP.test(next));
    while (i < lines.length) {
      const line = lines[i];
      if (isBlank(line)) { i++; continue; }
      const fence = MD_FENCE.exec(line);
      if (fence) {
        const marker = fence[1], code = [];
        i++;
        while (i < lines.length && !lines[i].trim().startsWith(marker)) code.push(lines[i++]);
        i++;
        const indent = Math.min(...code.filter(l => l.trim()).map(l => /^ */.exec(l)[0].length));
        const body = code.map(l => l.slice(Number.isFinite(indent) ? indent : 0)).map(l => {
          const lead = /^ */.exec(l)[0].length;
          return '&nbsp;'.repeat(lead) + escapeHtml(l.slice(lead));
        }).join('<br>');
        if (body.trim()) blocks.push(`<blockquote>${body}</blockquote>`);
        sawContent = true; continue;
      }
      const heading = MD_HEADING.exec(line);
      if (heading) {
        const level = heading[1].length, text = heading[2];
        i++;
        if (level === 1 && !sawContent && title === null) { title = mdPlain(inlineToHtml(text)).trim(); continue; }
        const inner = inlineToHtml(text, collect);
        blocks.push(level <= 2 ? `<h1>${inner}</h1>` : level === 3 ? `<h2>${inner}</h2>` : `<p><strong>${inner}</strong></p>`);
        sawContent = true; continue;
      }
      if (MD_HR.test(line)) { blocks.push('<p>———</p>'); i++; sawContent = true; continue; }
      if (MD_QUOTE.test(line)) {
        const groups = [[]];
        while (i < lines.length && MD_QUOTE.test(lines[i])) {
          const inner = MD_QUOTE.exec(lines[i])[1];
          if (inner.trim() === '') groups.push([]); else groups[groups.length - 1].push(inner.replace(/^#{1,6}\s+/, ''));
          i++;
        }
        for (const g of groups) if (g.length) blocks.push(`<blockquote>${mdParagraph(g, collect)}</blockquote>`);
        sawContent = true; continue;
      }
      if (MD_LIST.test(line)) {
        const ordered = /\d/.test(MD_LIST.exec(line)[2]), items = [];
        while (i < lines.length) {
          const cur = lines[i], item = MD_LIST.exec(cur);
          if (item) {
            if (/\d/.test(item[2]) !== ordered && items.length > 0 && item[1].length === 0) break;
            items.push([item[3].replace(/^\[ \]\s+/, '☐ ').replace(/^\[[xX]\]\s+/, '☑ ')]);
            i++;
          } else if (!isBlank(cur) && /^\s{2,}/.test(cur) && items.length) { items[items.length - 1].push(cur); i++; }
          else if (isBlank(cur) && MD_LIST.test(lines[i + 1] ?? '')) i++;
          else break;
        }
        const tag = ordered ? 'ol' : 'ul';
        blocks.push(`<${tag}>${items.map(it => `<li>${mdParagraph(it, collect)}</li>`).join('')}</${tag}>`);
        sawContent = true; continue;
      }
      if (line.includes('|') && MD_TABLE_SEP.test(lines[i + 1] ?? '')) {
        const head = mdSplitRow(line);
        i += 2;
        blocks.push(`<p><strong>${head.map(c => inlineToHtml(c, collect)).join(' | ')}</strong></p>`);
        while (i < lines.length && lines[i].includes('|') && !isBlank(lines[i])) { blocks.push(`<p>${mdSplitRow(lines[i]).map(c => inlineToHtml(c, collect)).join(' | ')}</p>`); i++; }
        sawContent = true; continue;
      }
      const para = [];
      while (i < lines.length && !isBlank(lines[i]) && (para.length === 0 || !startsBlock(lines[i], lines[i + 1]))) { para.push(lines[i]); i++; }
      blocks.push(`<p>${mdParagraph(para, collect)}</p>`);
      sawContent = true;
    }
    return { title: title && title.length ? title.slice(0, 100) : null, html: blocks.join(''), text: blocks.map(mdPlain).join('\n'), images };
  }
  function looksLikeMarkdown(text) {
    if (!text || text.length > 200000) return false;
    const lines = text.replace(/\r\n?/g, '\n').split('\n');
    let block = 0;
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i];
      if (MD_HEADING.test(l) || MD_FENCE.test(l) || MD_QUOTE.test(l) || /^\s*([-*+]|\d{1,9}[.)])\s+\S/.test(l) || (l.includes('|') && MD_TABLE_SEP.test(lines[i + 1] ?? ''))) block++;
    }
    if (block >= 1 && lines.length >= 2) return true;
    if (MD_HEADING.test(lines[0] ?? '') || MD_FENCE.test(lines[0] ?? '')) return true;
    return /\[[^\]]+\]\(https?:\/\/[^)\s]+\)|\*\*[^*\n]+\*\*|~~[^~\n]+~~/.test(text);
  }
  const htmlHasStructure = html => /<(h[1-6]|ul|ol|li|blockquote|strong|b|em|i|a\s|table)\b/i.test(html);
  function textStats(text) {
    const cjk = (text.match(/[\u3400-\u9fff\uf900-\ufaff]/g) || []).length;
    const words = (text.replace(/[\u3400-\u9fff\uf900-\ufaff]/g, ' ').match(/[A-Za-z0-9][\w'’-]*/g) || []).length;
    return { cjk, words, minutes: Math.max(1, Math.round(cjk / 400 + words / 200)) };
  }
  /** 文章本机备份：同一篇 10 分钟内覆盖最新版，每篇 5 版，最多 30 篇（schedule-store.reduceBackups） */
  function reduceBackups(list, id, version) {
    const markdown = version.markdown.slice(0, 200000);
    if (!markdown.trim() && !version.title.trim()) return list;
    const cur = list.find(b => b.id === id);
    const versions = cur ? [...cur.versions] : [];
    const latest = versions[0];
    if (latest && latest.markdown === markdown && latest.title === version.title) return list;
    const entry = { ...version, markdown };
    if (latest && version.savedAt - latest.savedAt < 10 * 60e3) versions[0] = entry; else versions.unshift(entry);
    return [{ id, versions: versions.slice(0, 5) }, ...list.filter(b => b.id !== id)].slice(0, 30);
  }
  /** X 计字（twitter-text v3 简化版）：CJK/emoji 算 2，链接 23，上限 280 */
  function tweetLength(text) {
    let len = 0;
    const rest = text.replace(/https?:\/\/\S+/g, () => { len += 23; return ''; });
    for (const ch of rest) {
      const c = ch.codePointAt(0);
      len += (c <= 4351 || (c >= 8192 && c <= 8205) || (c >= 8208 && c <= 8223) || (c >= 8242 && c <= 8247)) ? 1 : 2;
    }
    return len;
  }

  // ---------------- 发帖节奏（compose/schedule-slots.ts） ----------------
  const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6];
  const DEFAULT_SCHEDULE = {
    windows: [
      { id: 'w1', days: ALL_DAYS, start: '09:00', end: '10:00', perHour: 1 },
      { id: 'w2', days: ALL_DAYS, start: '12:00', end: '13:00', perHour: 1 },
      { id: 'w3', days: ALL_DAYS, start: '18:00', end: '19:00', perHour: 1 },
      { id: 'w4', days: ALL_DAYS, start: '21:00', end: '22:00', perHour: 1 },
    ],
    minGapMinutes: 15, leadMinutes: 10, randomize: true, horizonDays: 14,
  };
  function parseClock(v) {
    if (typeof v !== 'string') return null;
    const m = /^(\d{1,2}):(\d{2})$/.exec(v.trim());
    if (!m) return null;
    const h = +m[1], mi = +m[2];
    return h > 23 || mi > 59 ? null : h * 60 + mi;
  }
  const parseClockEnd = v => (v === '24:00' ? 1440 : parseClock(v));
  const pad2 = n => String(n).padStart(2, '0');
  const formatClock = m => (m >= 1440 ? '24:00' : `${pad2(Math.floor(m / 60))}:${pad2(m % 60)}`);
  function normalizeSchedule(raw) {
    const b = DEFAULT_SCHEDULE;
    if (!raw || typeof raw !== 'object') return JSON.parse(JSON.stringify(b));
    const pick = (v, opts, f) => (opts.includes(Number(v)) ? Number(v) : f);
    const ids = new Set();
    const windows = (Array.isArray(raw.windows) ? raw.windows : b.windows).map((w, i) => {
      const s = parseClock(w?.start), e = parseClockEnd(w?.end);
      if (s === null || e === null || e <= s) return null;
      let id = typeof w.id === 'string' && w.id ? w.id : `w${i + 1}`;
      for (let n = 2; ids.has(id); n++) id = `${w.id || 'w'}-${n}`;
      ids.add(id);
      const days = Array.isArray(w.days) ? [...new Set(w.days.filter(d => Number.isInteger(d) && d >= 0 && d <= 6))].sort() : ALL_DAYS;
      return { id, days, start: formatClock(s), end: formatClock(e), perHour: Math.min(4, Math.max(1, Math.round(Number(w.perHour) || 1))) };
    }).filter(Boolean);
    return {
      windows,
      minGapMinutes: pick(raw.minGapMinutes, [0, 10, 15, 30, 60, 120], b.minGapMinutes),
      leadMinutes: pick(raw.leadMinutes, [0, 5, 10, 30, 60], b.leadMinutes),
      randomize: typeof raw.randomize === 'boolean' ? raw.randomize : b.randomize,
      horizonDays: pick(raw.horizonDays, [7, 14, 30], b.horizonDays),
    };
  }
  const startOfLocalDay = ms => { const d = new Date(ms); return new Date(d.getFullYear(), d.getMonth(), d.getDate()); };
  const localDayKey = ms => { const d = new Date(ms); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
  function windowMinutes(w) { const s = parseClock(w.start), e = parseClockEnd(w.end); return s === null || e === null || e <= s ? null : { start: s, end: e }; }
  function mergeRanges(ranges) {
    const out = [];
    for (const r of [...ranges].sort((a, b) => a.start - b.start)) {
      const last = out[out.length - 1];
      if (last && r.start <= last.end) last.end = Math.max(last.end, r.end); else out.push({ ...r });
    }
    return out;
  }
  function usedInHour(plan, occupied) {
    const used = new Set();
    for (const at of occupied) {
      if (at < plan.at || at >= plan.at + HOUR_MS) continue;
      const m = Math.floor((at - plan.at) / MINUTE_MS);
      if (plan.ranges.some(r => m >= r.start && m < r.end)) used.add(at);
    }
    return used.size;
  }
  function capacityBetween(settings, occupied, from, until) {
    if (until <= from) return [];
    const out = [], day = startOfLocalDay(from);
    for (let g = 0; day.getTime() < until && g < 400; g++, day.setDate(day.getDate() + 1)) {
      const wd = day.getDay();
      const wins = settings.windows.filter(w => w.days.includes(wd)).map(w => ({ w, r: windowMinutes(w) })).filter(x => x.r);
      if (!wins.length) continue;
      for (let h = 0; h < 24; h++) {
        const hourAt = new Date(day.getFullYear(), day.getMonth(), day.getDate(), h).getTime();
        if (hourAt + HOUR_MS <= from || hourAt >= until) continue;
        const ranges = [], wids = [];
        let cap = 0;
        for (const { w, r } of wins) {
          const s = Math.max(r.start, h * 60), e = Math.min(r.end, (h + 1) * 60);
          if (e <= s) continue;
          ranges.push({ start: s - h * 60, end: e - h * 60 }); wids.push(w.id); cap = Math.max(cap, w.perHour);
        }
        if (!cap) continue;
        const plan = { at: hourAt, capacity: cap, used: 0, free: cap, ranges: mergeRanges(ranges), windows: [...new Set(wids)] };
        plan.used = usedInHour(plan, occupied);
        plan.free = Math.max(0, plan.capacity - plan.used);
        out.push(plan);
      }
    }
    return out;
  }
  const isOccupied = (at, occupied, gap) => occupied.some(t => Math.abs(t - at) < Math.max(gap, 1) * MINUTE_MS);
  function pickSlotInHour(plan, settings, occupied, now, random = Math.random) {
    const earliest = now + settings.leadMinutes * MINUTE_MS, cand = [];
    for (const r of plan.ranges) for (let m = r.start; m < r.end; m++) {
      const at = plan.at + m * MINUTE_MS;
      if (at < earliest || isOccupied(at, occupied, settings.minGapMinutes)) continue;
      cand.push(at);
    }
    if (!cand.length) return null;
    if (!settings.randomize) {
      if (usedInHour(plan, occupied) === 0) return cand[0];
      const total = plan.ranges.reduce((a, r) => a + (r.end - r.start), 0), first = plan.ranges[0] ? plan.ranges[0].start : 0;
      const free = new Set(cand.map(at => (at - plan.at) / MINUTE_MS)), cap = Math.max(1, plan.capacity);
      for (let k = 0; k < cap; k++) {
        const target = first + Math.floor((k * total) / cap);
        if (free.has(target)) return plan.at + target * MINUTE_MS;
      }
      return cand[0];
    }
    return cand[Math.min(cand.length - 1, Math.floor(random() * cand.length))];
  }
  function nextFreeSlots(settings, occupied, now, count = 1, random = Math.random) {
    if (count <= 0 || !settings.windows.length) return [];
    const from = now + settings.leadMinutes * MINUTE_MS;
    const plans = capacityBetween(settings, occupied, from, from + settings.horizonDays * DAY_MS);
    const out = [];
    for (const plan of plans) {
      while (out.length < count) {
        const taken = [...occupied, ...out];
        if (usedInHour(plan, taken) >= plan.capacity) break;
        const at = pickSlotInHour(plan, settings, taken, now, random);
        if (at === null) break;
        out.push(at);
      }
      if (out.length >= count) break;
    }
    return out;
  }
  function capacitySummary(settings, occupied, now, days = 7) {
    const until = startOfLocalDay(now).getTime() + days * DAY_MS;
    const map = new Map();
    for (const plan of capacityBetween(settings, occupied, now, until)) {
      const k = localDayKey(plan.at);
      let d = map.get(k);
      if (!d) { d = { at: startOfLocalDay(plan.at).getTime(), hours: [], capacity: 0, used: 0, free: 0 }; map.set(k, d); }
      d.hours.push(plan); d.capacity += plan.capacity; d.used += plan.used; d.free += plan.free;
    }
    const list = [...map.values()].sort((a, b) => a.at - b.at);
    return { capacity: list.reduce((s, d) => s + d.capacity, 0), used: list.reduce((s, d) => s + d.used, 0), free: list.reduce((s, d) => s + d.free, 0), days: list };
  }
  function recommendTimes(cells, slotHours = HEATMAP_SLOT_HOURS, count = 3) {
    const scored = [];
    for (let s = 0; s < (cells[0]?.length ?? 0); s++) {
      const v = cells.map(r => r[s]).filter(x => typeof x === 'number');
      if (v.length) scored.push({ slot: s, score: v.reduce((a, b) => a + b, 0) / v.length });
    }
    return scored.sort((a, b) => b.score - a.score || a.slot - b.slot).slice(0, count).map(({ slot }) => formatClock((slot * slotHours + 1) * 60)).sort();
  }
  const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
  function dayLabel(at, now) {
    const diff = Math.round((startOfLocalDay(at).getTime() - startOfLocalDay(now).getTime()) / DAY_MS);
    if (diff === 0) return '今天';
    if (diff === 1) return '明天';
    if (diff === 2) return '后天';
    const d = new Date(at);
    return `${d.getMonth() + 1}月${d.getDate()}日 ${WEEKDAYS[d.getDay()]}`;
  }
  const slotLabel = (at, now) => { const d = new Date(at); return `${dayLabel(at, now)} ${formatClock(d.getHours() * 60 + d.getMinutes())}`; };

  // ---------------- AI 味（ai-check/evidence + shared/ai-flavor） ----------------
  const AI_MAX_REPLIES = 10, AI_MIN_REPLIES = 6, AI_MIN_AUTHORS = 4, AI_MAX_PER_AUTHOR = 2;
  const AI_DECISION = { strong: 0.55, weak: 0.45, suspect: 0.4, fast: 0.6, maxShort: 0.05, maxCv: 0.45 };
  const TCO = /https:\/\/t\.co\/\S+/g, LEADING_MENTIONS = /^(@\w+\s+)+/;
  const aiCut = (v, max) => [...v.replace(TCO, '').trim()].slice(0, max).join('').trim();
  /** 账号回复证据收集（对齐上游 ReplyCollector.observeApi）：tweets 为 {postId, handle, text, inReplyToId, inReplyToHandle} */
  function collectReplies(handle, tweets, limit = AI_MAX_REPLIES) {
    const owner = handle.toLowerCase(), known = new Map();
    for (const t of tweets) if (t.postId && t.text) known.set(t.postId, { text: t.text, handle: (t.handle || '').toLowerCase() });
    const replies = [], parents = new Set(), perAuthor = new Map(), authorOf = new Map();
    const own = tweets.filter(t => (t.handle || '').toLowerCase() === owner && t.inReplyToId && t.postId && t.text)
      .sort((a, b) => (snowflakeMs(b.postId) ?? 0) - (snowflakeMs(a.postId) ?? 0));
    const seen = new Set();
    for (const t of own) {
      if (replies.length >= limit) break;
      if (seen.has(t.postId)) continue;
      const author = (t.inReplyToHandle || known.get(t.inReplyToId)?.handle || '').toLowerCase();
      if (!author || author === owner) continue;
      if (parents.has(t.inReplyToId)) continue;
      if ((perAuthor.get(author) || 0) >= AI_MAX_PER_AUTHOR) continue;
      const text = aiCut(t.text.replace(LEADING_MENTIONS, ''), 200);
      if (!text) continue;
      const pt = known.get(t.inReplyToId)?.text;
      parents.add(t.inReplyToId); seen.add(t.postId);
      perAuthor.set(author, (perAuthor.get(author) || 0) + 1);
      authorOf.set(t.postId, author);
      replies.push({ id: t.postId, parent: pt ? aiCut(pt, 80) || null : null, text });
    }
    const authors = new Set(replies.map(r => authorOf.get(r.id))).size;
    return { replies, authors, enough: replies.length >= AI_MIN_REPLIES && authors >= AI_MIN_AUTHORS };
  }
  function gapsFromIds(replies) {
    const at = replies.map(r => snowflakeMs(r.id)).filter(Boolean).sort((a, b) => a - b);
    return at.slice(1).map((x, i) => Math.round((x - at[i]) / 1000));
  }
  function rhythmFromReplies(replies, gaps) {
    const lens = replies.map(r => [...r.text.replace(LEADING_MENTIONS, '').replace(TCO, '').trim()].length);
    const n = Math.max(lens.length, 1), mean = lens.reduce((s, v) => s + v, 0) / n;
    const sd = Math.sqrt(lens.reduce((s, v) => s + (v - mean) ** 2, 0) / n);
    return { fast: gaps.filter(g => g <= 90).length / Math.max(gaps.length, 1), short: lens.filter(v => v <= 6).length / n, cv: mean ? sd / mean : 0 };
  }
  function aiDecide(score, r) {
    if (score >= AI_DECISION.strong) return 'ai';
    const mech = r.fast >= AI_DECISION.fast && r.short <= AI_DECISION.maxShort && r.cv <= AI_DECISION.maxCv;
    if (score >= AI_DECISION.weak && mech) return 'ai';
    return score >= AI_DECISION.suspect ? 'suspect' : 'human';
  }
  /**
   * 本地 AI 味分数（0–1）。上游这一步由服务端大模型按「AI 套路」清单打分（question.json），
   * 浏览器里没有模型，这里把同一份清单逐条做成可解释的本地特征：
   * 工整完整句、固定骨架（先肯定/复述再升华「…才是关键」）、以提问结尾、长度均匀、少短句、回复间隔机械；
   * 口语毛边（哈哈/笑死/卧槽/重复标点/纯表情）往真人方向扣分。
   */
  const AI_SKELETON_HEAD = /^(确实|的确|说得好|说得对|太对了|很有道理|有道理|非常认同|完全同意|很赞同|赞同|这个观点|这个思路|这个角度|这个分享|这篇|感谢分享|谢谢分享|好问题|great point|totally agree|absolutely|exactly|so true|this is (so|such|a)|love this|well said|interesting (take|point))/i;
  const AI_SKELETON_BODY = /才是(关键|核心|重点|根本|王道)|关键在于|本质上|归根结底|值得(深思|思考|关注)|不仅.{1,20}(更|还)|不是.{1,24}而是|换句话说|说到底|核心是|真正的|the key is|at the end of the day|it's not .{1,30} it's|what matters/i;
  const AI_CASUAL = /哈哈|笑死|卧槽|我靠|草{2,}|绷不住|乐了|233|hhh|lol|lmao|wtf|xswl|yyds|？{2,}|\?{2,}|！{2,}|!{2,}|。。|\.\.\.\.|[啊呀哇嘿]{2,}/i;
  function aiLocalScore(replies, rhythm) {
    const n = Math.max(replies.length, 1);
    const frac = pred => replies.filter(pred).length / n;
    const texts = replies.map(r => r.text.replace(LEADING_MENTIONS, '').replace(TCO, '').trim());
    const complete = texts.filter(t => [...t].length >= 15 && /[。！？.!?」”)]$/.test(t)).length / n;
    const question = texts.filter(t => /[？?]\s*$/.test(t)).length / n;
    const skeleton = texts.filter(t => AI_SKELETON_HEAD.test(t) || AI_SKELETON_BODY.test(t)).length / n;
    const casual = texts.filter(t => AI_CASUAL.test(t) || isPureEmojiText(t)).length / n;
    const uniform = 1 - Math.min(rhythm.cv / 0.6, 1);
    const noShort = 1 - Math.min(rhythm.short / 0.3, 1);
    const features = { skeleton, question, complete, uniform, noShort, fast: rhythm.fast, casual };
    const raw = 0.08 + 0.26 * skeleton + 0.14 * question + 0.16 * complete + 0.14 * uniform + 0.1 * noShort + 0.12 * rhythm.fast - 0.3 * casual;
    void frac;
    return { score: Math.min(1, Math.max(0, raw)), features };
  }
  const FLAVOR_TIERS = [
    { min: 0.8, tone: 'ai', pool: 'aiMax', zh: 'AI 感爆棚' }, { min: 0.55, tone: 'ai', pool: 'aiStrong', zh: 'AI 味很冲' },
    { min: 0.45, tone: 'mixed', pool: 'aiBit', zh: '有点 AI 味' }, { min: 0.4, tone: 'mixed', pool: 'unsure', zh: '人机难辨' },
    { min: 0.2, tone: 'human', pool: 'humanMostly', zh: '人味为主' }, { min: 0, tone: 'human', pool: 'humanMax', zh: '活人感爆棚' },
  ];
  function fnv(text) { let h = 0x811c9dc5; for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193); } return h >>> 0; }
  function pickRoast(pool, seed) { const lines = XS_DATA.roasts[pool] || ['']; return seed ? lines[fnv(`${seed.toLowerCase()}:${pool}`) % lines.length] : lines[0]; }
  function flavorOf(score, verdict, rhythm, seed) {
    const c = Math.min(1, Math.max(0, score));
    const percent = Math.round((c * 100) / 5) * 5;
    let tier = FLAVOR_TIERS.find(t => c >= t.min) || FLAVOR_TIERS[FLAVOR_TIERS.length - 1];
    if (verdict === 'ai' && tier.tone !== 'ai') tier = FLAVOR_TIERS[1];
    if (verdict === 'human' && tier.tone === 'ai') tier = FLAVOR_TIERS[2];
    let pool = tier.pool;
    if (tier.tone !== 'human' && rhythm) { if (rhythm.fast >= 0.6) pool = 'clockwork'; else if (rhythm.short <= 0.05 && rhythm.cv <= 0.3) pool = 'uniform'; }
    return { percent, tone: tier.tone, level: tier.zh, roast: pickRoast(pool, seed) };
  }
  function judgeAi(handle, replies) {
    const gaps = gapsFromIds(replies);
    const rhythm = rhythmFromReplies(replies, gaps);
    const { score, features } = aiLocalScore(replies, rhythm);
    const verdict = replies.length < AI_MIN_REPLIES ? 'insufficient' : aiDecide(score, rhythm);
    return { handle, score, verdict, rhythm, features, flavor: flavorOf(score, verdict, rhythm, handle), replyCount: replies.length };
  }
  /** 单条回复的 AI 味（0–1）：只看这一条文本的模板特征，短回复和口语回复不判，宁漏勿误。 */
  const AI_LIST_MARK = /(首先|其次|再次|最后|第[一二三四]|^\s*\d[.、)]|\n\s*\d[.、)]|[•·]\s)/gm;
  const AI_SUMUP = /——|一句话[:：]|总之|总的来说|综上|简单来说|简而言之|in short|in summary|tl;dr/i;
  const AI_STOCK = /说得太对|值得一提|不得不说|非常有价值|很有价值|受益匪浅|深有同感|很有启发|学到了|干货满满|感谢分享|great insight|thanks for sharing|this is a great|couldn't agree more|spot on|game.?changer/i;
  function aiReplyScore(text) {
    const t = String(text || '').replace(LEADING_MENTIONS, '').replace(TCO, '').trim();
    const len = [...t].length;
    if (len < 20) return { score: 0, reasons: [] };
    let s = 0; const why = [];
    const head = AI_SKELETON_HEAD.test(t), body = AI_SKELETON_BODY.test(t);
    if (head) { s += 0.3; why.push('先肯定再展开'); }
    if (body) { s += 0.3; why.push(/不是.{1,24}而是|it's not/i.test(t) ? '不是…而是…句式' : '升华总结'); }
    if (head && body) s += 0.1;
    if (/[？?]\s*$/.test(t) && len >= 30) { s += 0.15; why.push('结尾反问'); }
    if (/[。！.!]\s*$/.test(t) && len >= 40) { s += 0.1; why.push('工整长句'); }
    const marks = (t.match(AI_LIST_MARK) || []).length;
    if (marks >= 2 || (t.match(/[、]/g) || []).length >= 3) { s += 0.15; why.push('分点排比'); }
    if (AI_SUMUP.test(t)) { s += 0.1; why.push('总结口吻'); }
    if (AI_STOCK.test(t)) { s += 0.15; why.push('套话'); }
    if (AI_CASUAL.test(t) || isPureEmojiText(t)) s *= 0.3;
    return { score: Math.min(1, Math.max(0, s)), reasons: why };
  }
  // ======================================================================
  // 页面层：读取 X 自己的 GraphQL 响应 → 打标 / 指标 / 主页 / 发帖 / AI 味 / 浮动面板。
  // 原则：除用户主动点击的功能（补全、AI 味检测、拉黑、定时发帖）外，不滚动、不额外请求 X、不上传。
  // ======================================================================
  const W = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window;
  const LS = {
    get: (k, d) => { try { const v = JSON.parse(localStorage.getItem('xs_' + k)); return v ?? d; } catch { return d; } },
    set: (k, v) => { try { localStorage.setItem('xs_' + k, JSON.stringify(v)); } catch (e) { console.warn('[X滤] 存储失败', k, e); } },
  };
  const HAS_GM_VAL = typeof GM_getValue === 'function' && typeof GM_setValue === 'function';
  const GS = { // 大块数据（社区名单 / 词库 / 博主帖子库）优先放脚本管理器存储，不挤占 localStorage
    get: (k, d) => { try { if (HAS_GM_VAL) { const v = GM_getValue('xs_' + k); return v === undefined ? d : (typeof v === 'string' ? JSON.parse(v) : v); } } catch {} return LS.get(k, d); },
    set: (k, v) => { try { if (HAS_GM_VAL) { GM_setValue('xs_' + k, JSON.stringify(v)); return; } } catch {} LS.set(k, v); },
  };
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const fmt = n => formatCountZh(Math.max(0, n || 0));
  const fmtX = m => (m >= 10 ? m.toFixed(0) : m.toFixed(1));
  const pct = x => Math.round(x * 100) + '%';
  const RESERVED = new Set(['home', 'explore', 'notifications', 'messages', 'i', 'settings', 'search', 'compose', 'login', 'logout', 'signup', 'tos', 'privacy', 'jobs', 'premium', 'communities', 'lists', 'bookmarks', 'hashtag', 'intent', 'share', 'account', 'download', 'grok', 'verified-choose', 'about']);

  // ---------------- 设置 ----------------
  const OLD_DEFAULT_KW = ['看我主页', '主页有惊喜', '点我头像', '私信我', '加V', '加微', '约吗', '同城', '裸聊', '福利姬', '资源群', '空投', '带单', '稳赚', '翻倍', '上车', 'tg群', 'telegram', '日结', '兼职'];
  const cfg = Object.assign({
    packs: { adult_gray_traffic: true, crypto_giveaway_scams: true }, community: true, deepClean: false,
    skipFollowing: true, badges: true, hideAds: true, hideMarketing: true, foldSpam: true, foldAi: true, aiThreshold: 0.6, articleHelper: true, fillOnly: false, hotSort: 'heat',
  }, LS.get('cfg', {}));
  const saveCfg = () => { LS.set('cfg', cfg); bumpRev(); };
  // 0.1.x 的词库迁移成「自定义关键词」；原默认词误伤较多（上车/翻倍/兼职…），没改过的不再沿用
  if (LS.get('kwv', 0) < 2) {
    const old = LS.get('kw', null);
    const custom = Array.isArray(old) && JSON.stringify(old) !== JSON.stringify(OLD_DEFAULT_KW) ? old : [];
    LS.set('custom', custom.filter(Boolean).slice(0, 80)); LS.set('kwv', 2);
  }
  let rev = 1; // 设置/名单变更后所有帖子重算
  const bumpRev = () => { rev++; detCache.clear(); schedule(); };

  // ---------------- 词库：内置 + 远程（api.feedsieve.win 公开词库，只读） ----------------
  const API = 'https://api.feedsieve.win';
  const verCmp = (a, b) => { const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number); for (let i = 0; i < Math.max(x.length, y.length); i++) { const d = (x[i] || 0) - (y[i] || 0); if (d) return d; } return 0; };
  function currentPack() {
    const remote = GS.get('kpack', null);
    if (remote && remote.v && Array.isArray(remote.packs) && verCmp(remote.v, XS_DATA.packVersion) > 0) return remote;
    return { v: XS_DATA.packVersion, packs: XS_DATA.packs, builtin: true };
  }
  let PACK = currentPack(), KEYWORDS = [];
  function rebuildKeywords() {
    const rules = LS.get('custom', []).map((p, i) => ({ id: 'custom:' + i, phrase: p, source: 'custom', category: 'other' }));
    for (const pack of PACK.packs) {
      if (!cfg.packs[pack.id]) continue;
      for (const r of pack.rules) {
        if (typeof r === 'string') rules.push({ id: 'official:' + pack.id + ':' + r, phrase: r, source: 'official', category: pack.id });
        else rules.push({ id: 'official:' + pack.id + ':' + r[0], phrase: r[0], terms: r[1], maxGap: r[2], source: 'official', category: pack.id });
      }
    }
    KEYWORDS = compileKeywordRules(rules.filter(r => r.phrase && r.phrase.trim()));
    if (PACK.dcfg) applyDetectorConfig(PACK.dcfg);
  }
  rebuildKeywords();

  function gmGet(url, timeout = 60e3) {
    return new Promise((resolve, reject) => {
      if (typeof GM_xmlhttpRequest !== 'function') return reject(new Error('脚本管理器不支持 GM_xmlhttpRequest'));
      GM_xmlhttpRequest({ method: 'GET', url, timeout, headers: { accept: 'application/json' },
        onload: r => (r.status >= 200 && r.status < 300 ? resolve(r.responseText) : reject(new Error('HTTP ' + r.status))),
        onerror: () => reject(new Error('网络错误')), ontimeout: () => reject(new Error('超时')) });
    });
  }
  async function sha256Hex(text) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
  }
  async function syncKeywordPack(force) {
    const st = LS.get('kpst', {});
    if (!force && Date.now() - (st.at || 0) < 24 * 3600e3) return;
    try {
      const man = JSON.parse(await gmGet(API + '/v1/keyword-packs/latest', 20e3));
      LS.set('kpst', { at: Date.now(), ok: true, remote: man.pack_version });
      if (!man.pack_version || verCmp(man.pack_version, PACK.v) <= 0) return;
      const body = await gmGet(`${API}/v1/keyword-packs/${encodeURIComponent(man.pack_version)}/official.json`);
      if (man.files?.[0]?.sha256 && (await sha256Hex(body)) !== man.files[0].sha256) throw new Error('词库校验和不符');
      const d = JSON.parse(body);
      const packs = d.packs.map(p => ({ id: p.id, name: p.name?.zh || p.id, rules: p.rules.map(r => (r.terms ? [r.phrase, r.terms, r.max_gap ?? 12] : r.phrase)) }));
      GS.set('kpack', { v: d.pack_version, packs, dcfg: d.detector_config || null, at: Date.now() });
      PACK = currentPack(); rebuildKeywords(); bumpRev();
    } catch (e) { LS.set('kpst', { at: Date.now(), ok: false, err: e.message }); }
  }

  // ---------------- 社区黑名单（只读，用于本地标黄框） ----------------
  // 存储形态：{v, at, rows: {handle: [uid, cat, fps]}, white: [handle], verified: [handle]}
  let CL = null, CL_INDEX = null, FP_INDEX = null, WHITE = new Set();
  function rowOf(e) { return [e.x_user_id ? String(e.x_user_id) : '', e.category || '', (e.fingerprints || []).join(',')]; }
  function loadCommunity() {
    CL = GS.get('clist', null);
    CL_INDEX = null; FP_INDEX = null; WHITE = new Set();
    if (!CL || !CL.rows) return;
    const byHandle = new Map(), byUid = new Map(), fps = [];
    for (const [h, [uid, cat, fp]] of Object.entries(CL.rows)) {
      const row = { handle: h, cat };
      byHandle.set(h, row);
      if (uid) byUid.set(uid, row);
      if (fp) fps.push(...fp.split(','));
    }
    CL_INDEX = { byHandle, byUid };
    FP_INDEX = buildFpIndex(fps);
    for (const h of [...(CL.white || []), ...(CL.verified || [])]) WHITE.add(normalizeHandle(h));
  }
  function fromFull(d) {
    const rows = {};
    for (const e of d.entries || []) rows[normalizeHandle(e.handle)] = rowOf(e);
    return { v: d.snapshot_version, at: Date.now(), rows, white: (d.whitelist || []).map(w => w.handle), verified: (d.verified || []).map(w => w.handle) };
  }
  function applyDelta(base, d) {
    if (!d || d.delta_version !== 1 || d.from !== base.v || !d.entries || !Array.isArray(d.entries.upsert) || !Array.isArray(d.entries.remove)) return null;
    const rows = { ...base.rows };
    for (const h of d.entries.remove) delete rows[normalizeHandle(h)];
    for (const e of d.entries.upsert) rows[normalizeHandle(e.handle)] = rowOf(e);
    let verified = new Set(base.verified || []);
    if (d.verified) { for (const h of d.verified.remove || []) verified.delete(h); for (const e of d.verified.upsert || []) verified.add(e.handle); }
    return { v: d.to, at: Date.now(), rows, white: d.whitelist ? d.whitelist.map(w => w.handle) : base.white, verified: [...verified] };
  }
  let clSyncing = false;
  async function syncCommunity(force) {
    if (!cfg.community || clSyncing) return;
    const st = LS.get('clst', {});
    if (!force && Date.now() - (st.at || 0) < 3 * 3600e3) return;
    clSyncing = true;
    try {
      const man = JSON.parse(await gmGet(API + '/v1/snapshots/latest', 20e3));
      const latest = man.snapshot_version;
      if (CL && CL.v === latest) { LS.set('clst', { at: Date.now(), ok: true }); return; }
      let next = null;
      if (CL && CL.v) { try { next = applyDelta(CL, JSON.parse(await gmGet(`${API}/v1/snapshots/delta/${encodeURIComponent(CL.v)}/${encodeURIComponent(latest)}`))); } catch { next = null; } }
      if (!next) {
        const body = await gmGet(`${API}/v1/snapshots/${encodeURIComponent(latest)}/official.json`, 120e3);
        const f = (man.files || []).find(x => x.path === 'official.json');
        if (f?.sha256 && (await sha256Hex(body)) !== f.sha256) throw new Error('名单校验和不符');
        next = fromFull(JSON.parse(body));
      }
      GS.set('clist', next); loadCommunity();
      LS.set('clst', { at: Date.now(), ok: true }); bumpRev();
    } catch (e) { LS.set('clst', { at: Date.now(), ok: false, err: e.message }); }
    finally { clSyncing = false; }
  }
  loadCommunity();

  // ---------------- 读取 X 自己的 GraphQL 响应（不发请求、不改请求） ----------------
  const tweets = new Map(); // id -> tweet
  const users = new Map();  // uid -> user
  const bySn = new Map();   // sn(lower) -> uid
  const catalog = new Map(); // sn(lower) -> Map(postId -> ProfilePost)
  let catalogDirty = false;
  (function loadCatalog() {
    const saved = GS.get('prof', {});
    for (const [sn, rows] of Object.entries(saved)) {
      const m = new Map();
      for (const r of rows) m.set(r[0], { postId: r[0], createdAt: r[1], views: r[2], likes: r[3], retweets: r[4], replies: r[5], quotes: r[6], bookmarks: r[7], kind: ['original', 'reply', 'quote'][r[8]] || 'original', media: ['none', 'photo', 'video', 'gif', 'mixed'][r[9]] || 'none', pinned: !!r[10] });
      catalog.set(sn, m);
    }
  })();
  function saveCatalog() {
    if (!catalogDirty) return;
    catalogDirty = false;
    const order = LS.get('profOrder', []);
    const keep = [...new Set([...order, ...[...catalog.keys()].filter(k => catalog.get(k).size >= 10)])].slice(0, 40);
    const out = {};
    for (const sn of keep) {
      const m = catalog.get(sn); if (!m) continue;
      out[sn] = [...m.values()].sort((a, b) => b.createdAt - a.createdAt).slice(0, 800).map(p => [p.postId, p.createdAt, p.views ?? null, p.likes ?? 0, p.retweets ?? 0, p.replies ?? 0, p.quotes ?? 0, p.bookmarks ?? 0, ['original', 'reply', 'quote'].indexOf(p.kind), ['none', 'photo', 'video', 'gif', 'mixed'].indexOf(p.media), p.pinned ? 1 : 0]);
    }
    GS.set('prof', out);
  }
  setInterval(saveCatalog, 8000);
  function touchProfile(sn) { const o = LS.get('profOrder', []).filter(x => x !== sn); o.unshift(sn); LS.set('profOrder', o.slice(0, 40)); }

  function pickUser(u) {
    if (!u || !u.rest_id || u.__typename === 'UserUnavailable') return null;
    const L = u.legacy || {}, C = u.core || {};
    const sn = C.screen_name || L.screen_name;
    if (!sn) return null;
    const prev = users.get(u.rest_id) || {};
    const avatar = u.avatar?.image_url || L.profile_image_url_https || prev.avatar || '';
    const info = Object.assign(prev, {
      uid: u.rest_id, sn, name: C.name || L.name || prev.name || '',
      fol: u.relationship_counts?.followers ?? L.followers_count ?? prev.fol,
      fing: u.relationship_counts?.following ?? L.friends_count ?? prev.fing,
      tweets: u.tweet_counts?.tweets ?? L.statuses_count ?? prev.tweets,
      createdAt: Date.parse(C.created_at || L.created_at) || prev.createdAt,
      bio: L.description ?? u.profile_bio?.description ?? prev.bio ?? '',
      following: !!(u.relationship_perspectives?.following ?? L.following ?? prev.following),
      blue: u.is_blue_verified ?? prev.blue, avatar,
      defaultAvatar: L.default_profile_image === true || /default_profile_images/.test(avatar),
    });
    users.set(info.uid, info); bySn.set(sn.toLowerCase(), info.uid);
    return info;
  }
  function mediaKind(L) {
    const kinds = new Set();
    for (const m of L.extended_entities?.media || []) kinds.add(m.type === 'photo' ? 'photo' : m.type === 'video' ? 'video' : m.type === 'animated_gif' ? 'gif' : '');
    kinds.delete('');
    return kinds.size === 0 ? 'none' : kinds.size > 1 ? 'mixed' : [...kinds][0];
  }
  function addTweet(o, pinned, at) {
    const u = pickUser(o.core?.user_results?.result);
    const L = o.legacy;
    const views = o.views?.count != null ? +o.views.count : undefined;
    const prev = tweets.get(o.rest_id);
    const t = Object.assign(prev || { id: o.rest_id, latest: null, anchor: null, firstAt: at }, {
      uid: u?.uid, sn: u?.sn || prev?.sn || '',
      text: o.note_tweet?.note_tweet_results?.result?.text || L.full_text,
      created: Date.parse(L.created_at) || snowflakeMs(o.rest_id), views, likes: L.favorite_count, rts: L.retweet_count,
      replies: L.reply_count, quotes: L.quote_count, bms: L.bookmark_count,
      isRT: !!(L.retweeted_status_result || L.retweeted_status_results || o.retweeted_status_results), inReplyTo: L.in_reply_to_status_id_str || null, inReplyToSn: L.in_reply_to_screen_name || null,
      kind: L.in_reply_to_status_id_str ? 'reply' : (L.is_quote_status ? 'quote' : 'original'),
      media: mediaKind(L), pinned: !!(pinned || prev?.pinned), sensitive: !!L.possibly_sensitive, lastSeenAt: at,
    });
    if (typeof views === 'number') { // 观测序列（与上游 tweet-stats 一致：锚点最多保留 1 小时后滚动）
      const prior = t.latest;
      if (!prior || prior.at !== at) { t.latest = { views, at }; if (prior && (!t.anchor || at - t.anchor.at > 3600e3)) t.anchor = prior; }
      else t.latest = { views, at };
    }
    tweets.set(t.id, t);
    if (u && t.inReplyTo && !t.isRT) { // 同页复读：多个账号在评论区发同一句话
      const sk = replySkeleton(t.text);
      if (sk.length >= 8) { let g = repeatGroups.get(sk); if (!g) { g = new Set(); repeatGroups.set(sk, g); } if (!g.has(u.uid)) { g.add(u.uid); if (g.size === REPEAT_MIN) bumpRev(); } }
      if (repeatGroups.size > 5000) repeatGroups.clear();
    }
    if (u && !t.isRT) {
      const sn = u.sn.toLowerCase();
      let m = catalog.get(sn);
      if (!m) { m = new Map(); catalog.set(sn, m); }
      m.set(t.id, { postId: t.id, createdAt: t.created, views: t.views, likes: t.likes, retweets: t.rts, replies: t.replies, quotes: t.quotes, bookmarks: t.bms, kind: t.kind, media: t.media, pinned: t.pinned });
      catalogDirty = true;
    }
  }
  const repeatGroups = new Map(); const REPEAT_MIN = 3;
  // ---------------- 时间线广告 ----------------
  const adIds = new Set(); let adHidden = 0;
  const aiFoldedIds = new Set();
  function markAd(o, d) {
    if (!o || typeof o !== 'object' || d > 12) return;
    if (o.rest_id && o.legacy && typeof o.legacy.full_text === 'string') { adIds.add(o.rest_id); if (adIds.size > 3000) adIds.delete(adIds.values().next().value); }
    for (const k in o) markAd(o[k], d + 1);
  }
  const AD_LABEL = /^(Ad|Ads|Promoted|広告|プロモーション|广告|推广|已推广|廣告|推廣|已推廣|광고)$/;
  function adLabelIn(a) {
    // 2026-12 X 改版：「广告」标签移到右上角「…」旁，不再挂在 User-Name 下。扫描帖子正文以外的叶子文字。
    const tw = document.createTreeWalker(a, NodeFilter.SHOW_TEXT);
    for (let t = tw.nextNode(); t; t = tw.nextNode()) {
      const tx = (t.nodeValue || '').replace(/[\u200b-\u200f\u2060\ufeff·•]/g, '').trim();
      if (!tx || tx.length > 6 || !AD_LABEL.test(tx)) continue;
      const el = t.parentElement; if (!el) continue;
      if (el.closest('[data-testid="tweetText"], [data-testid="UserDescription"], [role="link"][href*="/status/"] [data-testid="tweetText"]')) continue;
      return true;
    }
    return false;
  }
  // 2026-12 新版广告：名字旁无「广告」标签，靠正文下方「来自 <域名> 的广告」披露行标识（doodles.toys 那类）
  const AD_FROM = /(?:来自|來自)\s*\S{1,80}?\s*的(?:广告|廣告)/;
  function adFromIn(a) {
    // 披露行在真实 DOM 里被拆成多个节点（「来自 」+域名链接+「 的广告」），单文本节点匹配不到，
    // 改为逐元素聚合 textContent 整行匹配；披露行所在元素整行就只有这句话。
    // 0.5.0：元素范围放宽到全部元素（bomtoon.tw 那条披露行在图片下方的卡片结构里，容器不一定是 div/span/a）。
    for (const el of a.querySelectorAll('*')) {
      if (el.closest('[data-testid="tweetText"], [data-testid="UserDescription"]')) continue;
      const tx = (el.textContent || '').replace(/[\u200b-\u200f\u2060\ufeff]/g, '').trim();
      if (!tx || tx.length > 140 || !AD_FROM.test(tx)) continue;
      return true;
    }
    return false;
  }
  function isAdArticle(a) {
    for (const l of a.querySelectorAll('a[href*="/status/"]')) { const m = l.getAttribute('href').match(/status\/(\d+)/); if (m && adIds.has(m[1])) return true; }
    if (adLabelIn(a)) return true;
    if (adFromIn(a)) return true;
    if (a.querySelector('a[href*="/status/"] time')) return false; // 普通帖子都有发帖时间，广告没有
    if (a.querySelector('time')) return false;
    if (a.querySelector('[data-testid="placementTracking"]') && a.querySelector('[data-testid="User-Name"]')) return true;
    return !!a.querySelector('[data-testid="User-Name"]') && !!a.querySelector('[data-testid="caret"]') && (a.textContent || '').length > 20;
  }
  function hideAds() {
    const arts = document.querySelectorAll('article[data-testid="tweet"], article[role="article"], [data-testid="cellInnerDiv"] article');
    for (const a of arts) {
      const cell = a.closest('[data-testid="cellInnerDiv"]') || a;
      if (!cfg.hideAds) { if (cell.classList.contains('xs-ad')) cell.classList.remove('xs-ad'); continue; }
      if (cell.classList.contains('xs-ad') || a.dataset.xsad === adIds.size + ':' + (a.textContent || '').length) continue;
      // 0.5.0：没有时间戳的帖子不盖「已查」章——广告没有时间戳，披露行又常迟到渲染，盖了章就永远漏检。
      if (isAdArticle(a)) { cell.classList.add('xs-ad'); adHidden++; } else if (a.querySelector('time')) a.dataset.xsad = adIds.size + ':' + (a.textContent || '').length;
    }
    // 兜底：不是 <article> 结构的推广帖（移动网页版对话页等），按格子里「广告」标签判断
    if (!cfg.hideAds) return;
    for (const c of document.querySelectorAll('[data-testid="cellInnerDiv"]:not(.xs-ad)')) {
      const k = 'c' + (c.textContent || '').length;
      if (c.dataset.xsad === k) continue;
      if (c.querySelector('[data-testid="User-Name"], [data-testid="caret"], a[href^="/"] img') && (adLabelIn(c) || adFromIn(c))) { c.classList.add('xs-ad'); adHidden++; }
      else if (c.querySelector('time')) c.dataset.xsad = k;
    }
  }
  // 移动网页版时间线顶部的「获取应用 / 马上下载」推广卡
  const APP_H = /^(获取应用|獲取應用程式|取得應用程式|Get the app|Get the X app|アプリを入手|앱 받기)$/;
  const APP_B = /^(马上下载|立即下载|馬上下載|立即下載|Download now|Get the app|Download|今すぐダウンロード|지금 다운로드)$/;
  function hideAppPromo() {
    if (!cfg.hideAds) return;
    for (const el of document.querySelectorAll('h1, h2, span, div')) {
      if (el.childElementCount > 1) continue;
      if (!APP_H.test((el.textContent || '').trim())) continue;
      if (el.closest('article, .xs-ad, #xs-panel')) continue;
      let box = null, n = el.parentElement;
      for (let i = 0; n && i < 10; i++, n = n.parentElement) {
        if (box && (n.textContent || '').length > (box.textContent || '').length + 4) break;
        if (n === document.body || n.matches('main, [data-testid="primaryColumn"]') || n.querySelector('article') || (n.textContent || '').length > 220) break;
        const hasBtn = [...n.querySelectorAll('a, [role="button"], button, span')].some(b => APP_B.test((b.textContent || '').trim()) && b !== el);
        if (hasBtn) box = n;
      }
      if (box) { (box.closest('[data-testid="cellInnerDiv"]') || box).classList.add('xs-ad'); }
    }
  }
  function walk(o, pinned, at, depth = 0) {
    if (!o || typeof o !== 'object' || depth > 80) return;
    if (Array.isArray(o)) { for (const x of o) walk(x, pinned, at, depth + 1); return; }
    if (o.type === 'TimelinePinEntry') pinned = true;
    if (o.promotedMetadata || o.promoted_metadata || o.promotedContent || (typeof o.entryId === 'string' && /promoted|-ad-|^ad-/i.test(o.entryId)) || (typeof o.__typename === 'string' && /Promoted/i.test(o.__typename))) markAd(o, 0);
    if (o.__typename === 'User' && o.rest_id) pickUser(o);
    if (o.rest_id && o.legacy && typeof o.legacy.full_text === 'string' && o.core) addTweet(o, pinned, at);
    for (const k in o) walk(o[k], pinned, at, depth + 1);
  }
  function prune() {
    if (tweets.size < 8000) return;
    [...tweets.values()].sort((a, b) => a.lastSeenAt - b.lastSeenAt).slice(0, 3000).forEach(t => tweets.delete(t.id));
  }
  function onData(url, data) {
    if (!/\/graphql\//.test(url)) return;
    try { walk(typeof data === 'string' ? JSON.parse(data) : data, false, Date.now()); prune(); schedule(); } catch {}
  }
  const exportFn = (fn, target) => (typeof exportFunction === 'function' ? exportFunction(fn, target) : fn);
  const XO = W.XMLHttpRequest.prototype.open;
  W.XMLHttpRequest.prototype.open = exportFn(function (m, u) {
    this.addEventListener('load', () => {
      try {
        if (this.responseType === '' || this.responseType === 'text') onData(String(u), this.responseText);
        else if (this.responseType === 'json') onData(String(u), this.response);
      } catch {}
    });
    return XO.apply(this, arguments);
  }, W);
  const F = W.fetch;
  W.fetch = exportFn(function (...a) {
    const p = F.apply(this, a);
    try {
      const u = String(a[0]?.url || a[0]);
      if (/\/graphql\//.test(u)) p.then(r => { try { r.clone().text().then(t => onData(u, t)).catch(() => {}); } catch {} }).catch(() => {});
    } catch {}
    return p;
  }, W);

  // ---------------- 帖子指标 ----------------
  function tweetVelocity(t) {
    if (!t.latest) return null;
    return velocityPerHour({ createdAt: t.created, views: t.latest.views, now: t.latest.at, previous: t.anchor || undefined });
  }
  const baselineCache = new Map();
  function authorAnalysis(sn) {
    sn = (sn || '').toLowerCase();
    const m = catalog.get(sn);
    if (!m) return null;
    const key = sn + ':' + m.size + ':' + Math.floor(Date.now() / 600e3);
    const c = baselineCache.get(sn);
    if (c && c.key === key) return c.a;
    const a = analyzeProfile([...m.values()], Date.now());
    baselineCache.set(sn, { key, a });
    return a;
  }

  // ---------------- 检测 ----------------
  const detCache = new Map();
  const myName = () => (document.querySelector('a[data-testid="AppTabBar_Profile_Link"]')?.getAttribute('href') || '').slice(1).toLowerCase();
  function spamOf(t, u, article) {
    if (!u) return null;
    const key = t.id + ':' + rev + ':' + (u.bio ? 1 : 0);
    if (detCache.has(key)) return detCache.get(key);
    let r = null;
    const sn = u.sn.toLowerCase();
    const white = LS.get('white', []);
    if (!(sn === myName() || (cfg.skipFollowing && u.following) || white.includes(u.uid) || white.includes(sn))) {
      const defaultAvatar = u.defaultAvatar || !!article?.querySelector('[data-testid="Tweet-User-Avatar"] img[src*="default_profile_images"]');
      r = detectSpam({
        handle: u.sn, uid: u.uid, displayName: u.name, text: t.text, bio: u.bio,
        author: { followers: u.fol, following: u.fing, tweets: u.tweets, createdAt: u.createdAt, defaultAvatar },
        observedAt: Date.now(), replyTo: t.inReplyToSn,
      }, { whitelist: WHITE, list: cfg.community ? CL_INDEX : null, fp: FP_INDEX, deepClean: cfg.deepClean, keywords: KEYWORDS, adult: !!cfg.packs.adult_gray_traffic });
      if (!r && t.inReplyTo && !u.following) {
        const g = repeatGroups.get(replySkeleton(t.text));
        if (g && g.size >= REPEAT_MIN) r = { source: 'heuristic', ruleId: 'page-repeat', reason: `启发式：同页 ${g.size} 个账号复读同一句话` };
      }
    }
    detCache.set(key, r);
    if (detCache.size > 6000) detCache.clear();
    if (r) flagged.set(u.uid, { uid: u.uid, sn: u.sn, name: u.name, reason: r.reason, at: Date.now(), text: (t.text || '').slice(0, 80) });
    return r;
  }
  const flagged = new Map(); // 本页面会话里被打黄框的账号（清理页用）

  // ---------------- 原生拉黑（只在你点击时调用；400 个/24h；遇 429 暂停） ----------------
  const BEARER = 'AAAAAAAAAAAAAAAAAAAAANRILgAAAAAAnNwIzUejRCOuH5E6I8xnZz4puTs%3D1Zv7ttfk8LF81IUq16cHjhLTvJu4FA33AGWWjCpTnA';
  const todayBlocks = () => LS.get('blk', []).filter(x => Date.now() - x < 864e5);
  const blockedSet = new Set(LS.get('blocked', []));
  async function block(uid) {
    const log = todayBlocks();
    if (log.length >= 400) throw new Error('今天已满 400');
    if (LS.get('pause', 0) > Date.now()) throw new Error('限流暂停中');
    const ct0 = (document.cookie.match(/ct0=([^;]+)/) || [])[1];
    const r = await F.call(W, '/i/api/1.1/blocks/create.json', {
      method: 'POST', credentials: 'include',
      headers: { authorization: 'Bearer ' + BEARER, 'x-csrf-token': ct0, 'x-twitter-auth-type': 'OAuth2Session', 'x-twitter-active-user': 'yes', 'content-type': 'application/x-www-form-urlencoded' },
      body: 'user_id=' + encodeURIComponent(uid),
    });
    if (r.status === 429) { LS.set('pause', Date.now() + 15 * 60e3); throw new Error('429，暂停 15 分钟'); }
    if (r.status === 401 || r.status === 403) {
      let ch = false;
      try { ch = /arkose|challenge_id|verification_required|\/i\/flow\/login/i.test((await r.clone().text()).slice(0, 2048)); } catch (e) {}
      throw new Error(ch ? '触发人机验证，请先在 X 页面完成验证' : '登录失效或被拒绝 ' + r.status);
    }
    if (!r.ok) throw new Error('失败 ' + r.status);
    log.push(Date.now()); LS.set('blk', log);
    blockedSet.add(uid); LS.set('blocked', [...blockedSet].slice(-5000));
  }
  let batchStop = false, batchRunning = false;
  async function blockBatch(list, onProgress) { // 用户点「全部拉黑」后逐个执行，间隔 2–4 秒，遇错即停
    if (batchRunning) return;
    batchRunning = true; batchStop = false;
    let done = 0;
    try {
      for (const it of list) {
        if (batchStop) { onProgress(done, '已停止'); break; }
        if (blockedSet.has(it.uid)) continue;
        try { await block(it.uid); done++; onProgress(done, null); }
        catch (e) { onProgress(done, e.message); break; }
        await sleep(2000 + Math.random() * 2000);
      }
    } finally { batchRunning = false; }
    return done;
  }

  // ---------------- 样式 ----------------
  const css = `
.xs-b{display:inline-block;margin-left:6px;padding:0 5px;border-radius:9px;font-size:11px;line-height:16px;border:1px solid #8b98a5;color:#8b98a5;white-space:nowrap;vertical-align:middle}
.xs-b.hot{border-color:#f4212e;color:#f4212e}.xs-b.rocket{background:#f4212e;border-color:#f4212e;color:#fff}.xs-b.gold{border-color:#d4a017;color:#d4a017}.xs-b.blue{border-color:#1d9bf0;color:#1d9bf0}
.xs-b.ai{border-color:#ff4d6d;color:#ff4d6d}.xs-b.mixed{border-color:#ffb020;color:#ffb020}.xs-b.human{border-color:#22d39b;color:#22d39b}
.xs-bar{display:flex;flex-wrap:wrap;gap:4px;align-items:center;margin:2px 0 4px;line-height:16px}.xs-bar .xs-b,.xs-bar .xs-t{margin-left:0}.xs-t{margin-left:4px;font-size:11px;color:#8b98a5;white-space:nowrap;vertical-align:middle}
article.xs-spam{outline:2px solid #ffd400;outline-offset:-2px}
article.xs-fold [data-testid="tweetText"],article.xs-fold [data-testid="tweetPhoto"],article.xs-fold [data-testid="card.wrapper"],article.xs-fold [data-testid="videoComponent"],article.xs-fold [aria-labelledby],article.xs-fold [role="group"]{display:none!important}
.xs-ad{display:none!important}
.xs-r{font-size:12px;color:#b58900;margin:4px 0}.xs-r.xs-ai{color:#8b5cf6}
.xs-r button,.xs-btn{margin-left:8px;font-size:12px;cursor:pointer;border:1px solid #f4212e;color:#f4212e;background:none;border-radius:10px;padding:0 8px;line-height:18px}
.xs-r button.ok,.xs-btn.ok{border-color:#8b98a5;color:#8b98a5}.xs-btn.blue{border-color:#1d9bf0;color:#1d9bf0}
#xs-card{margin:10px 16px 4px;padding:8px 10px;border:1px solid rgba(139,152,165,.35);border-radius:12px;font-size:13px;line-height:1.6;color:inherit}
#xs-card .xs-k{color:#8b98a5}#xs-card .xs-row{display:flex;flex-wrap:wrap;gap:4px 12px;align-items:center}#xs-card .xs-btns{margin-top:6px}#xs-card .xs-btns .xs-btn{margin:0 6px 0 0}
#xs-fab{position:fixed;left:12px;bottom:80px;z-index:9999;width:48px;height:48px;border-radius:24px;touch-action:none;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;border:none;background:#f4212e;color:#fff;font-size:16px;font-weight:700;cursor:pointer;box-shadow:0 2px 8px rgba(0,0,0,.3)}
#xs-pan{position:fixed;z-index:9999;width:380px;max-width:94vw;max-height:72vh;display:flex;flex-direction:column;background:#15202b;color:#e7e9ea;border:1px solid #38444d;border-radius:12px;font-size:13px;box-shadow:0 6px 24px rgba(0,0,0,.4)}
#xs-pan .xs-hd{display:flex;align-items:center;gap:6px;padding:12px 10px;cursor:move;touch-action:none;border-bottom:1px solid #38444d;user-select:none}
#xs-pan .xs-hd b{flex:1}#xs-pan .xs-x{cursor:pointer;background:none;border:none;color:#8b98a5;font-size:16px}
#xs-pan .xs-tabs{display:flex;border-bottom:1px solid #38444d}#xs-pan .xs-tabs button{flex:1;background:none;border:none;color:#8b98a5;padding:6px 0;cursor:pointer;font-size:13px}
#xs-pan .xs-tabs button.on{color:#1d9bf0;box-shadow:inset 0 -2px #1d9bf0}
#xs-pan .xs-bd{overflow:auto;padding:8px 10px 12px}
#xs-pan a{color:#1d9bf0;text-decoration:none}#xs-pan ol,#xs-pan ul{padding-left:18px;margin:4px 0}#xs-pan li{margin:6px 0}
#xs-pan textarea,#xs-pan input[type=text],#xs-pan input[type=time],#xs-pan select{background:#000;color:#e7e9ea;border:1px solid #38444d;border-radius:6px;font-size:12px}
#xs-pan textarea{width:100%;box-sizing:border-box;height:80px}#xs-pan h4{margin:10px 0 4px;font-size:13px}
#xs-pan .xs-note{color:#8b98a5;font-size:12px;margin:4px 0}#xs-pan .xs-warn{color:#ffb020;font-size:12px;margin:4px 0}
#xs-pan table{border-collapse:collapse;font-size:12px}#xs-pan td,#xs-pan th{padding:2px 4px;text-align:center}
#xs-pan .xs-item{border-bottom:1px solid #26323d;padding:6px 0}#xs-pan .xs-sm{font-size:12px;color:#8b98a5}
#xs-pan button.xs-a{font-size:12px;cursor:pointer;border:1px solid #1d9bf0;color:#1d9bf0;background:none;border-radius:10px;padding:1px 8px;margin:2px 4px 2px 0}
#xs-pan button.xs-a.red{border-color:#f4212e;color:#f4212e}#xs-pan button.xs-a.gray{border-color:#8b98a5;color:#8b98a5}
#xs-pan .xs-days label{margin-right:2px;font-size:11px}
#xs-toast{position:fixed;left:50%;bottom:24px;z-index:10000;transform:translateX(-50%);padding:8px 14px;border-radius:999px;background:#1d9bf0;color:#fff;font-size:13px;pointer-events:none}
#xs-art{position:fixed;right:16px;bottom:16px;z-index:30;width:240px;max-height:45vh;overflow:auto;border:1px solid rgba(127,127,127,.3);border-radius:12px;background:rgba(21,24,28,.96);color:#e7e9ea;font-size:12px;padding:8px 10px}
#xs-art button{font-size:12px;cursor:pointer;border:1px solid #1d9bf0;color:#1d9bf0;background:none;border-radius:10px;padding:0 6px;margin:2px 4px 0 0}
#xs-art li{cursor:pointer;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}`;
  function toast(text, ms = 2500) {
    document.getElementById('xs-toast')?.remove();
    const t = el('div', null, text); t.id = 'xs-toast'; document.body.appendChild(t);
    setTimeout(() => t.remove(), ms);
  }

  // ---------------- 帖子渲染 ----------------
  let pending = false;
  function schedule() { if (!pending && document.body) { pending = true; requestAnimationFrame(() => { pending = false; try { render(); } catch (e) { console.warn('[X滤]', e); } }); } }
  function tweetIdOf(a) {
    const t = a.querySelector('a[href*="/status/"] time');
    const m = t && t.closest('a')?.getAttribute('href')?.match(/status\/(\d+)/);
    return m && m[1];
  }
  const aiResults = () => LS.get('ai', {});
  function render() {
    try { hideAds(); } catch {}
    try { hideAppPromo(); } catch {}
    const now = Date.now(), ai = aiResults();
    for (const a of document.querySelectorAll('article[data-testid="tweet"]')) {
      const id = tweetIdOf(a); if (!id) continue;
      const t = tweets.get(id); if (!t) continue;
      if (!t.seenAt) t.seenAt = now;
      const u = users.get(t.uid);
      const an = cfg.badges && u ? authorAnalysis(u.sn) : null;
      const key = [id, t.views, rev, an?.baseline?.sample || 0, u?.bio ? 1 : 0, u && ai[u.sn.toLowerCase()] ? 1 : 0].join(':');
      if (a.dataset.xs === key) continue;
      a.dataset.xs = key;
      a.querySelectorAll('.xs-x').forEach(e => e.remove()); a.classList.remove('xs-spam', 'xs-fold');
      const head = a.querySelector('[data-testid="User-Name"]');
      if (head && cfg.badges) {
        const bar = el('div', 'xs-bar xs-x');
        { const cr = a.querySelector('[data-testid="caret"]'); let row = head; if (cr) { while (row.parentElement && row.parentElement !== a && !row.parentElement.contains(cr)) row = row.parentElement; if (row.parentElement && row.parentElement !== a) row = row.parentElement; } (row === a ? head : row).insertAdjacentElement('afterend', bar); }
        const hd0 = head; { const head = bar;
        if (u && isCount(u.fol)) { const tr = accountTier(u.fol); head.appendChild(el('span', 'xs-t xs-x', `${TIER_NAMES[tr]} ${fmt(u.fol)}`)); }
        if (!t.isRT) {
          const v = tweetVelocity(t);
          if (v !== null && v >= MCFG.velocityShowAtLeast) {
            const lv = velocityLevel(v);
            const b = el('span', 'xs-b xs-x' + (lv === 'rocket' ? ' rocket' : lv === 'hot' ? ' hot' : ''), fmt(v) + '/h');
            const age = ageHours(t.created, now);
            b.title = `流速 ${fmt(v)} 浏览/小时 · 总浏览 ${fmt(t.views)} · 预计 24h ${fmt(projectedViews(t.views, age) || 0)}`;
            head.appendChild(b);
          }
          const br = u ? breakoutRatio(t.views, u.fol) : null;
          if (br !== null && br >= MCFG.breakoutShowAtLeast) { const b = el('span', 'xs-b xs-x blue', '破圈×' + fmtX(br)); b.title = '浏览 ÷ 作者粉丝数'; head.appendChild(b); }
          const sc = an?.baseline && t.kind !== 'reply' ? an.scores.get(id) : null;
          if (sc && sc.multiple !== null) {
            const b = el('span', 'xs-b xs-x' + (sc.multiple >= OUTLIER_MULTIPLE ? ' gold' : ''), (sc.estimated ? '≈×' : '×') + fmtX(sc.multiple));
            b.title = `相对该作者浏览中位数 ${fmt(an.baseline.medianViews)}（${an.baseline.sample} 条成熟帖子）` + (sc.estimated ? '；发出不满 24 小时，按预计 24h 浏览估算' : '') + '；3 倍以上算爆款';
            head.appendChild(b);
          }
        }
        const r = u && ai[u.sn.toLowerCase()];
        if (r && r.verdict !== 'insufficient') { const b = el('span', 'xs-b xs-x ' + r.tone, `AI 味 ${r.percent}%`); b.title = `本地检测 · ${r.level} · ${new Date(r.at).toLocaleDateString()}`; head.appendChild(b); }
        if (!bar.childNodes.length) bar.remove(); }
      }
      const why = spamOf(t, u, a);
      if (why && !blockedSet.has(u.uid)) {
        a.classList.add('xs-spam');
        const d = el('div', 'xs-r xs-x', '⚠ ' + why.reason);
        const bb = el('button', '', '拉黑');
        bb.onclick = async e => { e.preventDefault(); e.stopPropagation(); bb.disabled = true; try { await block(u.uid); bb.textContent = '已拉黑'; } catch (err) { bb.textContent = err.message; bb.disabled = false; } };
        const ok = el('button', 'ok', '误报');
        ok.onclick = e => { e.preventDefault(); e.stopPropagation(); const w = LS.get('white', []); w.push(u.uid); LS.set('white', w); flagged.delete(u.uid); bumpRev(); };
        d.append(bb, ok);
        if (cfg.foldSpam && t.inReplyTo && a.dataset.xsopen !== id) {
          a.classList.add('xs-fold');
          const op = el('button', 'ok', '展开');
          op.onclick = e => { e.preventDefault(); e.stopPropagation(); a.dataset.xsopen = id; a.dataset.xs = ''; schedule(); };
          d.append(op);
        }
        const tx = a.querySelector('[data-testid="tweetText"]');
        tx ? tx.before(d) : head?.after(d);
      } else if (cfg.foldAi && t.inReplyTo && u && !blockedSet.has(u.uid)) {
        const sn = u.sn.toLowerCase(), white = LS.get('white', []);
        if (!(sn === myName() || (cfg.skipFollowing && u.following) || white.includes(u.uid) || white.includes(sn))) {
          const acc = ai[sn]?.verdict === 'ai';
          const sc = aiReplyScore(t.text);
          if (acc || sc.score >= (cfg.aiThreshold || 0.6)) {
            aiFoldedIds.add(id);
            const label = acc ? '🤖 该账号 AI 味检测：AI' : `🤖 疑似 AI 评论 ${Math.round(sc.score * 100)}%` + (sc.reasons.length ? ' · ' + sc.reasons.slice(0, 2).join('、') : '');
            const d = el('div', 'xs-r xs-x xs-ai', label);
            if (a.dataset.xsopen !== id) {
              a.classList.add('xs-fold');
              const op = el('button', 'ok', '展开');
              op.onclick = e => { e.preventDefault(); e.stopPropagation(); a.dataset.xsopen = id; a.dataset.xs = ''; schedule(); };
              d.append(op);
            }
            const ok = el('button', 'ok', '误报');
            ok.onclick = e => { e.preventDefault(); e.stopPropagation(); const w = LS.get('white', []); w.push(u.uid); LS.set('white', w); bumpRev(); };
            const bb = el('button', '', '拉黑');
            bb.onclick = async e => { e.preventDefault(); e.stopPropagation(); bb.disabled = true; try { await block(u.uid); bb.textContent = '已拉黑'; } catch (err) { bb.textContent = err.message; bb.disabled = false; } };
            d.append(ok, bb);
            const tx = a.querySelector('[data-testid="tweetText"]');
            tx ? tx.before(d) : head?.after(d);
          }
        }
      }
    }
    renderProfileCard();
    articleTick();
  }

  // ---------------- 博主主页 ----------------
  function profileHandle() {
    const m = location.pathname.match(/^\/([A-Za-z0-9_]{1,15})(?:\/(with_replies|media|highlights|articles|superfollows|likes))?\/?$/);
    if (!m || RESERVED.has(m[1].toLowerCase())) return null;
    return m[1];
  }
  function profileSummary(sn) {
    const uid = bySn.get(sn.toLowerCase()), u = uid ? users.get(uid) : null;
    const an = authorAnalysis(sn);
    const posts = catalog.get(sn.toLowerCase());
    return { u, an, count: posts ? posts.size : 0, posts: posts ? [...posts.values()] : [] };
  }
  const SLOT_LABEL = s => `${String(s * HEATMAP_SLOT_HOURS).padStart(2, '0')}–${String((s + 1) * HEATMAP_SLOT_HOURS).padStart(2, '0')}点`;
  function renderProfileCard() {
    const sn = profileHandle();
    let card = document.getElementById('xs-card');
    if (!sn) { card?.remove(); return; }
    const anchor = document.querySelector('[data-testid="UserProfileHeader_Items"]') || document.querySelector('[data-testid="UserDescription"]') || document.querySelector('[data-testid="UserName"]');
    if (!anchor) return;
    const S = profileSummary(sn), ai = aiResults()[sn.toLowerCase()];
    const key = [sn, S.count, S.an?.baseline?.sample || 0, fill.running ? 1 : 0, fill.msg, ai?.at || 0, aiRun.handle === sn ? aiRun.msg : ''].join('|');
    if (card && card.dataset.key === key && card.previousElementSibling === anchor) return;
    if (!card) { card = el('div'); card.id = 'xs-card'; }
    card.dataset.key = key;
    if (card.previousElementSibling !== anchor) anchor.after(card);
    const parts = [];
    if (S.u && isCount(S.u.fol)) parts.push(`<span><span class="xs-k">量级</span> ${TIER_NAMES[accountTier(S.u.fol)]} · ${fmt(S.u.fol)} 粉</span>`);
    const ratio = S.u ? followRatio(S.u.fing, S.u.fol) : null;
    if (ratio !== null) parts.push(`<span><span class="xs-k">关注比</span> ${ratio < 10 ? ratio.toFixed(2) : Math.round(ratio)}</span>`);
    parts.push(`<span><span class="xs-k">已收</span> ${S.count} 条</span>`);
    const b = S.an?.baseline;
    if (b) {
      parts.push(`<span><span class="xs-k">中位浏览</span> ${fmt(b.medianViews)}</span>`);
      if (S.an.outlierRate !== null) parts.push(`<span><span class="xs-k">爆款率</span> ${pct(S.an.outlierRate)}</span>`);
      const f = S.an.formats[0];
      if (f) parts.push(`<span><span class="xs-k">最佳形式</span> ${FORMAT_NAMES[f.format]} ×${fmtX(f.medianMultiple)}</span>`);
      const slot = S.an.heatmap ? bestSlots(S.an.heatmap.cells, 1)[0] : null;
      if (slot) parts.push(`<span><span class="xs-k">最佳时段</span> ${SLOT_LABEL(slot.slot)} ×${fmtX(slot.score)}</span>`);
    } else {
      const mature = S.posts.filter(p => isBaselinePost(p) && ageHours(p.createdAt, Date.now()) >= PROFILE_MATURE_HOURS).length;
      parts.push(`<span class="xs-k">再收 ${Math.max(0, PROFILE_MIN_SAMPLE - mature)} 条满 24 小时的原创帖子就能算倍数</span>`);
    }
    if (ai && ai.verdict !== 'insufficient') parts.push(`<span><span class="xs-k">AI 味</span> <b style="color:${{ ai: '#ff4d6d', mixed: '#ffb020', human: '#22d39b' }[ai.tone]}">${ai.percent}%</b> ${esc(ai.level)}</span>`);
    const q = encodeURIComponent(`from:${sn} min_faves:${highLikesThreshold(b)}`);
    card.innerHTML = `<div class="xs-row">${parts.join('')}</div>
<div class="xs-btns"><button class="xs-btn blue" data-a="fill">${fill.running ? '停止补全' : '补全这个博主'}</button><button class="xs-btn blue" data-a="ai">${aiRun.running && aiRun.handle === sn ? '检测中…' : 'AI 味检测'}</button><button class="xs-btn ok" data-a="panel">详情</button><a class="xs-btn ok" href="/search?q=${q}&f=live" style="text-decoration:none">在 X 搜高赞帖</a>
<span class="xs-k" style="font-size:12px">${esc(aiRun.handle === sn && aiRun.msg ? aiRun.msg : fill.msg || '')}</span></div>
<div class="xs-k" style="font-size:11px">倍数标在下面每条帖子上（×N = 相对该博主浏览中位数）。只有点「补全」才会自动向下滚动，不额外请求 X。</div>`;
    card.querySelector('[data-a="fill"]').onclick = () => (fill.running ? fill.stop() : fill.run(sn));
    card.querySelector('[data-a="ai"]').onclick = () => startAiCheck(sn);
    card.querySelector('[data-a="panel"]').onclick = () => openPanel('profile');
    touchProfile(sn.toLowerCase());
  }

  // 主页补全（profile-fill.ts）：用户点击才滚；到底（连续 8 批无新帖）停；后台标签页暂停；同一博主 3 分钟冷却；10 分钟保险丝
  function collectPostIds() {
    const ids = new Set();
    for (const a of document.querySelectorAll('article[data-testid="tweet"]')) { const m = a.querySelector('a[href*="/status/"]')?.getAttribute('href')?.match(/\/status\/(\d+)/); if (m) ids.add(m[1]); }
    return ids;
  }
  const isProfilePath = h => new RegExp(`^/${h}(?:/(with_replies|media|highlights|articles|superfollows|likes))?/?$`, 'i').test(location.pathname);
  async function waitVisible(stopFn) { while (document.hidden && !stopFn()) await new Promise(r => { const f = () => { document.removeEventListener('visibilitychange', f); r(); }; document.addEventListener('visibilitychange', f); setTimeout(f, 1000); }); }
  async function scrollStep(seen, stopFn) {
    window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'smooth' });
    for (let i = 0; i < 8; i++) {
      await sleep(150);
      if (stopFn() || document.hidden) return null;
      let grew = false;
      for (const id of collectPostIds()) if (!seen.has(id)) { seen.add(id); grew = true; }
      if (grew) return true;
    }
    return false;
  }
  const fill = {
    running: false, stopReq: false, msg: '', last: new Map(),
    stop() { this.stopReq = true; },
    async run(handle) {
      if (this.running) return;
      const h = handle.toLowerCase();
      if (!isProfilePath(handle)) { this.msg = '补全只在这个博主的主页上生效'; schedule(); return; }
      const last = this.last.get(h);
      if (last && Date.now() - last < 3 * 60e3) { this.msg = `刚补过，${Math.ceil((3 * 60e3 - (Date.now() - last)) / 60e3)} 分钟后再试`; schedule(); return; }
      this.last.set(h, Date.now());
      this.running = true; this.stopReq = false; this.msg = '正在慢慢向下滚动补全…'; schedule();
      const seen = collectPostIds(), before = seen.size, stopFn = () => this.stopReq;
      let started = Date.now(), stagnant = 0, why = 'limit';
      try {
        while (Date.now() - started < 10 * 60e3) {
          if (this.stopReq) { why = 'user'; break; }
          const p = Date.now(); await waitVisible(stopFn); started += Date.now() - p;
          if (this.stopReq) { why = 'user'; break; }
          if (!isProfilePath(handle)) { why = 'away'; break; }
          const g = await scrollStep(seen, stopFn);
          if (this.stopReq) { why = 'user'; break; }
          if (g === null) continue;
          stagnant = g ? 0 : stagnant + 1;
          if (stagnant >= 8) { why = 'end'; break; }
        }
      } finally { this.running = false; }
      const added = Math.max(0, seen.size - before);
      this.msg = why === 'user' ? `已停止补全（新增 ${added} 条）` : why === 'end' ? `已经滚到底了，补全了 ${added} 条` : why === 'away' ? '离开了主页，已停止' : `补全了 ${added} 条`;
      catalogDirty = true; saveCatalog(); schedule(); refreshPanel();
    },
  };

  // ---------------- AI 味（用户点击才检测；只读页面已加载的回复；本地计算，不上传） ----------------
  const aiRun = { running: false, handle: '', msg: '', stopReq: false };
  function apiTweetsFor() {
    const out = [];
    for (const t of tweets.values()) out.push({ postId: t.id, handle: t.sn, text: t.text, inReplyToId: t.inReplyTo, inReplyToHandle: t.inReplyToSn });
    return out;
  }
  async function startAiCheck(handle) {
    if (aiRun.running) { aiRun.stopReq = true; return; }
    const path = `/${handle}/with_replies`;
    if (location.pathname.toLowerCase() !== path.toLowerCase()) {
      sessionStorage.setItem('xs_ai_autostart', handle);
      const link = document.querySelector(`a[href="${path}" i]`) || document.querySelector(`a[href="${path}"]`);
      if (link) link.click(); else location.assign(path);
      aiRun.handle = handle; aiRun.msg = '正在打开「回复」页…'; schedule();
      return;
    }
    aiRun.running = true; aiRun.handle = handle; aiRun.stopReq = false; aiRun.msg = '正在读取最近的回复…'; schedule(); refreshPanel();
    try {
      const seen = collectPostIds(), stopFn = () => aiRun.stopReq;
      let ev = collectReplies(handle, apiTweetsFor(), AI_MAX_REPLIES);
      for (let step = 0; step < 20 && !(ev.replies.length >= AI_MAX_REPLIES && ev.enough) && !aiRun.stopReq; step++) {
        aiRun.msg = `已读到 ${ev.replies.length}/${AI_MAX_REPLIES} 条回复，继续向下加载…`; schedule();
        await waitVisible(stopFn);
        await scrollStep(seen, stopFn);
        await sleep(300);
        ev = collectReplies(handle, apiTweetsFor(), AI_MAX_REPLIES);
      }
      if (!ev.enough) {
        aiRun.msg = `证据不足：只读到 ${ev.replies.length} 条回复、${ev.authors} 个不同对象（至少 ${AI_MIN_REPLIES} 条、${AI_MIN_AUTHORS} 人）`;
      } else {
        let res = judgeAi(handle, ev.replies);
        // 灰色地带（0.40–0.55）：再读一批取平均（上游服务端同策略）
        if (res.score >= AI_DECISION.suspect && res.score < AI_DECISION.strong) {
          let ev2 = collectReplies(handle, apiTweetsFor(), AI_MAX_REPLIES * 2);
          for (let step = 0; step < 15 && ev2.replies.length < AI_MAX_REPLIES * 2 && !aiRun.stopReq; step++) {
            aiRun.msg = `结果在灰色地带，再读一批（${ev2.replies.length}/${AI_MAX_REPLIES * 2}）…`; schedule();
            await scrollStep(seen, stopFn); await sleep(300);
            ev2 = collectReplies(handle, apiTweetsFor(), AI_MAX_REPLIES * 2);
          }
          const second = ev2.replies.slice(AI_MAX_REPLIES);
          if (second.length >= AI_MIN_REPLIES) {
            const r2 = judgeAi(handle, second), score = (res.score + r2.score) / 2;
            const verdict = aiDecide(score, res.rhythm);
            res = { ...res, score, verdict, flavor: flavorOf(score, verdict, res.rhythm, handle), replyCount: res.replyCount + second.length };
          }
        }
        const all = aiResults();
        all[handle.toLowerCase()] = { percent: res.flavor.percent, tone: res.flavor.tone, level: res.flavor.level, roast: res.flavor.roast, verdict: res.verdict, n: res.replyCount, rhythm: res.rhythm, features: res.features, at: Date.now(), sample: ev.replies.slice(0, 10) };
        const keys = Object.keys(all).sort((a, b) => all[b].at - all[a].at);
        for (const k of keys.slice(200)) delete all[k];
        LS.set('ai', all);
        aiRun.msg = `AI 味 ${res.flavor.percent}% · ${res.flavor.level}`;
        bumpRev();
      }
    } finally { aiRun.running = false; schedule(); openPanel('ai'); }
  }
  function aiAutostart() {
    const h = sessionStorage.getItem('xs_ai_autostart');
    if (!h || aiRun.running) return;
    if (location.pathname.toLowerCase() === `/${h}/with_replies`.toLowerCase() && document.querySelector('article[data-testid="tweet"]')) {
      sessionStorage.removeItem('xs_ai_autostart');
      startAiCheck(h);
    }
  }

  // ---------------- 发帖：草稿队列 + 节奏 + 定时（仅页面开着时） ----------------
  const getSched = () => normalizeSchedule(LS.get('sched', null));
  const getDrafts = () => LS.get('drafts', []);
  const saveDrafts = d => { LS.set('drafts', d.slice(0, 200)); refreshPanel(); };
  function addDraft(text) {
    const clean = text.split('\u0000').join('').trim().slice(0, 25000);
    if (!clean) return;
    saveDrafts([...getDrafts(), { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7), text: clean, createdAt: Date.now() }]);
  }
  function occupiedTimes(exceptId) { return getDrafts().filter(d => d.at && d.id !== exceptId).map(d => d.at).concat(LS.get('sent', []).map(s => s.at)); }
  function assignAll() {
    const ds = getDrafts(), s = getSched(), now = Date.now();
    const pendingIds = ds.filter(d => !d.at).map(d => d.id);
    const slots = nextFreeSlots(s, occupiedTimes(), now, pendingIds.length);
    let i = 0;
    for (const d of ds) if (!d.at && i < slots.length) d.at = slots[i++];
    saveDrafts(ds);
    return { assigned: i, wanted: pendingIds.length };
  }
  async function waitFor(sel, ms) { const end = Date.now() + ms; while (Date.now() < end) { const e = document.querySelector(sel); if (e) return e; await sleep(200); } return null; }
  function insertText(target, text) {
    target.focus();
    let ok = false;
    try { ok = document.execCommand('insertText', false, text); } catch {}
    if (!ok || !(target.textContent || '').trim()) {
      const dt = new DataTransfer(); dt.setData('text/plain', text);
      target.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
    }
  }
  /** 打开 X 发帖框并填入；autoSend 时点「发帖」。返回 'sent' | 'filled' | 失败原因 */
  async function fillComposer(text, autoSend) {
    let ta = document.querySelector('[role="dialog"] [data-testid="tweetTextarea_0"]');
    if (!ta) {
      const btn = document.querySelector('a[data-testid="SideNav_NewTweet_Button"]');
      if (btn) btn.click(); else { history.pushState({}, '', '/compose/post'); W.dispatchEvent(new PopStateEvent('popstate')); }
      ta = await waitFor('[data-testid="tweetTextarea_0"]', 10000);
    }
    if (!ta) return '没打开发帖框';
    if ((ta.textContent || '').trim()) return '发帖框里已有内容，未覆盖';
    insertText(ta, text);
    await sleep(900);
    if (!autoSend) return 'filled';
    const send = await waitFor('[data-testid="tweetButton"]:not([aria-disabled="true"])', 6000);
    if (!send) return '发帖按钮不可用（字数超限或内容为空）';
    send.click();
    for (let i = 0; i < 40; i++) { await sleep(250); if (!document.querySelector('[data-testid="tweetTextarea_0"]')) return 'sent'; }
    return '点了发帖但发帖框没关闭，请手动确认';
  }
  let posting = false;
  async function schedulerTick() {
    if (posting) return;
    const now = Date.now(), ds = getDrafts();
    const due = ds.filter(d => d.at && d.at <= now && !d.missed).sort((a, b) => a.at - b.at)[0];
    if (!due) return;
    if (now - due.at > 10 * 60e3) { due.missed = true; saveDrafts(ds); toast('有定时草稿已错过（页面当时没开），已在「发帖」里标出，不会自动补发', 5000); return; }
    const lock = LS.get('sendlock', 0);
    if (now - lock < 90e3) return; // 别的标签页正在发
    LS.set('sendlock', now);
    posting = true;
    try {
      const r = await fillComposer(due.text, !cfg.fillOnly);
      const left = getDrafts();
      const d = left.find(x => x.id === due.id);
      if (r === 'sent' || r === 'filled') {
        saveDrafts(left.filter(x => x.id !== due.id));
        const sent = LS.get('sent', []); sent.push({ at: due.at, done: Date.now(), text: due.text.slice(0, 60), mode: r }); LS.set('sent', sent.slice(-50));
        toast(r === 'sent' ? '定时草稿已发出' : '定时草稿已填入发帖框，请检查后点发帖', 4000);
      } else if (d) { d.missed = true; d.err = r; saveDrafts(left); toast('定时发帖未完成：' + r, 5000); }
    } finally { posting = false; LS.set('sendlock', 0); }
  }

  // ---------------- 文章编辑器：粘贴 Markdown 自动排版 + 本机备份（compose/article-editor.ts） ----------------
  const ART_PATH = /^\/compose\/articles\/edit\/(\d{1,25})/;
  const TITLE_SEL = 'textarea[name="文章标题"], [data-testid="twitter-article-title"] textarea, textarea[placeholder*="标题"], textarea[placeholder="Add a title"]';
  let plainUntil = 0, artObserved = null, artObserver = null, backupTimer = null, artRenderTimer = null;
  const artEditor = () => (ART_PATH.test(location.pathname) ? document.querySelector('[data-testid="composer"]') : null);
  const artTitle = () => document.querySelector(TITLE_SEL)?.value ?? '';
  function pasteHtml(editor, html, text) {
    const dt = new DataTransfer(); dt.setData('text/html', html); dt.setData('text/plain', text);
    editor.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
  }
  function mdEscape(t) { return t.replace(/([\\`*_[\]])/g, '\\$1'); }
  function mdWrap(text, style) {
    if (!text.trim()) return text;
    const lead = /^\s*/.exec(text)[0], tail = /\s*$/.exec(text)[0];
    let core = text.slice(lead.length, text.length - tail.length);
    if (/line-through/.test(style)) core = `~~${core}~~`;
    if (/italic/.test(style)) core = `*${core}*`;
    if (/bold|font-weight:\s*[6-9]00/.test(style)) core = `**${core}**`;
    return lead + core + tail;
  }
  function inlineMd(node) {
    if (node.nodeType === 3) return mdEscape(node.textContent || '');
    if (!(node instanceof Element)) return '';
    if (node.tagName === 'A') { const href = node.getAttribute('href') || '', label = [...node.childNodes].map(inlineMd).join(''); return /^(https?:|mailto:)/i.test(href) ? `[${label}](${href})` : label; }
    if (node.matches('span[data-offset-key]') && node.querySelector('[data-text="true"]')) return mdWrap(mdEscape(node.textContent || ''), node.getAttribute('style') || '');
    return [...node.childNodes].map(inlineMd).join('');
  }
  function articleToMarkdown(editor, title = '') {
    const out = [];
    if (title.trim()) out.push(`# ${title.trim()}`);
    let prev = null, counter = 0;
    for (const block of editor.querySelectorAll('[data-block="true"]')) {
      const tag = block.tagName, cls = block.className || '';
      const kind = tag === 'H1' || /header-one/.test(cls) ? 'h1' : tag === 'H2' || /header-two/.test(cls) ? 'h2' : /unordered-list-item/.test(cls) ? 'ul' : /ordered-list-item/.test(cls) ? 'ol' : tag === 'BLOCKQUOTE' || /blockquote/.test(cls) ? 'quote' : 'p';
      const text = inlineMd(block).replace(/\u200b/g, '');
      if (kind !== 'ol') counter = 0;
      const indent = '  '.repeat(Number((/DraftStyleDefault-depth(\d)/.exec(cls) || [])[1] || 0));
      let line;
      if (kind === 'h1') line = `## ${text.trim()}`;
      else if (kind === 'h2') line = `### ${text.trim()}`;
      else if (kind === 'ul') line = `${indent}- ${text.trim()}`;
      else if (kind === 'ol') { counter++; line = `${indent}${counter}. ${text.trim()}`; }
      else if (kind === 'quote') line = text.split('\n').map(p => `> ${p}`).join('\n');
      else line = text.split('\n').join('  \n');
      if (kind === 'p' && !text.trim()) { prev = kind; continue; }
      out.push((kind === 'ul' || kind === 'ol') && prev === kind ? `\n${line}` : `\n\n${line}`);
      prev = kind;
    }
    return out.join('').replace(/^\n+/, '').trim() + '\n';
  }
  function scheduleBackup() {
    clearTimeout(backupTimer);
    backupTimer = setTimeout(() => {
      const ed = artEditor(), id = ART_PATH.exec(location.pathname)?.[1];
      if (!ed || !id) return;
      const list = LS.get('abk', []);
      const next = reduceBackups(list, id, { savedAt: Date.now(), title: artTitle(), markdown: articleToMarkdown(ed) });
      if (next !== list) LS.set('abk', next);
    }, 5000);
  }
  function fillTitle(title, ed) {
    const input = document.querySelector(TITLE_SEL);
    if (!input || input.value.trim() !== '') return;
    input.focus(); input.select();
    if (!document.execCommand('insertText', false, title)) input.value = title;
    ed.focus();
  }
  function convertAndPaste(ed, md) {
    const r = markdownToArticle(md);
    if (r.html) pasteHtml(ed, r.html, r.text);
    if (r.title) setTimeout(() => fillTitle(r.title, ed), 300);
  }
  function onArticlePaste(ev) {
    if (!cfg.articleHelper || !ev.isTrusted) return;
    const ed = ev.target?.closest?.('[data-testid="composer"]');
    if (!ed || !ART_PATH.test(location.pathname) || Date.now() < plainUntil) return;
    const d = ev.clipboardData;
    if (!d || d.files.length) return;
    const text = d.getData('text/plain'), html = d.getData('text/html');
    if (!looksLikeMarkdown(text) || (html && htmlHasStructure(html))) return;
    ev.preventDefault(); ev.stopImmediatePropagation();
    convertAndPaste(ed, text);
    toast('已按 Markdown 排版 · ⌘Z / Ctrl+Z 撤销；⌘⇧V 粘贴原文');
  }
  function renderArtPanel() {
    const ed = cfg.articleHelper ? artEditor() : null;
    let p = document.getElementById('xs-art');
    if (!ed) { p?.remove(); return; }
    if (!p) { p = el('div'); p.id = 'xs-art'; document.body.appendChild(p); }
    const text = [...ed.querySelectorAll('[data-block="true"]')].map(b => b.textContent || '').join('\n');
    const st = textStats(text);
    const outline = [...ed.querySelectorAll('h1[data-block="true"], h2[data-block="true"]')].map(e => ({ e, lv: e.tagName === 'H1' ? 1 : 2, t: (e.textContent || '').trim() })).filter(x => x.t);
    p.innerHTML = `<b>大纲</b> <span style="color:#8b98a5">${st.cjk} 字${st.words ? ' · ' + st.words + ' 词' : ''} · ${st.minutes} 分钟</span><br><button data-a="imp">导入 .md</button><button data-a="cp">复制为 Markdown</button><div style="color:#8b98a5">粘贴 Markdown 自动排版 · 内容每 5 秒本机备份</div><ol style="margin:4px 0;padding-left:16px">${outline.map((o, i) => `<li data-i="${i}" style="${o.lv === 2 ? 'padding-left:10px;color:#8b98a5' : ''}">${esc(o.t)}</li>`).join('')}</ol>`;
    p.querySelectorAll('li').forEach(li => { li.onclick = () => outline[+li.dataset.i]?.e.scrollIntoView({ block: 'center', behavior: 'smooth' }); });
    p.querySelector('[data-a="cp"]').onclick = () => navigator.clipboard.writeText(articleToMarkdown(ed, artTitle())).then(() => toast('已复制 Markdown'), () => toast('复制失败'));
    p.querySelector('[data-a="imp"]').onclick = () => {
      const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.md,.markdown,.txt,text/markdown,text/plain';
      inp.onchange = async () => {
        const f = inp.files?.[0]; if (!f) return;
        const md = await f.text();
        ed.focus();
        const sel = getSelection(), range = document.createRange();
        const blocks = ed.querySelectorAll('[data-block="true"]'); const node = blocks[blocks.length - 1] || ed;
        range.selectNodeContents(node); range.collapse(false); sel.removeAllRanges(); sel.addRange(range);
        await sleep(60);
        convertAndPaste(ed, md); toast('已导入');
      };
      inp.click();
    };
  }
  function articleTick() {
    const ed = cfg.articleHelper ? artEditor() : null;
    if (ed !== artObserved) {
      artObserver?.disconnect(); artObserved = ed;
      if (ed) {
        artObserver = new MutationObserver(() => { scheduleBackup(); clearTimeout(artRenderTimer); artRenderTimer = setTimeout(renderArtPanel, 400); });
        artObserver.observe(ed, { childList: true, subtree: true, characterData: true });
        scheduleBackup();
      }
      renderArtPanel();
    }
  }

  // ---------------- 浮动面板 ----------------
  let pan = null, tab = LS.get('tab', 'clean');
  const TABS = [['clean', '清理'], ['hot', '热帖'], ['profile', '主页'], ['compose', '发帖'], ['ai', 'AI 味'], ['settings', '设置']];
  function openPanel(which) {
    if (which) { tab = which; LS.set('tab', tab); }
    if (!pan) buildPanel(); else refreshPanel();
  }
  function buildPanel() {
    pan = el('div'); pan.id = 'xs-pan';
    const pos = LS.get('pos', { left: 60, top: 80 });
    pan.style.left = Math.min(pos.left, innerWidth - 120) + 'px'; pan.style.top = Math.min(pos.top, innerHeight - 80) + 'px';
    pan.innerHTML = `<div class="xs-hd"><b>X滤</b><span class="xs-sm">v1.6.0</span><button class="xs-x" title="关闭">✕</button></div><div class="xs-tabs">${TABS.map(([k, n]) => `<button data-t="${k}">${n}</button>`).join('')}</div><div class="xs-bd"></div>`;
    document.body.appendChild(pan);
    pan.querySelector('.xs-x').onclick = () => { pan.remove(); pan = null; };
    pan.querySelectorAll('.xs-tabs button').forEach(b => { b.onclick = () => { tab = b.dataset.t; LS.set('tab', tab); refreshPanel(); }; });
    const hd = pan.querySelector('.xs-hd');
    hd.addEventListener('pointerdown', e => {
      if (e.target.closest('button') || e.button > 0) return;
      e.preventDefault();
      const sx = e.clientX - pan.offsetLeft, sy = e.clientY - pan.offsetTop;
      try { hd.setPointerCapture(e.pointerId); } catch {}
      const mv = ev => { ev.preventDefault(); pan.style.left = Math.max(0, Math.min(innerWidth - 80, ev.clientX - sx)) + 'px'; pan.style.top = Math.max(0, Math.min(innerHeight - 40, ev.clientY - sy)) + 'px'; };
      const up = () => { hd.removeEventListener('pointermove', mv); hd.removeEventListener('pointerup', up); hd.removeEventListener('pointercancel', up); try { hd.releasePointerCapture(e.pointerId); } catch {} LS.set('pos', { left: pan.offsetLeft, top: pan.offsetTop }); };
      hd.addEventListener('pointermove', mv, { passive: false }); hd.addEventListener('pointerup', up); hd.addEventListener('pointercancel', up);
    }, { passive: false });
    refreshPanel();
  }
  function refreshPanel() {
    if (!pan) return;
    pan.querySelectorAll('.xs-tabs button').forEach(b => b.classList.toggle('on', b.dataset.t === tab));
    const bd = pan.querySelector('.xs-bd');
    const keepScroll = bd.scrollTop;
    try { ({ clean: tabClean, hot: tabHot, profile: tabProfile, compose: tabCompose, ai: tabAi, settings: tabSettings })[tab](bd); }
    catch (e) { bd.textContent = '出错了：' + e.message; console.warn(e); }
    bd.scrollTop = keepScroll;
  }
  const on = (root, sel, ev, fn) => root.querySelectorAll(sel).forEach(n => n.addEventListener(ev, fn));

  // 清理
  function tabClean(bd) {
    const list = [...flagged.values()].filter(x => !blockedSet.has(x.uid)).sort((a, b) => b.at - a.at);
    const pause = LS.get('pause', 0);
    bd.innerHTML = `<div class="xs-note">今日已拉黑 ${todayBlocks().length}/400${pause > Date.now() ? ` · <span class="xs-warn">限流暂停到 ${new Date(pause).toLocaleTimeString()}</span>` : ''} · 社区名单 ${CL ? `v${esc(CL.v)}（${Object.keys(CL.rows).length} 个）` : '未同步'}</div>
<div class="xs-note">本次浏览中打了黄框的账号（${list.length}）。拉黑只在你点击时调用 X 原生接口，批量时每个间隔 2–4 秒，遇到 429 或人机验证立即停止。</div>
${list.length ? `<button class="xs-a red" data-a="all">${batchRunning ? '停止批量拉黑' : '全部拉黑（逐个）'}</button><span class="xs-sm" id="xs-bprog"></span>` : ''}
<div>${list.map(x => `<div class="xs-item"><a href="/${esc(x.sn)}">@${esc(x.sn)}</a> <span class="xs-sm">${esc(x.name)}</span><br><span class="xs-sm">${esc(x.reason)}</span><br><span class="xs-sm">${esc(x.text)}</span><br><button class="xs-a red" data-b="${esc(x.uid)}">拉黑</button><button class="xs-a gray" data-w="${esc(x.uid)}">误报</button></div>`).join('') || '<div class="xs-note">还没有发现可疑账号。</div>'}</div>`;
    on(bd, '[data-b]', 'click', async e => { const b = e.currentTarget; b.disabled = true; try { await block(b.dataset.b); b.textContent = '已拉黑'; schedule(); } catch (err) { b.textContent = err.message; b.disabled = false; } });
    on(bd, '[data-w]', 'click', e => { const w = LS.get('white', []); w.push(e.currentTarget.dataset.w); LS.set('white', w); flagged.delete(e.currentTarget.dataset.w); bumpRev(); refreshPanel(); });
    on(bd, '[data-a="all"]', 'click', () => {
      if (batchRunning) { batchStop = true; return; }
      if (!confirm(`确定逐个拉黑这 ${list.length} 个账号？`)) return;
      blockBatch(list, (n, err) => { const p = document.getElementById('xs-bprog'); if (p) p.textContent = ` 已拉黑 ${n}` + (err ? ` · ${err}` : ''); schedule(); }).then(() => refreshPanel());
      refreshPanel();
    });
  }

  // 热帖（我最近 2 小时刷到的；算法同上游 tweet-stats）
  let hotMembers = new Set();
  function hotItems() {
    const now = Date.now(), items = [];
    for (const t of tweets.values()) {
      if (now - t.lastSeenAt > 2 * 3600e3 || t.isRT) continue;
      const u = users.get(t.uid), age = ageHours(t.created, now), v = tweetVelocity(t);
      const br = u ? breakoutRatio(t.views, u.fol) : null;
      items.push({ t, u, v, age, br, heat: heatScore({ velocityPerHour: v, breakout: br, ageHours: age }), opp: replyOpportunity({ velocityPerHour: v, ageHours: age, replies: t.replies }), viral: viralScore({ views: t.views, likes: t.likes, retweets: t.rts, replies: t.replies, quotes: t.quotes, ageHours: age, followers: u?.fol }) });
    }
    const threshold = hotThreshold(items.map(i => i.v).filter(v => v !== null));
    const excluded = it => isHotListExcluded({ handle: it.u?.sn || '', displayName: it.u?.name, text: it.t.text, sensitive: it.t.sensitive }) || (it.u && spamOf(it.t, it.u, null));
    const hot = items.filter(it => it.heat !== null && it.v !== null && (it.v >= threshold || (hotMembers.has(it.t.id) && it.v >= threshold * HOT_EXIT_RATIO)) && !excluded(it));
    hotMembers = new Set(hot.map(i => i.t.id));
    const s = cfg.hotSort;
    const keyOf = it => (s === 'velocity' ? it.v : s === 'opportunity' ? (it.opp ? it.opp.score : -1) : s === 'recent' ? (it.t.seenAt || 0) : it.heat);
    return { list: hot.filter(it => (s !== 'opportunity' || it.opp) && (s !== 'recent' || it.t.seenAt)).sort((a, b) => keyOf(b) - keyOf(a) || b.heat - a.heat).slice(0, 30), threshold, total: items.length };
  }
  function tabHot(bd) {
    const { list, threshold, total } = hotItems();
    bd.innerHTML = `<div class="xs-note">最近 2 小时刷到 ${total} 条帖子，流速 ≥ ${fmt(threshold)}/h 的算热帖（门槛会按你的圈子自动下调，最低 300/h）。只用页面已加载的数据。</div>
排序 <select id="xs-hs">${[['heat', '热度'], ['velocity', '流速'], ['opportunity', '回复机会'], ['recent', '最近刷到']].map(([k, n]) => `<option value="${k}" ${cfg.hotSort === k ? 'selected' : ''}>${n}</option>`).join('')}</select>
<ol>${list.map(it => `<li><b>${fmt(it.v)}/h</b> <span class="xs-sm">@${esc(it.u?.sn || '?')} · 预计24h ${fmt(projectedViews(it.t.views, it.age) || 0)} · 爆帖指数 ${it.viral ?? '-'}${it.br !== null && it.br >= 3 ? ' · 破圈×' + fmtX(it.br) : ''}${it.opp ? ` · 回复机会：还剩 ${Math.round(it.opp.hoursLeft)}h，约 ${fmt(it.opp.remainingViews)} 浏览，${it.opp.competition} 条回复` : ''}</span><br><a href="/${esc(it.u?.sn || 'i')}/status/${it.t.id}">${esc((it.t.text || '').slice(0, 90))}</a></li>`).join('') || '<li>最近 2 小时还没刷到够热的帖子</li>'}</ol>`;
    bd.querySelector('#xs-hs').onchange = e => { cfg.hotSort = e.target.value; LS.set('cfg', cfg); refreshPanel(); };
  }

  // 主页
  function tabProfile(bd) {
    const sn = profileHandle();
    if (!sn) { bd.innerHTML = '<div class="xs-note">打开一个博主的主页，这里显示 TA 每条帖子相对 TA 自己中位数的倍数、哪种形式和哪个时段表现最好。往下滚动主页，帖子会自动收进来；也可以点「补全这个博主」。</div>'; return; }
    const S = profileSummary(sn), an = S.an, now = Date.now();
    const posts = S.posts.filter(p => p.kind !== 'reply').map(p => ({ p, s: an?.scores.get(p.postId) })).sort((a, b) => (b.s?.multiple ?? -1) - (a.s?.multiple ?? -1));
    let html = `<div><b>@${esc(sn)}</b> <span class="xs-sm">已收 ${S.count} 条${an?.baseline ? ` · 基线 ${an.baseline.sample} 条满 24 小时的原创/引用 · 中位浏览 ${fmt(an.baseline.medianViews)}${an.outlierRate !== null ? ' · 爆款率 ' + pct(an.outlierRate) : ''}` : ''}</span></div>
<button class="xs-a" data-a="fill">${fill.running ? '停止补全' : '补全这个博主'}</button><span class="xs-sm">${esc(fill.msg)}</span>`;
    if (!an?.baseline) html += `<div class="xs-note">满 24 小时的原创帖子少于 ${PROFILE_MIN_SAMPLE} 条，暂不算倍数。</div>`;
    if (an?.formats.length) html += `<h4>内容形式（中位倍数）</h4>${an.formats.map(f => `${FORMAT_NAMES[f.format]} ×${fmtX(f.medianMultiple)} <span class="xs-sm">${f.count} 条</span>`).join(' · ')}`;
    if (an?.heatmap) {
      const c = an.heatmap.cells, n = an.heatmap.counts;
      html += `<h4>发帖时段（中位倍数，每格 4 小时，本地时间）</h4><table><tr><th></th>${Array.from({ length: 6 }, (_, s) => `<th>${s * 4}</th>`).join('')}</tr>${c.map((row, d) => `<tr><th>${'日一二三四五六'[d]}</th>${row.map((v, s) => `<td title="${n[d][s]} 条" style="background:${v === null ? 'transparent' : `rgba(212,160,23,${Math.min(0.85, 0.12 + Math.log2(1 + v) / 3)})`}">${v === null ? '·' : fmtX(v)}</td>`).join('')}</tr>`).join('')}</table>`;
      const best = bestSlots(c, 2);
      if (best.length) html += `<div class="xs-note">表现最好的时段：${best.map(b => `${SLOT_LABEL(b.slot)} ×${fmtX(b.score)}`).join('、')}</div>`;
    }
    html += `<h4>帖子倍数（按倍数排序，前 60）</h4><ol>${posts.slice(0, 60).map(({ p, s }) => {
      const t = tweets.get(p.postId);
      const m = s && s.multiple !== null ? `${s.estimated ? '≈' : ''}×${fmtX(s.multiple)}` : '-';
      return `<li><b style="color:${s?.multiple >= OUTLIER_MULTIPLE ? '#d4a017' : 'inherit'}">${m}</b> <span class="xs-sm">${fmt(p.views || 0)} 浏览 · ${FORMAT_NAMES[formatOf(p)]}${p.pinned ? ' · 置顶' : ''} · ${p.createdAt ? new Date(p.createdAt).toLocaleDateString() : ''}</span><br><a href="/${esc(sn)}/status/${p.postId}">${esc((t?.text || '(文本未缓存)').slice(0, 70))}</a></li>`;
    }).join('')}</ol>`;
    bd.innerHTML = html;
    on(bd, '[data-a="fill"]', 'click', () => (fill.running ? fill.stop() : fill.run(sn)));
  }

  // 发帖
  function tabCompose(bd) {
    const s = getSched(), now = Date.now(), ds = getDrafts();
    const sum = capacitySummary(s, occupiedTimes(), now, 7);
    const me = myName();
    const myAn = me ? authorAnalysis(me) : null;
    const rec = myAn?.heatmap ? recommendTimes(myAn.heatmap.cells) : [];
    const backups = LS.get('abk', []);
    const DAYS = '日一二三四五六';
    bd.innerHTML = `<h4>发帖节奏</h4>
<div class="xs-note">在哪些天的哪些时段发、每小时最多几条。按这里生成名额，草稿排进空档。</div>
${s.windows.map((w, i) => `<div class="xs-item" data-w="${i}"><span class="xs-days">${[0, 1, 2, 3, 4, 5, 6].map(d => `<label><input type="checkbox" data-d="${d}" ${w.days.includes(d) ? 'checked' : ''}>${DAYS[d]}</label>`).join('')}</span><br>
<input type="time" data-k="start" value="${w.start}"> – <input type="text" data-k="end" value="${w.end}" size="5"> 每小时 <select data-k="perHour">${[1, 2, 3, 4].map(n => `<option ${w.perHour === n ? 'selected' : ''}>${n}</option>`).join('')}</select> 条 <button class="xs-a gray" data-del="${i}">删除</button></div>`).join('')}
<button class="xs-a" data-a="addw">＋时段</button>
<div>相邻至少隔 <select data-g="minGapMinutes">${[0, 10, 15, 30, 60, 120].map(n => `<option ${s.minGapMinutes === n ? 'selected' : ''}>${n}</option>`).join('')}</select> 分钟 · 最早 <select data-g="leadMinutes">${[0, 5, 10, 30, 60].map(n => `<option ${s.leadMinutes === n ? 'selected' : ''}>${n}</option>`).join('')}</select> 分钟后 · 最多排 <select data-g="horizonDays">${[7, 14, 30].map(n => `<option ${s.horizonDays === n ? 'selected' : ''}>${n}</option>`).join('')}</select> 天 · <label><input type="checkbox" data-g="randomize" ${s.randomize ? 'checked' : ''}>分钟随机</label></div>
<button class="xs-a" data-a="savew">保存节奏</button>${rec.length ? `<span class="xs-sm">按你主页的时段表现，推荐 ${rec.join('、')}</span>` : ''}
<h4>每小时容量（未来 7 天：共 ${sum.capacity} 个名额，已排 ${sum.used}，剩 ${sum.free}）</h4>
${sum.days.map(d => `<div class="xs-sm">${dayLabel(d.at, now)}：${d.hours.map(h => `${new Date(h.at).getHours()}时 ${h.used}/${h.capacity}`).join(' · ')}</div>`).join('') || '<div class="xs-note">没有设置时段。</div>'}
<h4>草稿队列（${ds.length}）</h4>
<div class="xs-warn">⚠ 定时发帖只在 x.com 页面开着时生效（任一标签页即可）：到点自动打开发帖框、填入草稿${cfg.fillOnly ? '，由你手动点发帖' : '并点「发帖」'}。页面关着时错过的不会补发，会标成「已错过」。草稿只存在本机 localStorage。</div>
<label><input type="checkbox" id="xs-fo" ${cfg.fillOnly ? 'checked' : ''}>到点只填入，不自动点发帖</label>
<textarea id="xs-dt" placeholder="写一条草稿…"></textarea><span class="xs-sm" id="xs-dl">0/280</span>
<button class="xs-a" data-a="add">加入队列</button><button class="xs-a" data-a="assign">未排的全部排进空档</button>
${ds.map((d, i) => `<div class="xs-item"><div style="white-space:pre-wrap">${esc(d.text.slice(0, 280))}${d.text.length > 280 ? '…' : ''}</div>
<span class="xs-sm">${tweetLength(d.text)}/280 · ${d.at ? (d.missed ? `<span class="xs-warn">已错过 ${slotLabel(d.at, now)}${d.err ? '（' + esc(d.err) + '）' : ''}</span>` : '定时 ' + slotLabel(d.at, now)) : '未排期'}</span><br>
<button class="xs-a" data-f="${i}">填入发帖框</button>${d.at ? `<button class="xs-a gray" data-un="${i}">取消定时</button>` : `<button class="xs-a" data-one="${i}">排进下一个空档</button>`}<button class="xs-a gray" data-up="${i}">↑</button><button class="xs-a gray" data-dn="${i}">↓</button><button class="xs-a gray" data-ed="${i}">编辑</button><button class="xs-a red" data-rm="${i}">删除</button></div>`).join('')}
<h4>文章本机备份（${backups.length}）</h4>
<div class="xs-note">在 X 文章编辑器里写作时，标题和正文（转成 Markdown）每 5 秒存一次，每篇留 5 个版本。在编辑器里直接粘贴 Markdown 会自动转换格式。<label><input type="checkbox" id="xs-ah" ${cfg.articleHelper ? 'checked' : ''}>启用文章编辑增强</label></div>
${backups.map((b, i) => `<div class="xs-item"><b>${esc(b.versions[0].title || '(无标题)')}</b> <span class="xs-sm">${new Date(b.versions[0].savedAt).toLocaleString()} · ${b.versions.length} 版</span><br>${b.versions.map((v, j) => `<button class="xs-a" data-bk="${i}:${j}">复制版本 ${j + 1}</button>`).join('')}<button class="xs-a red" data-bd="${i}">删除</button></div>`).join('')}`;
    const ta = bd.querySelector('#xs-dt'), dl = bd.querySelector('#xs-dl');
    ta.oninput = () => { const n = tweetLength(ta.value); dl.textContent = `${n}/280`; dl.style.color = n > 280 ? '#f4212e' : ''; };
    const readWindows = () => [...bd.querySelectorAll('[data-w]')].map((row, i) => ({ id: s.windows[i].id, days: [...row.querySelectorAll('[data-d]')].filter(c => c.checked).map(c => +c.dataset.d), start: row.querySelector('[data-k="start"]').value, end: row.querySelector('[data-k="end"]').value.trim(), perHour: +row.querySelector('[data-k="perHour"]').value }));
    const saveSched = windows => {
      const g = k => bd.querySelector(`[data-g="${k}"]`);
      LS.set('sched', normalizeSchedule({ windows, minGapMinutes: +g('minGapMinutes').value, leadMinutes: +g('leadMinutes').value, horizonDays: +g('horizonDays').value, randomize: g('randomize').checked }));
      refreshPanel();
    };
    on(bd, '[data-a="savew"]', 'click', () => { saveSched(readWindows()); toast('节奏已保存'); });
    on(bd, '[data-a="addw"]', 'click', () => saveSched([...readWindows(), { id: 'w' + Date.now().toString(36), days: [0, 1, 2, 3, 4, 5, 6], start: '20:00', end: '21:00', perHour: 1 }]));
    on(bd, '[data-del]', 'click', e => saveSched(readWindows().filter((_, i) => i !== +e.currentTarget.dataset.del)));
    on(bd, '[data-a="add"]', 'click', () => { addDraft(ta.value); });
    on(bd, '[data-a="assign"]', 'click', () => { const r = assignAll(); toast(r.assigned < r.wanted ? `排了 ${r.assigned}/${r.wanted} 条，时段名额不够` : `排了 ${r.assigned} 条`); });
    bd.querySelector('#xs-fo').onchange = e => { cfg.fillOnly = e.target.checked; LS.set('cfg', cfg); refreshPanel(); };
    bd.querySelector('#xs-ah').onchange = e => { cfg.articleHelper = e.target.checked; LS.set('cfg', cfg); articleTick(); };
    const mut = fn => e => { const list = getDrafts(); fn(list, +Object.values(e.currentTarget.dataset)[0]); saveDrafts(list); };
    on(bd, '[data-rm]', 'click', mut((l, i) => l.splice(i, 1)));
    on(bd, '[data-up]', 'click', mut((l, i) => { if (i > 0) [l[i - 1], l[i]] = [l[i], l[i - 1]]; }));
    on(bd, '[data-dn]', 'click', mut((l, i) => { if (i < l.length - 1) [l[i + 1], l[i]] = [l[i], l[i + 1]]; }));
    on(bd, '[data-un]', 'click', mut((l, i) => { delete l[i].at; delete l[i].missed; delete l[i].err; }));
    on(bd, '[data-one]', 'click', mut((l, i) => { const at = nextFreeSlots(getSched(), occupiedTimes(l[i].id), Date.now(), 1)[0]; if (at) l[i].at = at; else toast('设置的时段里没有空档了'); }));
    on(bd, '[data-ed]', 'click', mut((l, i) => { const t = prompt('编辑草稿', l[i].text); if (t !== null && t.trim()) l[i].text = t.trim(); }));
    on(bd, '[data-f]', 'click', async e => { const d = getDrafts()[+e.currentTarget.dataset.f]; if (!d) return; const r = await fillComposer(d.text, false); if (r !== 'filled') toast(r); });
    on(bd, '[data-bk]', 'click', e => { const [i, j] = e.currentTarget.dataset.bk.split(':').map(Number); const v = LS.get('abk', [])[i]?.versions[j]; if (v) navigator.clipboard.writeText((v.title ? `# ${v.title}\n\n` : '') + v.markdown).then(() => toast('已复制 Markdown')); });
    on(bd, '[data-bd]', 'click', e => { const l = LS.get('abk', []); l.splice(+e.currentTarget.dataset.bd, 1); LS.set('abk', l); refreshPanel(); });
  }

  // AI 味
  function tabAi(bd) {
    const sn = profileHandle(), all = aiResults();
    const cur = sn ? all[sn.toLowerCase()] : null;
    const recent = Object.entries(all).sort((a, b) => b[1].at - a[1].at).slice(0, 30);
    const color = t => ({ ai: '#ff4d6d', mixed: '#ffb020', human: '#22d39b' }[t] || '#8b98a5');
    bd.innerHTML = `<div class="xs-note">只在你点击时检测：打开对方的「回复」页，读最近 10 条回复（同一原帖只取一条、至少回给 4 个不同的人），必要时自动向下滚动加载；全部在本机计算，不上传、不投票。</div>
<div class="xs-warn">说明：原项目的打分来自其服务端大模型；这里把同一份「AI 套路」清单做成本地特征（工整完整句、先肯定再升华的固定骨架、以提问结尾、长度均匀、少短句、回复间隔机械，口语毛边往真人方向扣分），再套用原项目的判定阈值和档位。结果只作参考。</div>
${sn ? `<button class="xs-a" data-a="go">${aiRun.running ? '停止检测' : `检测 @${esc(sn)} 的 AI 味`}</button>` : '<div class="xs-note">先打开一个账号的主页。</div>'}
<div class="xs-sm">${esc(aiRun.msg)}</div>
${cur ? `<div class="xs-item"><div style="font-size:22px;font-weight:700;color:${color(cur.tone)}">AI 味 ${cur.percent}% · ${esc(cur.level)}</div><div>${esc(cur.roast)}</div>
<div class="xs-sm">基于 ${cur.n} 条回复 · ≤90 秒间隔占比 ${pct(cur.rhythm.fast)} · ≤6 字短回复 ${pct(cur.rhythm.short)} · 长度变异系数 ${cur.rhythm.cv.toFixed(2)}</div>
<div class="xs-sm">特征：固定骨架 ${pct(cur.features.skeleton)} · 提问结尾 ${pct(cur.features.question)} · 工整完整句 ${pct(cur.features.complete)} · 口语毛边 ${pct(cur.features.casual)}</div>
<details><summary class="xs-sm">看用到的回复</summary><ol>${(cur.sample || []).map(r => `<li>${esc(r.text)}${r.parent ? `<br><span class="xs-sm">↳ 回复：${esc(r.parent)}</span>` : ''}</li>`).join('')}</ol></details></div>` : ''}
<h4>检测过的账号</h4>${recent.map(([h, r]) => `<div class="xs-sm"><a href="/${esc(h)}">@${esc(h)}</a> <b style="color:${color(r.tone)}">${r.verdict === 'insufficient' ? '证据不足' : r.percent + '%'}</b> ${esc(r.level)} · ${new Date(r.at).toLocaleDateString()}</div>`).join('') || '<div class="xs-note">还没有。</div>'}
${recent.length ? '<button class="xs-a gray" data-a="clr">清空记录</button>' : ''}`;
    on(bd, '[data-a="go"]', 'click', () => startAiCheck(sn));
    on(bd, '[data-a="clr"]', 'click', () => { LS.set('ai', {}); bumpRev(); refreshPanel(); });
  }

  // 设置
  function tabSettings(bd) {
    const kst = LS.get('kpst', {}), cst = LS.get('clst', {});
    const gmOk = typeof GM_xmlhttpRequest === 'function';
    bd.innerHTML = `<h4>词库（命中只打黄框，不会自动拉黑）</h4>
${PACK.packs.map(p => `<label><input type="checkbox" data-p="${esc(p.id)}" ${cfg.packs[p.id] ? 'checked' : ''}> ${esc(p.name)} <span class="xs-sm">${p.rules.length} 条</span></label><br>`).join('')}
<div class="xs-sm">词库版本 ${esc(PACK.v)}（${PACK.builtin ? '内置' : '已在线更新'}）${kst.at ? ` · 上次检查 ${new Date(kst.at).toLocaleString()}${kst.ok ? '' : ' · 失败：' + esc(kst.err) + '，已用内置词库'}` : ''}</div>
<button class="xs-a" data-a="kp">检查词库更新</button>
<h4>自定义关键词（一行一个，最多 80 个）</h4><textarea id="xs-kw"></textarea><button class="xs-a" data-a="kw">保存</button>
<h4>社区黑名单（只读）</h4>
<label><input type="checkbox" id="xs-cl" ${cfg.community ? 'checked' : ''}> 用公开社区黑名单标黄框（每 3 小时拉一次增量，只下载、不上传）</label>
<div class="xs-sm">${CL ? `版本 ${esc(CL.v)} · ${Object.keys(CL.rows).length} 个账号 · 白名单 ${WHITE.size}` : '尚未同步'}${cst.at ? ` · 上次 ${new Date(cst.at).toLocaleString()}${cst.ok ? '' : ' · 失败：' + esc(cst.err) + '（继续用本地缓存）'}` : ''}</div>
<button class="xs-a" data-a="cl">立即同步</button>
${gmOk ? '' : '<div class="xs-warn">当前脚本管理器没提供 GM_xmlhttpRequest，在线词库和社区名单不可用，已降级为内置词库。</div>'}
<h4>检测强度</h4>
<label><input type="radio" name="xs-st" value="0" ${cfg.deepClean ? '' : 'checked'}> 标准</label>
<label><input type="radio" name="xs-st" value="1" ${cfg.deepClean ? 'checked' : ''}> 大扫除（额外用社区话术指纹 / SimHash 变体匹配，标得更多也更容易误标）</label>
<h4>其他</h4>
<label><input type="checkbox" id="xs-sf" ${cfg.skipFollowing ? 'checked' : ''}> 不给我关注的人打框</label><br>
<label><input type="checkbox" id="xs-bg" ${cfg.badges ? 'checked' : ''}> 在帖子上显示量级 / 流速 / 破圈 / 倍数</label><br>
<label><input type="checkbox" id="xs-ad" ${cfg.hideAds ? 'checked' : ''}> 隐藏时间线和评论区的官方广告（推广帖）</label> <span class="xs-sm">本次已隐藏 ${adHidden} 条</span><br>
<label><input type="checkbox" id="xs-mk" ${cfg.hideMarketing ? 'checked' : ''}> 隐藏营销号引流帖（加微信 / 刷单兼职 / 博彩 / 带单 / 卖号等，组合判定防误伤）</label><br>
<label><input type="checkbox" id="xs-fs" ${cfg.foldSpam ? 'checked' : ''}> 折叠评论区里打黄框的引流 / 广告回复（保留黄条，可点展开）</label><br>
<label><input type="checkbox" id="xs-fa" ${cfg.foldAi ? 'checked' : ''}> 折叠评论区里疑似 AI 生成的回复（本地规则判断，可展开 / 标误报）</label> <span class="xs-sm">本次已折叠 ${aiFoldedIds.size} 条</span><br>
<label class="xs-sm">AI 评论判定 <select id="xs-at"><option value="0.5" ${cfg.aiThreshold == 0.5 ? 'selected' : ''}>宽松（折得多）</option><option value="0.6" ${cfg.aiThreshold == 0.6 ? 'selected' : ''}>默认</option><option value="0.75" ${cfg.aiThreshold == 0.75 ? 'selected' : ''}>严格（只折很像的）</option></select></label><br>
<div class="xs-sm">误报白名单 ${LS.get('white', []).length} 个 · 今日已拉黑 ${todayBlocks().length}/400</div><button class="xs-a gray" data-a="wc">清空误报白名单</button>
<h4>关于</h4><div class="xs-note">X滤：只读 X 已返回的数据，除你点击的功能外不滚动、不额外请求 X、不上传任何内容。检测与指标算法移植自 MIT 开源项目 github.com/realchendahuang/feedsieve，本脚本与原项目及其作者无关联。</div>`;
    bd.querySelector('#xs-kw').value = LS.get('custom', []).join('\n');
    on(bd, '[data-p]', 'change', e => { cfg.packs[e.currentTarget.dataset.p] = e.currentTarget.checked; saveCfg(); rebuildKeywords(); bumpRev(); });
    on(bd, '[data-a="kw"]', 'click', () => { LS.set('custom', bd.querySelector('#xs-kw').value.split('\n').map(s => s.trim()).filter(Boolean).slice(0, 80)); rebuildKeywords(); bumpRev(); toast('已保存'); });
    on(bd, '[data-a="kp"]', 'click', async () => { toast('正在检查…'); await syncKeywordPack(true); refreshPanel(); });
    on(bd, '[data-a="cl"]', 'click', async () => { toast('正在同步社区名单…'); await syncCommunity(true); refreshPanel(); });
    bd.querySelector('#xs-cl').onchange = e => { cfg.community = e.target.checked; saveCfg(); if (cfg.community) syncCommunity(false); };
    on(bd, 'input[name="xs-st"]', 'change', e => { cfg.deepClean = e.currentTarget.value === '1'; saveCfg(); });
    bd.querySelector('#xs-sf').onchange = e => { cfg.skipFollowing = e.target.checked; saveCfg(); };
    bd.querySelector('#xs-bg').onchange = e => { cfg.badges = e.target.checked; saveCfg(); };
    bd.querySelector('#xs-ad').onchange = e => { cfg.hideAds = e.target.checked; saveCfg(); };
    bd.querySelector('#xs-mk').onchange = e => { cfg.hideMarketing = e.target.checked; saveCfg(); };
    bd.querySelector('#xs-fs').onchange = e => { cfg.foldSpam = e.target.checked; saveCfg(); };
    bd.querySelector('#xs-fa').onchange = e => { cfg.foldAi = e.target.checked; saveCfg(); };
    bd.querySelector('#xs-at').onchange = e => { cfg.aiThreshold = +e.target.value; saveCfg(); };
    on(bd, '[data-a="wc"]', 'click', () => { LS.set('white', []); bumpRev(); refreshPanel(); });
  }

  // ---------------- 启动 ----------------
  function ui() {
    const st = el('style'); st.textContent = css; document.head.appendChild(st);
    const toggle = () => { if (pan) { pan.remove(); pan = null; } else openPanel(); };
    try { if (typeof GM_registerMenuCommand === 'function') GM_registerMenuCommand('打开 / 关闭 X滤 面板', toggle); } catch {}
    new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true });
    document.addEventListener('paste', onArticlePaste, true);
    document.addEventListener('keydown', e => { if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.code === 'KeyV') plainUntil = Date.now() + 1000; }, true);
    document.addEventListener('input', e => { if (cfg.articleHelper && e.target?.matches?.(TITLE_SEL)) scheduleBackup(); }, true);
    setInterval(() => { schedulerTick(); aiAutostart(); if (pan && (tab === 'hot' || tab === 'clean') && !pan.matches(':hover')) refreshPanel(); }, 15000);
    setInterval(aiAutostart, 1500);
    setInterval(() => { if (!document.hidden) { syncCommunity(false); syncKeywordPack(false); } }, 10 * 60e3);
    setTimeout(() => { syncKeywordPack(false); syncCommunity(false); schedulerTick(); }, 8000);
    render();
  }
  if (document.body) ui(); else document.addEventListener('DOMContentLoaded', ui);

  // ======================================================================
  // 合并模块：X广告过滤 1.1.0（2027-01-02 并入 X滤 1.6.0，独立版 xads 仍在线）。
  // 广告信号与上面时间线广告互为兜底（接口推广标记 / 标签 / 披露行 / 蛮力扫描），
  // 新增营销号引流帖组合判定与矩阵复制文案判定。独立 IIFE 隔离同名函数。
  // ======================================================================
  try {
(() => {
  'use strict';
  // 1.0.3 防御重写：1.0.2 在用户手机上完全不拦。怀疑 @inject-into page + @sandbox 在手机脚本
  // 管理器下整段不跑、GM 持久化开关被存成「关」、document-start 时 head/documentElement 为空
  // 抛错中断。这一版：去掉 inject-into/sandbox、开关不持久化（每次加载默认开）、所有 GM/unsafeWindow
  // 用法包 try、初始化可重试、隐藏同时写内联样式、再加一层不依赖 article 选择器的蛮力文本扫描。
  // 开关接 X滤 设置：cfg.hideAds / cfg.hideMarketing（设置面板改，1 秒内生效；关掉会放出已隐藏的）
  const adOn = () => cfg.hideAds !== false;
  const mktOn = () => cfg.hideMarketing !== false;
  function unhide(sel) {
    document.querySelectorAll(sel).forEach(e => {
      e.classList.remove('xab-hide');
      try { e.removeAttribute('data-xab-reason'); } catch {}
      try { e.style.removeProperty('display'); } catch {}
    });
  }

  function ensureStyle() {
    try {
      if (document.querySelector('style[data-xab]')) return;
      const host = document.head || document.documentElement || document.body;
      if (!host) return;
      const st = document.createElement('style');
      st.setAttribute('data-xab', '1');
      st.textContent = '.xab-hide{display:none!important}';
      host.appendChild(st);
    } catch {}
  }
  function hide(el, reason) {
    if (!el || el === document.body || el === document.documentElement) return;
    try { el.classList.add('xab-hide'); } catch {}
    try { el.setAttribute('data-xab-reason', reason || 'ad'); } catch {}
    try { el.style.setProperty('display', 'none', 'important'); } catch {}
  }
  // 版本标记：每页只出现一次、显示 3 秒自动消失（确认脚本在跑+跑的是哪版，不常驻挡页面）
  let markerDone = false;
  function ensureMarker() {
    if (markerDone || !document.body) return;
    markerDone = true;
    try {
      const m = document.createElement('div');
      m.setAttribute('data-xab-marker', '1.6.0');
      m.textContent = 'X滤 v1.6.0';
      m.style.cssText = 'position:fixed;left:12px;bottom:12px;z-index:2147483647;background:rgba(0,0,0,.72);color:#fff;font-size:12px;padding:4px 8px;border-radius:8px;pointer-events:none';
      document.body.appendChild(m);
      setTimeout(() => { try { m.remove(); } catch {} }, 3000);
    } catch {}
  }

  // ---------- 信号 1：接口数据里的推广标记（钩子失败不影响 DOM 扫描） ----------
  const adIds = new Set();
  function markAd(o, d) {
    if (!o || typeof o !== 'object' || d > 30) return;
    if (o.rest_id && o.legacy && typeof o.legacy.full_text === 'string') {
      adIds.add(o.rest_id);
      if (adIds.size > 3000) adIds.delete(adIds.values().next().value);
    }
    for (const k in o) markAd(o[k], d + 1);
  }
  function walk(o, depth) {
    if (!o || typeof o !== 'object' || depth > 80) return;
    if (Array.isArray(o)) { for (const x of o) walk(x, depth + 1); return; }
    if (o.promotedMetadata || o.promoted_metadata || o.promotedContent ||
        (typeof o.entryId === 'string' && /promoted|-ad-|^ad-/i.test(o.entryId)) ||
        (typeof o.__typename === 'string' && /Promoted/i.test(o.__typename))) markAd(o, 0);
    for (const k in o) walk(o[k], depth + 1);
  }
  function onData(url, data) {
    if (!/\/graphql\//.test(url)) return;
    try { walk(typeof data === 'string' ? JSON.parse(data) : data, 0); scan(); } catch {}
  }
  try {
    const W = (typeof unsafeWindow !== 'undefined' && unsafeWindow) ? unsafeWindow : window;
    const XO = W.XMLHttpRequest.prototype.open;
    W.XMLHttpRequest.prototype.open = function (m, u) {
      try {
        this.addEventListener('load', () => {
          try {
            if (this.responseType === '' || this.responseType === 'text') onData(String(u), this.responseText);
            else if (this.responseType === 'json') onData(String(u), this.response);
          } catch {}
        });
      } catch {}
      return XO.apply(this, arguments);
    };
    const F = W.fetch;
    W.fetch = function (...a) {
      const p = F.apply(this, a);
      try {
        const u = String((a[0] && a[0].url) || a[0]);
        if (/\/graphql\//.test(u)) p.then(r => { try { r.clone().text().then(t => onData(u, t)).catch(() => {}); } catch {} }).catch(() => {});
      } catch {}
      return p;
    };
  } catch {}

  // ---------- 信号 2/3：广告标签与披露行 ----------
  const AD_LABEL = /^(Ad|Ads|Promoted|広告|プロモーション|广告|推广|已推广|廣告|推廣|已推廣|광고)$/;
  const DOMAIN = String.raw`(?:https?:\/\/)?(?:www\.)?[a-z0-9][a-z0-9-]*(?:\.[a-z0-9][a-z0-9-]*)+`;
  const AD_FROM = new RegExp(String.raw`(?:来自|來自)\s*${DOMAIN}\s*的(?:广告|廣告)|\bAd from\s+${DOMAIN}`, 'i');
  const AD_FROM_EXACT = new RegExp(String.raw`^(?:来自|來自)\s*${DOMAIN}\s*的(?:广告|廣告)$|^Ad from\s+${DOMAIN}$`, 'i');
  const stripZW = s => (s || '').replace(/[​-‏⁠﻿]/g, '');
  function adLabelIn(a) {
    const tw = document.createTreeWalker(a, NodeFilter.SHOW_TEXT);
    for (let t = tw.nextNode(); t; t = tw.nextNode()) {
      const tx = stripZW(t.nodeValue).replace(/[·•]/g, '').trim();
      if (!tx || tx.length > 6 || !AD_LABEL.test(tx)) continue;
      const el = t.parentElement; if (!el) continue;
      if (el.closest('[data-testid="tweetText"], [data-testid="UserDescription"]')) continue;
      return true;
    }
    return false;
  }
  function textOutsideBody(a) {
    const tw = document.createTreeWalker(a, NodeFilter.SHOW_TEXT);
    let s = '';
    for (let t = tw.nextNode(); t; t = tw.nextNode()) {
      const el = t.parentElement; if (!el) continue;
      if (el.closest('[data-testid="tweetText"], [data-testid="UserDescription"]')) continue;
      s += t.nodeValue;
    }
    return stripZW(s);
  }
  function adFromIn(a) {
    if (AD_FROM.test(textOutsideBody(a))) return true;
    for (const el of a.querySelectorAll('*')) {
      const tx = stripZW(el.textContent || '').trim();
      if (tx.length <= 80 && AD_FROM_EXACT.test(tx)) return true;
    }
    return false;
  }
  function isAdArticle(a) {
    for (const l of a.querySelectorAll('a[href*="/status/"]')) {
      const m = (l.getAttribute('href') || '').match(/status\/(\d+)/);
      if (m && adIds.has(m[1])) return true;
    }
    if (adLabelIn(a)) return true;
    if (adFromIn(a)) return true;
    if (a.querySelector('time')) return false;
    if (AD_FROM.test(stripZW(a.textContent)) && a.querySelector('[data-testid="User-Name"]')) return true;
    if (a.querySelector('[data-testid="placementTracking"]') && a.querySelector('[data-testid="User-Name"]')) return true;
    return !!a.querySelector('[data-testid="User-Name"]') && !!a.querySelector('[data-testid="caret"]') && (a.textContent || '').length > 20;
  }

  // ---------- 信号 4：营销号引流帖（组合打分，单个弱词不隐藏，防误伤正常讨论） ----------
  // 强信号 3 分（任一命中即隐藏，长文/反诈讨论除外）；中信号 2 分；弱信号各 1 分；满 3 分隐藏。
  const MKT_STRONG = [
    /(?:加|私信|联系|扫码|添加).{0,6}(?:微信|vx|v信|qq|电报|telegram|whatsapp)/i,
    /(?:微信号|vx|v信|qq群|电报群|飞机群)\s*[:：]/i,
    /(?:t\.me|wa\.me)\//i,
    /日赚|月入过万|躺赚|稳赚不赔|刷单|兼职.{0,8}(?:日结|赚钱|招人|在家做)|招代理|代理加盟|招商加盟/,
    /带单|喊单|跟单赚钱|保证收益|保本高息|合约跟单/,
    /(?:免费领取|点击.{0,6}领取|私信领取).{0,10}(?:红包|现金|空投|福利|资料|课程)?/,
    /博彩|网赌|赌场优惠|上分下分|菠菜平台/,
    /约炮|同城约|附近妹妹|福利姬|裸聊/,
    /(?:出售|出).{0,6}(?:飞机号|电报号|推特号|老号|账号)|卖号|接码平台|代刷|刷粉|买粉|涨粉服务|代投广告/,
    /连接钱包.{0,6}领取|空投领取|claim\s+(?:your\s+)?(?:airdrop|free)|connect\s+(?:your\s+)?wallet\s+to\s+claim|guaranteed\s+profit|dm\s+me\s+to\s+earn/i,
  ];
  const MKT_MID = [
    /私信我|评论区扣\s*1|扣\s*1\s*领取|进群领取|扫码加入|名额有限.{0,10}(?:报名|私信|抢)/,
    /限时优惠.{0,12}(?:私信|点击|链接|下单)|副业赚钱|创业项目.{0,8}(?:加盟|代理|私信)/,
  ];
  const MKT_NAME = /营销|推广|赚钱|兼职|博彩|代理加盟|引流|带单|空投领取|刷单|卖号/;
  const MKT_WEAK_WORD = /优惠|折扣|限时|免费|赚钱|副业|课程报名|名额有限/;
  // 反诈/新闻/讨论语境：没有联系方式引流时不隐藏，避免误伤曝光帖
  const MKT_GUARD = /警惕|防范|诈骗曝光|被骗|警方|揭秘|套路曝光|不要相信|谨防/;
  // 矩阵号复制文案：同一正文被 >=3 条不同帖子、>=2 个账号发过，视为营销矩阵
  const copySeen = new Map();
  function authorOf(a) {
    try {
      const u = a.querySelector('[data-testid="User-Name"] a[href^="/"]');
      const h = u && (u.getAttribute('href') || '').split('/')[1];
      return h || '';
    } catch { return ''; }
  }
  function statusOf(a) {
    for (const l of a.querySelectorAll('a[href*="/status/"]')) {
      const m = (l.getAttribute('href') || '').match(/status\/(\d+)/);
      if (m) return m[1];
    }
    return '';
  }
  function isCopyMatrix(a, body) {
    const fp = body.replace(/\s+/g, '').slice(0, 200);
    if (fp.length < 20) return false;
    const sid = statusOf(a); if (!sid) return false;
    let m = copySeen.get(fp);
    if (!m) { m = new Map(); copySeen.set(fp, m); if (copySeen.size > 500) copySeen.delete(copySeen.keys().next().value); }
    m.set(sid, authorOf(a));
    if (m.size < 3) return false;
    return new Set(m.values()).size >= 2;
  }
  function isMarketingArticle(a) {
    const bodyEl = a.querySelector('[data-testid="tweetText"]');
    if (!bodyEl) return false;
    const body = stripZW(bodyEl.textContent || '').trim();
    if (body.length < 4) return false;
    const nameEl = a.querySelector('[data-testid="User-Name"]');
    const name = nameEl ? stripZW(nameEl.textContent || '') : '';
    let strong = 0;
    for (const re of MKT_STRONG) if (re.test(body)) strong++;
    const hasContact = MKT_STRONG[0].test(body) || MKT_STRONG[1].test(body) || MKT_STRONG[2].test(body);
    if (MKT_GUARD.test(body) && !hasContact) return false;
    if (body.length > 800 && strong < 2) return false; // 长文讨论不因单个词误伤
    let score = strong * 3;
    for (const re of MKT_MID) if (re.test(body)) score += 2;
    if (MKT_NAME.test(name)) score += 1;
    if (/https?:\/\/|t\.co\/|[a-z0-9-]+\.(?:com|cn|net|io|xyz|top|vip|cc|me)\b/i.test(body)) score += 1;
    if ((body.match(/#/g) || []).length >= 4) score += 1;
    if ((body.match(/@/g) || []).length >= 3) score += 1;
    if (MKT_WEAK_WORD.test(body)) score += 1;
    const copy = isCopyMatrix(a, body);
    return score >= 3 || copy;
  }

  // ---------- 蛮力兜底：不依赖 article/cell 选择器 ----------
  // 遍历全部文本节点，凡「的广告/Ad from」字样，向上找整体文本恰为披露行的祖先元素，
  // 再向上找帖子容器隐藏。防误伤：披露行在正文容器内且容器有 time（普通帖引用）则跳过。
  function containerOf(el) {
    try {
      const c = el.closest('article, [data-testid="cellInnerDiv"]');
      if (c) return c;
    } catch {}
    let cur = el.parentElement, best = null;
    for (let i = 0; i < 14 && cur && cur !== document.body; i++) {
      const len = (cur.textContent || '').length;
      if (len > 6000) break;
      if (cur.querySelector && cur.querySelector('[data-testid="User-Name"], [data-testid="caret"]')) { best = cur; break; }
      cur = cur.parentElement;
    }
    return best || (el.parentElement && el.parentElement.parentElement) || el.parentElement;
  }
  function bruteScan() {
    if (!document.body) return;
    const tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const hits = [];
    for (let t = tw.nextNode(); t; t = tw.nextNode()) {
      const tx = stripZW(t.nodeValue || '');
      if (!/(?:的(?:广告|廣告)|Ad from)/.test(tx)) continue;
      let el = t.parentElement, found = null;
      for (let i = 0; i < 8 && el; i++) {
        const et = stripZW(el.textContent || '').trim();
        if (et.length <= 80 && AD_FROM_EXACT.test(et)) { found = el; break; }
        if (et.length > 160) break;
        el = el.parentElement;
      }
      if (found) hits.push(found);
    }
    for (const found of hits) {
      const cell = containerOf(found);
      if (!cell || cell.classList.contains('xab-hide')) continue;
      const inBody = found.closest && found.closest('[data-testid="tweetText"], [data-testid="UserDescription"]');
      if (inBody && cell.querySelector && cell.querySelector('time')) continue; // 普通帖正文引用
      hide(cell);
    }
  }

  // ---------- 扫描 ----------
  function scan() {
    if (!document.body) return;
    ensureStyle();
    ensureMarker();
    if (!adOn()) unhide('[data-xab-reason="ad"]');
    if (!mktOn()) unhide('[data-xab-reason="mkt"]');
    if (!adOn() && !mktOn()) return;
    try {
      const arts = document.querySelectorAll('article, [data-testid="cellInnerDiv"]');
      for (const a of arts) {
        if (a.classList.contains('xab-hide')) continue;
        try {
          const isCellOnly = a.getAttribute('data-testid') === 'cellInnerDiv' && !a.querySelector('article');
          const ad = adOn() && (isCellOnly ? (adLabelIn(a) || adFromIn(a)) : isAdArticle(a));
          if (ad) { hide(a.closest('[data-testid="cellInnerDiv"]') || a, 'ad'); continue; }
          if (mktOn() && !isCellOnly && a.tagName === 'ARTICLE' && isMarketingArticle(a)) {
            hide(a.closest('[data-testid="cellInnerDiv"]') || a, 'mkt');
          }
        } catch {}
      }
    } catch {}
    if (adOn()) { try { bruteScan(); } catch {} }
  }
  let timer = 0;
  function schedule() { if (timer) return; timer = setTimeout(() => { timer = 0; scan(); }, 200); }
  function init() {
    ensureStyle();
    try {
      const root = document.documentElement || document.body;
      if (root) new MutationObserver(schedule).observe(root, { childList: true, subtree: true });
    } catch {}
    scan();
  }
  try { setInterval(scan, 1000); } catch {}
  if (document.readyState === 'loading') {
    try { document.addEventListener('DOMContentLoaded', init); } catch {}
    // document-start 时 DOM 还没长出来，轮询等 body 出现再初始化（observer 挂不上也不怕，有 1 秒定时扫描）
    const wait = setInterval(() => { if (document.body) { clearInterval(wait); init(); } }, 200);
    setTimeout(() => clearInterval(wait), 30000);
  } else init();
})();
  } catch (e) { try { console.warn('[X滤] 广告/营销过滤模块启动失败', e); } catch {} }
})();
