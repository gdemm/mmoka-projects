package com.skypulse.weather.ui.components

import androidx.compose.foundation.Canvas
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.withFrameMillis
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.sin

/**
 * 全屏天气场景特效（照小米天气）：整页背景就是一片天气场景——
 * 按天气着色的天空罩染 + 动态粒子（雪/雨/雷电/雨夹雪/冰雹/雾/霾/晴/夜/阴），
 * 内容卡片以毛玻璃浮在场景之上。结冰时整屏四边结霜（ScreenFrost）。
 */

enum class HeroFxMode {
    NONE, SNOW, RAIN, THUNDER, SLEET, HAIL, FOG, HAZE, CLEAR_DAY, CLEAR_NIGHT, CLOUDY
}

fun sceneFxMode(skycon: String?): HeroFxMode {
    if (skycon.isNullOrBlank()) return HeroFxMode.NONE
    val s = skycon.uppercase()
    return when {
        s.contains("THUNDER") -> HeroFxMode.THUNDER
        s.contains("SLEET") -> HeroFxMode.SLEET
        s.contains("HAIL") -> HeroFxMode.HAIL
        s.contains("SNOW") -> HeroFxMode.SNOW
        s.contains("RAIN") -> HeroFxMode.RAIN
        s.contains("FOG") -> HeroFxMode.FOG
        s.contains("HAZE") || s.contains("DUST") || s.contains("SAND") -> HeroFxMode.HAZE
        s.contains("CLEAR_DAY") -> HeroFxMode.CLEAR_DAY
        s.contains("CLEAR_NIGHT") -> HeroFxMode.CLEAR_NIGHT
        s.contains("CLOUDY") -> HeroFxMode.CLOUDY
        else -> HeroFxMode.NONE
    }
}

/** 强度 1..3：LIGHT=1，MODERATE=2，HEAVY/STORM=3，无修饰默认 2。 */
fun sceneFxLevel(skycon: String?): Int {
    if (skycon.isNullOrBlank()) return 2
    val s = skycon.uppercase()
    return when {
        s.contains("STORM") || s.contains("HEAVY") -> 3
        s.contains("MODERATE") -> 2
        s.contains("LIGHT") -> 1
        else -> 2
    }.coerceIn(1, 3)
}

// 确定性伪随机（0..1），保证每帧同一粒子参数一致
private fun hash01(seed: Int): Float {
    var x = seed * 1103515245 + 12345
    x = x xor (x shr 13)
    x *= -1640531527
    x = x xor (x shr 16)
    return ((x ushr 8) and 0xFFFF) / 65535f
}

private fun mod1(v: Float): Float {
    val f = v - v.toInt()
    return if (f < 0f) f + 1f else f
}

