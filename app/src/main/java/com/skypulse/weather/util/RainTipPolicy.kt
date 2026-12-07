package com.skypulse.weather.util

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
}
