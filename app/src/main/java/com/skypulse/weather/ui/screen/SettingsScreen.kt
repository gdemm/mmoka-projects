package com.skypulse.weather.ui.screen

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.content.ContextCompat
import android.widget.Toast
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.tween
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.expandVertically
import androidx.compose.animation.fadeIn
import androidx.compose.animation.shrinkVertically
import androidx.compose.animation.fadeOut
import androidx.compose.animation.scaleIn
import androidx.compose.animation.scaleOut
import androidx.compose.animation.slideInHorizontally
import androidx.compose.animation.slideOutHorizontally
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import com.skypulse.weather.ui.components.LucideIcon
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.scale
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.net.toUri
import com.skypulse.weather.BuildConfig
import com.skypulse.weather.data.DebugWeatherPreset
import com.skypulse.weather.data.ThemeMode
import com.skypulse.weather.data.WeatherDataSource
import com.skypulse.weather.data.WeatherSettings
import com.skypulse.weather.ui.theme.*
import com.skypulse.weather.viewmodel.UpdateCheckResult

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun SettingsScreen(
    onBack: () -> Unit,
    onCheckUpdate: () -> Unit,
    updateState: UpdateCheckResult?,
    onClearUpdateState: () -> Unit,
    settings: WeatherSettings,
    onRainAlertChange: (Boolean) -> Unit,
    onWarningAlertChange: (Boolean) -> Unit,
    onTempChangeAlertChange: (Boolean) -> Unit,
    onWindAlertChange: (Boolean) -> Unit,
    onTyphoonAlertChange: (Boolean) -> Unit,
    onShowHourlyAqiChange: (Boolean) -> Unit,
    onShowHourlyUvChange: (Boolean) -> Unit,
    onShowCardDetailChange: (Boolean) -> Unit,
    onShowClothingIndexChange: (Boolean) -> Unit,
    onShowCardPressureChange: (Boolean) -> Unit,
    onShowCardVisibilityChange: (Boolean) -> Unit,
    onShowCardSunriseSunsetChange: (Boolean) -> Unit,
    onShowCardMinutelyChange: (Boolean) -> Unit,
    onShowCardTyphoonChange: (Boolean) -> Unit,
    onThemeModeChange: (ThemeMode) -> Unit,
    onWeatherDataSourceChange: (WeatherDataSource) -> Unit = {},
    onPreciseLocationEnabledChange: (Boolean) -> Unit = {},
    onCapsuleEnabledChange: (Boolean) -> Unit = {},
    onWindCapsuleEnabledChange: (Boolean) -> Unit = {},
    onWindCapsuleMinLevelChange: (Int) -> Unit = {},
    onVersionDoubleTap: () -> Boolean = { false },
    onDeveloperModeToggle: (Boolean) -> Unit = {},
    onDebugWeatherPresetChange: (DebugWeatherPreset?) -> Unit = {},
) {
    val context = LocalContext.current
    val page = LocalSecondaryPageTheme.current

    // 精确定位需要 ACCESS_FINE_LOCATION；只有粗略权限时点开关先申请
    var hasFineLocation by remember {
        mutableStateOf(
            ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_FINE_LOCATION) ==
                PackageManager.PERMISSION_GRANTED
        )
    }
    val preciseLocationLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) { result ->
        hasFineLocation = result[Manifest.permission.ACCESS_FINE_LOCATION] == true
        if (hasFineLocation) {
            onPreciseLocationEnabledChange(true)
            Toast.makeText(context, "精确定位已开启，下拉刷新生效", Toast.LENGTH_SHORT).show()
        } else {
            Toast.makeText(context, "未授予精确位置权限", Toast.LENGTH_SHORT).show()
        }
    }

    // 开发者选项彩蛋：三连击版本号开启（防止误触），500ms 内连续 3 次点击
    var versionTapCount by remember { mutableStateOf(0) }
    var lastVersionTapTime by remember { mutableLongStateOf(0L) }

    // 开发者选项：天气背景调试展开状态
    var weatherDebugExpanded by remember { mutableStateOf(false) }

    val isChecking = updateState is UpdateCheckResult.Checking
    // 仅在检查更新期间驱动旋转动画；停止检查后协程自动取消，不再每帧空转耗电
    var rotation by remember { mutableFloatStateOf(0f) }
    LaunchedEffect(isChecking) {
        if (!isChecking) return@LaunchedEffect
        rotation = 0f
        var lastFrameTime = 0L
        while (true) {
            withFrameMillis { frameTime ->
                if (lastFrameTime > 0L) {
                    val delta = (frameTime - lastFrameTime) / 1000f
                    rotation = (rotation + delta * 360f) % 360f
                }
                lastFrameTime = frameTime
            }
        }
    }

    LaunchedEffect(updateState) {
        when (updateState) {
            is UpdateCheckResult.UpToDate -> {
                Toast.makeText(context, "已是最新版本", Toast.LENGTH_SHORT).show()
                onClearUpdateState()
            }
            is UpdateCheckResult.Error -> {
                Toast.makeText(context, updateState.message, Toast.LENGTH_SHORT).show()
                onClearUpdateState()
            }
            else -> {}
        }
    }
    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(page.background)
            .navigationBarsPadding()
    ) {
        Column(modifier = Modifier.fillMaxSize()) {
            TopAppBar(
                title = { Text("设置", color = page.textPrimary, fontWeight = FontWeight.SemiBold) },
                navigationIcon = {
                    IconButton(onClick = onBack) {
                        LucideIcon(
                            name = "arrow-left",
                            contentDescription = "返回",
                            tint = page.backArrow
                        )
                    }
                },
                colors = TopAppBarDefaults.topAppBarColors(
                    containerColor = page.background
                )
            )

            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .verticalScroll(rememberScrollState())
            ) {
                Spacer(modifier = Modifier.height(12.dp))

                // 彩云 Token（自编译版用）
                run {
                    val tokenPrefs = remember {
                        context.getSharedPreferences(
                            com.skypulse.weather.notification.WeatherNotificationScheduler.PREFS_NAME,
                            android.content.Context.MODE_PRIVATE
                        )
                    }
                    var showTokenDialog by remember { mutableStateOf(false) }
                    var tokenSaved by remember {
                        mutableStateOf(tokenPrefs.getString(com.skypulse.weather.data.SettingsRepository.KEY_CAIYUN_TOKEN, "").orEmpty())
                    }
                    var showQHostDialog by remember { mutableStateOf(false) }
                    var qHostSaved by remember {
                        mutableStateOf(tokenPrefs.getString(com.skypulse.weather.data.SettingsRepository.KEY_QWEATHER_API_HOST, "").orEmpty())
                    }
                    var showQKeyDialog by remember { mutableStateOf(false) }
                    var qKeySaved by remember {
                        mutableStateOf(tokenPrefs.getString(com.skypulse.weather.data.SettingsRepository.KEY_QWEATHER_API_KEY, "").orEmpty())
                    }
                    var sourceExpanded by remember { mutableStateOf(false) }
                    val sourceOptions = listOf(
                        WeatherDataSource.AUTO to "彩云天气",
                        WeatherDataSource.XIAOMI to "小米天气",
                        WeatherDataSource.NMC to "中央气象台",
                        WeatherDataSource.TENCENT to "腾讯天气",
                        WeatherDataSource.OPEN_METEO to "Open-Meteo",
                        WeatherDataSource.QWEATHER to "和风天气"
                    )
                    val currentSourceLabel = sourceOptions.firstOrNull { it.first == settings.weatherDataSource }?.second ?: "彩云天气"
                    FoldSection(title = "数据源", summary = currentSourceLabel) {
                        SimpleItem(
                            title = "天气源",
                            subtitle = buildAnnotatedString { append(currentSourceLabel) },
                            trailing = {
                                LucideIcon(
                                    name = "chevron-down",
                                    contentDescription = if (sourceExpanded) "收起" else "展开",
                                    tint = page.textSecondary,
                                    modifier = Modifier.rotate(if (sourceExpanded) 180f else 0f)
                                )
                            },
                            onClick = { sourceExpanded = !sourceExpanded }
                        )
                        if (sourceExpanded) {
                            sourceOptions.forEach { (source, label) ->
                                IosDivider()
                                RadioItem(
                                    title = label,
                                    selected = settings.weatherDataSource == source,
                                    onClick = {
                                        onWeatherDataSourceChange(source)
                                        sourceExpanded = source == WeatherDataSource.QWEATHER || source == WeatherDataSource.AUTO
                                        Toast.makeText(context, "已切换，下拉刷新生效", Toast.LENGTH_SHORT).show()
                                    }
                                )
                            }
                            if (settings.weatherDataSource == WeatherDataSource.AUTO ||
                                settings.weatherDataSource == WeatherDataSource.CAIYUN
                            ) {
                                IosDivider()
                                SimpleItem(
                                    title = "彩云 Token",
                                    subtitle = buildAnnotatedString {
                                        append(if (tokenSaved.isBlank()) "未填写（可选）" else "已填写（" + tokenSaved.take(4) + "…）")
                                    },
                                    onClick = { showTokenDialog = true }
                                )
                            }
                            if (settings.weatherDataSource == WeatherDataSource.QWEATHER) {
                                IosDivider()
                                SimpleItem(
                                    title = "和风 API Host",
                                    subtitle = buildAnnotatedString {
                                        append(if (qHostSaved.isBlank()) "未填写，点此填写" else qHostSaved)
                                    },
                                    onClick = { showQHostDialog = true }
                                )
                                IosDivider()
                                SimpleItem(
                                    title = "和风 API Key",
                                    subtitle = buildAnnotatedString {
                                        append(if (qKeySaved.isBlank()) "未填写，点此填写" else "已填写（" + qKeySaved.take(4) + "…）")
                                    },
                                    onClick = { showQKeyDialog = true }
                                )
                            }
                        }
                    }
                    if (showQHostDialog) {
                        var input by remember { mutableStateOf(qHostSaved) }
                        androidx.compose.material3.AlertDialog(
                            onDismissRequest = { showQHostDialog = false },
                            title = { Text("和风 API Host") },
                            text = {
                                androidx.compose.material3.OutlinedTextField(
                                    value = input,
                                    onValueChange = { input = it },
                                    singleLine = true,
                                    label = { Text("如 xxx.re.qweatherapi.com") }
                                )
                            },
                            confirmButton = {
                                androidx.compose.material3.TextButton(onClick = {
                                    val v = input.trim().removePrefix("https://").removePrefix("http://").trimEnd('/')
                                    tokenPrefs.edit().putString(com.skypulse.weather.data.SettingsRepository.KEY_QWEATHER_API_HOST, v).apply()
                                    qHostSaved = v
                                    showQHostDialog = false
                                    android.widget.Toast.makeText(context, "已保存，下拉刷新生效", android.widget.Toast.LENGTH_SHORT).show()
                                }) { Text("保存") }
                            },
                            dismissButton = {
                                androidx.compose.material3.TextButton(onClick = { showQHostDialog = false }) { Text("取消") }
                            }
                        )
                    }
                    if (showQKeyDialog) {
                        var input by remember { mutableStateOf(qKeySaved) }
                        androidx.compose.material3.AlertDialog(
                            onDismissRequest = { showQKeyDialog = false },
                            title = { Text("和风 API Key") },
                            text = {
                                androidx.compose.material3.OutlinedTextField(
                                    value = input,
                                    onValueChange = { input = it },
                                    singleLine = true,
                                    label = { Text("粘贴你的和风 API Key") }
                                )
                            },
                            confirmButton = {
                                androidx.compose.material3.TextButton(onClick = {
                                    val v = input.trim()
                                    tokenPrefs.edit().putString(com.skypulse.weather.data.SettingsRepository.KEY_QWEATHER_API_KEY, v).apply()
                                    qKeySaved = v
                                    showQKeyDialog = false
                                    android.widget.Toast.makeText(context, "已保存，下拉刷新生效", android.widget.Toast.LENGTH_SHORT).show()
                                }) { Text("保存") }
                            },
                            dismissButton = {
                                androidx.compose.material3.TextButton(onClick = { showQKeyDialog = false }) { Text("取消") }
                            }
                        )
                    }
                    if (showTokenDialog) {
                        var input by remember { mutableStateOf(tokenSaved) }
                        androidx.compose.material3.AlertDialog(
                            onDismissRequest = { showTokenDialog = false },
                            title = { Text("彩云天气 Token") },
                            text = {
                                androidx.compose.material3.OutlinedTextField(
                                    value = input,
                                    onValueChange = { input = it },
                                    singleLine = true,
                                    label = { Text("粘贴你的彩云 API Token") }
                                )
                            },
                            confirmButton = {
                                androidx.compose.material3.TextButton(onClick = {
                                    val v = input.trim()
                                    tokenPrefs.edit().putString(com.skypulse.weather.data.SettingsRepository.KEY_CAIYUN_TOKEN, v).apply()
                                    tokenSaved = v
                                    showTokenDialog = false
                                    android.widget.Toast.makeText(context, "已保存，下拉刷新生效", android.widget.Toast.LENGTH_SHORT).show()
                                }) { Text("保存") }
                            },
                            dismissButton = {
                                androidx.compose.material3.TextButton(onClick = { showTokenDialog = false }) { Text("取消") }
                            }
                        )
                    }
                    Spacer(modifier = Modifier.height(12.dp))
                }

                // Developer options（彩蛋开启，点击会员卡片 7 次）
                if (settings.developerModeEnabled) {
                    FoldSection(
                        title = "开发者选项",
                        summary = settings.debugWeatherPreset?.displayName ?: "自动（跟随实际天气）",
                        defaultExpanded = false
                    ) {
                        SimpleItem(
                            title = "天气背景调试",
                            subtitle = buildAnnotatedString {
                                append("当前：")
                                withStyle(SpanStyle(color = page.accentBlue, fontWeight = FontWeight.Medium)) {
                                    append(settings.debugWeatherPreset?.displayName ?: "自动（跟随实际天气）")
                                }
                            },
                            trailing = {
                                LucideIcon(
                                    name = "chevron-down",
                                    contentDescription = null,
                                    size = 18.dp,
                                    tint = page.textSecondary,
                                    modifier = Modifier.rotate(if (weatherDebugExpanded) 180f else 0f)
                                )
                            },
                            onClick = { weatherDebugExpanded = !weatherDebugExpanded }
                        )
                        if (weatherDebugExpanded) {
                            IosDivider()
                            RadioItem(
                                title = "自动（跟随实际天气）",
                                selected = settings.debugWeatherPreset == null,
                                onClick = { onDebugWeatherPresetChange(null) }
                            )
                            DebugWeatherPreset.entries.forEach { preset ->
                                IosDivider()
                                RadioItem(
                                    title = preset.displayName,
                                    selected = settings.debugWeatherPreset == preset,
                                    onClick = { onDebugWeatherPresetChange(preset) }
                                )
                            }
                        }
                        IosDivider()
                        SimpleItem(
                            title = "关闭开发者选项",
                            titleColor = page.textSecondary,
                            trailing = {
                                LucideIcon(
                                    name = "power",
                                    contentDescription = null,
                                    size = 18.dp,
                                    tint = page.textSecondary
                                )
                            },
                            onClick = { onDeveloperModeToggle(false) }
                        )
                    }
                }

                Spacer(modifier = Modifier.height(12.dp))

                // 精确定位：GPS 精确坐标取天气（默认开）
                FoldSection(
                    title = "定位",
                    summary = when {
                        !settings.preciseLocationEnabled -> "精确定位已关"
                        hasFineLocation -> "精确定位已开"
                        else -> "精确定位已开 · 未授予精确权限"
                    }
                ) {
                    ToggleItem(
                        title = "精确定位",
                        subtitle = if (hasFineLocation) "GPS 精确坐标取天气" else "未授予精确位置权限",
                        checked = settings.preciseLocationEnabled,
                        onCheckedChange = { want ->
                            when {
                                !want -> onPreciseLocationEnabledChange(false)
                                hasFineLocation -> {
                                    onPreciseLocationEnabledChange(true)
                                    Toast.makeText(context, "精确定位已开启，下拉刷新生效", Toast.LENGTH_SHORT).show()
                                }
                                else -> preciseLocationLauncher.launch(
                                    arrayOf(
                                        Manifest.permission.ACCESS_FINE_LOCATION,
                                        Manifest.permission.ACCESS_COARSE_LOCATION
                                    )
                                )
                            }
                        }
                    )
                    if (settings.preciseLocationEnabled && !hasFineLocation) {
                        IosDivider()
                        SimpleItem(
                            title = "授予精确位置权限",
                            subtitle = buildAnnotatedString { append("当前只有粗略定位，天气按大概位置取") },
                            onClick = {
                                preciseLocationLauncher.launch(
                                    arrayOf(
                                        Manifest.permission.ACCESS_FINE_LOCATION,
                                        Manifest.permission.ACCESS_COARSE_LOCATION
                                    )
                                )
                            }
                        )
                    }
                }

                Spacer(modifier = Modifier.height(12.dp))

                // Appearance settings（仅城市管理/预警详情/设置三页生效，主页与小组件不变）
                FoldSection(
                    title = "外观",
                    summary = when (settings.themeMode) {
                        ThemeMode.LIGHT -> "浅色"
                        ThemeMode.DARK -> "深色"
                        ThemeMode.SYSTEM -> "跟随系统"
                    }
                ) {
                    RadioItem(
                        title = "浅色",
                        selected = settings.themeMode == ThemeMode.LIGHT,
                        onClick = { onThemeModeChange(ThemeMode.LIGHT) }
                    )
                    IosDivider()
                    RadioItem(
                        title = "深色",
                        selected = settings.themeMode == ThemeMode.DARK,
                        onClick = { onThemeModeChange(ThemeMode.DARK) }
                    )
                    IosDivider()
                    RadioItem(
                        title = "跟随系统",
                        selected = settings.themeMode == ThemeMode.SYSTEM,
                        onClick = { onThemeModeChange(ThemeMode.SYSTEM) }
                    )
                }

                Spacer(modifier = Modifier.height(12.dp))

                // Notification settings
                FoldSection(
                    title = "通知设置",
                    summary = "${listOf(settings.rainAlert, settings.warningAlert, settings.tempChangeAlert, settings.windAlert, settings.typhoonAlert).count { it }} / 5 已开启"
                ) {
                    ToggleItem(
                        title = "短临降水提醒",
                        checked = settings.rainAlert,
                        onCheckedChange = onRainAlertChange
                    )
                    IosDivider()
                    ToggleItem(
                        title = "气象预警",
                        checked = settings.warningAlert,
                        onCheckedChange = onWarningAlertChange
                    )
                    IosDivider()
                    ToggleItem("变温提醒", settings.tempChangeAlert, onTempChangeAlertChange)
                    IosDivider()
                    ToggleItem("大风提醒", settings.windAlert, onWindAlertChange)
                    IosDivider()
                    ToggleItem(
                        title = "极端天气",
                        checked = settings.typhoonAlert,
                        onCheckedChange = onTyphoonAlertChange
                    )
                }

                Spacer(modifier = Modifier.height(12.dp))

                // 状态胶囊：总开关控制整体显隐，风力为分开关（参与轮换）
                FoldSection(
                    title = "胶囊",
                    summary = when {
                        !settings.capsuleEnabled -> "已关闭"
                        settings.windCapsuleEnabled -> "已开 · 明天${settings.windCapsuleMinLevel}级及以上提醒"
                        else -> "已开 · 风力关"
                    }
                ) {
                    ToggleItem("胶囊", settings.capsuleEnabled, onCapsuleEnabledChange)
                    if (settings.capsuleEnabled) {
                        IosDivider()
                        ToggleItem("风力", settings.windCapsuleEnabled, onWindCapsuleEnabledChange)
                    }
                    if (settings.capsuleEnabled && settings.windCapsuleEnabled) {
                        listOf(5, 6, 7).forEach { lv ->
                            IosDivider()
                            RadioItem(
                                title = "明天${lv}级及以上提醒",
                                selected = settings.windCapsuleMinLevel == lv,
                                onClick = { onWindCapsuleMinLevelChange(lv) }
                            )
                        }
                    }
                }

                Spacer(modifier = Modifier.height(12.dp))

                // Home display settings（逐小时 + 卡片，合并为一张卡）
                FoldSection(
                    title = "首页显示",
                    summary = "${listOf(settings.showHourlyAqi, settings.showHourlyUv, settings.showCardMinutely, settings.showCardDetail, settings.showClothingIndex, settings.showCardPressure, settings.showCardVisibility, settings.showCardSunriseSunset, settings.showCardTyphoon).count { it }} / 9 已开启",
                    defaultExpanded = false
                ) {
                    ToggleItem(
                        title = "逐小时空气质量",
                        checked = settings.showHourlyAqi,
                        onCheckedChange = onShowHourlyAqiChange
                    )
                    IosDivider()
                    ToggleItem(
                        title = "逐小时紫外线",
                        checked = settings.showHourlyUv,
                        onCheckedChange = onShowHourlyUvChange
                    )
                    IosDivider()
                    ToggleItem(
                        title = "分钟级降水",
                        checked = settings.showCardMinutely,
                        onCheckedChange = onShowCardMinutelyChange
                    )
                    IosDivider()
                    ToggleItem(
                        title = "气象详情",
                        checked = settings.showCardDetail,
                        onCheckedChange = onShowCardDetailChange
                    )
                    IosDivider()
                    ToggleItem(
                        title = "穿衣指数",
                        checked = settings.showClothingIndex,
                        onCheckedChange = onShowClothingIndexChange
                    )
                    IosDivider()
                    ToggleItem(
                        title = "气压",
                        checked = settings.showCardPressure,
                        onCheckedChange = onShowCardPressureChange
                    )
                    IosDivider()
                    ToggleItem(
                        title = "能见度",
                        checked = settings.showCardVisibility,
                        onCheckedChange = onShowCardVisibilityChange
                    )
                    IosDivider()
                    ToggleItem(
                        title = "日出日落",
                        checked = settings.showCardSunriseSunset,
                        onCheckedChange = onShowCardSunriseSunsetChange
                    )
                    IosDivider()
                    ToggleItem(
                        title = "台风雷达图",
                        checked = settings.showCardTyphoon,
                        onCheckedChange = onShowCardTyphoonChange
                        // 免费用户和会员均解锁
                    )
                }

                Spacer(modifier = Modifier.height(12.dp))

                // About section
                FoldSection(
                    title = "关于",
                    summary = "检查更新 · v${BuildConfig.VERSION_NAME}"
                ) {
                    SimpleItem(
                        title = "检查更新",
                        trailing = {
                            if (isChecking) {
                                // 检查更新期间：版本号位置换成旋转图标
                                LucideIcon(
                                    name = "refresh-cw",
                                    contentDescription = "正在检查更新",
                                    size = 20.dp,
                                    tint = page.textSecondary,
                                    modifier = Modifier.rotate(rotation)
                                )
                            } else {
                                Text(
                                    text = "v${BuildConfig.VERSION_NAME}",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = page.textSecondary,
                                    modifier = Modifier.pointerInput(Unit) {
                                        // 开发者选项彩蛋：三连击版本号开启（防止误触）
                                        detectTapGestures(
                                            onTap = {
                                                val now = System.currentTimeMillis()
                                                if (now - lastVersionTapTime > 500L) {
                                                    versionTapCount = 1
                                                } else {
                                                    versionTapCount++
                                                }
                                                lastVersionTapTime = now
                                                if (versionTapCount >= 3) {
                                                    versionTapCount = 0
                                                    lastVersionTapTime = 0L
                                                    if (onVersionDoubleTap()) {
                                                        Toast.makeText(context, "已开启开发者选项", Toast.LENGTH_SHORT).show()
                                                    } else {
                                                        Toast.makeText(context, "开发者选项已开启", Toast.LENGTH_SHORT).show()
                                                    }
                                                }
                                            }
                                        )
                                    }
                                )
                            }
                        },
                        onClick = { if (!isChecking) onCheckUpdate() }
                    )
                }

                // Update result
                if (updateState is UpdateCheckResult.UpdateAvailable) {
                    Spacer(modifier = Modifier.height(12.dp))
                    IosCard {
                        Box(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clickable {
                                    val intent = Intent(Intent.ACTION_VIEW, updateState.url.toUri())
                                    context.startActivity(intent)
                                }
                                .padding(horizontal = 20.dp, vertical = 14.dp)
                        ) {
                            Text(
                                text = "前往下载 v${updateState.version}",
                                style = MaterialTheme.typography.bodyLarge,
                                color = page.accentBlue
                            )
                        }
                    }
                }

                // 底部留出 32dp：与预警详情/台风路径页底部间距保持一致（navigationBarsPadding 之上再抬 32dp）
                Spacer(modifier = Modifier.height(32.dp))
            }
        }
    }
}

