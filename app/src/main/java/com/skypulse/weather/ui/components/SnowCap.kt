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
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import kotlin.math.PI
import kotlin.math.sin

/** 首页积雪等级：0=无，1=小雪，2=中雪，3=大雪/暴雪（WeatherScreen 按 skycon 提供）。 */
val LocalSnowCap = staticCompositionLocalOf { 0 }

private fun hash01(i: Int, salt: Int): Float =
    (((i * 2654435761L + salt * 40503L) % 1000L).toFloat() / 1000f)

/**
 * 卡片顶部积雪：顶边坐一层蓬松积雪——大小不一的白色雪包沿上沿起伏堆叠，
 * 下方渐隐雪带 + 闪烁雪点。被卡片圆角裁剪，像雪积在边缘上。
 * 雪越大雪包越厚越密。只在下雪时由 GlassCard 叠加。
 */
@Composable
fun SnowCapEdge(level: Int, modifier: Modifier = Modifier, matchParent: Boolean = false) {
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
        // matchParent（胶囊用）：尺寸由父容器内容决定，积雪不把胶囊拉宽；
        // 默认（卡片用）：撑满卡片宽度。
        modifier = if (matchParent) modifier else modifier
            .fillMaxWidth()
            .height((9 + lv * 4).dp)
    ) {
        // 渐隐雪带（雪包下方晕开的雪雾）
        val stripH = minOf(size.height, (9 + lv * 4).dp.toPx())
        drawRect(
            brush = Brush.verticalGradient(
                colors = listOf(
                    Color.White.copy(alpha = (0.13f + lv * 0.045f) * grow),
                    Color.White.copy(alpha = 0f)
                ),
                startY = 0f,
                endY = stripH
            ),
            size = Size(size.width, stripH)
        )
        // 蓬松雪包：沿顶边重叠的扁椭圆，半径/高度伪随机起伏，
        // 中心压在上沿附近，下半截露出形成不规则积雪轮廓
        val spacing = (30 - lv * 3).dp.toPx()
        var i = 0
        var x = -spacing * 0.4f
        while (x < size.width + spacing) {
            val h1 = hash01(i, 7)
            val h2 = hash01(i, 13)
            val dotGrow = (grow * 1.3f - h2 * 0.3f).coerceIn(0f, 1f)
            if (dotGrow > 0f && h2 > 0.12f) {
                val rx = (17f + h1 * 16f + lv * 2.5f).dp.toPx()
                val ry = (2.0f + h2 * 2.6f + lv * 0.9f).dp.toPx() * dotGrow
                val cy = (-0.5f + h1 * 3.2f).dp.toPx()
                drawOval(
                    brush = Brush.radialGradient(
                        colors = listOf(
                            Color.White.copy(alpha = (0.34f + h2 * 0.22f) * dotGrow),
                            Color.White.copy(alpha = 0f)
                        ),
                        center = Offset(x, cy),
                        radius = rx
                    ),
                    topLeft = Offset(x - rx, cy - ry),
                    size = Size(rx * 2f, ry * 2f)
                )
            }
            x += spacing * (0.55f + h1 * 0.95f)
            i++
        }
        // 第二层小雪包，错位填缝，让轮廓更蓬松
        var j = 0
        var x2 = spacing * 0.35f
        while (x2 < size.width + spacing) {
            val h1 = hash01(j, 29)
            val h2 = hash01(j, 41)
            val dotGrow = (grow * 1.3f - h1 * 0.3f).coerceIn(0f, 1f)
            if (dotGrow > 0f) {
                val rx = (11f + h2 * 10f + lv * 1.5f).dp.toPx()
                val ry = (1.6f + h1 * 1.8f + lv * 0.7f).dp.toPx() * dotGrow
                val cy = (2.5f + h2 * 3.5f + lv * 0.7f).dp.toPx()
                drawOval(
                    color = Color.White.copy(alpha = (0.16f + h1 * 0.14f) * dotGrow),
                    topLeft = Offset(x2 - rx, cy - ry),
                    size = Size(rx * 2f, ry * 2f)
                )
            }
            x2 += spacing * (0.6f + h2 * 0.85f)
            j++
        }
        // 雪面闪烁雪点
        val dotSpacing = (15 - lv).dp.toPx()
        var k = 0
        var dx = dotSpacing * 0.5f
        while (dx < size.width + dotSpacing) {
            val h1 = hash01(k, 53)
            val h2 = hash01(k, 67)
            val twinkle = 0.84f + 0.16f * sin(shimmer + k * 1.7f)
            val radius = (1.3f + h1 * 1.5f + lv * 0.4f).dp.toPx() * grow
            if (radius > 0f) {
                val center = Offset(dx + (h2 - 0.5f) * 4.dp.toPx(), (2f + h1 * 5f).dp.toPx())
                drawCircle(
                    brush = Brush.radialGradient(
                        colors = listOf(
                            Color.White.copy(alpha = (0.30f + h1 * 0.25f) * twinkle * grow),
                            Color.White.copy(alpha = 0f)
                        ),
                        center = center,
                        radius = radius
                    ),
                    radius = radius,
                    center = center
                )
            }
            dx += dotSpacing
            k++
        }
    }
}

/**
 * 大温度数字顶部积雪：按每个字符的实际字形框（[boxes]，与画布同坐标系），
 * 在字形顶边堆一层起伏雪包——负号、数字顶部都积雪，像雪落停在上面。
 */
@Composable
fun SnowOnGlyphs(level: Int, boxes: List<Rect>, modifier: Modifier = Modifier) {
    val lv = level.coerceIn(1, 3)
    var appeared by remember { mutableStateOf(false) }
    LaunchedEffect(Unit) { appeared = true }
    val grow by animateFloatAsState(
        targetValue = if (appeared) 1f else 0f,
        animationSpec = tween(durationMillis = 1500),
        label = "snowGlyphGrow"
    )
    Canvas(modifier = modifier) {
        boxes.forEachIndexed { bi, box ->
            if (box.width <= 0f) return@forEachIndexed
            // 每字 3~5 个雪包，沿字宽排开，中间略高、两边略低
            val count = when {
                box.width < 30.dp.toPx() -> 3
                box.width < 55.dp.toPx() -> 4
                else -> 5
            }
            for (n in 0 until count) {
                val t = if (count == 1) 0.5f else n.toFloat() / (count - 1)
                val h1 = hash01(bi * 17 + n, 83)
                val h2 = hash01(bi * 17 + n, 97)
                val dotGrow = (grow * 1.3f - h2 * 0.3f).coerceIn(0f, 1f)
                if (dotGrow <= 0f) continue
                val cx = box.left + box.width * (0.08f + t * 0.84f)
                val dome = 1f - kotlin.math.abs(t - 0.5f) * 0.9f
                val rx = box.width / count * (0.62f + h1 * 0.3f)
                val ry = (2.0f + lv * 0.9f + h2 * 1.4f).dp.toPx() * dome * dotGrow
                val cy = box.top + 1.dp.toPx()
                drawOval(
                    brush = Brush.radialGradient(
                        colors = listOf(
                            Color.White.copy(alpha = (0.45f + h1 * 0.2f) * dotGrow),
                            Color.White.copy(alpha = 0f)
                        ),
                        center = Offset(cx, cy),
                        radius = rx
                    ),
                    topLeft = Offset(cx - rx, cy - ry),
                    size = Size(rx * 2f, ry * 2f)
                )
            }
        }
    }
}
