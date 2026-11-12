#!/usr/bin/env python3
"""Build the static data set for 免费额度雷达.

Only the Python standard library is used.  The source files are snapshots, so the
clock is intentionally pinned to 2026-11-12 (Asia/Shanghai) instead of using the
machine's current date.

Classification rules (first matching family wins):
* GPU/TPU/显卡/计算时/算力卡/AI 沙箱 -> 免费算力；
* broad cloud infrastructure such as VPS/CDN/云服务器/数据库/云存储 -> 云服务；
* IDE, coding assistants, CLI and developer/agent builders -> 开发工具；
* API, tokens, inference/model platforms and programmatic AI services -> API；
* everything primarily consumed through a web/app/client UI -> AI 应用。

Score rules (all seven sub-scores are clamped to 0..10):
* 额度大小: unlimited/billion-token and large cash grants score highest;
  recurring or clearly quantified allowances receive a modest boost.
* 平台可信度: recent source verification and established vendors raise the
  baseline; absent/stale verification lowers it.
* 领取难度: no-login/no-card is easiest; phone, overseas access, identity,
  card, payment, invitation and student-only gates progressively lower it.
* 实用性: API/dev/cloud/compute and broad model coverage score higher;
  product-only and preview/test restrictions lower it.
* 适合用户群体: open access is broadest; region, device, new-user,
  student/teacher/invitation and product-only restrictions narrow it.
* 稀缺性与紧迫性: an explicit deadline within 3/7/14/30 days scores
  10/9/8/7; evergreen recurring tiers score lower.
* 风险提示: starts high; automatic billing, card/recharge requirements,
  non-commercial terms, training-data use and unstable/unknown limits deduct.
The overall score is the arithmetic mean, rounded to one decimal.  These are
rule-based comparison aids, not financial or legal advice.
"""

from __future__ import annotations

import hashlib
import html
import json
import re
import unicodedata
from collections import Counter
from datetime import date, timedelta
from difflib import SequenceMatcher
from pathlib import Path
from urllib.parse import urljoin

ROOT = Path(__file__).resolve().parent
SRC = ROOT / "src"
TODAY = date(2026, 11, 12)
VERIFY_WINDOW_DAYS = 90
UNKNOWN = "未核实"

CATEGORIES = (
    "大模型 API 免费额度",
    "AI 应用免费试用",
    "云服务免费额度",
    "开发工具免费",
    "免费算力",
)

SOURCE_HOME = {
    "懒猫 AI": "https://lanmao.ai/zh/offers/",
    "AIHot": "https://aihot.news/free-tokens",
    "赛博鸡蛋": "https://jidan.si/c/credit",
    "白嫖计": "https://baipiaoji.com/limits",
}

# Product-family aliases serve two purposes: readable vendor labels and a
# conservative cross-source duplicate key.  Longer aliases are tested first.
VENDOR_ALIASES = {
    "github copilot": "GitHub",
    "github models": "GitHub",
    "github": "GitHub",
    "google ai studio": "Google",
    "google gemini": "Google",
    "gemini cli": "Google",
    "notebooklm": "Google",
    "google flow": "Google",
    "cloudflare workers ai": "Cloudflare",
    "cloudflare": "Cloudflare",
    "siliconflow": "硅基流动",
    "硅基流动": "硅基流动",
    "modelscope": "魔搭",
    "魔搭": "魔搭",
    "autoclaw": "智谱",
    "autoglm": "智谱",
    "bigmodel": "智谱",
    "zcode": "智谱",
    "智谱": "智谱",
    "glm coding": "智谱",
    "officeace": "华为云",
    "华为果办": "华为云",
    "codearts": "华为云",
    "华为云码道": "华为云",
    "华为码道": "华为云",
    "华为云": "华为云",
    "qoder": "Qoder",
    "cursor": "Cursor",
    "windsurf": "Windsurf",
    "通义灵码": "Qoder",
    "trae": "TRAE",
    "workbuddy": "WorkBuddy",
    "codebuddy": "CodeBuddy",
    "tokenhub": "TokenHub",
    "腾讯 ima": "腾讯 ima",
    "minimax code": "MiniMax",
    "minimax": "MiniMax",
    "stepaudio": "阶跃星辰",
    "阶跃星辰": "阶跃星辰",
    "astudio": "科大讯飞",
    "ernie": "百度",
    "秒悟": "秒悟 Meoo",
    "meoo": "秒悟 Meoo",
    "豆包": "豆包",
    "火山方舟": "火山方舟",
    "火山引擎": "火山引擎",
    "阿里云百炼": "阿里云百炼",
    "百炼": "阿里云百炼",
    "通义千问": "通义千问",
    "通义万相": "通义万相",
    "蚂蚁百灵": "蚂蚁百灵",
    "百灵": "蚂蚁百灵",
    "deepseek": "DeepSeek",
    "openrouter": "OpenRouter",
    "opencode": "OpenCode",
    "open code": "OpenCode",
    "elevenlabs": "ElevenLabs",
    "rime": "Rime",
    "livekit": "LiveKit",
    "workers ai": "Cloudflare",
    "aws bedrock": "AWS",
    "azure": "Microsoft Azure",
    "microsoft": "Microsoft",
    "微软": "Microsoft",
    "anthropic": "Anthropic",
    "claude": "Anthropic",
    "openai": "OpenAI",
    "chatgpt": "OpenAI",
    "vercel": "Vercel",
    "hugging face": "Hugging Face",
    "huggingface": "Hugging Face",
    "百度": "百度",
    "腾讯云": "腾讯云",
    "阿里云": "阿里云",
    "讯飞": "科大讯飞",
    "科大讯飞": "科大讯飞",
    "wps": "WPS",
    "灵犀": "WPS 灵犀",
    "kaggle": "Kaggle",
    "daytona": "Daytona",
    "replicas": "Replicas",
    "ibm cloud": "IBM Cloud",
}

MAJOR_VENDORS = {
    "阿里云", "阿里云百炼", "腾讯云", "百度", "华为云", "Google",
    "Microsoft", "Microsoft Azure", "AWS", "IBM Cloud", "GitHub",
    "OpenAI", "Anthropic", "Cloudflare", "Vercel", "DeepSeek", "智谱",
    "火山引擎", "通义千问", "科大讯飞", "Hugging Face", "Kaggle",
}


def clean(value: object, default: str = UNKNOWN) -> str:
    """Normalize source whitespace without paraphrasing the source text."""
    if value is None:
        return default
    text = html.unescape(str(value)).replace("\u200b", "")
    text = re.sub(r"\s+", " ", text).strip()
    return text or default