@Composable
private fun IosCard(
    modifier: Modifier = Modifier,
    content: @Composable ColumnScope.() -> Unit
) {
    val page = LocalSecondaryPageTheme.current
    Column(
        modifier = modifier
            .fillMaxWidth()
            .padding(horizontal = SkyPulseDesignSystem.Spacing.screenHorizontal)
            .clip(RoundedCornerShape(SkyPulseDesignSystem.Radius.settingsCard))
            .background(page.cardBackground),
        content = content
    )
}


@Composable
private fun IosDivider() {
    HorizontalDivider(
        modifier = Modifier.padding(horizontal = 16.dp),
        thickness = SkyPulseDesignSystem.Border.hairline,
        color = LocalSecondaryPageTheme.current.divider
    )
}
/**
 * 折叠分组：分组标题（含摘要、箭头）在卡片外，卡片内只放行。
 * 点标题行展开/收起；收起时只剩卡外标题行，不留空卡，摘要保留。
 * 展开状态按标题 rememberSaveable，旋转/重组不丢。
 */
@Composable
private fun FoldSection(
    title: String,
    summary: String,
    defaultExpanded: Boolean = true,
    content: @Composable ColumnScope.() -> Unit
) {
    val page = LocalSecondaryPageTheme.current
    var expanded by rememberSaveable(title) { mutableStateOf(defaultExpanded) }
    val chevronRotation by animateFloatAsState(
        targetValue = if (expanded) 180f else 0f,
        animationSpec = tween(durationMillis = 220),
        label = "foldChevron"
    )
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .padding(horizontal = SkyPulseDesignSystem.Spacing.screenHorizontal)
    ) {
        // 分组标题行在卡片外：标题 + 摘要 + 折叠箭头
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(12.dp))
                .clickable { expanded = !expanded }
                .padding(horizontal = 4.dp, vertical = 6.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = title,
                    style = MaterialTheme.typography.titleMedium,
                    fontSize = 17.sp,
                    fontWeight = FontWeight.SemiBold,
                    color = page.textPrimary,
                    maxLines = 1
                )
                Spacer(modifier = Modifier.height(2.dp))
                Text(
                    text = summary,
                    style = MaterialTheme.typography.bodySmall,
                    fontSize = 12.sp,
                    color = page.textSecondary,
                    maxLines = 1
                )
            }
            Spacer(modifier = Modifier.width(8.dp))
            Box(
                modifier = Modifier
                    .size(28.dp)
                    .clip(CircleShape)
                    .background(page.cardBackground),
                contentAlignment = Alignment.Center
            ) {
                LucideIcon(
                    name = "chevron-down",
                    contentDescription = if (expanded) "收起$title" else "展开$title",
                    size = 16.dp,
                    tint = page.textSecondary,
                    modifier = Modifier.rotate(chevronRotation)
                )
            }
        }
        AnimatedVisibility(
            visible = expanded,
            enter = expandVertically(animationSpec = tween(durationMillis = 220)) +
                fadeIn(animationSpec = tween(durationMillis = 180)),
            exit = shrinkVertically(animationSpec = tween(durationMillis = 220)) +
                fadeOut(animationSpec = tween(durationMillis = 150))
        ) {
            // 卡片内只放行：无标题、无首条分割线
            Column(
                modifier = Modifier
                    .padding(top = 6.dp)
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(20.dp))
                    .background(page.cardBackground),
                content = content
            )
        }
    }
}

