package com.skypulse.weather.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.skypulse.weather.model.RealtimeWeather
import com.skypulse.weather.ui.theme.TextPrimary
import com.skypulse.weather.ui.theme.TextSecondary
import com.skypulse.weather.util.WeatherUtils

private data class DetailItem(
    val label: String,
    val value: String,
    val unit: String,
    val iconName: String
)

@Composable
fun WeatherDetailCards(
    realtime: RealtimeWeather?,
    modifier: Modifier = Modifier,
    showClothingIndex: Boolean = true
) {
    val feelsLike = WeatherUtils.formatTemperature(realtime?.apparent_temperature)
    val windSpeedLevel = WeatherUtils.formatWindSpeed(realtime?.wind?.speed)
    val windDir = WeatherUtils.formatWindDirection(realtime?.wind?.direction)
    val humidity = WeatherUtils.formatHumidity(realtime?.humidity)

    val uvIndex = realtime?.life_index?.ultraviolet?.index ?: "--"
    val uvDesc = realtime?.life_index?.ultraviolet?.desc ?: ""

    val pressureRaw = realtime?.pressure
    val pressureValue = if (pressureRaw != null) "${(pressureRaw / 100).toInt()}" else "--"
    val pressureUnit = "\u767e\u5e15"

    val visRaw = realtime?.visibility
    val visValue = if (visRaw != null) {
        if (visRaw >= 1000) "${"%.1f".format(visRaw / 1000)}" else "${visRaw.toInt()}"
    } else "--"
    val visUnit = "\u5343\u7c73"

    val windLevelNum = windSpeedLevel.replace("\u7ea7", "")

    val items = listOf(
        DetailItem("\u7d2b\u5916\u7ebf", uvIndex, uvDesc, "sun"),
        DetailItem("\u4f53\u611f\u6e29\u5ea6", feelsLike, "", "thermometer"),
        DetailItem("\u6e7f\u5ea6", humidity, "", "droplet"),
        DetailItem(windDir, windLevelNum, "\u7ea7", "wind"),
        DetailItem("\u6c14\u538b", pressureValue, pressureUnit, "gauge"),
        DetailItem("\u80fd\u89c1\u5ea6", visValue, visUnit, "eye")
    )

    Column(
        modifier = modifier
            .fillMaxWidth()
            .padding(horizontal = 16.dp)
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            items.take(3).forEach { item ->
                DetailSquareCard(
                    iconName = item.iconName,
                    label = item.label,
                    value = item.value,
                    unit = item.unit,
                    modifier = Modifier.weight(1f)
                )
            }
        }
        Spacer(modifier = Modifier.height(8.dp))
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            items.drop(3).forEach { item ->
                DetailSquareCard(
                    iconName = item.iconName,
                    label = item.label,
                    value = item.value,
                    unit = item.unit,
                    modifier = Modifier.weight(1f)
                )
            }
        }
        if (showClothingIndex) {
            val feels = realtime?.apparent_temperature ?: realtime?.temperature
            val advice = when {
                feels == null -> "--"
                feels <= 5 -> "适宜羽绒服"
                feels <= 10 -> "适宜棉衣"
                feels <= 14 -> "适宜大衣"
                feels <= 18 -> "适宜毛衣"
                feels <= 22 -> "适宜长袖"
                feels <= 27 -> "适宜短袖"
                else -> "适宜短袖短裤"
            }
            Spacer(modifier = Modifier.height(8.dp))
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                DetailSquareCard(
                    iconName = "shirt",
                    label = "穿衣指数",
                    value = advice,
                    unit = if (feels != null) "体感 ${WeatherUtils.formatTemperature(feels)}" else "",
                    unitOnNewLine = true,
                    modifier = Modifier.weight(1f)
                )
                Spacer(modifier = Modifier.weight(2f))
            }
        }
    }
}

/** Rough advance width of [text] in ems: CJK glyphs are full-width, digits/° narrower. */
private fun textWidthEms(text: String): Float = text.sumOf { ch ->
    when {
        ch.code >= 0x2E80 -> 1.0
        ch.isDigit() -> 0.56
        ch == '°' -> 0.45
        ch == '.' -> 0.30
        ch == '-' -> 0.36
        ch == ' ' -> 0.30
        else -> 0.60
    }
}.toFloat()

@Composable
private fun DetailSquareCard(
    iconName: String,
    label: String,
    value: String,
    unit: String = "",
    unitOnNewLine: Boolean = false,
    modifier: Modifier = Modifier
) {
    GlassCard(
        modifier = modifier.aspectRatio(1f)
    ) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(horizontal = 12.dp, vertical = 10.dp),
            verticalArrangement = Arrangement.Center
        ) {
            LucideIcon(
                name = iconName,
                contentDescription = label,
                tint = TextSecondary,
                size = 24.dp
            )
            Spacer(modifier = Modifier.height(4.dp))
            Text(
                text = label,
                style = MaterialTheme.typography.labelMedium,
                color = TextSecondary,
                maxLines = 1,
                softWrap = false
            )
            Spacer(modifier = Modifier.height(4.dp))
            // Value must always stay on one line: shrink the font to fit the
            // card width instead of letting Compose squeeze/wrap the unit
            // character by character (穿衣指数 "适宜羽绒服" + "体感" bug).
            BoxWithConstraints(modifier = Modifier.fillMaxWidth()) {
                val fontScale = androidx.compose.ui.platform.LocalDensity.current.fontScale
                val unitWidthDp = if (unit.isNotBlank() && !unitOnNewLine) {
                    textWidthEms(unit) * 12f * fontScale + 3f
                } else 0f
                val valueEms = textWidthEms(value).coerceAtLeast(0.1f)
                val fitSp = (maxWidth.value - 2f - unitWidthDp) / valueEms / fontScale
                val valueSp = fitSp.coerceIn(10f, 16f)
                Column {
                    Row(
                        verticalAlignment = Alignment.Bottom,
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Text(
                            text = value,
                            style = MaterialTheme.typography.titleMedium.copy(
                                fontWeight = FontWeight.Medium,
                                fontSize = valueSp.sp,
                                lineHeight = if (valueSp >= 16f) 24.sp else (valueSp * 1.3f).sp
                            ),
                            color = TextPrimary,
                            maxLines = 1,
                            softWrap = false
                        )
                        if (unit.isNotBlank() && !unitOnNewLine) {
                            Spacer(modifier = Modifier.width(3.dp))
                            Text(
                                text = unit,
                                style = MaterialTheme.typography.labelMedium.copy(
                                    fontSize = 12.sp
                                ),
                                color = TextSecondary,
                                maxLines = 1,
                                softWrap = false,
                                modifier = Modifier.padding(bottom = 2.dp)
                            )
                        }
                    }
                    if (unit.isNotBlank() && unitOnNewLine) {
                        Text(
                            text = unit,
                            style = MaterialTheme.typography.labelMedium.copy(
                                fontSize = 12.sp
                            ),
                            color = TextSecondary,
                            maxLines = 1,
                            softWrap = false
                        )
                    }
                }
            }
        }
    }
}