def strip_html(fragment: str) -> str:
    fragment = re.sub(r"<script\b.*?</script>", "", fragment, flags=re.I | re.S)
    fragment = re.sub(r"<style\b.*?</style>", "", fragment, flags=re.I | re.S)
    return clean(re.sub(r"<[^>]+>", " ", fragment))


def parse_iso(value: str | None) -> date | None:
    if not value or value == UNKNOWN:
        return None
    try:
        return date.fromisoformat(value)
    except (TypeError, ValueError):
        return None


def verification_status(value: str) -> str:
    checked = parse_iso(value)
    if checked is None:
        return UNKNOWN
    age = (TODAY - checked).days
    return "已核实" if 0 <= age <= VERIFY_WINDOW_DAYS else UNKNOWN


def normalize_for_match(value: str) -> str:
    value = unicodedata.normalize("NFKC", value).lower()
    value = value.replace("微软", "microsoft").replace("通义灵码", "qoder")
    value = value.replace("tokens", "token").replace("credits", "credit")
    value = re.sub(r"[\s\-—_·•|/\\:：,，。！？!?'\"“”‘’（）()【】\[\]+]+", "", value)
    value = re.sub(r"\*+", "", value)
    return value


def vendor_from_title(title: str, explicit: str | None = None) -> str:
    # A source's explicit vendor is authoritative.  Canonicalize aliases within
    # that field first, but never let a model mentioned later in the title
    # replace it (for example, Meoo cards mentioning DeepSeek).
    if explicit and clean(explicit) != UNKNOWN:
        explicit_low = explicit.lower()
        if normalize_for_match(explicit_low) == "ima":
            return "腾讯 ima"
        for alias in sorted(VENDOR_ALIASES, key=len, reverse=True):
            if alias.lower() in explicit_low:
                return VENDOR_ALIASES[alias]
        return clean(explicit)

    # Limit alias matching to the product identity at the start of the title.
    # Model names mentioned in “可调用 …” lists are not the offer's vendor.
    identity = re.split(
        r"(?:（|\(|：|:|，|,|\s+Free\b|新用户|新人|新户|新客|新账号|首次注册|注册送|注册即|每天|每日|每月|每周|限时|体验|试用|免费|送\s*\d|领\s*\d|\s+含|\s+内置|\s+可调用)",
        title,
        maxsplit=1,
        flags=re.I,
    )[0].strip(" -—·")
    matches = []
    identity_low = identity.lower()
    for alias in VENDOR_ALIASES:
        position = identity_low.find(alias.lower())
        if position >= 0:
            matches.append((position, -len(alias), VENDOR_ALIASES[alias]))
    if matches:
        return min(matches)[2]

    # Fall back to the leading product phrase.  It is preferable to retain a
    # product as vendor than to fabricate a parent company.
    head = identity
    words = head.split()
    if len(words) > 3:
        head = " ".join(words[:3])
    return head or UNKNOWN


def vendor_key(vendor: str) -> str:
    # vendor_from_title() already canonicalizes known aliases.  Exact matching
    # here is intentional: treating “阿里云” as a substring of “阿里云百炼”
    # would incorrectly merge unrelated cloud and model-platform offers.
    return normalize_for_match(vendor)


def infer_region(text: str, fallback: str = UNKNOWN) -> str:
    if fallback and fallback != UNKNOWN:
        return clean(fallback)
    low = text.lower()
    labels: list[str] = []
    if any(k in text for k in ("中国大陆可用", "国内版", "国内用户", "+86 手机号", "中国高校")):
        labels.append("中国大陆")
    if any(k in text for k in ("需海外网络", "仅海外", "不向中国大陆", "海外版", "国际版")):
        labels.append("海外或需海外网络")
    if "仅北京地域" in text or "北京地域" in text:
        labels.append("中国大陆（北京地域）")
    if not labels and any(k in low for k in ("global users", "worldwide")):
        labels.append("海外")
    return " / ".join(dict.fromkeys(labels)) if labels else UNKNOWN


def derive_threshold(text: str, fallback: str = UNKNOWN) -> str:
    if fallback and fallback != UNKNOWN:
        return clean(fallback)
    rules = (
        (("无需注册", "免注册"), "无需注册"),
        (("免门槛",), "免门槛"),
        (("新用户", "新人专享", "首次注册"), "限新用户"),
        (("要实名", "需实名", "实名认证", "个人认证"), "需实名认证"),
        (("需绑卡", "要绑卡", "绑定信用卡", "信用卡验证", "验卡"), "需绑卡/验卡"),
        (("首充", "预充值", "先充值"), "需充值"),
        (("手机号", "+86"), "需手机号"),
        (("邮箱注册", "验证邮箱", "学校邮箱"), "需邮箱"),
        (("google 账号", "google账号"), "需 Google 账号"),
        (("github 账号", "github账号", "github 30 天"), "需 GitHub 账号"),
        (("仅在读学生", "在校学生", "中国高校在读", "学生认证"), "限在读学生"),
        (("教师认证", "在职教师"), "限教师"),
        (("需好友邀请", "邀请链接", "受邀注册"), "需邀请"),
        (("仅电脑端", "桌面端", "客户端下载", "客户端领取"), "需客户端"),
        (("需海外网络",), "需海外网络"),
        (("绑定支付宝",), "需绑定支付宝"),
        (("微信小程序账号",), "需微信小程序账号"),
    )
    low = text.lower()
    found = []
    for needles, label in rules:
        if any(n.lower() in low for n in needles):
            found.append(label)
    return " / ".join(found[:6]) if found else UNKNOWN


def derive_cost_note(text: str) -> str:
    low = text.lower()
    notes: list[str] = []
    no_card = any(k in low for k in (
        "免绑卡", "无需绑卡", "不用绑卡", "无需信用卡", "不需要信用卡",
        "无需付款信息", "不用先付费", "可免绑卡", "免卡",
    ))
    needs_card = any(k in low for k in (
        "需绑卡", "需要绑卡", "要绑卡", "需信用卡", "绑定信用卡",
        "信用卡验证", "验卡", "需绑定支付方式",
    ))
    if no_card:
        notes.append("免绑卡")
    elif needs_card:
        notes.append("需绑卡")
    if any(k in low for k in ("要实名", "需实名", "实名认证", "个人认证")):
        notes.append("需实名")
    if any(k in low for k in ("首充", "预充值", "先充值", "充值后", "需充值")):
        notes.append("需充值")
    if any(k in low for k in ("0.11 元", "0.11元")):
        notes.append("需小额付费")
    if any(k in low for k in ("付费用户", "持有付费订阅", "需订阅")):
        notes.append("需已有付费资格")
    if "免门槛" in low:
        notes.append("免门槛")
    if "无需注册" in low:
        notes.append("免注册")
    return " / ".join(dict.fromkeys(notes)) if notes else UNKNOWN