@Composable
private fun ToggleItem(
    title: String,
    checked: Boolean,
    onCheckedChange: (Boolean) -> Unit,
    subtitle: String? = null
) {
    val page = LocalSecondaryPageTheme.current
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .height(SkyPulseDesignSystem.TouchTarget.listRow)
            .clickable { onCheckedChange(!checked) }
            .padding(horizontal = 16.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Column(modifier = Modifier.weight(1f)) {
            Text(
                text = title,
                style = MaterialTheme.typography.bodyLarge,
                color = page.textPrimary
            )
            if (subtitle != null) {
                Text(
                    text = subtitle,
                    style = MaterialTheme.typography.bodySmall,
                    color = page.textSecondary
                )
            }
        }
        Switch(
            checked = checked,
            onCheckedChange = onCheckedChange,
            modifier = Modifier.scale(0.8f),
            colors = SwitchDefaults.colors(
                checkedThumbColor = Color.White,
                checkedTrackColor = page.accentBlue,
                uncheckedThumbColor = Color.White,
                uncheckedTrackColor = page.switchOffTrack,
                uncheckedBorderColor = Color.Transparent,
                disabledCheckedThumbColor = Color.White,
                disabledCheckedTrackColor = page.switchOffTrack,
                disabledUncheckedThumbColor = Color.White,
                disabledUncheckedTrackColor = page.switchOffTrack
            )
        )
    }
}


