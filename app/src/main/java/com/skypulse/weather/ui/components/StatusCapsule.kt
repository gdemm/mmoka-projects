package com.skypulse.weather.ui.components

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.animateContentSize
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.tween
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.DrawScope
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.sin
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.animation.expandHorizontally
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.shrinkHorizontally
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
enum class CapsuleTone { RAIN, SNOW, SLEET, ALERT, ALERT_BLUE, ALERT_YELLOW, ALERT_ORANGE, ALERT_RED, WIND }

/** 胶囊特效：按预警类型叠加（道路结冰→冰冻霜花，NONE=无特效）。 */
enum class CapsuleEffect { NONE, ICE }

private fun toneColor(tone: CapsuleTone): Color = when (tone) {
    CapsuleTone.RAIN -> Color(0xFF274B63)
    CapsuleTone.SNOW -> Color(0xFF3A5A78)
    CapsuleTone.SLEET -> Color(0xFF2F5D6B)
    CapsuleTone.ALERT -> Color(0xFF8A3A14)
    CapsuleTone.ALERT_BLUE -> Color(0xFF2E7DE6)
    CapsuleTone.ALERT_YELLOW -> Color(0xFFFFC61A)
    CapsuleTone.ALERT_ORANGE -> Color(0xFFFF7A1A)
    CapsuleTone.ALERT_RED -> Color(0xFFE63B2E)
    CapsuleTone.WIND -> Color(0xFF3D4A57)
}

/** 黄色预警底色亮，文字用深色；其余深色底白字。 */
private fun toneTextColor(tone: CapsuleTone): Color =
    if (tone == CapsuleTone.ALERT_YELLOW) Color(0xFF3A2E00) else Color.White

private val FrostBlue = Color(0xFFBFE8FF)
private val FrostWhite = Color(0xFFEAF9FF)

/**
 * 冰冻特效（道路结冰预警，静态版）：在胶囊上叠一层霜——
 * 两端霜雾、十几朵小雪花（明暗固定）、一道停住的冰蓝流光，
 * 像表面结了一层薄冰；不闪烁、不扫动。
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
    // 小雪花：与卡片冰冻特效同一套样式（六臂 + 每臂两道分叉），
    // 明暗按序号固定（静态），多分布在两侧
    for (s in 0 until 14) {
        val h1 = ((s * 40503L + 11L) % 100L).toFloat() / 100f
        val h2 = ((s * 196613L + 29L) % 100L).toFloat() / 100f
        val edgeBias = if (s % 2 == 0) h1 * 0.30f else 1f - h1 * 0.30f
        val cx = w * edgeBias
        val cy = h * (0.18f + h2 * 0.64f)
        val len = (2.4f + h1 * 2.6f).dp.toPx()
        val twinkle = 0.55f + 0.45f * sin(phase * 1.4f + s * 1.93f)
        val color = FrostWhite.copy(alpha = 0.5f * twinkle)
        val sw = 1f.dp.toPx()
        for (k in 0 until 6) {
            val ang = (k * PI / 3).toFloat() + h2 * 0.6f
            val dx = cos(ang); val dy = sin(ang)
            drawLine(color, Offset(cx, cy), Offset(cx + dx * len, cy + dy * len),
                strokeWidth = sw, cap = StrokeCap.Round)
            for (side in listOf(-1f, 1f)) {
                val bang = ang + side * (PI / 4).toFloat()
                val bx = cx + dx * len * 0.55f; val by = cy + dy * len * 0.55f
                drawLine(color, Offset(bx, by),
                    Offset(bx + cos(bang) * len * 0.38f, by + sin(bang) * len * 0.38f),
                    strokeWidth = sw, cap = StrokeCap.Round)
            }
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
    snowLevel: Int = 0,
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
    // 冰冻特效改为静态：固定相位（流光停在中段、霜花明暗按序号固定），不再扫动/闪烁
    val frostPhase = 2.2f
    val frostModifier = if (effect == CapsuleEffect.ICE) {
        Modifier.drawWithContent {
            drawContent()
            drawFrostOverlay(frostPhase)
        }
    } else {
        Modifier
    }
    Box(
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
    ) {
    Row(
        modifier = Modifier.padding(horizontal = 16.dp, vertical = 9.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        if (iconType == "wind") {
            LucideIcon(
                name = "wind",
                contentDescription = "防风提醒",
                tint = toneTextColor(tone),
                size = 18.dp
            )
        } else if (iconType != null) {
            WeatherIcon(iconType = iconType, size = 22.dp, animated = false)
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
                    color = toneTextColor(tone),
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
                tint = if (tone == CapsuleTone.ALERT_YELLOW) toneTextColor(tone) else AlertOrange,
                size = 17.dp
            )
        }
    }
        // 胶囊顶部积雪：正在下雪时与卡片同款 SnowCap，被胶囊圆角裁剪；
        // matchParentSize 只盖胶囊本身宽度，不把胶囊拉长（宽度按内容自适应）
        if (snowLevel > 0) {
            SnowCapEdge(level = snowLevel, modifier = Modifier.matchParentSize(), matchParent = true)
        }
    }
}