def derive_risk_note(text: str) -> str:
    low = text.lower()
    notes: list[str] = []
    risk_rules = (
        (("用完自动转付费", "自动扣", "超额会扣费", "用完后按量付费", "额度用尽或过期后按量计费", "用完扣现金余额"), "用尽后可能自动计费"),
        (("不可商用", "无商用权", "限非商用", "不能商用"), "不可商用或商用受限"),
        (("限产品内使用", "仅在", "不是通用 api", "不能当 api"), "限指定产品/场景使用"),
        (("用于训练", "数据可能用于训练", "输入输出可能被用于"), "数据可能用于训练"),
        (("不保证稳定", "不建议生产", "测试期", "preview", "预览版", "实验期"), "稳定性或政策可能调整"),
        (("口径不一致", "以控制台为准", "以账户为准", "具体额度", "未公布", "动态调整"), "额度以实际页面为准"),
        (("需海外网络", "不向中国大陆"), "地区/网络受限"),
        (("每日限量", "限量先到先得", "免费发放有限额"), "数量有限"),
        (("到期自动", "作废", "不结转", "过期后", "过期自动"), "注意额度有效期"),
        (("暂不支持解绑",), "关联后暂不支持解绑"),
    )
    for needles, label in risk_rules:
        if any(k in low for k in needles):
            notes.append(label)
    return "；".join(dict.fromkeys(notes[:4])) if notes else UNKNOWN


def classify(title: str, description: str, quota: str, source_category: str = "") -> str:
    """Map heterogeneous source taxonomies to the five public categories.

    Product/title intent is weighted above incidental words in a long risk note;
    otherwise a video editor mentioning a GPU, or an app saying “not an API”,
    would be misclassified.
    """
    source_category = source_category.lower()
    # 白嫖计 has a maintained product taxonomy.  Preserve its intent before
    # looking at prose (which often compares the free app with a paid API).
    if source_category == "api":
        return "大模型 API 免费额度"
    if source_category in {"coding", "agent", "local"}:
        return "开发工具免费"
    if source_category:
        return "AI 应用免费试用"

    headline = title.lower()
    offer_text = f"{title} {quota}".lower()
    full_text = f"{title} {description} {quota}".lower()

    hardware_terms = (
        "显卡", "算力卡", "计算时", "compute hour", "gpu 沙箱",
        "gpu sandbox", "zerogpu",
    )
    compute_products = (
        "kaggle", "google colab", "lightning ai", "modal starter", "daytona",
        "modelscope notebook", "魔搭 modelscope notebook", "intel tiber ai cloud",
        "anyscale", "baseten", "fal.ai", "ai studio 每日免费 gpu",
        "华为开发者空间免费云开发环境", "amd developer cloud",
        "vercel sandbox", "e2b hobby", "runloop pro", "novita ai 新用户 sandbox",
    )
    hardware_pattern = re.compile(r"(?<![a-z0-9])(?:gpu|tpu|v100|a10|a100|h100|t4)(?![a-z0-9])")
    if any(k in offer_text for k in hardware_terms) or hardware_pattern.search(offer_text) or any(k in headline for k in compute_products):
        return "免费算力"

    dev_terms = (
        "coding", "代码助手", "代码补全", "编程助手", "编程 agent", "编程计划",
        "开发工具", "github copilot", "cursor", "windsurf", "trae", "qoder",
        "codebuddy", "workbuddy", "zcode", "codearts", "码道", "claude code",
        "codex", "gemini cli", "qwen code", "cline", "aider", "replit",
        "bolt.new", "lovable", "v0（", "v0 ", "dify", "n8n", "ragflow",
        "fastgpt", "开发环境", "智能体开发", "agent builder", "codingplan",
        "coding plan", "open code", "opencode", "base44", "browserbase",
        "cto.new", "zed personal", "codeflicker", "atomcode", "freebuff",
        "jetbrains ai", "joycode", "antigravity", "kilo code", "kiro", "xcode",
        "emergent", "amazon q developer", "codegeex", "composio", "warp（",
        "扣子 coze", "browserless", "hyperbrowser", "minimax code", "contextual ai rag",
        "rocket.new", "anchor browser", "arcade 免费", "google jules", "greptile",
        "monkeycode", "腾讯云 adp", "steel launch", "coderabbit", "sourcery",
        "firecrawl 学生", "kernel free",
    )
    if any(k in headline for k in dev_terms) or re.search(r"\bide\b", headline):
        return "开发工具免费"

    # These token/point-based desktop and web products are consumed as apps;
    # their source prose explicitly says they are not general API allowances.
    app_products = (
        "autoclaw", "秒悟", "meoo", "超算互联网", "venice 免费档", "智谱清言",
        "通义万相", "liblibai", "腾讯 ima", "kimi ppt", "kimi", "mistral le chat",
    )
    if any(k in headline for k in app_products) and not re.search(r"\bapi\b|开放平台", headline):
        return "AI 应用免费试用"

    universal_cloud_products = (
        "oracle cloud 免费试用", "azure for students", "snowflake 30 天试用",
    )
    if any(k in headline for k in universal_cloud_products):
        return "云服务免费额度"

    api_headline_terms = (
        " api", "api ", "api（", "api）", "开放平台", "model studio", "modelark",
        "maas", "inference", "模型推理", "推理平台", "模型服务", "token factory",
        "workers ai", "nvidia build", "nim ", "la plateforme", "modelscope api",
        "百炼", "tokenhub", "conatus", "火山方舟", "大模型平台", "ai gateway",
        "llamaparse", "requesty", "chatanywhere", "ai21 studio", "watsonx.ai",
        "ocr", "文字识别", "语音合成", "语音识别", "语音听写", "机器翻译",
        "speech-to-text", "text-to-speech", "document intelligence", "textract",
        "rekognition", "amazon translate", "amazon transcribe", "natural language api",
        "vision api", "embedding", "rerank", "firecrawl", "voyage ai", "apify free",
    )
    api_body_terms = (
        "api key", "api 调用", "调用 api", "发布为 api", "免费共享 api",
        "创建 api", "接口调用", "每分钟请求", "rpm", "tpm", "模型调用额度",
        "开放平台余额", "推理额度", "模型在线推理", "开发者侧",
    )
    negative_api = any(k in full_text for k in (
        "不是通用 api", "不可批量/api", "api 访问需用 credits 付费", "不能当 api",
    ))
    api_products = (
        "siliconflow", "硅基流动", "智谱开放平台", "bigmodel", "讯飞开放平台",
        "腾讯混元", "moonshot 开放平台", "七牛云 ai 大模型", "smallest.ai",
        "cartesia", "deepgram", "groq", "sambanova", "together ai", "cerebras",
        "speechmatics", "mistral", "cohere", "openrouter", "paddleocr",
        "百度千帆", "百度飞桨 ai studio 大模型", "阶跃星辰 stepfun", "ling api",
        "蚂蚁百灵 ling", "amd radeon token factory", "inception mercury",
        "byteplus modelark", "public ai inference", "puter.js", "drex", "novita ai",
        "gonka broker", "gladia", "mixedbread", "ppio 派欧云", "retell ai",
        "assemblyai", "ibm watsonx", "さくらのai engine",
    )
    if (
        any(k in headline for k in api_headline_terms)
        or any(k in headline for k in api_products)
        or (not negative_api and any(k in full_text for k in api_body_terms))
    ):
        return "大模型 API 免费额度"

    cloud_terms = (
        "vps", "云服务器", "轻量服务器", "云主机", "cdn", "对象存储", "云存储",
        "向量数据库", "免费集群", "serverless", "常驻应用", "cloud credit",
        "通用云额度", "边缘加速", "edgeone", "workers kv", "容器实例",
        "aws bedrock", "azure ai foundry", "google cloud vertex", "ibm cloud",
        "uppcoder spark", "berget ai", "oracle cloud",
    )
    if any(k in headline for k in cloud_terms):
        return "云服务免费额度"

    return "AI 应用免费试用"


