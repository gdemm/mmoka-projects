package com.skypulse.weather.ui.components

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.animateContentSize
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.DrawScope
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.pow
import kotlin.math.sin
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.animation.expandHorizontally
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.shrinkHorizontally
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

private val AlertOrange = Color(0xFFFF9F0A)

/** 胶囊色调：随天气变化，均为深色底，保证白字可读。 */
enum class CapsuleTone { RAIN, SNOW, SLEET, ALERT }

/** 胶囊特效：按预警类型叠加（道路结冰→冰冻霜花，NONE=无特效）。 */
enum class CapsuleEffect { NONE, ICE }

private fun toneColor(tone: CapsuleTone): Color = when (tone) {
    CapsuleTone.RAIN -> Color(0xFF274B63)
    CapsuleTone.SNOW -> Color(0xFF3A5A78)
    CapsuleTone.SLEET -> Color(0xFF2F5D6B)
    CapsuleTone.ALERT -> Color(0xFF8A3A14)
}

private val FrostBlue = Color(0xFFBFE8FF)
private val FrostWhite = Color(0xFFEAF9FF)

/**
 * 胶囊里的动态天气图标：图标本身是静态图，按天气类别加一层动效——
 * 晴：呼吸缩放 + 暖色光晕；月夜：星光闪烁；雨：图标下方雨丝循环落下；
 * 雪：小雪点飘落；雷雨：偶发闪光；多云/大风：图标缓慢漂移；雾：透明度呼吸。
 */
@Composable
private fun CapsuleWeatherIcon(iconType: String) {
    val category = when {
        iconType.contains("thunderstorms") -> "THUNDER"
        iconType.contains("rain") -> "RAIN"
        iconType.contains("snow") -> "SNOW"
        iconType == "clear-day" -> "SUN"
        iconType == "clear-night" -> "MOON"
        iconType.contains("fog") || iconType.contains("haze") -> "FOG"
        iconType.contains("wind") -> "WIND"
        iconType.contains("cloud") || iconType.contains("overcast") -> "CLOUD"
        else -> "NONE"
    }
    val transition = rememberInfiniteTransition(label = "capsuleIconAnim")
    val phase by transition.animateFloat(
        initialValue = 0f,
        targetValue = (2 * PI).toFloat(),
        animationSpec = infiniteRepeatable(tween(durationMillis = 3000, easing = LinearEasing)),
        label = "capsuleIconPhase"
    )
    val cycle = phase / (2 * PI).toFloat()
    val driftDp = when (category) {
        "CLOUD", "WIND" -> sin(phase) * 2f
        "FOG" -> sin(phase * 0.7f) * 1.2f
        else -> 0f
    }
    val pulse = if (category == "SUN") 1f + 0.05f * sin(phase) else 1f
    val fogAlpha = if (category == "FOG") 0.82f + 0.18f * sin(phase) else 1f
    Box(
        modifier = Modifier.size(26.dp),
        contentAlignment = Alignment.Center
    ) {
        // 图标背后的光晕（晴/雷雨/月夜星光）
        Canvas(modifier = Modifier.fillMaxSize()) {
            val cx = size.width / 2f
            val cy = size.height / 2f
            when (category) {
                "SUN" -> {
                    val r = size.width * (0.46f + 0.05f * sin(phase))
                    drawCircle(
                        brush = Brush.radialGradient(
                            colors = listOf(Color(0xFFFFD54F).copy(alpha = 0.28f), Color.Transparent),
                            center = Offset(cx, cy),
                            radius = r
                        ),
                        radius = r,
                        center = Offset(cx, cy)
                    )
                }
                "THUNDER" -> {
                    val flash = maxOf(0f, sin(phase * 2f)).pow(12)
                    if (flash > 0.01f) {
                        val r = size.width * 0.52f
                        drawCircle(
                            brush = Brush.radialGradient(
                                colors = listOf(
                                    Color(0xFFFFE082).copy(alpha = 0.30f * flash),
                                    Color.Transparent
                                ),
                                center = Offset(cx, cy),
                                radius = r
                            ),
                            radius = r,
                            center = Offset(cx, cy)
                        )
                    }
                }
                "MOON" -> {
                    for (s in 0 until 3) {
                        val sx = size.width * (0.16f + 0.34f * s)
                        val sy = size.height * (0.14f + 0.22f * ((s * 7) % 3))
                        val a = 0.35f + 0.55f * kotlin.math.abs(sin(phase + s * 2.1f))
                        drawCircle(
                            color = Color.White.copy(alpha = a),
                            radius = 1.1.dp.toPx(),
                            center = Offset(sx, sy)
                        )
                    }
                }
            }
        }
        WeatherIcon(
            iconType = iconType,
            size = 22.dp,
            modifier = Modifier.graphicsLayer {
                translationX = driftDp.dp.toPx()
                scaleX = pulse
                scaleY = pulse
                alpha = fogAlpha
            }
        )
        // 图标下半部的降水动画（雨丝/雪点循环落下）
        if (category == "RAIN" || category == "SNOW") {
            Canvas(modifier = Modifier.fillMaxSize()) {
                val w = size.width
                val h = size.height
                if (category == "RAIN") {
                    for (j in 0 until 3) {
                        val fx = (cycle + j * 0.37f) % 1f
                        val x = w * (0.30f + 0.20f * j)
                        val y = h * 0.58f + fx * h * 0.40f
                        drawLine(
                            color = Color(0xFF9FD8FF).copy(alpha = (1f - fx) * 0.9f),
                            start = Offset(x, y),
                            end = Offset(x - 1.4.dp.toPx(), y + 3.6.dp.toPx()),
                            strokeWidth = 1.2.dp.toPx(),
                            cap = StrokeCap.Round
                        )
                    }
                } else {
                    for (j in 0 until 4) {
                        val fx = (cycle * 0.8f + j * 0.27f) % 1f
                        val x = w * (0.22f + 0.19f * j) + sin(phase * 2f + j * 1.8f) * 1.6.dp.toPx()
                        val y = h * 0.52f + fx * h * 0.46f
                        drawCircle(
                            color = Color.White.copy(alpha = (1f - fx) * 0.95f),
                            radius = 1.15.dp.toPx(),
                            center = Offset(x, y)
                        )
                    }
                }
            }
        }
    }
}

