package com.skypulse.weather.widget

/**
 * 小部件地址字（bf 2027-01-01 定：只显示区）。
 *
 * - 「河南省洛阳市涧西区珠江路街道」 -> 「涧西区」
 * - 「涧西区 珠江路街道」 -> 「涧西区」
 * - 「洛宁县城关镇」 -> 「洛宁县」
 * - 没有区/县时才回退原名：「洛阳市」->「洛阳市」、「珠江路街道」->「珠江路街道」
 * 全部小部件（小/4×2/时钟/方卡/杂志）共用，字号由布局 autosize 兜底。
 */
object WidgetLocationText {

    // 省/市/自治州/地区前缀（剥掉后区县就在开头）；只在剥完还有剩余时剥
    private val adminPrefixRegex = Regex("^[^省市\\s]{1,12}?(?:省|自治区|自治州|地区|市)")
    // 开头的区/县/旗：懒惰匹配取最短整词（涧西区珠江路 -> 涧西区，浦东新区 -> 浦东新区）
    private val districtAtStartRegex = Regex("^([一-龥]{1,12}?(?:自治县|自治旗|区|县|旗))")
    // 分隔符后的区/县/旗（如「洛阳 涧西区 珠江路」）
    private val districtAfterSepRegex = Regex("[\\s·、，,]([一-龥]{1,8}?(?:自治县|自治旗|区|县|旗))")
    private val townshipRegex = Regex("([一-龥]{1,6}?(?:街道|镇|乡))")
    private val roadRegex = Regex("([一-龥A-Za-z0-9]{1,8}?(?:大道|大街|胡同|路|街|巷))")
    private val poiSuffixRegex = Regex(
        "([一-龥A-Za-z0-9]{1,8}?(?:广场|小区|大厦|公园|学校|医院|市场|中心|园区|校区|景区))"
    )

    fun shorten(raw: String): String {
        val value = raw.trim().replace(Regex("\\s+"), " ").removeSuffix("附近").trim()
        if (value.isEmpty()) return "--"
        if (value == "定位中..." || value == "--") return value

        // 剥省/市前缀（河南省洛阳市涧西区… -> 涧西区…）；剥完为空则不剥（洛阳市 本身）
        var rest = value
        while (true) {
            val m = adminPrefixRegex.find(rest) ?: break
            val stripped = rest.substring(m.range.last + 1).trim(' ', '·', '、', '，', ',')
            if (stripped.isEmpty()) break
            rest = stripped
        }

        // 只显示区/县/旗
        districtAtStartRegex.find(rest)?.let { return it.groupValues[1] }
        districtAfterSepRegex.find(rest)?.let { return it.groupValues[1] }

        // 没有区县：回退街道/道路/POI 整词或原名，不硬截后缀
        return extractDetail(rest) ?: value.take(8)
    }

    private fun extractDetail(rest: String): String? {
        if (rest.isBlank()) return null
        townshipRegex.find(rest)?.let { return it.groupValues[1] }
        roadRegex.find(rest)?.let { return it.groupValues[1] }
        poiSuffixRegex.find(rest)?.let { return it.groupValues[1] }
        val cleaned = rest.split(Regex("[、。，,]")).first().trim()
            .replace(Regex("\\d+号.*$"), "")
            .trim()
        if (cleaned.isBlank()) return null
        return if (cleaned.length <= 10) cleaned else cleaned.take(8)
    }
}