DATE_TOKEN = r"(?:20\d{2}\s*[年\-/]\s*\d{1,2}\s*[月\-/]\s*\d{1,2}\s*日?|\d{1,2}\s*月\s*\d{1,2}\s*日|\d{1,2}\s*[-/]\s*\d{1,2})"


def parse_date_token(token: str, default_year: int = TODAY.year) -> date | None:
    token = clean(token, "")
    nums = [int(x) for x in re.findall(r"\d+", token)]
    if len(nums) >= 3 and nums[0] >= 2000:
        year, month, day = nums[:3]
    elif len(nums) >= 2:
        year, month, day = default_year, nums[0], nums[1]
    else:
        return None
    try:
        return date(year, month, day)
    except ValueError:
        return None


def contextual_expiry(text: str) -> date | None:
    """Extract only an explicit calendar deadline, never a rolling validity."""
    candidates: list[date] = []
    patterns = (
        rf"(?:有效期\s*)?(?:截止(?:至|到)?|截至|限免至|免费至|开放至|活动至|至|到)\s*(?:北京时间)?\s*({DATE_TOKEN})",
        rf"({DATE_TOKEN})\s*(?:前截止|前结束|前有效|截止|结束|到期|统一失效|作废|下线)",
    )
    for pattern in patterns:
        for match in re.finditer(pattern, text, flags=re.I):
            parsed = parse_date_token(match.group(1))
            if parsed:
                candidates.append(parsed)
    return max(candidates) if candidates else None


def lanmao_expiry(title: str, quota: str) -> date | None:
    # A fixed date in the title is unambiguously attached to this offer.
    expiry = contextual_expiry(title)
    if expiry:
        return expiry

    # In body text, accept dates only for an offer explicitly presented as a
    # campaign/limited offer.  This avoids treating a sub-model retirement or a
    # rolling "90 days after claiming" as the offer's calendar expiry.
    combined = f"{title} {quota}"
    campaign = any(k in title for k in ("限时", "活动", "限免")) or "活动期" in quota
    if campaign:
        return contextual_expiry(combined)
    return None


def source_record(
    *,
    title: str,
    vendor: str,
    description: str,
    quota: str,
    threshold: str,
    region: str,
    source_name: str,
    source_url: str,
    claim_url: str,
    verified_date: str,
    expires: date | None,
    source_category: str = "",
    raw_text: str = "",
    claim_is_official: bool = False,
) -> dict:
    title = clean(title)
    vendor = vendor_from_title(title, vendor)
    description = clean(description)
    quota = clean(quota)
    threshold = derive_threshold(raw_text, clean(threshold))
    region = infer_region(raw_text, clean(region))
    source_url = clean(source_url)
    claim_url = clean(claim_url, source_url)
    combined = " ".join((title, description, quota, threshold, region, raw_text))
    verified_date = clean(verified_date)
    expiry_iso = expires.isoformat() if expires else None
    return {
        "title": title,
        "vendor": vendor,
        "category": classify(title, description, quota, source_category),
        "description": description,
        "quota": quota,
        "threshold": threshold,
        "region": region,
        "source_name": source_name,
        "source_url": source_url,
        "claim_url": claim_url,
        "verified_date": verified_date,
        "expires": expiry_iso,
        "cost_note": derive_cost_note(combined),
        "risk_note": derive_risk_note(combined),
        "status": verification_status(verified_date),
        "new_today": verified_date in {TODAY.isoformat(), (TODAY - timedelta(days=1)).isoformat()},
        "expiring_soon": bool(expires and TODAY <= expires <= TODAY + timedelta(days=14)),
        "sources": [{
            "source_name": source_name,
            "source_url": source_url,
            "claim_url": claim_url,
        }],
        "_raw": combined,
        "_source_category": source_category,
        "_claim_is_official": claim_is_official,
    }


def parse_lanmao() -> list[dict]:
    path = SRC / "lanmao.ai_zh_offers.md"
    rows: list[dict] = []
    for line in path.read_text(encoding="utf-8").splitlines():
        if " | " not in line:
            continue
        parts = [part.strip() for part in line.split(" | ")]
        if len(parts) != 6 or not parts[5].startswith("http"):
            continue
        title, quota, threshold, region, checked, detail_url = parts
        raw = " ".join((title, quota, threshold, region))
        rows.append(source_record(
            title=title,
            vendor=vendor_from_title(title),
            description=UNKNOWN,
            quota=quota,
            threshold=threshold,
            region=region,
            source_name="懒猫 AI",
            source_url=detail_url,
            claim_url=detail_url,  # Official URL is inside a detail page, not this snapshot.
            verified_date=checked,
            expires=lanmao_expiry(title, quota),
            raw_text=raw,
        ))
    return rows


def extract_anchor_pairs(raw_html: str) -> list[tuple[str, str]]:
    pairs: list[tuple[str, str]] = []
    for match in re.finditer(r"<a\b([^>]*)>(.*?)</a>", raw_html, flags=re.I | re.S):
        href = re.search(r"href=[\"']([^\"']+)", match.group(1), flags=re.I)
        if not href:
            continue
        label = strip_html(match.group(2))
        pairs.append((label, html.unescape(href.group(1))))
    return pairs


