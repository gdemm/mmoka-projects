package com.skypulse.weather.widget

/**
 * 小部件地址字优化（bf 2027-01-01：手机上显示「珠江路街」）。
 *
 * 旧逻辑把地址硬截 4 字，「珠江路街道」被截成「珠江路街」。
 * 新逻辑按行政区划/街道/道路的自然后缀取整词，永不截断「街道/路」等后缀：
 * - 「珠江路街道」 -> 「珠江路街道」
 * - 「涧西区 珠江路街道」 -> 「涧西区 · 珠江路街道」
 * - 「河南省洛阳市涧西区珠江路街道」 -> 「涧西区 · 珠江路街道」
 * - 「涧西区 珠江路123号」 -> 「涧西区 · 珠江路」
 * 全部小部件（小/4×2/时钟/方卡/杂志）共用，字号由布局 autosize 兜底。
 */
object WidgetLocationText {

    // 区/县/旗：只认开头或省/市/空格之后，避免把「苏州工业园区」误切成「州工业园区」
    private val districtRegex = Regex("(?:^|[省市\\s])([一-龥]{1,4}?(?:区|县|旗))")
    private val townshipRegex = Regex("([一-龥]{1,6}?(?:街道|镇|乡))")
    private val roadRegex = Regex("([一-龥A-Za-z0-9]{1,8}?(?:大道|大街|胡同|路|街|巷))")
    private val poiSuffixRegex = Regex(
        "([一-龥A-Za-z0-9]{1,8}?(?:广场|小区|大厦|公园|学校|医院|市场|中心|园区|校区|景区))"
    )

    fun shorten(raw: String): String {
        val value = raw.trim().replace(Regex("\\s+"), " ").removeSuffix("附近").trim()
        if (value.isEmpty()) return "--"
        if (value == "定位中..." || value == "--") return value

        val districtMatch = districtRegex.find(value)
        val district = districtMatch?.groupValues?.get(1)
        // 区之后的部分才是街道/道路/AOI；没有区时整串当 detail 解析
        val rest = if (districtMatch != null) {
            value.substring(districtMatch.range.last + 1).trim(' ', '·', '、', '，', ',')
        } else {
            value
        }
        val detail = extractDetail(rest)

        return when {
            district != null && detail != null -> {
                val combined = "$district · $detail"
                // 太长时保 detail（更具体），小部件 autosize 也不会挤爆
                if (combined.length <= 13) combined else detail
            }
            district != null -> district
            detail != null -> detail
            else -> value.take(8)
        }
    }

    private fun extractDetail(rest: String): String? {
        if (rest.isBlank()) return null
        // 先街道/镇/乡（珠江路街道 优先于 珠江路），再道路，再 POI 后缀
        townshipRegex.find(rest)?.let { return it.groupValues[1] }
        roadRegex.find(rest)?.let { return it.groupValues[1] }
        poiSuffixRegex.find(rest)?.let { return it.groupValues[1] }
        // 无自然后缀：去掉门牌号尾巴，整段保留（上限 10 字，不再硬截 4 字）
        val cleaned = rest.split(Regex("[、。，,]")).first().trim()
            .replace(Regex("\\d+号.*$"), "")
            .trim()
        if (cleaned.isBlank()) return null
        return if (cleaned.length <= 10) cleaned else cleaned.take(8)
    }
}
