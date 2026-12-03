package crescentric.freeprint.otg

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.core.content.FileProvider
import androidx.core.content.pm.PackageInfoCompat
import java.io.File
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONObject

/** What the update server says the latest build is. */
data class UpdateInfo(
    val versionCode: Long,
    val versionName: String,
    val url: String,
    val md5: String,
    val size: Long,
    val notes: String,
)

/**
 * Checks for, downloads and starts installing a newer build of the app. It uses only the Android SDK and
 * HttpURLConnection, so there is no update library to keep current.
 */
object Updater {
    private const val PRIMARY_URL = "https://xibu.mokaa.ccwu.cc/freeprint/v1/latest"
    private const val FALLBACK_URL = "https://raw.githubusercontent.com/gdemm/xibu/main/freeprint/v1/latest"
    private const val TIMEOUT_MS = 10_000

    const val PREFS = "updates"
    const val KEY_LAST_CHECK = "last_check"
    const val KEY_IGNORED_VERSION = "ignored_version"

    /** The latest release if it is newer than the installed build, or null when the app is up to date. */
    suspend fun check(ctx: Context): UpdateInfo? = withContext(Dispatchers.IO) {
        val installed = PackageInfoCompat.getLongVersionCode(ctx.packageManager.getPackageInfo(ctx.packageName, 0))
        var last: Exception? = null
        for (source in listOf(PRIMARY_URL, FALLBACK_URL)) {
            try {
                val info = parse(fetchText(source))
                return@withContext if (info.versionCode > installed) info else null
            } catch (e: Exception) {
                last = e
            }
        }
        throw last ?: IOException("No update source")
    }

    private fun parse(text: String): UpdateInfo {
        val json = JSONObject(text)
        return UpdateInfo(
            versionCode = json.optLong("versionCode"),
            versionName = json.optString("versionName"),
            url = json.optString("url"),
            md5 = json.optString("md5"),
            size = json.optLong("size"),
            notes = json.optString("notes"),
        )
    }

    private fun fetchText(url: String): String {
        val conn = open(url)
        try {
            val code = conn.responseCode
            if (code !in 200..299) throw IOException("HTTP $code")
            return conn.inputStream.bufferedReader(Charsets.UTF_8).use { it.readText() }
        } finally {
            conn.disconnect()
        }
    }

    /**
     * Downloads [info]'s APK to cacheDir/update and returns it. A file already there with the right MD5 is reused.
     * The bytes are written to a .part file first, so a broken download never looks complete. Throws if the MD5 differs.
     */
    suspend fun download(ctx: Context, info: UpdateInfo, onProgress: (Float) -> Unit): File = withContext(Dispatchers.IO) {
        val dir = File(ctx.cacheDir, "update").apply { mkdirs() }
        val target = File(dir, "freeprint-${info.versionCode}.apk")
        if (target.isFile && target.md5() == info.md5.lowercase()) return@withContext target

        val part = File(dir, target.name + ".part")
        if (part.exists()) part.delete()
        val conn = open(info.url)
        try {
            val code = conn.responseCode
            if (code !in 200..299) throw IOException("HTTP $code")
            val total = if (info.size > 0) info.size else conn.contentLengthLong
            var done = 0L
            conn.inputStream.use { input ->
                part.outputStream().use { output ->
                    val buffer = ByteArray(64 * 1024)
                    while (true) {
                        val read = input.read(buffer)
                        if (read < 0) break
                        output.write(buffer, 0, read)
                        done += read
                        if (total > 0) onProgress((done.toFloat() / total).coerceIn(0f, 1f))
                    }
                }
            }
            if (part.md5() != info.md5.lowercase()) {
                part.delete()
                throw IOException("MD5 mismatch")
            }
            if (target.exists()) target.delete()
            if (!part.renameTo(target)) {
                part.copyTo(target, overwrite = true)
                part.delete()
            }
            onProgress(1f)
            target
        } finally {
            conn.disconnect()
        }
    }

    /**
     * Asks the system to install [file]. Returns false when the user must first allow this app to install unknown apps
     * (the settings page is opened for them); otherwise launches the installer and returns true.
     */
    fun install(ctx: Context, file: File): Boolean {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !ctx.packageManager.canRequestPackageInstalls()) {
            val settings = Intent(
                Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                Uri.parse("package:${ctx.packageName}"),
            ).apply { addFlags(Intent.FLAG_ACTIVITY_NEW_TASK) }
            ctx.startActivity(settings)
            return false
        }
        val uri = FileProvider.getUriForFile(ctx, "${ctx.packageName}.files", file)
        val intent = Intent(Intent.ACTION_VIEW).apply {
            setDataAndType(uri, "application/vnd.android.package-archive")
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        ctx.startActivity(intent)
        return true
    }

    private fun open(url: String): HttpURLConnection =
        (URL(url).openConnection() as HttpURLConnection).apply {
            connectTimeout = TIMEOUT_MS
            readTimeout = TIMEOUT_MS
            requestMethod = "GET"
            instanceFollowRedirects = true
            setRequestProperty("Accept", "application/json")
        }

    private fun File.md5(): String {
        val digest = MessageDigest.getInstance("MD5")
        inputStream().use { input ->
            val buffer = ByteArray(64 * 1024)
            while (true) {
                val read = input.read(buffer)
                if (read < 0) break
                digest.update(buffer, 0, read)
            }
        }
        return digest.digest().joinToString("") { "%02x".format(it.toInt() and 0xff) }
    }
}