def parse_aihot() -> list[dict]:
    dump = (SRC / "aihot.news_free-tokens.txt").read_text(encoding="utf-8")
    raw_html = (SRC / "aihot.news_free-tokens").read_text(encoding="utf-8")
    start = dump.index("每天都能领")
    end = dump.index("怎么折算、怎么核实？", start)
    lines = [line.strip() for line in dump[start:end].splitlines() if line.strip()]

    claim_links = [
        href for label, href in extract_anchor_pairs(raw_html)
        if label in {"去领", "去用"}
    ]

    sections = {"每天都能领", "每月都能领", "其他福利"}
    section = ""
    blocks: list[tuple[str, list[str]]] = []
    current: list[str] = []
    for line in lines:
        if line in sections and not current:
            section = line
            continue
        current.append(line)
        if re.fullmatch(r"\d{1,2}月\d{1,2}日核实于.+", line):
            blocks.append((section, current))
            current = []

    if len(blocks) != len(claim_links):
        raise ValueError(f"AIHot card/link mismatch: {len(blocks)} cards, {len(claim_links)} links")

    records: list[dict] = []
    for (section, block), claim_url in zip(blocks, claim_links):
        title = block[0]
        action_index = next(i for i, value in enumerate(block) if value in {"去领", "去用"})
        quota = block[action_index - 1]
        verify_line = block[-1]
        verify_match = re.match(r"(\d{1,2})月(\d{1,2})日核实于", verify_line)
        assert verify_match
        checked = date(TODAY.year, int(verify_match.group(1)), int(verify_match.group(2))).isoformat()

        description = UNKNOWN
        if "适用模型：" in block:
            model_index = block.index("适用模型：")
            body_start = min(model_index + 2, len(block) - 1)
            body_lines = []
            for value in block[body_start:-1]:
                if value in {"有效期："} or value.startswith("相当于"):
                    break
                body_lines.append(value)
            if body_lines:
                description = clean(" ".join(body_lines))

        raw = " ".join(block)
        expiry: date | None = None
        remaining = next((re.fullmatch(r"还剩\s*(\d+)\s*天", x) for x in block if x.startswith("还剩")), None)
        if remaining:
            expiry = TODAY + timedelta(days=int(remaining.group(1)))
        else:
            # A top-level card tag such as “到 12月31日” is a campaign deadline.
            for value in block[:action_index]:
                if re.fullmatch(rf"到\s*{DATE_TOKEN}", value):
                    expiry = contextual_expiry(value)
                    break
            if expiry is None and any(k in title for k in ("限时", "限免", "活动")):
                expiry = contextual_expiry(f"{title} {description}")

        # The text dump exposes requirement tags but not a dedicated threshold
        # field.  Keep only source-derived labels through derive_threshold().
        records.append(source_record(
            title=title,
            vendor=vendor_from_title(title),
            description=description,
            quota=quota,
            threshold=UNKNOWN,
            region=UNKNOWN,
            source_name="AIHot",
            source_url=SOURCE_HOME["AIHot"],
            claim_url=claim_url,
            verified_date=checked,
            expires=expiry,
            raw_text=f"{section} {raw}",
            claim_is_official=True,
        ))
    return records


def parse_jidan() -> list[dict]:
    # The text snapshot confirms visible wording.  Raw HTML supplies each
    # source-site detail URL and semantic fields.  Crucially, row-off is hidden
    # JS state and is deliberately ignored; only datetime deadlines are used.
    text_dump = (SRC / "jidan.si_c_credit.txt").read_text(encoding="utf-8")
    raw_html = (SRC / "jidan.si_c_credit").read_text(encoding="utf-8")
    cards = re.findall(r'<li\s+class="row\b[^\"]*"[^>]*>(.*?)</li>', raw_html, flags=re.I | re.S)
    records: list[dict] = []
    for card in cards:
        title_match = re.search(r'<a\s+href="(/free/[^"]+)"\s+class="stretch">(.*?)</a>', card, flags=re.I | re.S)
        if not title_match:
            continue
        source_url = urljoin("https://jidan.si", html.unescape(title_match.group(1)))
        title = strip_html(title_match.group(2))
        desc_match = re.search(r'<p\s+class="row-sum">(.*?)</p>', card, flags=re.I | re.S)
        description = strip_html(desc_match.group(1)) if desc_match else UNKNOWN
        vendor_match = re.search(r'<a\s+class="provider"[^>]*>(.*?)</a>', card, flags=re.I | re.S)
        vendor = strip_html(vendor_match.group(1)) if vendor_match else vendor_from_title(title)
        access_match = re.search(r'<span\s+class="row-access">(.*?)</span>', card, flags=re.I | re.S)
        access = strip_html(access_match.group(1)) if access_match else UNKNOWN
        requirements = [strip_html(x) for x in re.findall(r'<span\s+class="row-req[^\"]*">(.*?)</span>', card, flags=re.I | re.S)]
        deadline_match = re.search(r'<time\s+class="row-deadline"\s+datetime="(\d{4}-\d{2}-\d{2})"', card, flags=re.I)
        expiry = parse_iso(deadline_match.group(1)) if deadline_match else None

        if title not in text_dump:
            raise ValueError(f"Jidan HTML/text snapshot mismatch for {title!r}")
        first_sentence = re.split(r"(?<=[。！？])", description, maxsplit=1)[0].strip()
        threshold = " / ".join([x for x in [access, *requirements] if x != UNKNOWN]) or UNKNOWN
        raw = " ".join((title, description, threshold))
        records.append(source_record(
            title=title,
            vendor=vendor,
            description=description,
            quota=first_sentence or description,
            threshold=threshold,
            region=UNKNOWN,
            source_name="赛博鸡蛋",
            source_url=source_url,
            claim_url=source_url,  # No official claim URL is present in the listing snapshot.
            verified_date=UNKNOWN,
            expires=expiry,
            raw_text=raw,
        ))
    return records


def official_url_from_baipiaoji(source_text: str) -> str | None:
    match = re.search(r"https?://[^\s，。；;）)]+", source_text)
    if not match:
        return None
    url = match.group(0).rstrip("、，。；;：:")
    # Snapshot prose occasionally puts “（runner…” immediately after a URL.
    url = re.split(r"[（]", url, maxsplit=1)[0]
    return url


