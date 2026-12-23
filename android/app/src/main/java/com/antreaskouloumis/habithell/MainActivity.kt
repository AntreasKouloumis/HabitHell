package com.antreaskouloumis.habithell

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.app.ActivityOptions
import android.app.AlertDialog
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.graphics.Outline
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.view.Gravity
import android.view.View
import android.view.ViewGroup.LayoutParams.MATCH_PARENT
import android.view.ViewOutlineProvider
import android.view.WindowInsets
import android.webkit.JavascriptInterface
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.widget.FrameLayout
import android.widget.Toast
import com.google.mlkit.vision.barcode.common.Barcode
import com.google.mlkit.vision.codescanner.GmsBarcodeScannerOptions
import com.google.mlkit.vision.codescanner.GmsBarcodeScanning

/** Shows the web version packed in the APK. */
open class MainActivity : Activity() {
    /** A sheet over another app instead of a full screen. */
    protected open val floating = false
    private lateinit var web: WebView
    private var askedOverlay = false

    override fun onCreate(state: Bundle?) {
        super.onCreate(state)
        val frame = FrameLayout(this)
        web = page()
        val height = if (floating) (resources.displayMetrics.heightPixels * 0.86).toInt() else MATCH_PARENT
        frame.addView(web, FrameLayout.LayoutParams(MATCH_PARENT, height, Gravity.BOTTOM))
        if (floating) {
            frame.setOnClickListener { finish() }
            web.clipToOutline = true
            web.outlineProvider = object : ViewOutlineProvider() {
                override fun getOutline(view: View, outline: Outline) =
                    outline.setRoundRect(0, 0, view.width, view.height + dp(24), dp(24).toFloat())
            }
        } else frame.setBackgroundColor(getColor(R.color.room))
        keepClearOfBars(frame)
        setContentView(frame)
        screens += this
        if (floating) window.setDimAmount(0.6f) else if (state == null) { firstQuestions(); opened(intent) }
    }

    override fun onStart() {
        super.onStart()
        Store.screens++
        Link.hold(this, this)
        BubbleService.refresh()
        Nags.clear(this)
        Nags.schedule(this)
        web.onResume()
    }

    override fun onResume() {
        super.onResume()
        if (askedOverlay) {
            askedOverlay = false
            if (Settings.canDrawOverlays(this)) turnBubble(true)
        } else BubbleService.start(this)
        askAboutNotices()
    }

    override fun onStop() {
        web.onPause()
        Store.screens--
        Link.release(this)
        BubbleService.refresh()
        super.onStop()
    }

    /** A closed panel waits behind the other apps with its page ready, so the next tap on the bubble shows it at once. */
    override fun finish() {
        if (!floating || !moveTaskToBack(true)) super.finish()
    }