@Composable
fun WeatherSceneFx(mode: HeroFxMode, level: Int, modifier: Modifier = Modifier) {
    if (mode == HeroFxMode.NONE) return
    var frameMs by remember { mutableLongStateOf(0L) }
    LaunchedEffect(mode) {
        while (true) {
            withFrameMillis { frameMs = it }
        }
    }
    val t = frameMs / 1000f
    Canvas(modifier = modifier) {
        val w = size.width
        val h = size.height
        val dpPx = density

        // —— 天空罩染：半透明竖直渐变压在应用自带天空渐变上，与顶部栏不留硬界 ——
        val wash = when (mode) {
            HeroFxMode.SNOW -> listOf(
                Color(0xFF5E6FA8).copy(alpha = 0.50f),
                Color(0xFF8B9BD0).copy(alpha = 0.42f),
                Color(0xFFB9C6E6).copy(alpha = 0.30f)
            )
            HeroFxMode.RAIN, HeroFxMode.THUNDER, HeroFxMode.SLEET, HeroFxMode.HAIL -> listOf(
                Color(0xFF2C4A66).copy(alpha = 0.48f),
                Color(0xFF476B8C).copy(alpha = 0.38f),
                Color(0xFF7E9BB8).copy(alpha = 0.26f)
            )
            HeroFxMode.FOG -> listOf(
                Color(0xFF8E9BA8).copy(alpha = 0.44f),
                Color(0xFFAFBAC4).copy(alpha = 0.36f),
                Color(0xFFCBD2D9).copy(alpha = 0.28f)
            )
            HeroFxMode.HAZE -> listOf(
                Color(0xFF9A8A6C).copy(alpha = 0.40f),
                Color(0xFFBBAE92).copy(alpha = 0.32f),
                Color(0xFFD5CBB4).copy(alpha = 0.24f)
            )
            HeroFxMode.CLEAR_DAY -> listOf(
                Color(0xFFFFE9B8).copy(alpha = 0.30f),
                Color(0xFFFFF6DC).copy(alpha = 0.16f),
                Color.Transparent
            )
            HeroFxMode.CLEAR_NIGHT -> listOf(
                Color(0xFF101A38).copy(alpha = 0.42f),
                Color(0xFF1D2C52).copy(alpha = 0.30f),
                Color(0xFF2C3E66).copy(alpha = 0.18f)
            )
            HeroFxMode.CLOUDY -> listOf(
                Color(0xFF5D7186).copy(alpha = 0.34f),
                Color(0xFF8296AB).copy(alpha = 0.26f),
                Color(0xFFA9BAC9).copy(alpha = 0.18f)
            )
            HeroFxMode.NONE -> emptyList()
        }
        if (wash.isNotEmpty()) {
            drawRect(brush = Brush.verticalGradient(wash), size = size)
        }

        fun snowLayer(count: Int, rMin: Float, rMax: Float, vMin: Float, vMax: Float, alpha: Float, seedBase: Int, near: Boolean) {
            for (i in 0 until count) {
                val s1 = hash01(seedBase + i * 7 + 1)
                val s2 = hash01(seedBase + i * 7 + 2)
                val s3 = hash01(seedBase + i * 7 + 3)
                val s4 = hash01(seedBase + i * 7 + 4)
                val r = (rMin + (rMax - rMin) * s3) * dpPx
                val speed = (vMin + (vMax - vMin) * s4) * dpPx
                val fall = mod1(s2 + t * speed / h)
                val y = fall * (h + 4 * r) - 2 * r
                val sway = sin(t * (0.5f + s1 * 0.7f) + s1 * 6.283f) * 14f * dpPx * (0.5f + s3)
                val x = mod1(s1 + sway / w) * w
                if (near) {
                    drawCircle(
                        brush = Brush.radialGradient(
                            colors = listOf(Color.White.copy(alpha = alpha), Color.White.copy(alpha = alpha * 0.25f)),
                            center = Offset(x, y),
                            radius = r
                        ),
                        radius = r,
                        center = Offset(x, y)
                    )
                } else {
                    drawCircle(color = Color.White.copy(alpha = alpha), radius = r, center = Offset(x, y))
                }
            }
        }

        fun rainLayer(count: Int, seedBase: Int, alphaScale: Float) {
            for (i in 0 until count) {
                val s1 = hash01(seedBase + i * 5 + 1)
                val s2 = hash01(seedBase + i * 5 + 2)
                val s3 = hash01(seedBase + i * 5 + 3)
                val len = (11f + 8f * s3) * dpPx
                val speed = (520f + 240f * s3) * dpPx
                val y = mod1(s2 + t * speed / (h + len)) * (h + len) - len
                val x = s1 * (w + len)
                val a = (0.28f + 0.22f * s3) * alphaScale
                drawLine(
                    color = Color(0xFFCFE8FF).copy(alpha = a),
                    start = Offset(x, y),
                    end = Offset(x - len * 0.22f, y + len),
                    strokeWidth = 1.1f * dpPx,
                    cap = StrokeCap.Round
                )
            }
        }

        when (mode) {
            HeroFxMode.SNOW -> {
                snowLayer(40 * level, 1.0f, 1.8f, 14f, 22f, 0.45f, 1000, near = false)
                snowLayer(24 * level, 2.0f, 3.2f, 24f, 36f, 0.65f, 2000, near = false)
                snowLayer(11 * level, 3.6f, 5.6f, 38f, 55f, 0.9f, 3000, near = true)
            }
            HeroFxMode.RAIN -> rainLayer(55 * level, 5000, 1f)
            HeroFxMode.THUNDER -> {
                rainLayer(110, 6000, 1f)
                val cyc = t % 8f
                val flash = when {
                    cyc < 0.45f -> {
                        val p = cyc / 0.45f
                        (if (p < 0.5f) p * 2f else (1f - p) * 2f) * 0.20f
                    }
                    cyc in 0.7f..1.0f -> {
                        val p = (cyc - 0.7f) / 0.3f
                        (if (p < 0.5f) p * 2f else (1f - p) * 2f) * 0.12f
                    }
                    else -> 0f
                }
                if (flash > 0.005f) {
                    drawRect(color = Color(0xFFEAF2FF).copy(alpha = flash), size = size)
                }
            }
            HeroFxMode.SLEET -> {
                rainLayer(28 * level, 7000, 0.9f)
                snowLayer(18 * level, 2.0f, 3.2f, 24f, 36f, 0.65f, 8000, near = false)
            }
            HeroFxMode.HAIL -> {
                for (i in 0 until 26 * level) {
                    val s1 = hash01(9000 + i * 5 + 1)
                    val s2 = hash01(9000 + i * 5 + 2)
                    val s3 = hash01(9000 + i * 5 + 3)
                    val len = (7f + 5f * s3) * dpPx
                    val speed = (430f + 190f * s3) * dpPx
                    val y = mod1(s2 + t * speed / (h + len)) * (h + len) - len
                    val x = s1 * (w + len)
                    drawLine(
                        color = Color(0xFFF2FAFF).copy(alpha = 0.8f),
                        start = Offset(x, y),
                        end = Offset(x - len * 0.15f, y + len),
                        strokeWidth = 1.6f * dpPx,
                        cap = StrokeCap.Round
                    )
                }
            }
            HeroFxMode.FOG, HeroFxMode.HAZE -> {
                val bankColor = if (mode == HeroFxMode.FOG) Color(0xFFE8EEF2) else Color(0xFFD8CBB4)
                for (i in 0 until 5) {
                    val s1 = hash01(11000 + i * 3 + 1)
                    val s2 = hash01(11000 + i * 3 + 2)
                    val cx = mod1(s1 + t * (0.006f + s2 * 0.008f) * (if (i % 2 == 0) 1f else -1f)) * (w * 1.3f) - w * 0.15f
                    val cy = h * (0.12f + 0.72f * s2)
                    val r = w * (0.42f + 0.3f * s1)
                    drawCircle(
                        brush = Brush.radialGradient(
                            colors = listOf(bankColor.copy(alpha = 0.13f), Color.Transparent),
                            center = Offset(cx, cy),
                            radius = r
                        ),
                        radius = r,
                        center = Offset(cx, cy)
                    )
                }
                drawRect(
                    brush = Brush.verticalGradient(
                        colors = listOf(Color.Transparent, bankColor.copy(alpha = 0.16f)),
                        startY = h * 0.55f,
                        endY = h
                    ),
                    size = size
                )
                if (mode == HeroFxMode.HAZE) {
                    for (i in 0 until 40 * level) {
                        val s1 = hash01(12000 + i * 5 + 1)
                        val s2 = hash01(12000 + i * 5 + 2)
                        val x = mod1(s1 + t * 0.02f * (0.5f + s2)) * w
                        val y = s2 * h
                        drawCircle(color = Color(0xFFEDE3CC).copy(alpha = 0.35f), radius = 1.3f * dpPx, center = Offset(x, y))
                    }
                }
            }
            HeroFxMode.CLEAR_DAY -> {
                val pulse = 0.24f + 0.04f * sin(t * 0.6f)
                val cx = w * 0.82f
                val cy = h * 0.10f
                val r = w * 0.55f
                drawCircle(
                    brush = Brush.radialGradient(
                        colors = listOf(Color(0xFFFFF3C4).copy(alpha = pulse), Color.Transparent),
                        center = Offset(cx, cy),
                        radius = r
                    ),
                    radius = r,
                    center = Offset(cx, cy)
                )
                for (i in 0 until 6) {
                    val s1 = hash01(13000 + i * 3 + 1)
                    val s2 = hash01(13000 + i * 3 + 2)
                    val tw = 0.5f + 0.5f * sin(t * (0.7f + s1) + s1 * 6.283f)
                    drawCircle(
                        color = Color(0xFFFFF8DC).copy(alpha = 0.10f + 0.14f * tw),
                        radius = (1.2f + 1.2f * s2) * dpPx,
                        center = Offset(s1 * w, s2 * h * 0.5f)
                    )
                }
            }
            HeroFxMode.CLEAR_NIGHT -> {
                val cx = w * 0.82f
                val cy = h * 0.10f
                val r = w * 0.4f
                drawCircle(
                    brush = Brush.radialGradient(
                        colors = listOf(Color(0xFFF4F7FF).copy(alpha = 0.20f), Color.Transparent),
                        center = Offset(cx, cy),
                        radius = r
                    ),
                    radius = r,
                    center = Offset(cx, cy)
                )
                for (i in 0 until 60) {
                    val s1 = hash01(14000 + i * 3 + 1)
                    val s2 = hash01(14000 + i * 3 + 2)
                    val s3 = hash01(14000 + i * 3 + 3)
                    val tw = 0.5f + 0.5f * sin(t * (0.5f + s3 * 0.8f) + s1 * 6.283f)
                    drawCircle(
                        color = Color.White.copy(alpha = 0.25f + 0.5f * tw * s3),
                        radius = (0.8f + 1.3f * s2) * dpPx,
                        center = Offset(s1 * w, s2 * h * 0.7f)
                    )
                }
            }
            HeroFxMode.CLOUDY -> {
                for (i in 0 until 4) {
                    val s1 = hash01(15000 + i * 3 + 1)
                    val s2 = hash01(15000 + i * 3 + 2)
                    val cx = mod1(s1 + t * 0.005f * (if (i % 2 == 0) 1f else -0.7f)) * (w * 1.4f) - w * 0.2f
                    val cy = h * (0.08f + 0.4f * s2)
                    val r = w * (0.5f + 0.35f * s1)
                    val c = if (i % 2 == 0) Color.White else Color(0xFF9FB6CC)
                    drawCircle(
                        brush = Brush.radialGradient(
                            colors = listOf(c.copy(alpha = 0.055f), Color.Transparent),
                            center = Offset(cx, cy),
                            radius = r
                        ),
                        radius = r,
                        center = Offset(cx, cy)
                    )
                }
            }
            HeroFxMode.NONE -> Unit
        }
    }
}

