package com.skypulse.weather.ui.components

import androidx.compose.foundation.Canvas
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.withFrameMillis
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.unit.dp
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.sin

/** 顶部天气区场景特效模式（借鉴小米天气的动态天气场景）。 */
enum class HeroFxMode { NONE, SNOW, RAIN, THUNDER, SLEET, HAIL, FOG, HAZE, CLEAR_DAY, CLEAR_NIGHT, CLOUDY }

/** skycon → 特效模式。 */
fun heroFxMode(skycon: String?): HeroFxMode = when {
    skycon == null -> HeroFxMode.NONE
    skycon.contains("THUNDER") -> HeroFxMode.THUNDER
    skycon.contains("SLEET") -> HeroFxMode.SLEET
    skycon.contains("HAIL") -> HeroFxMode.HAIL
    skycon.contains("SNOW") -> HeroFxMode.SNOW
    skycon.contains("RAIN") -> HeroFxMode.RAIN
    skycon == "FOG" -> HeroFxMode.FOG
    skycon.contains("HAZE") || skycon == "DUST" || skycon == "SAND" -> HeroFxMode.HAZE
    skycon == "CLEAR_DAY" -> HeroFxMode.CLEAR_DAY
    skycon == "CLEAR_NIGHT" -> HeroFxMode.CLEAR_NIGHT
    skycon.contains("CLOUDY") -> HeroFxMode.CLOUDY
    else -> HeroFxMode.NONE
}

/** skycon → 特效强度 1–3（粒子数量/密度）。 */
fun heroFxLevel(skycon: String?): Int = when {
    skycon == null -> 2
    skycon.contains("STORM") || skycon.contains("HEAVY") -> 3
    skycon.contains("MODERATE") -> 2
    skycon.contains("LIGHT") -> 1
    else -> 2
}.coerceIn(1, 3)

// 确定性种子哈希（与 SnowCap / StatusCapsule 同一写法），保证每帧粒子身份稳定
private fun hashA(i: Int): Float = ((i * 2654435761L) % 100L).toFloat() / 100f
private fun hashB(i: Int): Float = ((i * 40503L + 77L) % 100L).toFloat() / 100f
private fun hashC(i: Int): Float = ((i * 196613L + 29L) % 100L).toFloat() / 100f

/** y 向回绕：粒子从顶部上方落到画面下方再循环。 */
private fun wrapY(seed: Float, span: Float, speedPx: Float, t: Float, margin: Float): Float {
    val raw = seed * span + t * speedPx
    val m = raw % span
    return (if (m < 0f) m + span else m) - margin
}

/** x 向回绕（横向漂移用）。 */
private fun wrapX(seed: Float, span: Float, speedPx: Float, t: Float, margin: Float): Float {
    val raw = seed * span + t * speedPx
    val m = raw % span
    return (if (m < 0f) m + span else m) - margin
}

/** 三角脉冲（闪电强度曲线）。 */
private fun pulse(x: Float, a: Float, b: Float, peak: Float): Float {
    if (x < a || x > b) return 0f
    val mid = (a + b) / 2f
    return peak * (1f - abs(x - mid) / ((b - a) / 2f))
}

private val RainColor = Color(0xFFCFE8FF)
private val HailColor = Color(0xFFF2FAFF)
private val HazeTint = Color(0xFFD8CBB4)
private val SunTint = Color(0xFFFFF3C4)
private val MoonTint = Color(0xFFE8F1FF)
private val CloudShade = Color(0xFF9FB6CC)

/**
 * 首页顶部天气区的动态场景层：按天气模式绘制飘雪（三层景深）、雨丝、
 * 雷电闪光、雨夹雪、冰雹、雾团、霾尘、晴天日晕、晴夜星空、阴天云影。
 * 只覆盖顶部天气区（由 WeatherScreen 包在 CurrentWeather 外层的 Box 决定范围），
 * 粒子位置全部由时间与种子无状态算出，不维护可变粒子列表。
 */
