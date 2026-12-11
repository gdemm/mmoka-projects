package com.skypulse.weather.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.skypulse.weather.ui.theme.IosCardBg
import com.skypulse.weather.ui.theme.IosTextPrimary
import com.skypulse.weather.ui.theme.IosTextSecondary
import com.skypulse.weather.ui.theme.SkyPulseDesignSystem
import com.skypulse.weather.ui.theme.LocalWeatherTheme
import com.skypulse.weather.ui.theme.TextPrimary
import com.skypulse.weather.util.WeatherUtils
import com.skypulse.weather.util.WindTipInfo

private val WindTipGreen = Color(0xFF3DAA78)
private val WindTipCardBg = Color(0xFFEAF8F1)
private val WindTipTitle = Color(0xFF1E6B49)
private val WindTipSubtitle = Color(0xFF5F7D6E)

@Composable
fun WindTipCard(
    info: WindTipInfo,
    modifier: Modifier = Modifier,
    visible: Boolean = true
) {
    val shown by androidx.compose.animation.core.animateFloatAsState(
        targetValue = if (visible) 1f else 0f,
        animationSpec = androidx.compose.animation.core.tween(220),
        label = "windCapsuleShown"
    )
    var showDetail by remember { mutableStateOf(false) }
    // 胶囊颜色跟随当前天气：取天气背景渐变的中段色（比顶部亮，和背景拉开），过亮时压暗，保证白字清晰
    val gradient = LocalWeatherTheme.current.backgroundGradient
    val capsuleColor = remember(gradient) {
        val base = gradient.getOrNull(gradient.size / 2) ?: Color(0xFF1D9BF0)
        val lum = base.luminance()
        if (lum > 0.35f) androidx.compose.ui.graphics.lerp(base, Color.Black, ((lum - 0.35f) * 1.2f).coerceIn(0.15f, 0.55f)).copy(alpha = 1f)
        else base.copy(alpha = 1f)
    }
    val animatedColor by androidx.compose.animation.animateColorAsState(capsuleColor, label = "capsuleColor")
    // 出现时从上方滑入（X 新帖胶囊效果）
    val appear = remember { androidx.compose.animation.core.Animatable(0f) }
    androidx.compose.runtime.LaunchedEffect(info) {
        appear.snapTo(0f)
        appear.animateTo(1f, androidx.compose.animation.core.spring(dampingRatio = 0.7f, stiffness = 300f))
    }

    // X 式胶囊提醒：居中小胶囊，点开看详情
    Box(
        modifier = modifier.graphicsLayer {
            val p = appear.value * shown
            translationY = (1f - p) * -160f
            alpha = p.coerceIn(0f, 1f)
        },
        contentAlignment = Alignment.Center
    ) {
        Row(
            modifier = Modifier
                .shadow(8.dp, RoundedCornerShape(SkyPulseDesignSystem.Radius.pill))
                .clip(RoundedCornerShape(SkyPulseDesignSystem.Radius.pill))
                .background(animatedColor)
                .clickable(enabled = visible) { showDetail = true }
                .padding(horizontal = 16.dp, vertical = 8.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            LucideIcon(
                name = "wind",
                contentDescription = "防风提醒",
                tint = TextPrimary,
                size = 16.dp
            )
            Spacer(modifier = Modifier.width(8.dp))
            Text(
                text = info.short,
                style = MaterialTheme.typography.labelLarge.copy(fontSize = 15.sp),
                fontWeight = FontWeight.SemiBold,
                color = TextPrimary,
                maxLines = 1
            )
        }
    }

    if (showDetail) {
        WindTipDialog(info = info, onDismiss = { showDetail = false })
    }
}

@Composable
fun WindTipDialog(info: WindTipInfo, onDismiss: () -> Unit) {
    run {
        val gustSpeed = info.maxGustSpeedKmh
        val gustTime = WeatherUtils.formatHourShort(info.maxGustDateTime).ifBlank { "—" }
        AlertDialog(
            onDismissRequest = onDismiss,
            containerColor = IosCardBg,
            shape = RoundedCornerShape(14.dp),
            title = {
                Text(
                    text = "注意防风",
                    style = MaterialTheme.typography.titleMedium,
                    color = IosTextPrimary
                )
            },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(
                        text = info.summary,
                        style = MaterialTheme.typography.bodyLarge,
                        color = IosTextPrimary
                    )
                    if (gustSpeed != null) {
                        Text(
                            text = "阵风最大值：${formatSpeed(gustSpeed)} km/h",
                            style = MaterialTheme.typography.bodyMedium,
                            color = IosTextSecondary
                        )
                        Text(
                            text = "出现时间：$gustTime",
                            style = MaterialTheme.typography.bodyMedium,
                            color = IosTextSecondary
                        )
                    }
                    Text(
                        text = "峰值风速：${info.level}级（${formatSpeed(info.peakSpeedKmh)} km/h）",
                        style = MaterialTheme.typography.bodyMedium,
                        color = IosTextSecondary
                    )
                }
            },
            confirmButton = {
                Text(
                    text = "知道了",
                    style = MaterialTheme.typography.labelLarge,
                    color = WindTipGreen,
                    modifier = Modifier
                        .clip(RoundedCornerShape(8.dp))
                        .clickable { onDismiss() }
                        .padding(horizontal = 12.dp, vertical = 8.dp)
                )
            }
        )
    }
}

private fun formatSpeed(speed: Double): String {
    return if (speed % 1.0 == 0.0) speed.toInt().toString() else "%.1f".format(speed)
}