@Composable
private fun RadioItem(
    title: String,
    selected: Boolean,
    onClick: () -> Unit
) {
    val page = LocalSecondaryPageTheme.current
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .height(SkyPulseDesignSystem.TouchTarget.listRow)
            .clickable(onClick = onClick)
            .padding(horizontal = 16.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Text(
            text = title,
            style = MaterialTheme.typography.bodyLarge,
            color = page.textPrimary,
            modifier = Modifier.weight(1f)
        )
        // 圆形单选勾选框
        Box(
            modifier = Modifier
                .size(22.dp)
                .clip(CircleShape)
                .background(
                    if (selected) page.accentBlue else Color.Transparent,
                    shape = CircleShape
                ),
            contentAlignment = Alignment.Center
        ) {
            // 外圈描边
            Canvas(modifier = Modifier.fillMaxSize()) {
                val strokeWidth = 2.dp.toPx()
                val radius = (size.minDimension - strokeWidth) / 2f
                drawCircle(
                    color = if (selected) page.accentBlue else page.textSecondary.copy(alpha = 0.6f),
                    radius = radius,
                    center = this.center,
                    style = Stroke(width = strokeWidth)
                )
            }
            // 选中时内部填充圆点
            if (selected) {
                Box(
                    modifier = Modifier
                        .size(12.dp)
                        .clip(CircleShape)
                        .background(Color.White)
                )
            }
        }
    }
}


@Composable
private fun SimpleItem(
    title: String,
    subtitle: AnnotatedString? = null,
    titleColor: Color = Color.Unspecified,
    trailing: (@Composable () -> Unit)? = null,
    onClick: () -> Unit
) {
    val page = LocalSecondaryPageTheme.current
    val resolvedTitleColor = if (titleColor == Color.Unspecified) page.textPrimary else titleColor
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .defaultMinSize(minHeight = SkyPulseDesignSystem.TouchTarget.listRow)
            .clickable(onClick = onClick)
            .padding(horizontal = 16.dp, vertical = if (subtitle != null) 12.dp else 0.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Column(modifier = Modifier.weight(1f)) {
            Text(
                text = title,
                style = MaterialTheme.typography.bodyLarge,
                color = resolvedTitleColor
            )
            if (subtitle != null) {
                Spacer(modifier = Modifier.height(2.dp))
                Text(
                    text = subtitle,
                    style = MaterialTheme.typography.bodySmall,
                    color = page.textSecondary,
                    fontSize = 12.sp,
                    lineHeight = 16.sp
                )
            }
        }
        if (trailing != null) {
            Spacer(modifier = Modifier.width(8.dp))
            trailing()
        }
    }
}