def parse_baipiaoji() -> list[dict]:
    payload = json.loads((SRC / "baipiaoji.com_limits.json").read_text(encoding="utf-8"))
    records: list[dict] = []
    for tool in payload.get("tools", []):
        title = clean(tool.get("name"))
        quota = clean(tool.get("quota"))
        wall = clean(tool.get("wall"))
        source_text = clean(tool.get("source"))
        source_url = clean(tool.get("page"), SOURCE_HOME["白嫖计"])
        official_url = official_url_from_baipiaoji(source_text)

        # 白嫖计 is an evergreen verified-limit list, not an event feed.  Do not
        # reinterpret dated product history as an offer deadline.  The two
        # archival records below explicitly say the whole service/free tier
        # ended, with an unambiguous calendar date.
        archived_expiries = {
            "Motiff 妙多": date(2026, 7, 31),
            "Sourcegraph Cody": date(2025, 7, 23),
        }
        expiry = next((ended for prefix, ended in archived_expiries.items() if title.startswith(prefix)), None)
        raw = " ".join((title, quota, wall, source_text))
        records.append(source_record(
            title=title,
            vendor=vendor_from_title(title),
            description=wall,
            quota=quota,
            threshold=UNKNOWN,
            region=UNKNOWN,
            source_name="白嫖计",
            source_url=source_url,
            claim_url=official_url or source_url,
            verified_date=clean(tool.get("checked")),
            expires=expiry,
            source_category=clean(tool.get("category"), ""),
            raw_text=raw,
            claim_is_official=bool(official_url),
        ))
    return records


def offer_markers(record: dict) -> set[str]:
    text = record.get("_raw", f"{record['title']} {record['quota']}").lower()
    groups = {
        "daily": ("每天", "每日", "/天", "日免费"),
        "weekly": ("每周", "/周"),
        "monthly": ("每月", "/月", "月度"),
        "new": ("新用户", "新人", "新账号", "首次注册", "注册即"),
        "student": ("学生", "教育版", "教师"),
        "signin": ("签到", "登录领", "登录送"),
        "limited": ("限时", "限免", "活动"),
        "base": ("免费档", "免费版", "free"),
        "cn": ("国内版", "中国大陆", "北京地域"),
        "intl": ("国际版", "海外版", "新加坡地域"),
    }
    return {name for name, words in groups.items() if any(word in text for word in words)}


def marker_conflict(left: dict, right: dict) -> bool:
    a, b = offer_markers(left), offer_markers(right)
    cadences = {"daily", "weekly", "monthly"}
    if a & cadences and b & cadences and (a & cadences).isdisjoint(b & cadences):
        return True
    # A record covering both domestic and international variants may merge
    # with either.  Two records that explicitly cover opposite regions may not.
    if "cn" in a and "intl" not in a and "intl" in b and "cn" not in b:
        return True
    if "intl" in a and "cn" not in a and "cn" in b and "intl" not in b:
        return True
    # A distinct new-user/student campaign should not absorb a generic recurring offer.
    for marker in ("new", "student"):
        if marker in a ^ b and ((a | b) & cadences):
            return True
    return False


def title_similarity(left: str, right: str) -> float:
    a, b = normalize_for_match(left), normalize_for_match(right)
    if not a or not b:
        return 0.0
    sequence = SequenceMatcher(None, a, b).ratio()
    if len(a) > 1 and len(b) > 1:
        aa = {a[i:i + 2] for i in range(len(a) - 1)}
        bb = {b[i:i + 2] for i in range(len(b) - 1)}
        dice = 2 * len(aa & bb) / max(1, len(aa) + len(bb))
    else:
        dice = sequence
    containment = 0.0
    short, long = sorted((a, b), key=len)
    if len(short) >= 4 and short in long:
        # A product name followed by “Free/Hobby/免费版” is a strong match;
        # a name merely mentioned later (ChatGPT inside a Codex title) is not.
        containment = 0.9 if long.startswith(short) else 0.58
    return max(sequence, dice, containment)


def should_merge(left: dict, right: dict, same_vendor_candidates: int) -> tuple[bool, float]:
    if left["source_name"] == right["source_name"]:
        return False, 0.0
    if vendor_key(left["vendor"]) != vendor_key(right["vendor"]):
        return False, 0.0
    similarity = title_similarity(left["title"], right["title"])
    if normalize_for_match(left["title"]) == normalize_for_match(right["title"]):
        return True, 1.0
    if marker_conflict(left, right):
        return False, 0.0
    left_norm = normalize_for_match(left["title"])
    right_norm = normalize_for_match(right["title"])
    key = vendor_key(left["vendor"])
    generic_side = left if len(left_norm) <= len(key) + 4 else right if len(right_norm) <= len(key) + 4 else None
    if generic_side is not None and same_vendor_candidates > 1:
        other = right if generic_side is left else left
        specialized = ("国际站", "知识库", "managed agents", "云工开物", "学生", "教育", "翻译", "ocr")
        if any(term.lower() in other["title"].lower() for term in specialized):
            return False, similarity

    if similarity >= 0.82:
        return True, similarity
    common_markers = offer_markers(left) & offer_markers(right)
    if similarity >= 0.66 and common_markers:
        return True, similarity

    # Cards with the same cadence/campaign marker and the same explicit amount
    # are the same offer even when one source appends a long model list.
    left_numbers = set(re.findall(r"\d+(?:\.\d+)?", left["title"]))
    right_numbers = set(re.findall(r"\d+(?:\.\d+)?", right["title"]))
    meaningful_markers = common_markers & {"daily", "weekly", "monthly", "new", "student", "limited"}
    if meaningful_markers and left_numbers & right_numbers and similarity >= 0.45:
        return True, similarity
    if similarity >= 0.58 and "limited" in common_markers and same_vendor_candidates == 1:
        return True, similarity
    if similarity >= 0.62 and any(k in left["title"] + right["title"] for k in ("邀请", "受邀")) and left_numbers & right_numbers:
        return True, similarity

    # Generic tool-name records (especially 白嫖计) can merge when there is only
    # one possible offer for that vendor.  Multiple campaigns stay separate.
    shorter = min(left_norm, right_norm, key=len)
    if same_vendor_candidates == 1 and len(shorter) <= len(key) + 4 and similarity >= 0.55:
        return True, similarity
    return False, similarity


def source_priority(record: dict) -> tuple:
    checked = parse_iso(record["verified_date"])
    ordinal = checked.toordinal() if checked else 0
    richness = int(record["description"] != UNKNOWN) + int(record["threshold"] != UNKNOWN)
    official = int(record.get("_claim_is_official", False))
    source_rank = {"AIHot": 4, "懒猫 AI": 3, "白嫖计": 2, "赛博鸡蛋": 1}.get(record["source_name"], 0)
    return ordinal, official, richness, source_rank


