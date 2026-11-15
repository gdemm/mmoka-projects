package com.eynnzerr.telemetrycleaner.data

import android.app.usage.NetworkStatsManager
import android.content.Context
import android.content.Intent
import android.content.pm.ApplicationInfo
import android.content.pm.PackageInfo
import android.content.pm.PackageManager
import android.net.ConnectivityManager
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import rikka.shizuku.Shizuku
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.TimeUnit

/** Per-app privacy signals gathered on the device. */
data class AppPrivacyInfo(
    val pkg: String,
    val label: String,
    val system: Boolean,
    val perms: List<String>,
    val upMB7d: Double,
    val boot: Boolean,
    val localScore: Int,
)

/** The AI's judgement for one app. */
data class PrivacyVerdict(val pkg: String, val risk: String, val reason: String, val advice: String)

/** One row on the scan screen; [verdict] is null when the AI did not judge the app. */
data class PrivacyScanItem(val info: AppPrivacyInfo, val verdict: PrivacyVerdict?)

/** Collects permission, autostart and upload signals and asks the relay's AI to rank them. */
class PrivacyScanner(private val context: Context) {
    /** False when per-app traffic statistics could not be read. */
    @Volatile var trafficAvailable: Boolean = true
        private set

    /** Number of AI batches that failed in the last [judge] call. */
    @Volatile var aiFailures: Int = 0
        private set

    suspend fun collect(onProgress: (String) -> Unit): List<AppPrivacyInfo> = withContext(Dispatchers.IO) {
        val pm = context.packageManager
        onProgress("读取已安装应用…")
        @Suppress("DEPRECATION")
        val packages: List<PackageInfo> = try {
            pm.getInstalledPackages(PackageManager.GET_PERMISSIONS)
        } catch (_: Throwable) {
            emptyList()
        }
        onProgress("读取开机自启…")
        val bootPackages: Set<String> = try {
            @Suppress("DEPRECATION")
            pm.queryBroadcastReceivers(
                Intent(Intent.ACTION_BOOT_COMPLETED),
                PackageManager.MATCH_DISABLED_COMPONENTS or PackageManager.MATCH_DIRECT_BOOT_AWARE or
                    PackageManager.MATCH_DIRECT_BOOT_UNAWARE,
            ).mapNotNull { it.activityInfo?.packageName }.toSet()
        } catch (_: Throwable) {
            emptySet()
        }
        onProgress("读取近 7 天上传流量…")
        val txByUid = readUploadBytes()
        onProgress("计算本地评分…")
        packages.asSequence()
            .filter { it.packageName != context.packageName }
            .mapNotNull { info ->
                val app = info.applicationInfo ?: return@mapNotNull null
                val perms = grantedSensitive(info)
                val system = app.flags and ApplicationInfo.FLAG_SYSTEM != 0
                val boot = info.packageName in bootPackages
                val up = (txByUid[app.uid] ?: 0L) / 1_048_576.0
                val label = try { app.loadLabel(pm).toString() } catch (_: Throwable) { info.packageName }
                val noLauncher = try { pm.getLaunchIntentForPackage(info.packageName) == null } catch (_: Throwable) { false }
                AppPrivacyInfo(
                    pkg = info.packageName,
                    label = label,
                    system = system,
                    perms = perms,
                    upMB7d = up,
                    boot = boot,
                    localScore = score(info.packageName, perms, boot, system && noLauncher, up),
                )
            }
            .toList()
    }

    suspend fun judge(apps: List<AppPrivacyInfo>, onProgress: (String) -> Unit): Map<String, PrivacyVerdict> =
        withContext(Dispatchers.IO) {
            aiFailures = 0
            val candidates = apps.filter { it.localScore > 0 }.sortedByDescending { it.localScore }.take(MAX_AI_APPS)
            val batches = candidates.chunked(BATCH_SIZE)
            val out = mutableMapOf<String, PrivacyVerdict>()
            batches.forEachIndexed { index, batch ->
                onProgress("AI 分析中 ${index + 1}/${batches.size}…")
                try {
                    out.putAll(requestBatch(batch))
                } catch (_: Throwable) {
                    aiFailures++
                }
            }
            out
        }