@Composable
fun HeroWeatherFx(mode: HeroFxMode, level: Int, modifier: Modifier = Modifier) {
    if (mode == HeroFxMode.NONE) return
    var tSec by remember(mode) { mutableFloatStateOf(0f) }
    LaunchedEffect(mode) {
        var start = -1L
        while (true) {
            withFrameMillis { frame ->
                if (start < 0L) start = frame
                tSec = (frame - start) / 1000f
            }
        }
    }
    val t = tSec
    val lv = level.coerceIn(1, 3)
    Canvas(modifier = modifier) {
        val w = size.width
        val h = size.height
        fun drawSnowLayer(count: Int, rMin: Float, rMax: Float, vMin: Float, vMax: Float, alpha: Float, swayAmpDp: Float, soft: Boolean, seedBase: Int) {
            val margin = 16.dp.toPx()
            val span = h + 2 * margin
            for (i in 0 until count) {
                val idx = seedBase + i
                val speed = (vMin + hashB(idx) * (vMax - vMin)).dp.toPx()
                val y = wrapY(hashC(idx), span, speed, t, margin)
                val sway = sin(t * (0.5f + hashA(idx) * 0.6f) + hashB(idx) * 6.28f) * swayAmpDp.dp.toPx()
                val x = hashA(idx) * w + sway
                val r = (rMin + hashC(idx + 999) * (rMax - rMin)).dp.toPx()
                val center = Offset(x, y)
                if (soft) {
                    drawCircle(
                        brush = Brush.radialGradient(
                            colors = listOf(Color.White.copy(alpha = alpha), Color.White.copy(alpha = 0f)),
                            center = center,
                            radius = r
                        ),
                        radius = r,
                        center = center
                    )
                } else {
                    drawCircle(color = Color.White.copy(alpha = alpha), radius = r, center = center)
                }
            }
        }
        fun drawRain(count: Int, seedBase: Int) {
            val margin = 30.dp.toPx()
            val span = h + 2 * margin
            for (i in 0 until count) {
                val idx = seedBase + i
                val len = (11f + hashA(idx) * 8f).dp.toPx()
                val speed = (520f + hashB(idx) * 240f).dp.toPx()
                val y = wrapY(hashC(idx), span, speed, t, margin)
                val x = hashA(idx + 555) * w + t * 26.dp.toPx() % w
                val a = 0.28f + hashB(idx + 333) * 0.22f
                drawLine(
                    color = RainColor.copy(alpha = a),
                    start = Offset(x, y),
                    end = Offset(x + len * 0.22f, y + len),
                    strokeWidth = 1.1.dp.toPx(),
                    cap = StrokeCap.Round
                )
            }
        }
        fun drawFogBanks(tint: Color, baseAlpha: Float) {
            for (b in 0 until 4) {
                val cx = hashA(b * 17 + 3) * w + sin(t * 0.05f + b * 1.7f) * 30.dp.toPx()
                val cy = h * (0.35f + 0.18f * b)
                val r = w * 0.55f
                val center = Offset(cx, cy)
                drawCircle(
                    brush = Brush.radialGradient(
                        colors = listOf(tint.copy(alpha = baseAlpha + b * 0.012f), tint.copy(alpha = 0f)),
                        center = center,
                        radius = r
                    ),
                    radius = r,
                    center = center
                )
            }
            drawRect(
                brush = Brush.verticalGradient(
                    colors = listOf(Color.Transparent, tint.copy(alpha = 0.10f)),
                    startY = h * 0.62f,
                    endY = h
                ),
                topLeft = Offset(0f, h * 0.62f),
                size = Size(w, h * 0.38f)
            )
        }
        when (mode) {
            HeroFxMode.SNOW -> {
                drawSnowLayer(26 * lv, 1.0f, 1.8f, 14f, 22f, 0.45f, 6f, soft = false, seedBase = 0)
                drawSnowLayer(16 * lv, 2.0f, 3.2f, 24f, 36f, 0.65f, 10f, soft = false, seedBase = 1000)
                drawSnowLayer(7 * lv, 3.6f, 5.6f, 38f, 55f, 0.9f, 14f, soft = true, seedBase = 2000)
            }
            HeroFxMode.RAIN -> drawRain(45 * lv, 0)
            HeroFxMode.THUNDER -> {
                val local = t % 8f
                val flash = pulse(local, 0f, 0.14f, 0.20f) + pulse(local, 0.22f, 0.40f, 0.12f)
                if (flash > 0.003f) {
                    drawRect(color = Color.White.copy(alpha = flash), size = size)
                }
                drawRain(90, 3000)
            }
            HeroFxMode.SLEET -> {
                drawRain(22 * lv, 4000)
                drawSnowLayer(8 * lv, 2.0f, 3.2f, 24f, 36f, 0.65f, 10f, soft = false, seedBase = 5000)
            }
            HeroFxMode.HAIL -> {
                val margin = 16.dp.toPx()
                val span = h + 2 * margin
                for (i in 0 until 22 * lv) {
                    val idx = 6000 + i
                    val speed = (430f + hashB(idx) * 190f).dp.toPx()
                    val y = wrapY(hashC(idx), span, speed, t, margin)
                    val len = 7.dp.toPx()
                    val x = hashA(idx) * w
                    drawLine(
                        color = HailColor.copy(alpha = 0.8f),
                        start = Offset(x, y),
                        end = Offset(x + len * 0.06f, y + len),
                        strokeWidth = (1.6f + hashA(idx + 111) * 1.0f).dp.toPx(),
                        cap = StrokeCap.Round
                    )
                }
            }
            HeroFxMode.FOG -> drawFogBanks(Color.White, 0.055f)
            HeroFxMode.HAZE -> {
                drawFogBanks(HazeTint, 0.05f)
                val spanX = w + 8.dp.toPx()
                for (i in 0 until 40 * lv) {
                    val idx = 7000 + i
                    val speed = (10f + hashB(idx) * 16f).dp.toPx()
                    val x = wrapX(hashA(idx), spanX, speed, t, 4.dp.toPx())
                    val y = hashC(idx) * h
                    drawCircle(
                        color = HazeTint.copy(alpha = 0.25f),
                        radius = (0.8f + hashA(idx + 222) * 0.6f).dp.toPx(),
                        center = Offset(x, y)
                    )
                }
            }
            HeroFxMode.CLEAR_DAY -> {
                val breathe = 1f + 0.08f * sin(t * (2f * PI.toFloat() / 7f))
                val center = Offset(w * 0.78f, h * 0.16f)
                val r = w * 0.5f
                drawCircle(
                    brush = Brush.radialGradient(
                        colors = listOf(SunTint.copy(alpha = 0.26f * breathe), SunTint.copy(alpha = 0f)),
                        center = center,
                        radius = r
                    ),
                    radius = r,
                    center = center
                )
                for (i in 0 until 5) {
                    val idx = 8000 + i
                    drawCircle(
                        color = SunTint.copy(alpha = 0.10f),
                        radius = (1.2f + hashA(idx) * 1.2f).dp.toPx(),
                        center = Offset(hashA(idx) * w, hashB(idx) * h * 0.5f)
                    )
                }
            }
            HeroFxMode.CLEAR_NIGHT -> {
                val glowCenter = Offset(w * 0.80f, h * 0.14f)
                val gr = w * 0.30f
                drawCircle(
                    brush = Brush.radialGradient(
                        colors = listOf(MoonTint.copy(alpha = 0.14f), MoonTint.copy(alpha = 0f)),
                        center = glowCenter,
                        radius = gr
                    ),
                    radius = gr,
                    center = glowCenter
                )
                for (i in 0 until 46) {
                    val idx = 9000 + i
                    val a = 0.35f + 0.30f * sin(t * (0.4f + hashC(idx) * 0.6f) + hashB(idx) * 6.28f)
                    drawCircle(
                        color = Color.White.copy(alpha = a.coerceIn(0.05f, 0.65f)),
                        radius = (0.8f + hashA(idx) * 0.8f).dp.toPx(),
                        center = Offset(hashA(idx + 444) * w, hashB(idx + 555) * h * 0.72f)
                    )
                }
            }
            HeroFxMode.CLOUDY -> {
                for (b in 0 until 3) {
                    val idx = 9500 + b * 13
                    val r = w * (0.4f + hashA(idx) * 0.2f)
                    val speed = (4f + hashB(idx) * 4f).dp.toPx()
                    val cx = wrapX(hashA(idx + 7), w + 2 * r, speed, t, r)
                    val cy = h * (0.05f + hashC(idx) * 0.30f)
                    val tint = if (b % 2 == 0) Color.White.copy(alpha = 0.045f) else CloudShade.copy(alpha = 0.05f)
                    val center = Offset(cx, cy)
                    drawCircle(
                        brush = Brush.radialGradient(
                            colors = listOf(tint, tint.copy(alpha = 0f)),
                            center = center,
                            radius = r
                        ),
                        radius = r,
                        center = center
                    )
                }
            }
            HeroFxMode.NONE -> Unit
        }
    }
}

