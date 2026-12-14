package com.judo.app

import android.app.AlertDialog
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import android.view.Gravity
import android.view.View
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.TextView
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.FileProvider
import org.json.JSONObject
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest
import kotlin.concurrent.thread

/**
 * In-app updater. On every launch it reads updates/latest.json from the project's GitHub repository; when a newer
 * versionCode is published it asks the user ("تحديث جديد") and, on approval, downloads the APK inside the app,
 * checks its SHA-256 against the manifest and opens the system installer. Android itself only accepts the update
 * when it is signed with the same key as the installed app.
 */
class Updater(private val act: AppCompatActivity) {
    private data class Info(val code: Long, val name: String, val notes: String, val apk: String, val sha256: String, val size: Long)

    private val base = "https://raw.githubusercontent.com/AliHasan122519/JUDO-/"
    private val manifestUrl = base + "HEAD/updates/latest.json"
    @Volatile private var busy = false
    private var pendingApk: File? = null
    private var dialog: AlertDialog? = null

    private fun installedCode(): Long = try {
        val pi = act.packageManager.getPackageInfo(act.packageName, 0)
        if (Build.VERSION.SDK_INT >= 28) pi.longVersionCode else @Suppress("DEPRECATION") pi.versionCode.toLong()
    } catch (e: Exception) { Long.MAX_VALUE }

    private var lastCheck = 0L
    /** Called when the app returns to the foreground: re-checks at most every 30 minutes. */
    fun checkIfStale() { if (System.currentTimeMillis() - lastCheck > 30 * 60_000L) check() }

    /** Called when the app opens. Silent when offline or already up to date. */
    fun check() {
        if (busy) return
        busy = true; lastCheck = System.currentTimeMillis()
        thread(name = "judo-update-check") {
            try {
                val c = open(manifestUrl + "?t=" + System.currentTimeMillis())
                val j = JSONObject(c.inputStream.bufferedReader().use { it.readText() })
                val info = Info(j.getLong("versionCode"), j.optString("versionName"), j.optJSONArray("notes")?.let { a -> (0 until a.length()).joinToString("\n") { "• " + a.getString(it) } } ?: "",
                    j.getString("apk"), j.getString("sha256").lowercase(), j.optLong("size", -1))
                // only ever download from this project's own repository
                if (info.code > installedCode() && info.apk.startsWith(base) && info.sha256.length == 64) act.runOnUiThread { ask(info) }
                else busy = false
            } catch (e: Exception) { busy = false }
        }
    }

    /** Back from the "allow installs" settings screen: continue with the APK that was already downloaded. */
    fun onResume() {
        val f = pendingApk ?: return
        if (canInstall()) { pendingApk = null; install(f) }
    }

    private fun ask(i: Info) {
        if (act.isFinishing) { busy = false; return }
        val mb = if (i.size > 0) "  (%.1f MB)".format(i.size / 1048576.0) else ""
        dialog = AlertDialog.Builder(act)
            .setTitle("تحديث جديد متوفر")
            .setMessage("الإصدار ${i.name}$mb جاهز للتثبيت.\n\n${i.notes}".trim())
            .setCancelable(false)
            .setPositiveButton("تحديث الآن") { _, _ -> download(i) }
            .setNegativeButton("لاحقًا") { _, _ -> busy = false }
            .show()
        dialog?.window?.decorView?.layoutDirection = View.LAYOUT_DIRECTION_RTL
    }

    private fun download(i: Info) {
        val bar = ProgressBar(act, null, android.R.attr.progressBarStyleHorizontal).apply { max = 100; isIndeterminate = i.size <= 0 }
        val label = TextView(act).apply { text = "جارٍ تنزيل التحديث…"; gravity = Gravity.CENTER; textSize = 16f }
        val box = LinearLayout(act).apply { orientation = LinearLayout.VERTICAL; setPadding(56, 40, 56, 24); addView(label); addView(bar) }
        val dlg = AlertDialog.Builder(act).setTitle("تحديث التطبيق").setView(box).setCancelable(false).show()
        dlg.window?.decorView?.layoutDirection = View.LAYOUT_DIRECTION_RTL
        thread(name = "judo-update-download") {
            try {
                val dir = File(act.cacheDir, "updates").apply { mkdirs(); listFiles()?.forEach { it.delete() } }
                val out = File(dir, "Judo.apk")
                val c = open(i.apk)
                val total = if (c.contentLengthLong > 0) c.contentLengthLong else i.size
                val md = MessageDigest.getInstance("SHA-256")
                var done = 0L; var lastPct = -1
                c.inputStream.use { ins -> out.outputStream().use { os ->
                    val buf = ByteArray(64 * 1024)
                    while (true) {
                        val n = ins.read(buf); if (n < 0) break
                        os.write(buf, 0, n); md.update(buf, 0, n); done += n
                        if (total > 0) { val p = (done * 100 / total).toInt(); if (p != lastPct) { lastPct = p; act.runOnUiThread { bar.progress = p; label.text = "جارٍ تنزيل التحديث… $p%" } } }
                    }
                } }
                val sha = md.digest().joinToString("") { "%02x".format(it) }
                if (sha != i.sha256) { out.delete(); throw IllegalStateException("checksum") }
                act.runOnUiThread { dlg.dismiss(); busy = false; if (canInstall()) install(out) else askPermission(out) }
            } catch (e: Exception) {
                act.runOnUiThread {
                    dlg.dismiss(); busy = false
                    AlertDialog.Builder(act).setTitle("تعذّر التحديث").setMessage("تحقق من الاتصال بالإنترنت ثم أعد فتح التطبيق للمحاولة مرة أخرى.").setPositiveButton("حسنًا", null).show()
                        .window?.decorView?.layoutDirection = View.LAYOUT_DIRECTION_RTL
                }
            }
        }
    }

    private fun canInstall() = Build.VERSION.SDK_INT < 26 || act.packageManager.canRequestPackageInstalls()

    private fun askPermission(f: File) {
        pendingApk = f
        AlertDialog.Builder(act).setTitle("السماح بالتثبيت")
            .setMessage("لتثبيت التحديث، فعّل «السماح من هذا المصدر» لتطبيق Judo في الشاشة التالية ثم ارجع للتطبيق.")
            .setCancelable(false)
            .setPositiveButton("فتح الإعدادات") { _, _ -> act.startActivity(Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + act.packageName))) }
            .setNegativeButton("إلغاء") { _, _ -> pendingApk = null }
            .show().window?.decorView?.layoutDirection = View.LAYOUT_DIRECTION_RTL
    }

    private fun install(f: File) {
        val uri = FileProvider.getUriForFile(act, act.packageName + ".fileprovider", f)
        act.startActivity(Intent(Intent.ACTION_VIEW).setDataAndType(uri, "application/vnd.android.package-archive").addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK))
    }

    private fun open(url: String): HttpURLConnection {
        var u = url
        repeat(5) {
            val c = URL(u).openConnection() as HttpURLConnection
            c.connectTimeout = 10000; c.readTimeout = 20000; c.instanceFollowRedirects = false
            c.setRequestProperty("Cache-Control", "no-cache")
            val code = c.responseCode
            if (code in 300..399) { u = c.getHeaderField("Location") ?: throw IllegalStateException("redirect"); c.disconnect(); return@repeat }
            if (code != 200) throw IllegalStateException("http $code")
            return c
        }
        throw IllegalStateException("too many redirects")
    }
}