/**
 * 整屏结霜（静态，无动画无闪烁）：四角霜团最厚、向中心消退，四边霜带，
 * 边缘霜晶与角部霜枝。结冰预警时罩在整个首页之上，像一块冻住的玻璃。
 */
@Composable
fun ScreenFrost(modifier: Modifier = Modifier) {
    Canvas(modifier = modifier) {
        val w = size.width
        val h = size.height
        val dpPx = density
        val minDim = minOf(w, h)
        val cornerR = minDim * 0.62f

        val corners = listOf(
            Offset(0f, 0f), Offset(w, 0f), Offset(0f, h), Offset(w, h)
        )
        for (c in corners) {
            drawCircle(
                brush = Brush.radialGradient(
                    colors = listOf(
                        Color(0xFFEAF9FF).copy(alpha = 0.34f),
                        Color(0xFFBFE8FF).copy(alpha = 0.12f),
                        Color.Transparent
                    ),
                    center = c,
                    radius = cornerR
                ),
                radius = cornerR,
                center = c
            )
        }
        // 四边霜带
        val band = minDim * 0.10f
        drawRect(
            brush = Brush.verticalGradient(listOf(Color.White.copy(alpha = 0.16f), Color.Transparent), startY = 0f, endY = band),
            size = size
        )
        drawRect(
            brush = Brush.verticalGradient(listOf(Color.Transparent, Color.White.copy(alpha = 0.16f)), startY = h - band, endY = h),
            size = size
        )
        drawRect(
            brush = Brush.horizontalGradient(listOf(Color.White.copy(alpha = 0.13f), Color.Transparent), startX = 0f, endX = band),
            size = size
        )
        drawRect(
            brush = Brush.horizontalGradient(listOf(Color.Transparent, Color.White.copy(alpha = 0.13f)), startX = w - band, endX = w),
            size = size
        )
        // 边缘霜晶：按序号轮转四边，越靠边越密
        for (i in 0 until 110) {
            val s1 = hash01(21000 + i * 5 + 1)
            val s2 = hash01(21000 + i * 5 + 2)
            val s3 = hash01(21000 + i * 5 + 3)
            val s4 = hash01(21000 + i * 5 + 4)
            val edgeBias = s4 * s4
            val x = when (i % 4) {
                0 -> s1 * w * edgeBias
                1 -> w - s1 * w * edgeBias
                else -> s1 * w
            }
            val y = when (i % 4) {
                2 -> s2 * h * edgeBias
                3 -> h - s2 * h * edgeBias
                else -> s2 * h
            }
            val r = (0.8f + 1.8f * s3) * dpPx
            val a = 0.25f + 0.45f * s3
            if (i % 3 == 0) {
                val arm = r * 2.4f
                drawLine(Color.White.copy(alpha = a), Offset(x - arm, y), Offset(x + arm, y), strokeWidth = 1f * dpPx, cap = StrokeCap.Round)
                drawLine(Color.White.copy(alpha = a), Offset(x, y - arm), Offset(x, y + arm), strokeWidth = 1f * dpPx, cap = StrokeCap.Round)
            } else {
                drawCircle(Color.White.copy(alpha = a), radius = r, center = Offset(x, y))
            }
        }
        // 角部霜枝：每角 6 条短线向内伸展
        for ((ci, c) in corners.withIndex()) {
            val inwardX = if (c.x == 0f) 1f else -1f
            val inwardY = if (c.y == 0f) 1f else -1f
            for (k in 0 until 6) {
                val s1 = hash01(22000 + ci * 100 + k * 7 + 1)
                val s2 = hash01(22000 + ci * 100 + k * 7 + 2)
                val ang = (s1 * 0.9f + 0.05f) * (PI.toFloat() / 2f)
                val len = (14f + 26f * s2) * dpPx
                val dx = cos(ang) * inwardX
                val dy = sin(ang) * inwardY
                val start = Offset(c.x + dx * cornerR * 0.12f * s2, c.y + dy * cornerR * 0.12f * s2)
                drawLine(
                    color = Color(0xFFEAF9FF).copy(alpha = 0.30f),
                    start = start,
                    end = Offset(start.x + dx * len, start.y + dy * len),
                    strokeWidth = 1.1f * dpPx,
                    cap = StrokeCap.Round
                )
                val mx = start.x + dx * len * 0.55f
                val my = start.y + dy * len * 0.55f
                val bl = len * 0.35f
                drawLine(
                    color = Color(0xFFEAF9FF).copy(alpha = 0.22f),
                    start = Offset(mx, my),
                    end = Offset(mx + dx * bl * 0.7f + dy * bl * 0.7f, my + dy * bl * 0.7f - dx * bl * 0.7f),
                    strokeWidth = 0.9f * dpPx,
                    cap = StrokeCap.Round
                )
                drawLine(
                    color = Color(0xFFEAF9FF).copy(alpha = 0.22f),
                    start = Offset(mx, my),
                    end = Offset(mx + dx * bl * 0.7f - dy * bl * 0.7f, my + dy * bl * 0.7f + dx * bl * 0.7f),
                    strokeWidth = 0.9f * dpPx,
                    cap = StrokeCap.Round
                )
            }
        }
    }
}
