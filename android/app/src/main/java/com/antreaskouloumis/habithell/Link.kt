package com.antreaskouloumis.habithell

import android.annotation.SuppressLint
import android.content.Context
import android.net.ConnectivityManager
import android.net.Network
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.VibrationEffect
import android.os.Vibrator
import android.provider.Settings
import android.webkit.JavascriptInterface
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Toast
import java.io.IOException
import java.util.concurrent.Executors

/**
 * The connection to the PC. It lives in sync.html, a page without a screen, so it works while the app is closed
 * and uses the same merge rules as the PC. It runs while anything holds it: a screen, the bubble or a reminder.
 */
object Link {
    private val main = Handler(Looper.getMainLooper())
    private val holders = mutableSetOf<Any>()
    private val end = Runnable { close() }

    private fun close() {
        web?.let { it.context.getSystemService(ConnectivityManager::class.java).unregisterNetworkCallback(network); it.destroy() }
        web = null; loaded = false; on = false
    }

    // A new network, Wi-Fi to mobile for example, leaves the old connection dead without a word
    private val network = object : ConnectivityManager.NetworkCallback() {
        override fun onAvailable(network: Network) { main.post { hurry() } }
    }

    /** Checks the connection at once and makes a new one if it is dead. */
    fun hurry() { if (web != null) run("Link.hurry()") }
    private var web: WebView? = null
    private var loaded = false
    private val waiting = mutableListOf<String>()

    /** The PC is there and both sides are equal. */
    @Volatile var on = false
        private set

    fun get(c: Context): String = prefs(c).getString("link", "")!!
    private fun prefs(c: Context) = c.getSharedPreferences("link", Context.MODE_PRIVATE)

    /** When the PC was last known to be equal, or 0. */
    fun heard(c: Context): Long = if (on) System.currentTimeMillis() else prefs(c).getLong("heard", 0)

    fun hold(c: Context, holder: Any) {
        holders += holder
        main.removeCallbacks(end)
        if (get(c) != "") start(c) else return
        run("Link.hurry()")
    }

    /** The page stays a little longer, so the last change still gets out. */
    fun release(holder: Any) {
        holders -= holder
        if (holders.isEmpty()) main.postDelayed(end, 5000)
    }

    fun pair(c: Context, code: String) {
        Toast.makeText(c, R.string.pairing, Toast.LENGTH_SHORT).show()
        start(c)
        // The code came from outside, so it goes in as text and never as script
        run("Link.pair(${org.json.JSONObject.quote(code)})")
    }

    fun forget(c: Context) { start(c); run("Link.forget()") }

    @SuppressLint("SetJavaScriptEnabled")
    private fun start(c: Context) {
        if (web != null) return
        val app = c.applicationContext
        web = WebView(app).apply {
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.allowFileAccess = false
            settings.allowContentAccess = false
            webViewClient = object : Files(app) {
                // Android may end the page's process to free memory
                override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
                    close()
                    if (holders.isNotEmpty()) start(app)
                    return true
                }

                override fun onPageFinished(view: WebView, url: String) {
                    loaded = true
                    waiting.forEach { view.evaluateJavascript(it, null) }
                    waiting.clear()
                }
            }
            addJavascriptInterface(object : Bridge(app) {
                @SuppressLint("ApplySharedPref") // the page reads it back at once
                @JavascriptInterface
                fun setLink(link: String) {
                    prefs(app).edit().putString("link", link).commit()
                    main.post { MainActivity.redrawAll() }
                }

                @JavascriptInterface
                fun setStatus(now: Boolean) {
                    if (on || now) prefs(app).edit().putLong("heard", System.currentTimeMillis()).apply()
                    on = now
                    main.post { MainActivity.redrawAll() }
                }

                @JavascriptInterface
                fun say(text: String) { main.post { Toast.makeText(app, text, Toast.LENGTH_LONG).show() } }
            }, "HabitHellApp")
            loadUrl(HOME + "sync.html")
        }
        app.getSystemService(ConnectivityManager::class.java).registerDefaultNetworkCallback(network)
    }

    private fun run(script: String) {
        if (loaded) web?.evaluateJavascript(script, null) else waiting += script
    }

    const val HOME = "https://appassets.androidplatform.net/"
}

/** What every page can ask of the phone. Calls arrive on a background thread. */
open class Bridge(private val app: Context) {
    @JavascriptInterface
    fun kind() = "phone"

    /** What the PC calls this phone in its settings. */
    @JavascriptInterface
    fun name() = "${Build.MANUFACTURER} ${Build.MODEL}"

    /** Lengths in milliseconds, starting with a buzz, like the web's own vibrate. */
    @JavascriptInterface
    fun buzz(pattern: String) {
        // The page waits for this call to return, so the motor is reached from another thread
        buzzer.execute {
            val vibrator = app.getSystemService(Vibrator::class.java)
            val times = pattern.split(',').mapNotNull { it.toLongOrNull()?.coerceIn(0, 5000) }
            if (times.sum() == 0L) vibrator.cancel()
            else vibrator.vibrate(VibrationEffect.createWaveform((listOf(0L) + times).toLongArray(), -1))
        }
    }

    private companion object { val buzzer = Executors.newSingleThreadExecutor() }

    @JavascriptInterface
    fun day(brief: String) {
        Store.setBrief(app, brief)
        Nags.watchCombo(app)
        Handler(Looper.getMainLooper()).post { BubbleService.refresh() }
    }

    @JavascriptInterface
    fun bubble() = Store.has(app, "bubble") && Settings.canDrawOverlays(app)

    @JavascriptInterface
    fun link() = Link.get(app)

    @JavascriptInterface
    fun status() = """{"on":${Link.on},"at":${Link.heard(app)}}"""
}

/** Serves the packed files under a made up address, so storage and encryption work like on a site. */
open class Files(private val app: Context) : WebViewClient() {
    override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse {
        val name = request.url.path.orEmpty().trimStart('/')
        val type = when (name.substringAfterLast('.')) {
            "html" -> "text/html"
            "css" -> "text/css"
            "js" -> "text/javascript"
            "png" -> "image/png"
            else -> "application/octet-stream"
        }
        return try {
            if (!request.url.toString().startsWith(Link.HOME)) throw IOException("Not part of the app")
            WebResourceResponse(type, if (type.startsWith("text")) "utf-8" else null, app.assets.open(name))
        } catch (_: IOException) {
            WebResourceResponse("text/plain", "utf-8", 404, "Not found", emptyMap(), "".byteInputStream())
        }
    }

    override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest) = true
}
