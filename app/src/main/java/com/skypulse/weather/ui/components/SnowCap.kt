package com.skypulse.weather.ui.components

import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import kotlin.math.PI
import kotlin.math.sin

/** 首页卡片积雪等级：0=无，1=小雪，2=中雪，3=大雪/暴雪（WeatherScreen 按 skycon 提供）。 */
val LocalSnowCap = staticCompositionLocalOf { 0 }

/**
 * 卡片顶部积雪特效（借鉴彩云天气）：卡片上沿坐一层雪——一条渐隐雪带
 * 加若干排大小不一的柔白雪点。雪越大等级越高：雪带更厚更白、雪点更大
 * 更密、层数向上叠加（小雪 1 层、中雪 2 层、大雪 3 层）。
 * 动画照参考录屏：卡片出现时雪点从左到右逐个「落下积起」，之后持续
 * 轻微闪烁，像雪面在反光。由 GlassCard 在下雪时叠加绘制，被卡片圆角
 * 裁剪，只露出下半部分，正好像积在边缘上。
 */
@Composable
fun SnowCapEdge(level: Int, modifier: Modifier = Modifier) {
    val lv = level.coerceIn(1, 3)
    var appeared by remember { mutableStateOf(false) }
    LaunchedEffect(Unit) { appeared = true }
    val grow by animateFloatAsState(
        targetValue = if (appeared) 1f else 0f,
        animationSpec = tween(durationMillis = 1500),
        label = "snowGrow"
    )
    val shimmerTransition = rememberInfiniteTransition(label = "snowShimmer")
    val shimmer by shimmerTransition.animateFloat(
        initialValue = 0f,
        targetValue = (2 * PI).toFloat(),
        animationSpec = infiniteRepeatable(tween(durationMillis = 3600, easing = LinearEasing)),
        label = "snowShimmerPhase"
    )
    Canvas(
        modifier = modifier
            .fillMaxWidth()
            .height((6 + lv * 4).dp)
    ) {
        // 雪带：等级越高越厚、越白；随 grow 淡入
        val stripH = size.height * (0.34f + lv * 0.16f)
        drawRect(
            brush = Brush.verticalGradient(
                colors = listOf(
                    Color.White.copy(alpha = (0.24f + lv * 0.09f) * grow),
                    Color.White.copy(alpha = 0f)
                ),
                startY = 0f,
                endY = stripH
            ),
            size = Size(size.width, stripH)
        )
        // 雪点：lv 层向上叠加，层内间距随等级变密，点随等级变大；
        // 每个点按序号错峰长出（落下积起），之后带相位差轻微闪烁
        val spacing = (15 - lv).dp.toPx()
        var k = 0
        for (row in 0 until lv) {
            val yBase = (1.1f + row * 3.1f).dp.toPx()
            var i = row * 31 + 7
            var x = spacing * (0.5f + row * 0.23f)
            while (x < size.width + spacing) {
                val h1 = ((i * 2654435761L) % 100L).toFloat() / 100f
                val h2 = ((i * 40503L + 77L) % 100L).toFloat() / 100f
                val dotGrow = (grow * 1.35f - h2 * 0.35f).coerceIn(0f, 1f)
                if (dotGrow > 0f) {
                    val twinkle = 0.84f + 0.16f * sin(shimmer + k * 1.7f)
                    val radius = (1.5f + h1 * 1.7f + lv * 0.55f).dp.toPx() * dotGrow
                    val center = Offset(x + (h2 - 0.5f) * 4.dp.toPx(), yBase)
                    drawCircle(
                        brush = Brush.radialGradient(
                            colors = listOf(
                                Color.White.copy(
                                    alpha = (0.5f + h1 * 0.35f) * twinkle * dotGrow
                                ),
                                Color.White.copy(alpha = 0f)
                            ),
                            center = center,
                            radius = radius
                        ),
                        radius = radius,
                        center = center
                    )
                }
                x += spacing
                i++
                k++
            }
        }
    }
}