    fun mergeAndSort(apps: List<AppPrivacyInfo>, verdicts: Map<String, PrivacyVerdict>): List<PrivacyScanItem> {
        fun rank(v: PrivacyVerdict?) = when (v?.risk) { "高" -> 0; "中" -> 1; "低" -> 2; else -> 3 }
        return apps.filter { it.localScore > 0 || verdicts.containsKey(it.pkg) }
            .map { PrivacyScanItem(it, verdicts[it.pkg]) }
            .sortedWith(compareBy<PrivacyScanItem> { rank(it.verdict) }.thenByDescending { it.info.localScore })
    }

    suspend fun uninstall(pkg: String): Result<String> = shell(pkg, "pm uninstall --user 0 $pkg")
    suspend fun disable(pkg: String): Result<String> = shell(pkg, "pm disable-user --user 0 $pkg")
    suspend fun restore(pkg: String): Result<String> = shell(pkg, "cmd package install-existing $pkg; pm enable --user 0 $pkg")

    private suspend fun shell(pkg: String, command: String): Result<String> = withContext(Dispatchers.IO) {
        if (!PACKAGE_NAME.matches(pkg)) return@withContext Result.failure(IllegalArgumentException("包名无效"))
        if (!shizukuReady()) return@withContext Result.failure(IllegalStateException("请先连接并授权 Shizuku"))
        try {
            val process = startShizukuProcess(arrayOf("/system/bin/sh", "-c", "$command 2>&1"))
            try {
                if (!process.waitForTimeout(30, TimeUnit.SECONDS)) {
                    return@withContext Result.failure(IllegalStateException("命令超时"))
                }
                val output = process.inputStream.bufferedReader().use { it.readText() }.trim()
                val ok = listOf("Success", "disabled", "installed", "enabled").any { output.contains(it, ignoreCase = true) }
                if (ok) Result.success(output.ifBlank { "完成" }) else Result.failure(IllegalStateException(output.ifBlank { "失败" }))
            } finally {
                runCatching { process.destroy() }
            }
        } catch (t: Throwable) {
            Result.failure(t)
        }
    }

    private fun shizukuReady(): Boolean = try {
        Shizuku.pingBinder() && Shizuku.checkSelfPermission() == PackageManager.PERMISSION_GRANTED
    } catch (_: Throwable) {
        false
    }

    private fun grantedSensitive(info: PackageInfo): List<String> {
        val names = info.requestedPermissions ?: return emptyList()
        val flags = info.requestedPermissionsFlags
        val out = LinkedHashSet<String>()
        names.forEachIndexed { i, full ->
            val short = full.removePrefix("android.permission.")
            if (short !in SENSITIVE) return@forEachIndexed
            val granted = flags != null && i < flags.size && flags[i] and PackageInfo.REQUESTED_PERMISSION_GRANTED != 0
            if (granted || short in REQUEST_COUNTS) out += short
        }
        return out.toList()
    }

    private fun score(pkg: String, perms: List<String>, boot: Boolean, hiddenSystem: Boolean, upMB: Double): Int {
        var s = 0
        if (perms.any { it.contains("LOCATION") }) s += 3
        if (perms.any { it == "READ_PHONE_STATE" || it == "READ_PRIVILEGED_PHONE_STATE" || it == "READ_PHONE_NUMBERS" }) s += 3
        if ("READ_CONTACTS" in perms) s += 3
        if ("READ_SMS" in perms || "RECEIVE_SMS" in perms) s += 3
        if ("READ_CALL_LOG" in perms) s += 3
        if ("QUERY_ALL_PACKAGES" in perms || "PACKAGE_USAGE_STATS" in perms) s += 2
        if (boot) s += 2
        if (hiddenSystem) s += 2
        s += (upMB / 10.0).toInt().coerceAtMost(5)
        if (pkg in PackageDirectory.variants || pkg in PackageDirectory.autoCleanupNames) s += 5
        return s
    }

    /** True when the user has granted usage access, which per-app traffic statistics need. */
    fun hasUsageAccess(): Boolean = try {
        val ops = context.getSystemService(android.app.AppOpsManager::class.java)
        @Suppress("DEPRECATION")
        ops.checkOpNoThrow(
            android.app.AppOpsManager.OPSTR_GET_USAGE_STATS,
            android.os.Process.myUid(),
            context.packageName,
        ) == android.app.AppOpsManager.MODE_ALLOWED
    } catch (_: Throwable) {
        false
    }

