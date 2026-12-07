package com.skypulse.weather.util

import com.skypulse.weather.model.HourlyForecast
import com.skypulse.weather.model.MinutelyForecast

data class RainTipInfo(
    /** 弹窗标题文案，如「一直在下小雨，出门记得带伞哦」 */
    val message: String,
    /** 未来 2 小时降水强度曲线：5 分钟一格，mm/h 口径（与首页分钟级降水卡一致），最多 24 格 */
    val binsMmH: List<Double>,
    /** 峰值标注：(格序号, 该格 5 分钟降水量 mm)，最多 2 个 */
    val peakLabels: List<Pair<Int, Double>>,
    /** 去重键：同一份数据只弹一次 */
    val key: String
)

object RainTipPolicy {

    private const val BIN_MINUTES = 5
    // 与 MinutelyPrecipitationCard 相同口径：原始值取格内平均后 ×25 换算为 mm/h 强度
    private const val SCALE = 25.0

    private fun precipName(peakMmH: Double, isSnow: Boolean, isSleet: Boolean): String = when {
        isSleet -> "雨夹雪"
        isSnow -> when {
            peakMmH < 2.5 -> "小雪"
            peakMmH < 8.0 -> "中雪"
            peakMmH < 16.0 -> "大雪"
            else -> "暴雪"
        }
        else -> when {
            peakMmH < 2.5 -> "小雨"
            peakMmH < 8.0 -> "中雨"
            peakMmH < 16.0 -> "大雨"
            else -> "暴雨"
        }
    }

    /**
     * 未来 2 小时有降水（正在下或将要下）时返回弹窗数据，否则 null。
     * 数据源为彩云 minutely.precipitation_2h（逐分钟，120 个点）。
     */
    fun evaluate(minutely: MinutelyForecast?, skycon: String?): RainTipInfo? {
        val raw = minutely?.precipitation_2h?.takeIf { it.isNotEmpty() }
            ?: minutely?.precipitation?.takeIf { it.isNotEmpty() }
            ?: return null
        val desc = minutely?.description
        val firstRain = raw.indexOfFirst { it > 0.0 }
        if (firstRain < 0) return null
        val lastRain = raw.indexOfLast { it > 0.0 }

        // 分格：5 分钟一格取平均，换算到 mm/h 口径
        val bins = mutableListOf<Double>()
        var i = 0
        while (i < raw.size) {
            val end = minOf(i + BIN_MINUTES, raw.size)
            bins.add(raw.subList(i, end).average() * SCALE)
            i = end
        }
        val peakMmH = bins.maxOrNull() ?: return null
        if (peakMmH <= 0.0) return null

        val isSnow = skycon?.contains("SNOW") == true
        val isSleet = skycon == "SLEET"
        val name = precipName(peakMmH, isSnow, isSleet)
        val tail = if (isSnow) "，出门注意保暖哦" else "，出门记得带伞哦"

        // 正在下但中间有 ≥20 分钟的长间断时，彩云自带描述更准，优先用它
        val hasLongGap = firstRain == 0 && lastRain < raw.size - 1 &&
            (firstRain..lastRain).windowed(20).any { w -> w.all { idx -> raw[idx] <= 0.0 } }

        val message = when {
            hasLongGap && !desc.isNullOrBlank() ->
                desc.trim().trimEnd('。') + tail
            firstRain == 0 && lastRain >= raw.size - 1 ->
                "一直在下$name$tail"
            firstRain == 0 -> {
                val stopMin = lastRain + 1
                if (stopMin <= 60) "${name}快停了，大约${stopMin}分钟后停"
                else "还在下$name，大约${stopMin}分钟后停$tail"
            }
            else -> "大约${firstRain}分钟后开始下$name$tail"
        }

        // 峰值标注：最高格必标；离它 ≥30 分钟且不低于其一半的次高峰再标一个
        val peakIdx = bins.indices.maxByOrNull { bins[it] } ?: 0
        val labels = mutableListOf(peakIdx to bins[peakIdx] / BIN_MINUTES)
        val secondIdx = bins.indices
            .filter { kotlin.math.abs(it - peakIdx) >= 6 }
            .maxByOrNull { bins[it] }
        if (secondIdx != null && bins[secondIdx] >= bins[peakIdx] * 0.5 && bins[secondIdx] > 0.0) {
            labels.add(secondIdx to bins[secondIdx] / BIN_MINUTES)
        }
        labels.sortBy { it.first }

        return RainTipInfo(
            message = message,
            binsMmH = bins,
            peakLabels = labels,
            key = "$desc|${raw.hashCode()}"
        )
    }

