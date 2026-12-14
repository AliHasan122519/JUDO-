package com.judo.app

import android.annotation.SuppressLint
import android.os.Bundle
import android.content.pm.ActivityInfo
import android.speech.tts.TextToSpeech
import android.view.View
import android.view.ViewGroup
import android.webkit.CookieManager
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsControllerCompat
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.OnBackPressedCallback
import androidx.appcompat.app.AppCompatActivity
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import androidx.webkit.WebViewAssetLoader
import java.util.Locale

/** Hosts the bundled offline web app (assets/www) and exposes Android TextToSpeech (Arabic) as a fallback narrator. */
class MainActivity : AppCompatActivity(), TextToSpeech.OnInitListener {
    private lateinit var web: WebView
    private var tts: TextToSpeech? = null
    private var ttsReady = false
    private var customView: View? = null
    private var customCb: WebChromeClient.CustomViewCallback? = null
    private lateinit var updater: Updater

    private inner class TtsBridge {
        @JavascriptInterface fun speak(text: String, rate: Float, id: Int) {
            runOnUiThread {
                if (!ttsReady) { web.evaluateJavascript("window.__ttsDone&&window.__ttsDone($id)", null); return@runOnUiThread }
                tts?.setSpeechRate(if (rate > 0f) rate else 1f)
                tts?.speak(text, TextToSpeech.QUEUE_FLUSH, null, "judo-$id")
            }
        }
        @JavascriptInterface fun stop() { runOnUiThread { tts?.stop() } }
        @JavascriptInterface fun available(): Boolean = ttsReady
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        tts = TextToSpeech(this, this)
        web = WebView(this)
        setContentView(web)
        ViewCompat.setOnApplyWindowInsetsListener(web) { v, insets ->
            val b = insets.getInsets(WindowInsetsCompat.Type.systemBars())
            v.setPadding(b.left, b.top, b.right, b.bottom); insets
        }
        val loader = WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this)).build()
        web.settings.apply {
            javaScriptEnabled = true; domStorageEnabled = true
            mediaPlaybackRequiresUserGesture = false
            allowFileAccess = false; allowContentAccess = false
        }
        web.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? =
                loader.shouldInterceptRequest(request.url)
        }
        CookieManager.getInstance().setAcceptThirdPartyCookies(web, true)   // needed by the YouTube embedded player
        web.webChromeClient = object : WebChromeClient() {
            // HTML5 full screen (the YouTube player's own full-screen button): show landscape, hide system bars
            override fun onShowCustomView(view: View, callback: CustomViewCallback) {
                if (customView != null) { callback.onCustomViewHidden(); return }
                customView = view; customCb = callback
                addContentView(view, ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
                requestedOrientation = ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE
                WindowCompat.getInsetsController(window, window.decorView).apply { systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE; hide(WindowInsetsCompat.Type.systemBars()) }
            }
            override fun onHideCustomView() {
                customView?.let { (it.parent as? ViewGroup)?.removeView(it) }
                customView = null; customCb?.onCustomViewHidden(); customCb = null
                requestedOrientation = ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED
                WindowCompat.getInsetsController(window, window.decorView).show(WindowInsetsCompat.Type.systemBars())
            }
        }
        web.addJavascriptInterface(TtsBridge(), "AndroidTTS")
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() { if (customView != null) { web.webChromeClient?.onHideCustomView(); return }; if (web.canGoBack()) web.goBack() else { isEnabled = false; onBackPressedDispatcher.onBackPressed() } }
        })
        if (savedInstanceState != null) web.restoreState(savedInstanceState)
        else web.loadUrl("https://appassets.androidplatform.net/assets/www/index.html")
        updater = Updater(this)
        if (savedInstanceState == null) updater.check()   // new version published? -> ask and update from inside the app
    }

    override fun onInit(status: Int) {
        if (status == TextToSpeech.SUCCESS) {
            tts?.setOnUtteranceProgressListener(object : android.speech.tts.UtteranceProgressListener() {
                private fun done(id: String?) { val n = id?.removePrefix("judo-")?.toIntOrNull() ?: return; runOnUiThread { web.evaluateJavascript("window.__ttsDone&&window.__ttsDone($n)", null) } }
                override fun onStart(id: String?) {}
                override fun onDone(id: String?) = done(id)
                @Deprecated("deprecated in API") override fun onError(id: String?) = done(id)
            })
            val r = tts?.setLanguage(Locale("ar"))
            ttsReady = r != TextToSpeech.LANG_MISSING_DATA && r != TextToSpeech.LANG_NOT_SUPPORTED
        }
    }
    override fun onSaveInstanceState(out: Bundle) { super.onSaveInstanceState(out); web.saveState(out) }
    override fun onPause() { web.onPause(); tts?.stop(); super.onPause() }
    override fun onResume() { super.onResume(); web.onResume(); if (::updater.isInitialized) { updater.onResume(); updater.checkIfStale() } }
    override fun onDestroy() { tts?.shutdown(); web.destroy(); super.onDestroy() }
}
