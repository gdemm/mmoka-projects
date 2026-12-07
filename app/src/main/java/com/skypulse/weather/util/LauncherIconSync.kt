package com.skypulse.weather.util

import android.content.ComponentName
import android.content.Context
import android.content.pm.PackageManager

/**
 * 桌面图标随天气同步：按当前 skycon 启用对应的 activity-alias（图标），
 * 其余禁用。图标变体在 AndroidManifest 里声明（IconDefault/Sun/Moon/…）。
 * 上次应用的类别存 SharedPreferences，类别没变就不重复切换（避免桌面闪烁）。
 */
object LauncherIconSync {

    private const val PREFS = "launcher_icon_sync"
    private const val KEY_KIND = "kind"

    private val KINDS = listOf(
        "Default", "Sun", "Moon", "Partly", "Cloud", "Rain", "Thunder", "Snow", "Fog"
    )

    fun kindForSkycon(skycon: String?): String = when {
        skycon == null -> "Default"
        skycon.contains("THUNDER") -> "Thunder"
        skycon.contains("SNOW") || skycon.contains("SLEET") || skycon.contains("HAIL") -> "Snow"
        skycon.contains("RAIN") -> "Rain"
        skycon == "CLEAR_DAY" -> "Sun"
        skycon == "CLEAR_NIGHT" -> "Moon"
        skycon.contains("PARTLY_CLOUDY") -> "Partly"
        skycon.contains("FOG") || skycon.contains("HAZE") ||
            skycon.contains("DUST") || skycon.contains("SAND") -> "Fog"
        skycon.contains("CLOUDY") || skycon.contains("OVERCAST") || skycon.contains("WIND") -> "Cloud"
        else -> "Default"
    }

    fun apply(context: Context, skycon: String?) {
        val kind = kindForSkycon(skycon)
        val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        if (prefs.getString(KEY_KIND, null) == kind) return
        try {
            val pm = context.packageManager
            val pkg = context.packageName
            for (name in KINDS) {
                val state = if (name == kind) {
                    PackageManager.COMPONENT_ENABLED_STATE_ENABLED
                } else {
                    PackageManager.COMPONENT_ENABLED_STATE_DISABLED
                }
                pm.setComponentEnabledSetting(
                    ComponentName(pkg, "$pkg.icon.Icon$name"),
                    state,
                    PackageManager.DONT_KILL_APP
                )
            }
            prefs.edit().putString(KEY_KIND, kind).apply()
        } catch (e: Exception) {
            // 个别 ROM 限制运行时切换桌面图标：静默放弃，下次天气变化再试
        }
    }
}