/**
 * 冰冻特效（道路结冰预警）：在胶囊上叠一层霜——
 * 两端霜雾、上沿一排冰晶小点、十几朵四角霜花缓慢闪烁，
 * 再有一道冰蓝流光斜着扫过，像表面结了一层薄冰。
 */
private fun DrawScope.drawFrostOverlay(phase: Float) {
    val w = size.width
    val h = size.height
    // 两端霜雾
    listOf(0f, w).forEach { cx ->
        drawCircle(
            brush = Brush.radialGradient(
                colors = listOf(FrostBlue.copy(alpha = 0.30f), Color.Transparent),
                center = Offset(cx, h / 2f),
                radius = w * 0.42f
            ),
            radius = w * 0.42f,
            center = Offset(cx, h / 2f)
        )
    }
    // 冰蓝流光：随相位从左到右斜扫
    val sweepX = ((phase / (2 * PI).toFloat()) % 1f) * (w * 1.6f) - w * 0.3f
    drawRect(
        brush = Brush.linearGradient(
            colors = listOf(
                Color.Transparent,
                FrostWhite.copy(alpha = 0.13f),
                Color.Transparent
            ),
            start = Offset(sweepX, h),
            end = Offset(sweepX + w * 0.35f, 0f)
        ),
        size = size
    )
    // 上沿冰晶点：大小/位置按序号伪随机（确定性）
    val spacing = 11.dp.toPx()
    var i = 3
    var x = spacing * 0.5f
    while (x < w + spacing) {
        val h1 = ((i * 2654435761L) % 100L).toFloat() / 100f
        val r = (1.1f + h1 * 1.3f).dp.toPx()
        val c = Offset(x, 1.4.dp.toPx())
        drawCircle(
            brush = Brush.radialGradient(
                colors = listOf(FrostWhite.copy(alpha = 0.5f + h1 * 0.3f), Color.Transparent),
                center = c,
                radius = r
            ),
            radius = r,
            center = c
        )
        x += spacing
        i++
    }
    // 霜花：四角星，带相位差闪烁，多分布在两侧
    for (s in 0 until 14) {
        val h1 = ((s * 40503L + 11L) % 100L).toFloat() / 100f
        val h2 = ((s * 196613L + 29L) % 100L).toFloat() / 100f
        val edgeBias = if (s % 2 == 0) h1 * 0.30f else 1f - h1 * 0.30f
        val cx = w * edgeBias
        val cy = h * (0.18f + h2 * 0.64f)
        val len = (2.4f + h1 * 2.6f).dp.toPx()
        val twinkle = 0.55f + 0.45f * sin(phase * 1.4f + s * 1.93f)
        val color = FrostWhite.copy(alpha = 0.5f * twinkle)
        val sw = 1.1.dp.toPx()
        for (a in 0 until 4) {
            val ang = a * (PI / 4).toFloat() + h2 * 0.6f
            val dx = cos(ang) * len
            val dy = sin(ang) * len
            drawLine(
                color = color,
                start = Offset(cx - dx, cy - dy),
                end = Offset(cx + dx, cy + dy),
                strokeWidth = sw,
                cap = StrokeCap.Round
            )
        }
    }
}