def merge_pair(existing: dict, incoming: dict) -> dict:
    primary, secondary = (incoming, existing) if source_priority(incoming) > source_priority(existing) else (existing, incoming)
    merged = dict(primary)

    sources = []
    seen = set()
    for item in [*existing.get("sources", []), *incoming.get("sources", [])]:
        key = (item["source_name"], item["source_url"])
        if key not in seen:
            sources.append(item)
            seen.add(key)
    merged["sources"] = sources

    dates = [d for d in (parse_iso(existing["verified_date"]), parse_iso(incoming["verified_date"])) if d]
    if dates:
        merged["verified_date"] = max(dates).isoformat()
    merged["status"] = verification_status(merged["verified_date"])
    merged["new_today"] = merged["verified_date"] in {TODAY.isoformat(), (TODAY - timedelta(days=1)).isoformat()}

    expiries = [d for d in (parse_iso(existing.get("expires")), parse_iso(incoming.get("expires"))) if d and d >= TODAY]
    expiry = min(expiries) if expiries else None
    merged["expires"] = expiry.isoformat() if expiry else None
    merged["expiring_soon"] = bool(expiry and expiry <= TODAY + timedelta(days=14))

    # Fill genuinely missing primary fields without concatenating quota claims.
    for field in ("description", "threshold", "region", "cost_note", "risk_note"):
        if merged.get(field) in (None, "", UNKNOWN) and secondary.get(field) not in (None, "", UNKNOWN):
            merged[field] = secondary[field]
    if not merged.get("_claim_is_official") and secondary.get("_claim_is_official"):
        merged["claim_url"] = secondary["claim_url"]
        merged["_claim_is_official"] = True

    merged["_raw"] = f"{existing.get('_raw', '')} {incoming.get('_raw', '')}"
    merged["category"] = classify(
        merged["title"], merged["description"], merged["quota"], merged.get("_source_category", "")
    )
    return merged


def merge_duplicates(records: list[dict]) -> list[dict]:
    merged: list[dict] = []
    for record in records:
        candidates = [
            (index, item) for index, item in enumerate(merged)
            if record["source_name"] not in {source["source_name"] for source in item.get("sources", [])}
            and vendor_key(item["vendor"]) == vendor_key(record["vendor"])
        ]
        matches = []
        for index, item in candidates:
            ok, similarity = should_merge(item, record, len(candidates))
            if ok:
                matches.append((similarity, index))
        if matches:
            _, best_index = max(matches)
            merged[best_index] = merge_pair(merged[best_index], record)
        else:
            merged.append(record)
    return merged


def clamp(value: float) -> int:
    return max(0, min(10, int(round(value))))


def score_quota(text: str) -> int:
    low = text.lower().replace(",", "")
    score = 5.0
    if any(k in low for k in ("不限量", "无限", "unlimited", "完全免费、不限")):
        score = 10
    elif re.search(r"\d+(?:\.\d+)?\s*亿", low) or re.search(r"\b(?:100m|[1-9]\d{2,}m)\b", low):
        score = 10
    elif re.search(r"\d+(?:\.\d+)?\s*千万", low):
        score = 9
    elif re.search(r"\d+(?:\.\d+)?\s*万\s*(?:token|词元)", low):
        amount = max(float(x) for x in re.findall(r"(\d+(?:\.\d+)?)\s*万\s*(?:token|词元)", low))
        score = 9 if amount >= 1000 else 8 if amount >= 100 else 7
    elif re.search(r"(?:\$|美元)\s*\d+|\d+\s*美元|¥\s*\d+|\d+\s*元", low):
        nums = [float(x) for x in re.findall(r"(?:\$|¥)?\s*(\d+(?:\.\d+)?)\s*(?:美元|元)?", low)]
        amount = max(nums, default=0)
        score = 9 if amount >= 200 else 8 if amount >= 50 else 7 if amount >= 10 else 6
    elif any(k in low for k in ("百万", "100 万", "100万")):
        score = 8
    elif re.search(r"\d[\d,.]*\s*(?:次|积分|credits?|分钟|小时|页|张|字符)", low):
        score = 6
    elif "免费" in low:
        score = 5
    if any(k in low for k in ("每天", "每日", "每月", "每周")) and score < 10:
        score += 1
    return clamp(score)


def score_record(record: dict) -> tuple[dict, float]:
    text = record.get("_raw", " ".join(str(record.get(k, "")) for k in ("title", "description", "quota", "threshold", "risk_note")))
    low = text.lower()

    quota_score = score_quota(f"{record['title']} {record['quota']}")

    trust = 8 if record["status"] == "已核实" else 5
    if record["vendor"] in MAJOR_VENDORS:
        trust += 1
    if record.get("_claim_is_official"):
        trust += 1
    trust = clamp(trust)

    ease = 7.0
    if any(k in low for k in ("无需注册", "免注册")):
        ease = 10
    elif "免门槛" in low:
        ease = 9
    elif any(k in low for k in ("免绑卡", "无需绑卡", "不用绑卡", "无需信用卡", "免卡")):
        ease += 1
    if any(k in low for k in ("手机号", "+86")):
        ease -= 1
    if "需海外网络" in low:
        ease -= 2
    if any(k in low for k in ("实名认证", "要实名", "需实名")):
        ease -= 2
    if any(k in low for k in ("需绑卡", "信用卡验证", "需信用卡", "验卡")):
        ease -= 3
    if any(k in low for k in ("首充", "预充值", "0.11 元", "0.11元")):
        ease -= 3
    if any(k in low for k in ("需好友邀请", "邀请链接", "仅在读学生", "在校学生", "教师认证")):
        ease -= 2
    if any(k in low for k in ("仅电脑端", "客户端下载")):
        ease -= 1
    ease = clamp(ease)

    utility = {
        "大模型 API 免费额度": 9,
        "开发工具免费": 8,
        "云服务免费额度": 8,
        "免费算力": 9,
        "AI 应用免费试用": 7,
    }[record["category"]]
    if any(k in low for k in ("所有模型", "不限量", "全平台")):
        utility += 1
    if any(k in low for k in ("限产品内使用", "仅限技术验证", "不建议生产", "preview", "预览版")):
        utility -= 1
    utility = clamp(utility)

    breadth = 8.0
    if any(k in low for k in ("无需注册", "免门槛")):
        breadth += 1
    if any(k in low for k in ("新用户", "新人专享", "首次开通")):
        breadth -= 1
    if any(k in low for k in ("仅在读学生", "在校学生", "教师认证", "受邀注册")):
        breadth -= 3
    if any(k in low for k in ("需海外网络", "不向中国大陆", "仅海外")):
        breadth -= 2
    if any(k in low for k in ("仅电脑端", "仅产品内", "限产品内使用")):
        breadth -= 1
    if any(k in low for k in ("每日限量", "限量先到先得")):
        breadth -= 1
    breadth = clamp(breadth)

    expiry = parse_iso(record.get("expires"))
    if expiry:
        days = (expiry - TODAY).days
        urgency = 10 if days <= 3 else 9 if days <= 7 else 8 if days <= 14 else 7 if days <= 30 else 6
    elif any(k in low for k in ("限量", "限时", "限免", "先到先得")):
        urgency = 6
    elif any(k in low for k in ("一次性", "新用户", "新人")):
        urgency = 5
    elif any(k in low for k in ("每天", "每日", "每月", "每周", "长期有效", "永久免费")):
        urgency = 3
    else:
        urgency = 4
    urgency = clamp(urgency)

    risk = 9.0
    if any(k in low for k in ("用完自动转付费", "自动扣", "超额会扣费", "用完扣现金", "按量计费")):
        risk -= 4
    if any(k in low for k in ("需绑卡", "需信用卡", "首充", "预充值")):
        risk -= 2
    if any(k in low for k in ("不可商用", "无商用权", "限非商用")):
        risk -= 2
    if any(k in low for k in ("用于训练", "数据可能用于训练")):
        risk -= 2
    if any(k in low for k in ("口径不一致", "以控制台为准", "不保证稳定", "不建议生产", "未公布")):
        risk -= 1
    if any(k in low for k in ("免绑卡", "无需绑卡", "不用绑卡", "无需信用卡")):
        risk += 1
    risk = clamp(risk)

    metrics = {
        "额度大小": quota_score,
        "平台可信度": trust,
        "领取难度": ease,
        "实用性": utility,
        "适合用户群体": breadth,
        "稀缺性与紧迫性": urgency,
        "风险提示": risk,
    }
    overall = round(sum(metrics.values()) / len(metrics), 1)
    return metrics, overall