    private fun isPrecipSkycon(v: String?): Boolean {
        if (v == null) return false
        return v.contains("RAIN") || v.contains("SNOW") ||
            v.contains("SLEET") || v.contains("HAIL")
    }

    private fun nominalIntensityMmH(skycon: String?): Double = when {
        skycon == null -> 1.0
        skycon.contains("STORM") || skycon.contains("EXTREME") -> 12.0
        skycon.contains("HEAVY") -> 7.0
        skycon.contains("MODERATE") -> 3.5
        skycon.contains("LIGHT") -> 1.2
        else -> 2.0
    }

    /**
     * 兜底触发：分钟级数组为空/缺失时，改用逐小时数据判断未来 2 小时是否有降水。
     * 部分数据通道（如 wrapper 接口 + 用户自填 Token）不返回 precipitation_2h，
     * 但逐小时 skycon 与降水概率是齐全的（首页逐小时卡即用此数据）。
     * 曲线由逐小时降水量铺成（无量时按现象等级估算），精度低于分钟级，仅作兜底。
     */
    fun evaluateFallback(
        hourly: HourlyForecast?,
        minutelyDescription: String?,
        realtimeSkycon: String?
    ): RainTipInfo? {
        val skycons = hourly?.skycon?.takeIf { it.isNotEmpty() } ?: return null
        val precips = hourly?.precipitation.orEmpty()
        val hours = (0 until minOf(3, skycons.size)).map { i ->
            val p = precips.getOrNull(i)
            Triple(skycons[i].value, p?.value ?: 0.0, p?.probability ?: 0.0)
        }
        fun hourHasPrecip(h: Triple<String?, Double, Double>) =
            isPrecipSkycon(h.first) && (h.second > 0.0 || h.third >= 0.3)
        val firstIdx = hours.indexOfFirst { hourHasPrecip(it) }
        if (firstIdx < 0) return null

        // 未来 2 小时（前两个小时槽）铺格：每小时 12 格
        val bins = mutableListOf<Double>()
        for (h in 0 until 2) {
            val (sc, value, prob) = hours.getOrElse(h) { Triple(null, 0.0, 0.0) }
            val intensity = when {
                !isPrecipSkycon(sc) -> 0.0
                value > 0.0 -> value
                else -> nominalIntensityMmH(sc) * maxOf(prob, 0.3)
            }
            repeat(12) { bins.add(intensity) }
        }
        val peakMmH = bins.maxOrNull() ?: return null
        if (peakMmH <= 0.0) return null

        val isSnow = hours.any { it.first?.contains("SNOW") == true } ||
            realtimeSkycon?.contains("SNOW") == true
        val isSleet = hours.any { it.first == "SLEET" }
        val name = precipName(peakMmH, isSnow, isSleet)
        val tail = if (isSnow) "，出门注意保暖哦" else "，出门记得带伞哦"
        val desc = minutelyDescription?.trim()?.trimEnd('。')
        val message = when {
            !desc.isNullOrBlank() -> desc + tail
            firstIdx == 0 && hours.getOrNull(1)?.let { hourHasPrecip(it) } == true ->
                "一直在下$name$tail"
            firstIdx == 0 -> "${name}快停了，大约1小时后停"
            else -> "大约${firstIdx}小时后开始下$name$tail"
        }
        val peakIdx = bins.indices.maxByOrNull { bins[it] } ?: 0
        val labels = listOf(peakIdx to bins[peakIdx] / BIN_MINUTES)
        return RainTipInfo(
            message = message,
            binsMmH = bins,
            peakLabels = labels,
            key = "fb|" + hours.joinToString(",") { "${it.first}:${it.second}:${it.third}" }
        )
    }
}