    // Usage access is granted by the user in system settings, never via a shell appops command:
    // vivo/OriginOS "permission monitoring" kills Shizuku when it sees shell permission changes.
    private fun readUploadBytes(): Map<Int, Long> {
        if (!hasUsageAccess()) {
            trafficAvailable = false
            return emptyMap()
        }
        return try {
            val nsm = context.getSystemService(NetworkStatsManager::class.java)
            val end = System.currentTimeMillis()
            val start = end - 7L * 24 * 60 * 60 * 1000
            val totals = mutableMapOf<Int, Long>()
            var anyRead = false
            for (type in intArrayOf(ConnectivityManager.TYPE_WIFI, ConnectivityManager.TYPE_MOBILE)) {
                try {
                    @Suppress("DEPRECATION")
                    val stats = nsm.querySummary(type, null, start, end)
                    anyRead = true
                    val bucket = android.app.usage.NetworkStats.Bucket()
                    while (stats.hasNextBucket()) {
                        stats.getNextBucket(bucket)
                        totals[bucket.uid] = (totals[bucket.uid] ?: 0L) + bucket.txBytes
                    }
                    stats.close()
                } catch (_: Throwable) {
                }
            }
            trafficAvailable = anyRead
            totals
        } catch (_: Throwable) {
            trafficAvailable = false
            emptyMap()
        }
    }

    private fun requestBatch(batch: List<AppPrivacyInfo>): Map<String, PrivacyVerdict> {
        val apps = JSONArray()
        batch.forEach { a ->
            apps.put(
                JSONObject()
                    .put("pkg", a.pkg)
                    .put("label", a.label)
                    .put("system", a.system)
                    .put("perms", JSONArray(a.perms))
                    .put("upMB7d", Math.round(a.upMB7d * 100) / 100.0)
                    .put("boot", a.boot),
            )
        }
        val body = JSONObject().put("apps", apps).toString().toByteArray(Charsets.UTF_8)
        val conn = URL(ENDPOINT).openConnection() as HttpURLConnection
        try {
            conn.requestMethod = "POST"
            conn.connectTimeout = 20_000
            conn.readTimeout = 60_000
            conn.doOutput = true
            conn.setRequestProperty("content-type", "application/json")
            conn.setRequestProperty("x-app-token", APP_TOKEN)
            conn.outputStream.use { it.write(body) }
            check(conn.responseCode == 200) { "HTTP ${conn.responseCode}" }
            val text = conn.inputStream.bufferedReader().use { it.readText() }
            val results = JSONObject(text).getJSONArray("results")
            val out = mutableMapOf<String, PrivacyVerdict>()
            for (i in 0 until results.length()) {
                val r = results.getJSONObject(i)
                val pkg = r.optString("pkg")
                if (pkg.isNotBlank()) {
                    out[pkg] = PrivacyVerdict(pkg, r.optString("risk", "中"), r.optString("reason"), r.optString("advice", "保留"))
                }
            }
            return out
        } finally {
            conn.disconnect()
        }
    }

    private companion object {
        const val ENDPOINT = "https://privacyscan.mokaa.ccwu.cc/scan"
        const val APP_TOKEN = "tc-ai-scan-v1"
        const val MAX_AI_APPS = 80
        const val BATCH_SIZE = 20
        val PACKAGE_NAME = Regex("^[A-Za-z0-9_.]+$")
        val REQUEST_COUNTS = setOf("QUERY_ALL_PACKAGES", "PACKAGE_USAGE_STATS", "READ_PRIVILEGED_PHONE_STATE")
        val SENSITIVE = setOf(
            "ACCESS_FINE_LOCATION", "ACCESS_COARSE_LOCATION", "ACCESS_BACKGROUND_LOCATION",
            "READ_PHONE_STATE", "READ_PRIVILEGED_PHONE_STATE", "READ_PHONE_NUMBERS",
            "READ_CONTACTS", "READ_CALL_LOG", "READ_SMS", "RECEIVE_SMS", "RECORD_AUDIO", "CAMERA",
            "READ_EXTERNAL_STORAGE", "READ_MEDIA_IMAGES", "QUERY_ALL_PACKAGES", "PACKAGE_USAGE_STATS",
            "GET_ACCOUNTS", "BODY_SENSORS", "ACTIVITY_RECOGNITION", "ACCESS_WIFI_STATE",
            "BLUETOOTH_CONNECT", "NEARBY_WIFI_DEVICES", "READ_CALENDAR",
        )
    }
}