/**
 * 悬浮状态胶囊：借鉴常见天气 App 顶部的悬浮小药丸。
 * 显示当前降水状态（正在降雪/即将下雨等）或生效中的预警，可拖动；
 * 底色随天气变（雨深蓝、雪蓝灰、雨夹雪青灰、预警深橙红），白字粗体。
 * 动画照参考视频：出现时淡入放大；页面下滑时文字淡出、胶囊平滑收缩成
 * 只剩图标的小药丸，滑回顶部再展开；底色变化时渐变过渡。
 */
@Composable
fun StatusCapsule(
    iconType: String?,
    text: String,
    showAlert: Boolean,
    tone: CapsuleTone = CapsuleTone.RAIN,
    collapsed: Boolean = false,
    effect: CapsuleEffect = CapsuleEffect.NONE,
    modifier: Modifier = Modifier
) {
    var appeared by remember { mutableStateOf(false) }
    LaunchedEffect(Unit) { appeared = true }
    val appear by animateFloatAsState(
        targetValue = if (appeared) 1f else 0f,
        animationSpec = spring(dampingRatio = 0.75f, stiffness = 260f),
        label = "capsuleAppear"
    )
    val bgColor by animateColorAsState(
        targetValue = toneColor(tone).copy(alpha = 0.88f),
        animationSpec = spring(dampingRatio = 0.9f, stiffness = 200f),
        label = "capsuleBg"
    )
    // 收缩态至少留一个图标：无天气图标时用预警三角标兜底
    val showAlertIcon = showAlert || (collapsed && iconType == null)
    // 冰冻特效的流光相位（慢速扫过 + 霜花闪烁）
    val frostTransition = rememberInfiniteTransition(label = "capsuleFrost")
    val frostPhase by frostTransition.animateFloat(
        initialValue = 0f,
        targetValue = (2 * PI).toFloat(),
        animationSpec = infiniteRepeatable(tween(durationMillis = 4200, easing = LinearEasing)),
        label = "capsuleFrostPhase"
    )
    val frostModifier = if (effect == CapsuleEffect.ICE) {
        Modifier.drawWithContent {
            drawContent()
            drawFrostOverlay(frostPhase)
        }
    } else {
        Modifier
    }
    Row(
        modifier = modifier
            .graphicsLayer {
                alpha = appear
                scaleX = 0.8f + 0.2f * appear
                scaleY = 0.8f + 0.2f * appear
            }
            .shadow(8.dp, RoundedCornerShape(percent = 50))
            .clip(RoundedCornerShape(percent = 50))
            .background(bgColor)
            .then(frostModifier)
            .animateContentSize(
                animationSpec = spring(dampingRatio = 0.82f, stiffness = 320f)
            )
            .padding(horizontal = 16.dp, vertical = 9.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        if (iconType != null) {
            CapsuleWeatherIcon(iconType = iconType)
        }
        AnimatedVisibility(
            visible = !collapsed,
            enter = fadeIn() + expandHorizontally(),
            exit = fadeOut() + shrinkHorizontally()
        ) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                if (iconType != null) {
                    Spacer(modifier = Modifier.width(7.dp))
                }
                Text(
                    text = text,
                    style = MaterialTheme.typography.bodyMedium.copy(fontSize = 15.sp),
                    fontWeight = FontWeight.SemiBold,
                    color = Color.White,
                    maxLines = 1
                )
            }
        }
        if (showAlertIcon) {
            if (!collapsed) {
                Spacer(modifier = Modifier.width(7.dp))
            } else if (iconType != null) {
                Spacer(modifier = Modifier.width(5.dp))
            }
            LucideIcon(
                name = "triangle-alert",
                contentDescription = "预警",
                tint = AlertOrange,
                size = 17.dp
            )
        }
    }
}