private val FrostBlue = Color(0xFFBFE8FF)
private val FrostWhite = Color(0xFFEAF9FF)

/**
 * 冰冻霜效（结冰预警时，静态）：铺在顶部天气区，模拟冻住的玻璃——
 * 四角与四边结霜、边角最厚向中间渐薄，霜晶向边缘偏聚；不动画。
 * 原先在胶囊上的霜效按「借鉴小米天气」的方案移到这里。
 */
@Composable
fun HeroFrost(modifier: Modifier = Modifier) {
    Canvas(modifier = modifier) {
        val w = size.width
        val h = size.height
        // 四角霜
        val cornerR = maxOf(w, h) * 0.38f
        listOf(
            Offset(0f, 0f), Offset(w, 0f), Offset(0f, h), Offset(w, h)
        ).forEach { c ->
            drawCircle(
                brush = Brush.radialGradient(
                    colors = listOf(
                        FrostWhite.copy(alpha = 0.34f),
                        FrostBlue.copy(alpha = 0.12f),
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
        val bandX = w * 0.14f
        val bandY = h * 0.14f
        drawRect(
            brush = Brush.verticalGradient(listOf(FrostWhite.copy(alpha = 0.16f), Color.Transparent), startY = 0f, endY = bandY),
            size = Size(w, bandY)
        )
        drawRect(
            brush = Brush.verticalGradient(listOf(Color.Transparent, FrostWhite.copy(alpha = 0.16f)), startY = h - bandY, endY = h),
            topLeft = Offset(0f, h - bandY),
            size = Size(w, bandY)
        )
        drawRect(
            brush = Brush.horizontalGradient(listOf(FrostWhite.copy(alpha = 0.16f), Color.Transparent), startX = 0f, endX = bandX),
            size = Size(bandX, h)
        )
        drawRect(
            brush = Brush.horizontalGradient(listOf(Color.Transparent, FrostWhite.copy(alpha = 0.16f)), startX = w - bandX, endX = w),
            topLeft = Offset(w - bandX, 0f),
            size = Size(bandX, h)
        )
        // 霜晶：向边缘偏聚，约 1/3 画四角星，其余画圆点
        val band = minOf(w, h) * 0.16f
        for (i in 0 until 90) {
            val along = hashA(i + 20000)
            val distFrac = hashB(i + 20000).let { it * it }
            val dist = distFrac * band
            val pos = when (i % 4) {
                0 -> Offset(along * w, dist)
                1 -> Offset(along * w, h - dist)
                2 -> Offset(dist, along * h)
                else -> Offset(w - dist, along * h)
            }
            val a = (1f - distFrac) * 0.5f
            val r = (0.8f + hashC(i + 20000) * 1.4f).dp.toPx()
            if (i % 3 == 0) {
                val color = FrostWhite.copy(alpha = a)
                val sw = 0.9.dp.toPx()
                drawLine(color, Offset(pos.x - r, pos.y), Offset(pos.x + r, pos.y), sw, StrokeCap.Round)
                drawLine(color, Offset(pos.x, pos.y - r), Offset(pos.x, pos.y + r), sw, StrokeCap.Round)
            } else {
                drawCircle(color = FrostWhite.copy(alpha = a), radius = r * 0.55f, center = pos)
            }
        }
        // 角部枝晶：每角 6 条短线
        val corners = listOf(
            Offset(6.dp.toPx(), 6.dp.toPx()),
            Offset(w - 6.dp.toPx(), 6.dp.toPx()),
            Offset(6.dp.toPx(), h - 6.dp.toPx()),
            Offset(w - 6.dp.toPx(), h - 6.dp.toPx())
        )
        for (c in corners.indices) {
            for (j in 0 until 6) {
                val idx = 21000 + c * 100 + j
                val ang = hashA(idx) * PI.toFloat() * 2f
                val len = (6f + hashB(idx) * 8f).dp.toPx()
                val start = Offset(
                    corners[c].x + (hashC(idx) - 0.5f) * band * 0.8f,
                    corners[c].y + (hashA(idx + 31) - 0.5f) * band * 0.8f
                )
                drawLine(
                    color = FrostWhite.copy(alpha = 0.30f),
                    start = start,
                    end = Offset(start.x + kotlin.math.cos(ang) * len, start.y + kotlin.math.sin(ang) * len),
                    strokeWidth = 1.dp.toPx(),
                    cap = StrokeCap.Round
                )
            }
        }
    }
}