def make_id(record: dict) -> str:
    normalized = f"{vendor_key(record['vendor'])}|{normalize_for_match(record['title'])}"
    digest = hashlib.sha1(normalized.encode("utf-8")).hexdigest()[:9]
    ascii_words = re.findall(r"[a-z0-9]+", unicodedata.normalize("NFKC", record["title"]).lower())
    prefix = "-".join(ascii_words[:4])[:42].strip("-") or "offer"
    return f"{prefix}-{digest}"


def finalize(records: list[dict]) -> list[dict]:
    result = []
    used_ids: Counter[str] = Counter()
    for record in records:
        metrics, overall = score_record(record)
        record["scores"] = metrics
        record["overall"] = overall
        base_id = make_id(record)
        used_ids[base_id] += 1
        record["id"] = base_id if used_ids[base_id] == 1 else f"{base_id}-{used_ids[base_id]}"
        for key in list(record):
            if key.startswith("_"):
                del record[key]
        # Required field order makes data.json easy to inspect in reviews.
        ordered = {key: record[key] for key in (
            "id", "title", "vendor", "category", "description", "quota",
            "threshold", "region", "source_name", "source_url", "claim_url",
            "verified_date", "expires", "cost_note", "risk_note", "status",
            "new_today", "expiring_soon", "scores", "overall", "sources",
        )}
        result.append(ordered)
    result.sort(key=lambda item: (-item["overall"], item["title"].casefold(), item["id"]))
    return result


def sync_inline_fallback(data: list[dict]) -> bool:
    index_path = ROOT / "index.html"
    if not index_path.exists():
        return False
    content = index_path.read_text(encoding="utf-8")
    pattern = re.compile(r'(<script\s+type="application/json"\s+id="data">)(.*?)(</script>)', re.S)
    if not pattern.search(content):
        return False
    inline = json.dumps(data, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")
    updated = pattern.sub(lambda m: f"{m.group(1)}{inline}{m.group(3)}", content, count=1)
    index_path.write_text(updated, encoding="utf-8")
    return True


def main() -> None:
    parsed_by_source = {
        "懒猫 AI": parse_lanmao(),
        "AIHot": parse_aihot(),
        "赛博鸡蛋": parse_jidan(),
        "白嫖计": parse_baipiaoji(),
    }
    expected = {"懒猫 AI": 341, "AIHot": 56, "赛博鸡蛋": 24, "白嫖计": 131}
    actual = {name: len(rows) for name, rows in parsed_by_source.items()}
    if actual != expected:
        raise ValueError(f"Unexpected source counts: {actual}; expected {expected}")

    dropped = Counter()
    active: list[dict] = []
    for source_name, rows in parsed_by_source.items():
        for row in rows:
            expiry = parse_iso(row.get("expires"))
            if expiry and expiry < TODAY:
                dropped[source_name] += 1
            else:
                active.append(row)

    merged = merge_duplicates(active)
    # 用户 2026-11-12 要求：过滤掉需要实名认证、手机号注册、需要客户端、需要支付宝、需要绑卡的条目。
    blocked = re.compile(r"实名|手机号|手机注册|手机验证|短信验证|身份证|人脸认证|phone number|phone verification|SMS|客户端|支付宝|Alipay|绑卡|验卡|信用卡|银行卡|借记卡|credit card|debit card|payment method|绑定支付", re.I)
    negated = re.compile(r"(无需|不需要?|无须|不用|免|没有|no|without|not)\s*[^，。；,;.]{0,8}?(实名认证|实名|手机号|绑卡|验卡|信用卡|银行卡|借记卡|客户端|支付宝|credit card|debit card|payment method|phone number|SMS)(\s*(is\s*)?(required|needed))?", re.I)
    def needs_id_or_phone(r):
        text = " ".join(str(r.get(k) or "") for k in ("threshold", "title", "description", "quota", "risk_note", "cost_note"))
        # 去掉否定说法（如「免绑卡」「无需信用卡」「no credit card required」），避免误杀。
        text = negated.sub(" ", text)
        return bool(blocked.search(text))
    filtered_out = [r for r in merged if needs_id_or_phone(r)]
    merged = [r for r in merged if not needs_id_or_phone(r)]
    print(f"Filtered (实名/手机号/客户端/支付宝/绑卡): {len(filtered_out)}")
    data = finalize(merged)
    output_path = ROOT / "data.json"
    output_path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    synced = sync_inline_fallback(data)

    print("免费额度雷达 build summary")
    print(f"Snapshot date: {TODAY.isoformat()} (Asia/Shanghai)")
    print("Parsed per source:")
    for name in SOURCE_HOME:
        print(f"  {name}: {actual[name]}")
    print("Dropped as expired:")
    for name in SOURCE_HOME:
        print(f"  {name}: {dropped[name]}")
    print(f"Active source rows: {len(active)}")
    print(f"Cross-source duplicates merged: {len(active) - len(merged)}")
    print(f"Final offers: {len(data)}")
    print("Final offers carrying each source (merged entries count for every source they carry):")
    contribution = Counter(src["source_name"] for item in data for src in item["sources"])
    for name in SOURCE_HOME:
        print(f"  {name}: {contribution[name]}")
    print("Per category:")
    categories = Counter(item["category"] for item in data)
    for category in CATEGORIES:
        print(f"  {category}: {categories[category]}")
    print(f"Wrote: {output_path}")
    print(f"Inline fallback synced: {'yes' if synced else 'no (index.html not present yet)'}")


if __name__ == "__main__":
    main()
