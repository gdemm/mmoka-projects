package com.example.weatherapp

// 风向角度与蒲福风级的统一文案工具，供多日风力行和首页防风提醒共用。
object WindText {

    private val directions = arrayOf(
        "北风", "东北风", "东风", "东南风",
        "南风", "西南风", "西风", "西北风"
    )

    /** 0~360 度转中文八方位；非有限值返回 null。 */
    fun direction(degrees: Double?): String? {
        if (degrees == null || !degrees.isFinite()) return null
        val normalized = ((degrees % 360.0) + 360.0) % 360.0
        return directions[((normalized + 22.5) / 45.0).toInt() % 8]
    }

    /** km/h 按中国气象标准换算蒲福风级；缺数据返回 null。 */
    fun level(kmh: Double?): Int? {
        if (kmh == null || !kmh.isFinite() || kmh < 0) return null
        return when {
            kmh < 1 -> 0
            kmh < 6 -> 1
            kmh < 12 -> 2
            kmh < 20 -> 3
            kmh < 29 -> 4
            kmh < 39 -> 5
            kmh < 50 -> 6
            kmh < 62 -> 7
            kmh < 75 -> 8
            kmh < 89 -> 9
            kmh < 103 -> 10
            kmh < 118 -> 11
            else -> 12
        }
    }

    /** 形如「东北风3级」；无风速时为「—」。 */
    fun windLabel(directionDegrees: Double?, speedKmh: Double?): String {
        val scale = level(speedKmh) ?: return "—"
        val dir = direction(directionDegrees) ?: "风"
        return "$dir${scale}级"
    }

    /** 形如「阵风5级」；无阵风数据时为「—」。 */
    fun gustLabel(speedKmh: Double?): String {
        val scale = level(speedKmh) ?: return "—"
        return "阵风${scale}级"
    }
}