    override fun onDestroy() {
        screens -= this
        web.destroy()
        super.onDestroy()
    }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        web.evaluateJavascript("!!(window.HabitHell && HabitHell.back())") {
            if (it != "true") if (floating) finish() else moveTaskToBack(true)
        }
    }

    // ---------- the page ----------

    @SuppressLint("SetJavaScriptEnabled")
    private fun page() = WebView(this).apply {
        setBackgroundColor(getColor(R.color.room))
        isVerticalScrollBarEnabled = false
        overScrollMode = View.OVER_SCROLL_NEVER
        // Holding a habit is the main gesture, so Android's own long press stays out of it
        setOnLongClickListener { true }
        isHapticFeedbackEnabled = false
        settings.javaScriptEnabled = true
        settings.domStorageEnabled = true
        settings.mediaPlaybackRequiresUserGesture = false
        settings.allowFileAccess = false
        settings.allowContentAccess = false
        // The layout fills exactly one screen, so the system's text size cannot stretch it
        settings.textZoom = 100
        webViewClient = object : Files(applicationContext) {
            override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean { recreate(); return true }

            // The only address the app opens is the author's website, in the browser
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                if (request.url.host == "www.antreaskouloumis.com") runCatching { startActivity(Intent(Intent.ACTION_VIEW, request.url)) }
                return true
            }
        }
        addJavascriptInterface(Screen(), "HabitHellApp")
        loadUrl(Link.HOME + "index.html")
    }

    /** What only a page with a screen can ask. */
    private inner class Screen : Bridge(applicationContext) {
        private val app = applicationContext

        @JavascriptInterface
        fun nags() = Store.has(app, "nags", true) && allowed()

        @JavascriptInterface
        fun setBubble(on: Boolean) = runOnUiThread {
            turnBubble(on)
            if (on && !allowed() && Settings.canDrawOverlays(app)) askNotices()
        }

        @JavascriptInterface
        fun setNags(on: Boolean) = runOnUiThread {
            Store.set(app, "nags", on)
            Nags.schedule(app)
            if (on && !allowed()) askNotices()
            redraw()
        }

        @JavascriptInterface
        fun scan() = runOnUiThread { scanCode() }

        @JavascriptInterface
        fun forget() = runOnUiThread { unpair() }
    }

    // ---------- the PC ----------

    private fun scanCode() {
        val options = GmsBarcodeScannerOptions.Builder().setBarcodeFormats(Barcode.FORMAT_QR_CODE).build()
        GmsBarcodeScanning.getClient(this, options).startScan()
            .addOnSuccessListener { Link.pair(this, it.rawValue.orEmpty()) }
            .addOnFailureListener { Toast.makeText(this, getString(R.string.scan_failed, it.message), Toast.LENGTH_LONG).show() }
    }

    private fun unpair() {
        AlertDialog.Builder(this).setMessage(R.string.unpair_ask)
            .setPositiveButton(R.string.unpair) { _, _ -> Link.forget(this) }
            .setNegativeButton(R.string.cancel, null).show()
    }

    /** A code read by another app: ask first, because any page could open such a link. */
    private fun opened(intent: Intent?) {
        val code = intent?.dataString?.takeIf { it.startsWith("habithell://") } ?: return
        AlertDialog.Builder(this).setMessage(R.string.pair_ask)
            .setPositiveButton(R.string.pair) { _, _ -> Link.pair(this, code) }
            .setNegativeButton(R.string.not_now, null).show()
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        opened(intent)
    }

    // ---------- permissions ----------

    private fun allowed() = Build.VERSION.SDK_INT < 33 || checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED

    private fun askNotices() {
        if (Build.VERSION.SDK_INT >= 33) requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), 1)
    }

    /** Once, on the first start: reminders, then the bubble. */
    private fun firstQuestions() {
        if (Store.has(this, "asked")) return
        if (allowed()) offerBubble() else askNotices()
    }

    override fun onRequestPermissionsResult(code: Int, names: Array<String>, results: IntArray) {
        redraw()
        // The running bubble's notification appears only when it is posted again
        if (allowed()) BubbleService.start(this)
        if (results.isEmpty()) return
        if (!Store.has(this, "asked")) offerBubble()
        else if (!allowed()) Toast.makeText(this, R.string.nags_blocked, Toast.LENGTH_LONG).show()
    }

    /** Once more when the bubble is on without its notification, because that is also where it turns off. */
    private fun askAboutNotices() {
        if (allowed() || !Store.has(this, "bubble") || Store.has(this, "toldNotices")) return
        Store.set(this, "toldNotices", true)
        AlertDialog.Builder(this).setMessage(R.string.notices_ask)
            .setPositiveButton(R.string.allow) { _, _ -> openNotices() }
            .setNegativeButton(R.string.not_now, null).show()
    }

    /** Android shows its own question only twice, its settings always work. */
    private fun openNotices() {
        if (shouldShowRequestPermissionRationale(Manifest.permission.POST_NOTIFICATIONS)) askNotices()
        else startActivity(Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, packageName))
    }

    private fun offerBubble() {
        Store.set(this, "asked", true)
        AlertDialog.Builder(this).setMessage(R.string.bubble_offer)
            .setPositiveButton(R.string.turn_on) { _, _ -> turnBubble(true) }
            .setNegativeButton(R.string.not_now, null).show()
    }

    private fun turnBubble(on: Boolean) {
        Store.set(this, "bubble", on)
        if (!on) stopService(Intent(this, BubbleService::class.java))
        else if (Settings.canDrawOverlays(this)) BubbleService.start(this)
        else {
            askedOverlay = true
            startActivity(Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:$packageName")))
        }
        redraw()
    }

    private fun redraw() = web.evaluateJavascript("window.HabitHell && HabitHell.drawPhone()", null)

    // ---------- small helpers ----------

    private fun keepClearOfBars(frame: View) {
        if (Build.VERSION.SDK_INT < 30) return
        window.setDecorFitsSystemWindows(false)
        if (floating) window.navigationBarColor = Color.TRANSPARENT
        frame.setOnApplyWindowInsetsListener { v, insets ->
            val bars = insets.getInsets(WindowInsets.Type.systemBars() or WindowInsets.Type.displayCutout() or WindowInsets.Type.ime())
            v.setPadding(bars.left, bars.top, bars.right, bars.bottom)
            WindowInsets.CONSUMED
        }
    }

    private fun dp(value: Int) = (value * resources.displayMetrics.density).toInt()

    companion object {
        private val screens = mutableSetOf<MainActivity>()

        /** The link changed, so the menu's words do too. */
        fun redrawAll() = screens.forEach { it.redraw() }
    }
}

/** The same page in a sheet over the app you are in. A tap above it, or Back, closes it. */
class PanelActivity : MainActivity() {
    override val floating = true

    companion object {
        fun intent(context: Context): Intent = Intent(context, PanelActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)

        /** The quick slide up from the bubble. */
        fun motion(context: Context): Bundle? = ActivityOptions.makeCustomAnimation(context, R.anim.panel_in, 0).toBundle()
    }
}
