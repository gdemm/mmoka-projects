package com.skypulse.weather.ui

import androidx.activity.ComponentActivity
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Text
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.unit.dp
import com.github.takahirom.roborazzi.captureRoboImage
import com.skypulse.weather.model.MinutelyForecast
import com.skypulse.weather.ui.components.CapsuleEffect
import com.skypulse.weather.ui.components.CapsuleTone
import com.skypulse.weather.ui.components.GlassCard
import com.skypulse.weather.ui.components.LocalSnowCap
import com.skypulse.weather.ui.components.MinutelyPrecipitationCard
import com.skypulse.weather.ui.components.RainTipCard
import com.skypulse.weather.ui.components.StatusCapsule
import com.skypulse.weather.ui.theme.SkyPulseTheme
import com.skypulse.weather.ui.theme.TextPrimary
import com.skypulse.weather.util.RainTipInfo
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.GraphicsMode
import org.robolectric.annotation.Config
import java.io.File

/**
 * 关键页面/组件截图（CI 里由 Robolectric + Roborazzi 在 JVM 上真实渲染，
 * 产物 app/build/outputs/screenshots/*.png 随 APK 一起上传为 artifact）。
 * 用固定的雪天假数据，保证每次截图内容一致、可对比。
 */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [35], qualifiers = "w360dp-h800dp-xhdpi")
class AppScreenshots {

    @get:Rule
    val composeRule = createAndroidComposeRule<ComponentActivity>()

    private val nightGradient = Brush.verticalGradient(
        colors = listOf(Color(0xFF0D1522), Color(0xFF16233A), Color(0xFF0D1522))
    )

    private fun shot(name: String, heightDp: Int, content: @androidx.compose.runtime.Composable () -> Unit) {
        composeRule.setContent {
            SkyPulseTheme {
                Box(
                    modifier = Modifier
                        .size(360.dp, heightDp.dp)
                        .background(nightGradient)
                        .testTag("shot")
                ) { content() }
            }
        }
        composeRule.waitForIdle()
        val file = File("build/outputs/screenshots/$name.png")
        file.parentFile?.mkdirs()
        composeRule.onNodeWithTag("shot").captureRoboImage(file)
    }

    private fun snowTipInfo() = RainTipInfo(
        message = "大约1小时后开始下小雪，出门注意保暖哦",
        binsMmH = List(24) { i ->
            when {
                i < 11 -> 0.0
                i < 14 -> 0.4 * (i - 10)
                else -> 1.2
            }
        },
        peakLabels = listOf(18 to 0.10),
        key = "screenshot"
    )

    @Test
    fun capsule_snow_with_ice_effect() = shot("capsule_snow_ice", 110) {
        Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.TopCenter) {
            StatusCapsule(
                iconType = "snow",
                text = "即将降雪",
                showAlert = true,
                tone = CapsuleTone.SNOW,
                effect = CapsuleEffect.ICE,
                modifier = Modifier.padding(top = 24.dp)
            )
        }
    }

    @Test
    fun capsule_rain() = shot("capsule_rain", 110) {
        Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.TopCenter) {
            StatusCapsule(
                iconType = "rain",
                text = "正在下雨",
                showAlert = false,
                tone = CapsuleTone.RAIN,
                modifier = Modifier.padding(top = 24.dp)
            )
        }
    }

    @Test
    fun rain_tip_card() = shot("rain_tip_card", 240) {
        Box(modifier = Modifier.fillMaxSize().padding(16.dp)) {
            RainTipCard(info = snowTipInfo())
        }
    }

    @Test
    fun home_top_slice() = shot("home_top", 720) {
        Column(modifier = Modifier.fillMaxSize().padding(horizontal = 16.dp)) {
            Spacer(modifier = Modifier.height(20.dp))
            Box(modifier = Modifier.align(Alignment.CenterHorizontally)) {
                StatusCapsule(
                    iconType = "snow",
                    text = "即将降雪",
                    showAlert = true,
                    tone = CapsuleTone.SNOW,
                    effect = CapsuleEffect.ICE
                )
            }
            Spacer(modifier = Modifier.height(24.dp))
            RainTipCard(info = snowTipInfo())
            Spacer(modifier = Modifier.height(12.dp))
            CompositionLocalProvider(LocalSnowCap provides 3) {
                GlassCard {
                    Text(
                        text = "阴，今天凌晨2点钟后转小雪，其后阴",
                        color = TextPrimary,
                        modifier = Modifier.padding(16.dp)
                    )
                }
            }
            Spacer(modifier = Modifier.height(12.dp))
            MinutelyPrecipitationCard(
                minutely = MinutelyForecast(
                    precipitation_2h = List(120) { i -> if (i < 55) 0.0 else 0.06 + (i % 7) * 0.004 },
                    description = "大约1小时后开始下小雪"
                )
            )
        }
    }
}
