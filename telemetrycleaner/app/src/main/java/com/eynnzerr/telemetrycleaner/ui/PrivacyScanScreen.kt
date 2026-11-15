package com.eynnzerr.telemetrycleaner.ui

import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.eynnzerr.telemetrycleaner.R
import com.eynnzerr.telemetrycleaner.data.PrivacyScanItem
import com.eynnzerr.telemetrycleaner.data.PrivacyScanner
import kotlinx.coroutines.launch
import rikka.shizuku.Shizuku

private enum class PrivacyFilter(val label: String) { ALL("全部"), HIGH("高风险"), MID("中风险"), SYSTEM("仅系统应用") }

private data class PendingAction(val item: PrivacyScanItem, val kind: String)

/** Scans installed apps and lets the AI relay rank which ones may upload private data. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun PrivacyScanScreen(onBack: () -> Unit) {
    val context = LocalContext.current
    val scanner = remember { PrivacyScanner(context.applicationContext) }
    val scope = rememberCoroutineScope()
    val snackbar = remember { SnackbarHostState() }
    val items = remember { mutableStateListOf<PrivacyScanItem>() }
    val removed = remember { mutableStateListOf<String>() }
    var scanning by remember { mutableStateOf(false) }
    var progress by remember { mutableStateOf("") }
    var summary by remember { mutableStateOf<String?>(null) }
    var filter by remember { mutableStateOf(PrivacyFilter.ALL) }
    var pending by remember { mutableStateOf<PendingAction?>(null) }
    val shizukuOn = remember { runCatching { Shizuku.pingBinder() }.getOrDefault(false) }
    var usageAccess by remember { mutableStateOf(scanner.hasUsageAccess()) }
    val isVivo = remember {
        val brand = (android.os.Build.MANUFACTURER + " " + android.os.Build.BRAND).lowercase()
        "vivo" in brand || "iqoo" in brand
    }
    androidx.compose.runtime.LaunchedEffect(Unit) { usageAccess = scanner.hasUsageAccess() }

    fun startScan() {
        if (scanning) return
        scanning = true
        summary = null
        items.clear()
        scope.launch {
            try {
                usageAccess = scanner.hasUsageAccess()
                val apps = scanner.collect { progress = it }
                val verdicts = scanner.judge(apps) { progress = it }
                val merged = scanner.mergeAndSort(apps, verdicts)
                items.addAll(merged)
                val high = merged.count { it.verdict?.risk == "高" }
                val mid = merged.count { it.verdict?.risk == "中" }
                val notes = buildList {
                    if (!scanner.trafficAvailable) add("未拿到流量统计")
                    if (scanner.aiFailures > 0) add("部分批次 AI 未返回，按本地评分显示")
                }
                summary = "高风险 $high · 中风险 $mid · 共分析 ${merged.size} 个" +
                    if (notes.isEmpty()) "" else "\n" + notes.joinToString("；")
            } catch (t: Throwable) {
                summary = "扫描失败：${t.message ?: t}"
            } finally {
                scanning = false
                progress = ""
            }
        }
    }

    fun runAction(action: PendingAction) {
        scope.launch {
            val pkg = action.item.info.pkg
            val result = when (action.kind) {
                "卸载" -> scanner.uninstall(pkg)
                "停用" -> scanner.disable(pkg)
                else -> scanner.restore(pkg)
            }
            if (result.isSuccess) {
                when (action.kind) {
                    "卸载", "停用" -> if (pkg !in removed) removed.add(pkg)
                    else -> removed.remove(pkg)
                }
                snackbar.showSnackbar("${action.kind}成功：${action.item.info.label}")
            } else {
                snackbar.showSnackbar("${action.kind}失败：${result.exceptionOrNull()?.message ?: "未知错误"}")
            }
        }
    }

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text("AI 隐私扫描") },
                navigationIcon = {
                    IconButton(onClick = onBack) {
                        Icon(painterResource(R.drawable.ic_arrow_back), contentDescription = "返回")
                    }
                },
            )
        },
        snackbarHost = { SnackbarHost(snackbar) },
    ) { padding ->
        val shown = items.filter {
            when (filter) {
                PrivacyFilter.ALL -> true
                PrivacyFilter.HIGH -> it.verdict?.risk == "高"
                PrivacyFilter.MID -> it.verdict?.risk == "中"
                PrivacyFilter.SYSTEM -> it.info.system
            }
        }
        LazyColumn(
            modifier = Modifier.fillMaxSize().padding(padding),
            contentPadding = androidx.compose.foundation.layout.PaddingValues(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            if (!shizukuOn) {
                item {
                    Surface(
                        shape = RoundedCornerShape(16.dp),
                        color = MaterialTheme.colorScheme.errorContainer,
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Text(
                            "需要先连接 Shizuku（流量统计和卸载要用），未连接也能扫描权限。",
                            modifier = Modifier.padding(16.dp),
                            color = MaterialTheme.colorScheme.onErrorContainer,
                        )
                    }
                }
            }
            if (isVivo) {
                item {
                    Surface(
                        shape = RoundedCornerShape(16.dp),
                        color = MaterialTheme.colorScheme.secondaryContainer,
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Text(
                            "vivo/iQOO 提示：系统的「权限监控」会杀掉 Shizuku（显示未运行）。请到 设置 → 系统管理 → 开发者选项，" +
                                "打开「禁止权限监控」；没有这个开关的，在开发者选项 → 正在运行的服务 里找到「权限监控」点停止，然后重新启动 Shizuku。",
                            modifier = Modifier.padding(16.dp),
                            color = MaterialTheme.colorScheme.onSecondaryContainer,
                            style = MaterialTheme.typography.bodySmall,
                        )
                    }
                }
            }
            if (!usageAccess) {
                item {
                    Surface(
                        shape = RoundedCornerShape(16.dp),
                        color = MaterialTheme.colorScheme.surfaceContainerHigh,
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            Text("要看各应用上传流量，需要给本应用开「使用情况访问权限」（可选）。", style = MaterialTheme.typography.bodySmall)
                            TextButton(onClick = {
                                runCatching {
                                    context.startActivity(
                                        android.content.Intent(android.provider.Settings.ACTION_USAGE_ACCESS_SETTINGS)
                                            .addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK),
                                    )
                                }
                            }) { Text("去开启") }
                        }
                    }
                }
            }
            item {
                Text(
                    "读取每个应用已授予的敏感权限、开机自启和近 7 天上传流量，交给 AI 判断谁可能在后台上传隐私。" +
                        "只上传包名、权限名和流量数字，不含个人内容。结果是推断，卸载系统组件前请确认。",
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
            item {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Button(onClick = { startScan() }, enabled = !scanning, modifier = Modifier.fillMaxWidth()) {
                        Text(if (scanning) "扫描中…" else if (items.isEmpty()) "开始扫描" else "重新扫描")
                    }
                    if (scanning) {
                        LinearProgressIndicator(modifier = Modifier.fillMaxWidth())
                        Text(progress, style = MaterialTheme.typography.bodySmall)
                    }
                    summary?.let { Text(it, style = MaterialTheme.typography.titleSmall) }
                }
            }
            if (items.isNotEmpty()) {
                item {
                    Row(
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                        modifier = Modifier.horizontalScroll(rememberScrollState()),
                    ) {
                        PrivacyFilter.entries.forEach { f ->
                            FilterChip(selected = filter == f, onClick = { filter = f }, label = { Text(f.label) })
                        }
                    }
                }
            }
            items(shown, key = { it.info.pkg }) { item ->
                PrivacyCard(
                    item = item,
                    removed = item.info.pkg in removed,
                    onAction = { kind -> pending = PendingAction(item, kind) },
                )
            }
        }
    }

    pending?.let { action ->
        val label = action.item.info.label
        val text = when (action.kind) {
            "卸载" -> "确定卸载 $label？系统应用卸载后可在这里点“恢复”找回。"
            "停用" -> "确定停用 $label？可点“恢复”重新启用。"
            else -> "恢复 $label？"
        }
        AlertDialog(
            onDismissRequest = { pending = null },
            title = { Text(action.kind) },
            text = { Text(text) },
            confirmButton = {
                TextButton(onClick = {
                    pending = null
                    runAction(action)
                }) { Text("确定") }
            },
            dismissButton = { TextButton(onClick = { pending = null }) { Text("取消") } },
        )
    }
}


@Composable
private fun PrivacyCard(item: PrivacyScanItem, removed: Boolean, onAction: (String) -> Unit) {
    val info = item.info
    val risk = item.verdict?.risk
    val badgeColor: Color = when (risk) {
        "高" -> MaterialTheme.colorScheme.error
        "中" -> MaterialTheme.colorScheme.tertiary
        "低" -> MaterialTheme.colorScheme.secondary
        else -> MaterialTheme.colorScheme.outline
    }
    Surface(
        shape = RoundedCornerShape(20.dp),
        color = MaterialTheme.colorScheme.surfaceContainerLow,
        modifier = Modifier.fillMaxWidth(),
    ) {
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(
                    info.label,
                    fontWeight = FontWeight.Bold,
                    style = MaterialTheme.typography.titleMedium,
                    modifier = Modifier.weight(1f),
                )
                Spacer(Modifier.width(8.dp))
                Surface(shape = RoundedCornerShape(8.dp), color = badgeColor) {
                    Text(
                        if (risk != null) "${risk}风险" else "未判断",
                        color = MaterialTheme.colorScheme.surface,
                        style = MaterialTheme.typography.labelMedium,
                        modifier = Modifier.padding(horizontal = 8.dp, vertical = 2.dp),
                    )
                }
            }
            Text(info.pkg, fontFamily = FontFamily.Monospace, style = MaterialTheme.typography.bodySmall)
            val facts = buildList {
                add("上传 ${"%.1f".format(info.upMB7d)} MB/7天")
                if (info.boot) add("开机自启")
                if (info.system) add("系统应用")
                add("本地评分 ${info.localScore}")
            }
            Text(facts.joinToString(" · "), style = MaterialTheme.typography.bodySmall)
            if (info.perms.isNotEmpty()) {
                val perms = if (info.perms.size > 6) {
                    info.perms.take(6).joinToString("、") + " 等${info.perms.size}项"
                } else {
                    info.perms.joinToString("、")
                }
                Text("权限：$perms", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            item.verdict?.let { v ->
                if (v.reason.isNotBlank()) Text("AI：${v.reason}", style = MaterialTheme.typography.bodyMedium)
                Text("建议：${v.advice}", style = MaterialTheme.typography.bodySmall, color = badgeColor)
            }
            Row(horizontalArrangement = Arrangement.End, modifier = Modifier.fillMaxWidth()) {
                if (removed) {
                    TextButton(onClick = { onAction("恢复") }) { Text("恢复") }
                } else {
                    TextButton(onClick = { onAction("停用") }) { Text("停用") }
                    TextButton(onClick = { onAction("卸载") }) { Text("卸载", color = MaterialTheme.colorScheme.error) }
                }
            }
        }
    }
}
