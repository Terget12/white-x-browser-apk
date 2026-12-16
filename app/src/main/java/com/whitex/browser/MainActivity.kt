package com.whitex.browser

import android.annotation.SuppressLint
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.content.res.ColorStateList
import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.Outline
import android.graphics.RenderEffect
import android.graphics.Shader
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.text.Editable
import android.text.TextWatcher
import android.view.Gravity
import android.view.KeyEvent
import android.view.View
import android.view.ViewGroup
import android.view.ViewOutlineProvider
import android.view.inputmethod.EditorInfo
import android.webkit.CookieManager
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebStorage
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.CheckBox
import android.widget.EditText
import android.widget.FrameLayout
import android.widget.ImageButton
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.ScrollView
import android.widget.TextView
import android.widget.Toast
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AlertDialog
import androidx.appcompat.app.AppCompatActivity
import androidx.appcompat.widget.SwitchCompat
import androidx.webkit.WebSettingsCompat
import androidx.webkit.WebViewFeature
import org.json.JSONArray
import org.json.JSONObject
import java.io.BufferedReader
import java.io.InputStreamReader
import java.util.concurrent.Executors

class MainActivity : AppCompatActivity() {

    companion object {
        private const val CHANNEL_URL = "https://t.me/TheWhiteX69"
        private const val CONTACT_URL = "https://t.me/safayet_top_sk"
    }

    private lateinit var webView: WebView
    private lateinit var mainBrowserRoot: LinearLayout
    private lateinit var etUrl: EditText
    private lateinit var progressPage: ProgressBar
    private lateinit var menuOverlay: FrameLayout
    private lateinit var menuContainer: LinearLayout
    private lateinit var licensePopupOverlay: FrameLayout
    private lateinit var layoutMainTools: LinearLayout
    private lateinit var welcomePopupOverlay: FrameLayout
    private lateinit var cbDontShowWelcome: CheckBox
    private lateinit var btnWelcomeJoin: Button
    private lateinit var btnWelcomeClose: Button
    private lateinit var imgWelcomeLogo: ImageView
    private lateinit var imgLicensePopupLogo: ImageView

    private lateinit var tvToolbarMenuText: TextView
    private lateinit var tvLicenseHeader: TextView
    private lateinit var tvDeviceId: TextView
    private lateinit var tvActiveToolsId: TextView
    private lateinit var etLicenseKey: EditText
    private lateinit var btnActivateLicense: Button
    private lateinit var btnCloseLicensePopup: Button
    private lateinit var btnCancelLicensePopup: Button
    private lateinit var btnContactBuyLicense: Button
    private lateinit var tvLicenseError: TextView
    private lateinit var tvActiveBadge: TextView
    private lateinit var tvEngineStatus: TextView

    private lateinit var paneRun: LinearLayout
    private lateinit var pane2fa: LinearLayout
    private lateinit var paneBrowser: LinearLayout
    private lateinit var paneSaved: LinearLayout

    private lateinit var tabBtnRun: Button
    private lateinit var tabBtn2fa: Button
    private lateinit var tabBtnBrowser: Button
    private lateinit var tabBtnSaved: Button

    private lateinit var btnModeManual: Button
    private lateinit var btnModeAuto: Button
    private lateinit var btnUploadMailTxt: Button
    private lateinit var layoutAutoOtpControls: LinearLayout
    private lateinit var swAutoNextAccount: SwitchCompat
    private lateinit var swHumanAutoSkip: SwitchCompat
    private lateinit var humanPromptOverlay: FrameLayout
    private lateinit var tvHumanPromptMsg: TextView
    private lateinit var btnHumanContinueNext: Button
    private lateinit var btnHumanStop: Button
    private lateinit var tvQueueCount: TextView
    private lateinit var etAccountInput: EditText
    private lateinit var btnRunCookiesToggle: Button
    private lateinit var etLast2faKey: EditText
    private lateinit var swAutoTotp: SwitchCompat
    private lateinit var swSave2fa: SwitchCompat
    private lateinit var btnLoAuto: Button
    private lateinit var btnLoManual: Button
    private lateinit var btnLoFill: Button
    private lateinit var swSaveCookies: SwitchCompat
    private lateinit var swSaveAccounts: SwitchCompat
    private lateinit var swSaveEmail: SwitchCompat
    private lateinit var swRandomPw: SwitchCompat
    private lateinit var swDesktopUa: SwitchCompat
    private lateinit var swFirefoxProfile: SwitchCompat
    private lateinit var swBraveProfile: SwitchCompat
    private lateinit var btnSetBrowser: TextView
    private lateinit var btnSettingsSetBrowser: Button
    private lateinit var tvDesktopZoomVal: TextView
    private lateinit var tvQuickZoomBadge: TextView
    private lateinit var btnMenuZoomOut: Button
    private lateinit var btnMenuZoomIn: Button
    private lateinit var swAutoClearSession: SwitchCompat
    private lateinit var etCustomPw: EditText
    private lateinit var etDob: EditText
    private lateinit var btnVaultSavedTab: Button
    private lateinit var btnVaultFailedTab: Button
    private lateinit var etVaultPreview: EditText
    private lateinit var btnQuickUa: Button
    private lateinit var btnQuickZoomOut: Button
    private lateinit var btnQuickZoomIn: Button
    private lateinit var btnQuickAllClear: Button

    private val bgExec = Executors.newCachedThreadPool()
    private val mainHandler = Handler(Looper.getMainLooper())
    private var engineScriptCache: String? = null
    private var suppressingUiSync = false
    private var currentMenuTab = "run"
    private var currentVaultKind = "saved"
    private var lastSavedText = ""
    private var lastFailedText = ""
    private var manualListText = ""
    private var autoListText = ""
    private var isAutoWorkflowMode = false
    private var autoNextAccount = false
    private var autoSkipHuman = false
    private var humanPromptRemaining = 0
    private var isDesktopUa = true
    private var activeBrowserProfile = "firefox"
    private var isFirefoxProfile = true
    private var isBraveProfile = false
    private var desktopWidthPx = 620
    private var mobileZoomScale = 1.0f
    private var isLicenseUnlocked = false
    private var hasLoadedHomeUrl = false
    private var welcomeCheckedThisSession = false
    private var isCheckingSavedLicense = false
    private var openToolsAfterUnlock = false
    private var lastLicenseErrorMsg = ""
    private var lastVerifyResult: LicenseVerifyResult? = null
    private var activeIgLang = ""

    private val chromeMobileUa = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.6998.135 Mobile Safari/537.36"
    private val chromeDesktopUa = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36"
    private val braveMobileUa = "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Mobile Safari/537.36"
    private val braveDesktopUa = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36"
    private val firefoxMobileUa = "Mozilla/5.0 (Android 14; Mobile; rv:136.0) Gecko/136.0 Firefox/136.0"
    private val firefoxDesktopUa = "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:136.0) Gecko/20100101 Firefox/136.0"
    private val edgeMobileUa = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.6998.135 Mobile Safari/537.36 EdgA/134.0.3124.72"
    private val edgeDesktopUa = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36 Edg/134.0.3124.72"
    private val operaMobileUa = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/133.0.6943.137 Mobile Safari/537.36 OPR/87.0.4542.68"
    private val operaDesktopUa = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/133.0.0.0 Safari/537.36 OPR/118.0.0.0"

    private val pickMailFileLauncher = registerForActivityResult(ActivityResultContracts.OpenDocument()) { uri: Uri? ->
        if (uri == null) return@registerForActivityResult
        if (!requireUnlocked()) return@registerForActivityResult
        try {
            contentResolver.openInputStream(uri)?.use { stream ->
                val txt = BufferedReader(InputStreamReader(stream, Charsets.UTF_8)).readText()
                if (isAutoWorkflowMode) {
                    autoListText = txt
                    getSharedPreferences("wx_browser_prefs", Context.MODE_PRIVATE).edit().putString("wx-list-auto", txt).apply()
                } else {
                    manualListText = txt
                    getSharedPreferences("wx_browser_prefs", Context.MODE_PRIVATE).edit().putString("wx-list-manual", txt).apply()
                }
                etAccountInput.clearFocus()
                suppressingUiSync = true
                etAccountInput.setText(txt)
                suppressingUiSync = false
                evalBridge("window.__wxAndroidBridge && window.__wxAndroidBridge.setListText(" + JSONObject.quote(txt) + ");")
                toast("Loaded mail queue")
            }
        } catch (e: Exception) {
            toast("File error: ${e.message}")
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)

        bindViews()
        setupWebView()
        setupMenuListeners()
        setupWelcomePopup()
        initLicenseOnStartup()
        loadHomeUrlOnce()

        // Re-check Phone license status every 5 minutes against Firestore
        val checker = object : Runnable {
            override fun run() {
                val prefs = getSharedPreferences("wx_browser_prefs", Context.MODE_PRIVATE)
                val savedKey = unwrapPrefString(prefs.getString("igaf-license-key", "") ?: "")
                if (savedKey.isNotBlank()) {
                    bgExec.execute {
                        val res = LicenseManager.verifyOrActivate(applicationContext, savedKey, false)
                        mainHandler.post { applyNativeLicenseState(res) }
                    }
                }
                mainHandler.postDelayed(this, 300_000L)
            }
        }
        mainHandler.postDelayed(checker, 300_000L)
    }

    private fun unwrapPrefString(raw: String): String {
        val trimmed = raw.trim()
        if (trimmed.startsWith("{\"__wxTyped\":1,")) {
            return try {
                JSONObject(trimmed).optString("v", "").trim()
            } catch (_: Exception) {
                ""
            }
        }
        return trimmed
    }

    private fun bindViews() {
        webView = findViewById(R.id.webView)
        mainBrowserRoot = findViewById(R.id.mainBrowserRoot)
        etUrl = findViewById(R.id.etUrl)
        progressPage = findViewById(R.id.progressPage)
        menuOverlay = findViewById(R.id.menuOverlay)
        menuContainer = findViewById(R.id.menuContainer)
        licensePopupOverlay = findViewById(R.id.licensePopupOverlay)
        layoutMainTools = findViewById(R.id.layoutMainTools)
        welcomePopupOverlay = findViewById(R.id.welcomePopupOverlay)
        cbDontShowWelcome = findViewById(R.id.cbDontShowWelcome)
        btnWelcomeJoin = findViewById(R.id.btnWelcomeJoin)
        btnWelcomeClose = findViewById(R.id.btnWelcomeClose)
        imgWelcomeLogo = findViewById(R.id.imgWelcomeLogo)
        imgLicensePopupLogo = findViewById(R.id.imgLicensePopupLogo)

        tvToolbarMenuText = findViewById(R.id.tvToolbarMenuText)
        tvLicenseHeader = findViewById(R.id.tvLicenseHeader)
        tvDeviceId = findViewById(R.id.tvDeviceId)
        tvActiveToolsId = findViewById(R.id.tvActiveToolsId)
        etLicenseKey = findViewById(R.id.etLicenseKey)
        btnActivateLicense = findViewById(R.id.btnActivateLicense)
        btnCloseLicensePopup = findViewById(R.id.btnCloseLicensePopup)
        btnCancelLicensePopup = findViewById(R.id.btnCancelLicensePopup)
        btnContactBuyLicense = findViewById(R.id.btnContactBuyLicense)
        tvLicenseError = findViewById(R.id.tvLicenseError)
        tvActiveBadge = findViewById(R.id.tvActiveBadge)
        tvEngineStatus = findViewById(R.id.tvEngineStatus)

        paneRun = findViewById(R.id.paneRun)
        pane2fa = findViewById(R.id.pane2fa)
        paneBrowser = findViewById(R.id.paneBrowser)
        paneSaved = findViewById(R.id.paneSaved)

        tabBtnRun = findViewById(R.id.tabBtnRun)
        tabBtn2fa = findViewById(R.id.tabBtn2fa)
        tabBtnBrowser = findViewById(R.id.tabBtnBrowser)
        tabBtnSaved = findViewById(R.id.tabBtnSaved)

        btnModeManual = findViewById(R.id.btnModeManual)
        btnModeAuto = findViewById(R.id.btnModeAuto)
        btnUploadMailTxt = findViewById(R.id.btnUploadMailTxt)
        layoutAutoOtpControls = findViewById(R.id.layoutAutoOtpControls)
        swAutoNextAccount = findViewById(R.id.swAutoNextAccount)
        swHumanAutoSkip = findViewById(R.id.swHumanAutoSkip)
        humanPromptOverlay = findViewById(R.id.humanPromptOverlay)
        tvHumanPromptMsg = findViewById(R.id.tvHumanPromptMsg)
        btnHumanContinueNext = findViewById(R.id.btnHumanContinueNext)
        btnHumanStop = findViewById(R.id.btnHumanStop)
        tvQueueCount = findViewById(R.id.tvQueueCount)
        etAccountInput = findViewById(R.id.etAccountInput)
        btnRunCookiesToggle = findViewById(R.id.btnRunCookiesToggle)
        etLast2faKey = findViewById(R.id.etLast2faKey)
        swAutoTotp = findViewById(R.id.swAutoTotp)
        swSave2fa = findViewById(R.id.swSave2fa)
        btnLoAuto = findViewById(R.id.btnLoAuto)
        btnLoManual = findViewById(R.id.btnLoManual)
        btnLoFill = findViewById(R.id.btnLoFill)
        swSaveCookies = findViewById(R.id.swSaveCookies)
        swSaveAccounts = findViewById(R.id.swSaveAccounts)
        swSaveEmail = findViewById(R.id.swSaveEmail)
        swRandomPw = findViewById(R.id.swRandomPw)
        swDesktopUa = findViewById(R.id.swDesktopUa)
        swFirefoxProfile = findViewById(R.id.swFirefoxProfile)
        swBraveProfile = findViewById(R.id.swBraveProfile)
        btnSetBrowser = findViewById(R.id.btnSetBrowser)
        btnSettingsSetBrowser = findViewById(R.id.btnSettingsSetBrowser)
        tvDesktopZoomVal = findViewById(R.id.tvDesktopZoomVal)
        tvQuickZoomBadge = findViewById(R.id.tvQuickZoomBadge)
        btnMenuZoomOut = findViewById(R.id.btnMenuZoomOut)
        btnMenuZoomIn = findViewById(R.id.btnMenuZoomIn)
        swAutoClearSession = findViewById(R.id.swAutoClearSession)
        etCustomPw = findViewById(R.id.etCustomPw)
        etDob = findViewById(R.id.etDob)
        btnVaultSavedTab = findViewById(R.id.btnVaultSavedTab)
        btnVaultFailedTab = findViewById(R.id.btnVaultFailedTab)
        etVaultPreview = findViewById(R.id.etVaultPreview)
        btnQuickUa = findViewById(R.id.btnQuickUa)
        btnQuickZoomOut = findViewById(R.id.btnQuickZoomOut)
        btnQuickZoomIn = findViewById(R.id.btnQuickZoomIn)
        btnQuickAllClear = findViewById(R.id.btnQuickAllClear)

        val circleOutline = object : ViewOutlineProvider() {
            override fun getOutline(view: View, outline: Outline) {
                if (view.width > 0 && view.height > 0) {
                    outline.setOval(0, 0, view.width, view.height)
                }
            }
        }
        findViewById<ImageView>(R.id.imgToolbarLogo).apply {
            outlineProvider = circleOutline
            clipToOutline = true
        }
        findViewById<ImageView>(R.id.imgMenuLogo).apply {
            outlineProvider = circleOutline
            clipToOutline = true
        }
        imgWelcomeLogo.apply {
            outlineProvider = circleOutline
            clipToOutline = true
        }
        imgLicensePopupLogo.apply {
            outlineProvider = circleOutline
            clipToOutline = true
        }

        val prefs = getSharedPreferences("wx_browser_prefs", Context.MODE_PRIVATE)
        isDesktopUa = true
        val savedProfile = (prefs.getString("wx-browser-profile", "") ?: "").trim().lowercase()
        activeBrowserProfile = when (savedProfile) {
            "firefox", "edge", "opera", "chrome", "brave" -> savedProfile
            else -> {
                if (false) {
                    when {
                        prefs.contains("wx-brave-profile") && prefs.getBoolean("wx-brave-profile", false) -> "brave"
                        prefs.contains("wx-firefox-ua") && prefs.getBoolean("wx-firefox-ua", isFirefoxProfile) -> "firefox"
                        prefs.contains("wx-firefox-ua") -> "chrome"
                        else -> activeBrowserProfile
                    }
                } else {
                    "firefox"
                }
            }
        }
        isFirefoxProfile = activeBrowserProfile == "firefox"
        isBraveProfile = activeBrowserProfile == "brave"
        if (prefs.contains("wx-desktop-width-v2")) desktopWidthPx = prefs.getInt("wx-desktop-width-v2", desktopWidthPx).coerceIn(220, 2400)
        if (prefs.contains("wx-auto-clear-session")) swAutoClearSession.isChecked = prefs.getBoolean("wx-auto-clear-session", swAutoClearSession.isChecked)
        if (prefs.contains("wx-workflow-mode")) isAutoWorkflowMode = prefs.getString("wx-workflow-mode", if (false) "auto" else "manual") == "auto"
        manualListText = prefs.getString("wx-list-manual", "") ?: ""
        autoListText = prefs.getString("wx-list-auto", "") ?: ""
        if (prefs.contains("wx-auto-next-account")) autoNextAccount = prefs.getBoolean("wx-auto-next-account", false)
        if (prefs.contains("wx-auto-skip-human")) autoSkipHuman = prefs.getBoolean("wx-auto-skip-human", false)
        swAutoNextAccount.isChecked = autoNextAccount
        swHumanAutoSkip.isChecked = autoSkipHuman
        applyWorkflowModeUi(isAutoWorkflowMode)
        val savedCommonPw = prefs.getString("wx-common-password", "") ?: ""
        if (savedCommonPw.isNotEmpty()) etCustomPw.setText(savedCommonPw)
        swDesktopUa.isChecked = isDesktopUa
        swFirefoxProfile.isChecked = isFirefoxProfile
        swBraveProfile.isChecked = isBraveProfile
        updateBrowserProfileUi()
        updateZoomLabel()

        val toolsId = LicenseManager.getOrCreateDeviceId(this)
        tvDeviceId.text = toolsId
        tvActiveToolsId.text = toolsId
    }

    private fun applyWorkflowModeUi(isAuto: Boolean) {
        isAutoWorkflowMode = isAuto
        btnModeManual.backgroundTintList = ColorStateList.valueOf(if (!isAuto) Color.parseColor("#0EA5E9") else Color.parseColor("#1E293B"))
        btnModeAuto.backgroundTintList = ColorStateList.valueOf(if (isAuto) Color.parseColor("#0EA5E9") else Color.parseColor("#1E293B"))
        btnUploadMailTxt.visibility = if (false || isAuto) View.VISIBLE else View.GONE
        layoutAutoOtpControls.visibility = if (true && isAuto) View.VISIBLE else View.GONE
        etAccountInput.hint = if (false) {
            "+8801842747742\nuser@gmail.com"
        } else if (isAuto) {
            "email|password|refresh_token|client_id\n(Paste Hotmail list — 1 per line or tap .txt)"
        } else {
            "First name: ...\nLogin: ...\nPassword: ...\nEmail: ..."
        }
        val targetText = if (isAuto) autoListText else manualListText
        if (etAccountInput.text.toString() != targetText) {
            val prevSuppress = suppressingUiSync
            suppressingUiSync = true
            etAccountInput.setText(targetText)
            suppressingUiSync = prevSuppress
        }
    }

    private fun setupWelcomePopup() {
        val prefs = getSharedPreferences("wx_browser_prefs", Context.MODE_PRIVATE)
        welcomePopupOverlay.visibility = View.GONE

        val dismissPopup = {
            if (cbDontShowWelcome.isChecked) {
                prefs.edit().putBoolean("wx_hide_welcome_popup", true).apply()
            }
            welcomePopupOverlay.visibility = View.GONE
        }

        btnWelcomeClose.setOnClickListener { dismissPopup() }
        welcomePopupOverlay.setOnClickListener { dismissPopup() }
        btnWelcomeJoin.setOnClickListener {
            dismissPopup()
            try {
                startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(CHANNEL_URL)))
            } catch (_: Exception) {
                toast("Unable to open channel link")
            }
        }
    }

    private fun showWelcomePopupIfNeeded() {
        if (welcomeCheckedThisSession) return
        val prefs = getSharedPreferences("wx_browser_prefs", Context.MODE_PRIVATE)
        val hidePopup = prefs.getBoolean("wx_hide_welcome_popup", false)
        if (isLicenseUnlocked) {
            welcomeCheckedThisSession = true
            if (!hidePopup) {
                welcomePopupOverlay.visibility = View.VISIBLE
            }
        }
    }

    private fun buildCleanChromeMobileUa(): String {
        return try {
            val raw = WebSettings.getDefaultUserAgent(this)
            val cleaned = raw
                .replace("; wv)", ")")
                .replace("; wv;", ";")
                .replace("Version/4.0 ", "")
                .trim()
            if (cleaned.isNotBlank()) cleaned else chromeMobileUa
        } catch (_: Exception) {
            chromeMobileUa
        }
    }

    private fun currentUserAgent(): String {
        return if (isDesktopUa) {
            when (activeBrowserProfile) {
                "firefox" -> firefoxDesktopUa
                "edge" -> edgeDesktopUa
                "opera" -> operaDesktopUa
                "brave" -> braveDesktopUa
                else -> chromeDesktopUa
            }
        } else {
            when (activeBrowserProfile) {
                "firefox" -> firefoxMobileUa
                "edge" -> edgeMobileUa
                "opera" -> operaMobileUa
                "brave" -> braveMobileUa
                else -> buildCleanChromeMobileUa()
            }
        }
    }

    private fun browserProfileLabel(profileId: String = activeBrowserProfile): String {
        return when (profileId) {
            "firefox" -> "Firefox"
            "edge" -> "Microsoft Edge"
            "opera" -> "Opera"
            "brave" -> "Brave"
            else -> "Google Chrome"
        }
    }

    private fun browserProfileBadge(profileId: String = activeBrowserProfile): Pair<String, Int> {
        return when (profileId) {
            "firefox" -> "FF" to Color.parseColor("#FB923C")
            "edge" -> "ED" to Color.parseColor("#38BDF8")
            "opera" -> "OP" to Color.parseColor("#F87171")
            "brave" -> "BR" to Color.parseColor("#F97316")
            else -> "CR" to Color.parseColor("#4ADE80")
        }
    }

    private fun updateBrowserProfileUi() {
        val (badge, colorInt) = browserProfileBadge(activeBrowserProfile)
        btnSetBrowser.text = badge
        btnSetBrowser.setTextColor(colorInt)
        btnSetBrowser.contentDescription = "Set Browser: " + browserProfileLabel(activeBrowserProfile)
        btnSettingsSetBrowser.text = "Set Browser: " + browserProfileLabel(activeBrowserProfile) + " ▾"
    }

    private fun selectBrowserProfile(profileId: String, reload: Boolean = true, showToast: Boolean = true) {
        val normalized = when (profileId.trim().lowercase()) {
            "firefox", "edge", "opera", "chrome", "brave" -> profileId.trim().lowercase()
            else -> "firefox"
        }
        activeBrowserProfile = normalized
        isFirefoxProfile = normalized == "firefox"
        isBraveProfile = normalized == "brave"
        val prevSuppress = suppressingUiSync
        suppressingUiSync = true
        swFirefoxProfile.isChecked = isFirefoxProfile
        swBraveProfile.isChecked = isBraveProfile
        suppressingUiSync = prevSuppress
        updateBrowserProfileUi()
        saveBrowserViewPrefs()
        if (reload) {
            applyUserAgent()
        } else {
            webView.settings.userAgentString = currentUserAgent()
        }
        if (showToast) {
            toast("Browser: " + browserProfileLabel(normalized))
        }
    }

    private fun showSetBrowserDialog() {
        val ids = arrayOf("firefox", "edge", "opera", "chrome", "brave")
        val labels = arrayOf("Firefox", "Microsoft Edge", "Opera", "Google Chrome", "Brave")
        val checkedIdx = ids.indexOf(activeBrowserProfile).let { if (it >= 0) it else 0 }
        AlertDialog.Builder(this)
            .setTitle("Set Browser")
            .setSingleChoiceItems(labels, checkedIdx) { dialog, which ->
                dialog.dismiss()
                val chosen = ids.getOrElse(which) { "firefox" }
                if (chosen != activeBrowserProfile) {
                    selectBrowserProfile(chosen, reload = true, showToast = true)
                } else {
                    toast("Browser: " + browserProfileLabel(chosen))
                }
            }
            .setNegativeButton("Cancel", null)
            .show()
    }

    private fun injectActiveBrowserProfileScript() {
        val oscpuVal = if (isDesktopUa) "Windows NT 10.0; Win64; x64" else "Linux aarch64"
        val platformVal = if (isDesktopUa) "Windows" else "Android"
        val mobileFlag = if (isDesktopUa) "false" else "true"
        val js = when (activeBrowserProfile) {
            "firefox" -> "(function(){" +
                "try{" +
                "var def=function(obj,prop,val){try{Object.defineProperty(obj,prop,{configurable:true,get:function(){return val;}});}catch(e){}};" +
                "def(navigator,'vendor','');" +
                "def(navigator,'productSub','20100101');" +
                "def(navigator,'buildID','20181001000000');" +
                "def(navigator,'oscpu','" + oscpuVal + "');" +
                "def(navigator,'userAgentData',undefined);" +
                "def(navigator,'brave',undefined);" +
                "def(navigator,'webdriver',false);" +
                "}catch(e){}" +
                "})();"
            "brave" -> "(function(){" +
                "try{" +
                "var def=function(obj,prop,val){try{Object.defineProperty(obj,prop,{configurable:true,get:function(){return val;}});}catch(e){}};" +
                "def(navigator,'vendor','Google Inc.');" +
                "def(navigator,'brave',{isBrave:function(){return Promise.resolve(true);}});" +
                "def(navigator,'userAgentData',{brands:[{brand:'Chromium',version:'134'},{brand:'Not:A-Brand',version:'24'},{brand:'Brave',version:'134'}],mobile:" + mobileFlag + ",platform:'" + platformVal + "'});" +
                "def(navigator,'webdriver',false);" +
                "}catch(e){}" +
                "})();"
            "edge" -> "(function(){" +
                "try{" +
                "var def=function(obj,prop,val){try{Object.defineProperty(obj,prop,{configurable:true,get:function(){return val;}});}catch(e){}};" +
                "def(navigator,'vendor','Google Inc.');" +
                "def(navigator,'brave',undefined);" +
                "def(navigator,'userAgentData',{brands:[{brand:'Chromium',version:'134'},{brand:'Not:A-Brand',version:'24'},{brand:'Microsoft Edge',version:'134'}],mobile:" + mobileFlag + ",platform:'" + platformVal + "'});" +
                "def(navigator,'webdriver',false);" +
                "}catch(e){}" +
                "})();"
            "opera" -> "(function(){" +
                "try{" +
                "var def=function(obj,prop,val){try{Object.defineProperty(obj,prop,{configurable:true,get:function(){return val;}});}catch(e){}};" +
                "def(navigator,'vendor','Google Inc.');" +
                "def(navigator,'brave',undefined);" +
                "def(navigator,'userAgentData',{brands:[{brand:'Chromium',version:'133'},{brand:'Not:A-Brand',version:'24'},{brand:'Opera',version:'118'}],mobile:" + mobileFlag + ",platform:'" + platformVal + "'});" +
                "def(navigator,'webdriver',false);" +
                "}catch(e){}" +
                "})();"
            else -> "(function(){" +
                "try{" +
                "var def=function(obj,prop,val){try{Object.defineProperty(obj,prop,{configurable:true,get:function(){return val;}});}catch(e){}};" +
                "def(navigator,'vendor','Google Inc.');" +
                "def(navigator,'brave',undefined);" +
                "def(navigator,'userAgentData',{brands:[{brand:'Chromium',version:'134'},{brand:'Not:A-Brand',version:'24'},{brand:'Google Chrome',version:'134'}],mobile:" + mobileFlag + ",platform:'" + platformVal + "'});" +
                "def(navigator,'webdriver',false);" +
                "}catch(e){}" +
                "})();"
        }
        webView.evaluateJavascript(js, null)
    }

    private fun computeDesktopScalePercent(): Int {
        val dm = resources.displayMetrics
        val screenDp = (dm.widthPixels / dm.density).coerceAtLeast(320f)
        return ((screenDp / desktopWidthPx.toFloat()) * 100f).toInt().coerceIn(12, 220)
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun setupWebView() {
        val cm = CookieManager.getInstance()
        cm.setAcceptCookie(true)
        cm.setAcceptThirdPartyCookies(webView, true)

        webView.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            databaseEnabled = true
            cacheMode = WebSettings.LOAD_DEFAULT
            javaScriptCanOpenWindowsAutomatically = true
            setSupportMultipleWindows(false)
            useWideViewPort = true
            loadWithOverviewMode = true
            setSupportZoom(true)
            builtInZoomControls = true
            displayZoomControls = false
            textZoom = 100
            mixedContentMode = WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE
            userAgentString = currentUserAgent()
        }
        try {
            if (WebViewFeature.isFeatureSupported(WebViewFeature.REQUESTED_WITH_HEADER_ALLOW_LIST)) {
                WebSettingsCompat.setRequestedWithHeaderOriginAllowList(webView.settings, emptySet())
            }
        } catch (_: Throwable) {}
        webView.setInitialScale(if (isDesktopUa) computeDesktopScalePercent() else 0)
        updateUaButtonLabel()

        webView.addJavascriptInterface(WxJsBridge(), "WXAndroid")

        webView.webChromeClient = object : WebChromeClient() {
            override fun onProgressChanged(view: WebView?, newProgress: Int) {
                progressPage.visibility = if (newProgress in 1..99) View.VISIBLE else View.GONE
                progressPage.progress = newProgress
            }
        }

        webView.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest?): Boolean {
                val u = request?.url ?: return false
                val sch = u.scheme?.lowercase() ?: ""
                return sch != "http" && sch != "https"
            }

            override fun onReceivedError(
                view: WebView?,
                request: WebResourceRequest?,
                error: WebResourceError?
            ) {
                super.onReceivedError(view, request, error)
                if (request?.isForMainFrame == true) {
                    hasLoadedHomeUrl = false
                }
            }

            override fun onPageStarted(view: WebView?, url: String?, favicon: Bitmap?) {
                super.onPageStarted(view, url, favicon)
                if (!url.isNullOrBlank()) etUrl.setText(url)
                injectActiveBrowserProfileScript()
                if (isDesktopUa) {
                    webView.setInitialScale(computeDesktopScalePercent())
                    mainHandler.postDelayed({ injectDesktopViewportZoom() }, 250L)
                }
            }

            override fun onPageFinished(view: WebView?, url: String?) {
                super.onPageFinished(view, url)
                if (!url.isNullOrBlank()) etUrl.setText(url)
                injectActiveBrowserProfileScript()
                if (isDesktopUa) {
                    injectDesktopViewportZoom()
                    mainHandler.postDelayed({ injectDesktopViewportZoom() }, 500L)
                }
                if (isLicenseUnlocked) {
                    val host = Uri.parse(url ?: "").host?.lowercase() ?: ""
                    if (host.endsWith("instagram.com") || host.endsWith("facebook.com") || host.endsWith("meta.com")) {
                        captureCurrentPageLangFromWebView()
                        injectAutomationEngine()
                    }
                }
            }
        }

        btnSetBrowser.setOnClickListener {
            showSetBrowserDialog()
        }
        findViewById<ImageButton>(R.id.btnBack).setOnClickListener {
            if (webView.canGoBack()) webView.goBack()
        }
        findViewById<ImageButton>(R.id.btnForward).setOnClickListener {
            if (webView.canGoForward()) webView.goForward()
        }
        findViewById<ImageButton>(R.id.btnReload).setOnClickListener { webView.reload() }

        etUrl.setOnEditorActionListener { _, actionId, event ->
            if (actionId == EditorInfo.IME_ACTION_GO ||
                (event != null && event.keyCode == KeyEvent.KEYCODE_ENTER && event.action == KeyEvent.ACTION_DOWN)
            ) {
                navigateToUrl(etUrl.text.toString())
                true
            } else false
        }

        findViewById<Button>(R.id.btnNavSignup).setOnClickListener {
            webView.loadUrl(appendLangToInstagramUrl("https://www.instagram.com/accounts/emailsignup/", activeIgLang))
        }
        findViewById<Button>(R.id.btnNavHome).setOnClickListener {
            webView.loadUrl(appendLangToInstagramUrl("https://www.instagram.com/", activeIgLang))
        }
        btnQuickUa.setOnClickListener {
            isDesktopUa = true
            swDesktopUa.isChecked = isDesktopUa
            saveBrowserViewPrefs()
            applyUserAgent()
        }
        btnQuickZoomOut.setOnClickListener { adjustDesktopZoom(1) }
        btnQuickZoomIn.setOnClickListener { adjustDesktopZoom(-1) }
        btnQuickAllClear.setOnClickListener { wipeBrowserSession() }
    }

    private fun saveBrowserViewPrefs() {
        getSharedPreferences("wx_browser_prefs", Context.MODE_PRIVATE).edit()
            .putBoolean("wx-desktop-ua", isDesktopUa)
            .putString("wx-browser-profile", activeBrowserProfile)
            .putBoolean("wx-firefox-ua", isFirefoxProfile)
            .putBoolean("wx-brave-profile", isBraveProfile)
            .putInt("wx-desktop-width-v2", desktopWidthPx)
            .apply()
    }

    private fun adjustDesktopZoom(direction: Int) {
        if (!isDesktopUa) {
            if (direction < 0) {
                val factor = 1.18f
                mobileZoomScale = (mobileZoomScale * factor).coerceIn(0.60f, 2.50f)
                webView.zoomBy(factor)
                updateZoomLabel()
                toast("Zoom: " + (mobileZoomScale * 100f).toInt() + "%")
                return
            }
            if (mobileZoomScale > 1.05f) {
                val factor = 0.85f
                mobileZoomScale = maxOf(1.0f, mobileZoomScale * factor)
                webView.zoomBy(factor)
                updateZoomLabel()
                toast("Zoom: " + (mobileZoomScale * 100f).toInt() + "%")
                return
            }
            isDesktopUa = true
            swDesktopUa.isChecked = true
            desktopWidthPx = desktopWidthPx.coerceIn(220, 2400)
            updateZoomLabel()
            saveBrowserViewPrefs()
            applyUserAgent()
            toast("Desktop: " + computeDesktopScalePercent() + "%")
            return
        }
        val prevWidth = desktopWidthPx
        val stepPx = maxOf(50, (desktopWidthPx * 0.14f).toInt())
        val delta = if (direction > 0) stepPx else -stepPx
        desktopWidthPx = (desktopWidthPx + delta).coerceIn(220, 2400)
        val liveRatio = (prevWidth.toFloat() / desktopWidthPx.toFloat()).coerceIn(0.5f, 2.0f)
        if (kotlin.math.abs(liveRatio - 1.0f) > 0.01f) {
            webView.zoomBy(liveRatio)
        }
        updateZoomLabel()
        saveBrowserViewPrefs()
        webView.setInitialScale(computeDesktopScalePercent())
        injectDesktopViewportZoom()
        toast("Zoom: " + computeDesktopScalePercent() + "%")
    }

    private fun injectDesktopViewportZoom() {
        if (!isDesktopUa) return
        val dm = resources.displayMetrics
        val screenDp = (dm.widthPixels / dm.density).coerceAtLeast(320f)
        val scaleFloat = (screenDp / desktopWidthPx.toFloat()).coerceIn(0.12f, 2.20f)
        val scaleStr = String.format(java.util.Locale.US, "%.3f", scaleFloat)
        val targetW = desktopWidthPx
        val minW = if (targetW >= 540) targetW else 0
        val minWidthCssExpr = if (minW > 0) ("'" + minW + "px'") else "''"
        val js = "(function(){" +
            "try{" +
            "window.__wxDesktopZoomEnabled=true;" +
            "window.__wxTargetViewportW=" + targetW + ";" +
            "window.__wxDesktopVpContent='width=" + targetW + ", initial-scale=" + scaleStr + ", minimum-scale=0.10, maximum-scale=4.0, user-scalable=yes';" +
            "function applyVp(){" +
            "var head=document.head||document.getElementsByTagName('head')[0];" +
            "if(!head)return;" +
            "var vp=document.querySelector('meta[name=viewport]');" +
            "if(!vp){vp=document.createElement('meta');vp.setAttribute('name','viewport');head.appendChild(vp);}" +
            "if(vp.getAttribute('content')!==window.__wxDesktopVpContent){vp.setAttribute('content',window.__wxDesktopVpContent);}" +
            "if(document.documentElement){document.documentElement.style.minWidth=" + minWidthCssExpr + ";}" +
            "}" +
            "applyVp();" +
            "if(!window.__wxVpObserver&&document.head){" +
            "window.__wxVpObserver=new MutationObserver(function(){if(window.__wxDesktopZoomEnabled)applyVp();});" +
            "window.__wxVpObserver.observe(document.head,{childList:true,subtree:true,attributes:true});" +
            "}" +
            "}catch(e){}" +
            "})();"
        webView.evaluateJavascript(js, null)
    }

    private fun resetMobileViewportZoom() {
        val js = "(function(){try{window.__wxDesktopZoomEnabled=false;var vp=document.querySelector('meta[name=viewport]');if(vp)vp.setAttribute('content','width=device-width, initial-scale=1.0, minimum-scale=0.35, maximum-scale=4.0, user-scalable=yes');if(document.documentElement)document.documentElement.style.minWidth='';}catch(e){}})();"
        webView.evaluateJavascript(js, null)
    }

    private fun applyUserAgent() {
        mobileZoomScale = 1.0f
        webView.settings.userAgentString = currentUserAgent()
        webView.settings.useWideViewPort = true
        webView.settings.loadWithOverviewMode = true
        webView.setInitialScale(if (isDesktopUa) computeDesktopScalePercent() else 0)
        if (!isDesktopUa) resetMobileViewportZoom()
        updateUaButtonLabel()
        updateZoomLabel()
        webView.reload()
    }

    private fun updateUaButtonLabel() {
        btnQuickUa.text = if (isDesktopUa) "Desktop" else "Phone"
    }

    private fun updateZoomLabel() {
        val pct = if (isDesktopUa) computeDesktopScalePercent() else (mobileZoomScale * 100f).toInt()
        tvDesktopZoomVal.text = "Zoom (${pct}%)"
        tvQuickZoomBadge.text = "${pct}%"
    }

    private fun navigateToUrl(raw: String) {
        val trimmed = raw.trim()
        if (trimmed.isEmpty()) return
        val finalUrl = if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) trimmed else "https://$trimmed"
        webView.loadUrl(finalUrl)
    }

    private fun loadEngineJs(): String {
        val cached = engineScriptCache
        if (cached != null) return cached
        val loaded = assets.open("wx_engine.js").bufferedReader(Charsets.UTF_8).use { it.readText() }
        engineScriptCache = loaded
        return loaded
    }

    private fun injectAutomationEngine() {
        if (!isLicenseUnlocked) return
        try {
            val js = loadEngineJs()
            webView.evaluateJavascript(js, null)
            mainHandler.postDelayed({
                if (!isLicenseUnlocked) return@postDelayed
                lastVerifyResult?.let { lr ->
                    evalBridge("window.__wxAndroidBridge && window.__wxAndroidBridge.syncNativeLicense(" + JSONObject.quote(lr.toEngineSnapshotJson()) + ");")
                }
                val prefs = getSharedPreferences("wx_browser_prefs", Context.MODE_PRIVATE)
                val savedPw = prefs.getString("wx-common-password", "") ?: ""
                val initPatch = JSONObject()
                    .put("workflowMode", if (isAutoWorkflowMode) "auto" else "manual")
                    .put("autoNextAccount", autoNextAccount)
                    .put("autoSkipHuman", autoSkipHuman)
                if (savedPw.isNotEmpty()) {
                    initPatch.put("commonPassword", savedPw)
                }
                evalBridge("window.__wxAndroidBridge && window.__wxAndroidBridge.updateSettings(" + JSONObject.quote(initPatch.toString()) + ");")
            }, 120L)
        } catch (e: Exception) {
            toast("Engine load error: ${e.message}")
        }
    }

    private fun evalBridge(code: String) {
        mainHandler.post {
            try {
                webView.evaluateJavascript(code, null)
            } catch (_: Exception) {}
        }
    }

    private fun requireUnlocked(): Boolean {
        if (isLicenseUnlocked) return true
        openToolsAfterUnlock = true
        showLicenseGateUi(lastLicenseErrorMsg, showPopup = true)
        return false
    }

    private fun setPopupStatus(msg: String, isError: Boolean) {
        if (msg.isBlank()) {
            tvLicenseError.text = ""
            tvLicenseError.visibility = View.GONE
        } else {
            tvLicenseError.text = msg
            tvLicenseError.setTextColor(Color.parseColor(if (isError) "#F87171" else "#38BDF8"))
            tvLicenseError.visibility = View.VISIBLE
        }
    }

    private fun loadHomeUrlOnce() {
        if (!hasLoadedHomeUrl) {
            hasLoadedHomeUrl = true
            webView.loadUrl("https://www.instagram.com/accounts/emailsignup/")
        }
    }

    private fun applyBackdropLockEffect(locked: Boolean) {
        mainBrowserRoot.visibility = View.VISIBLE
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            mainBrowserRoot.setRenderEffect(
                if (locked) RenderEffect.createBlurEffect(28f, 28f, Shader.TileMode.CLAMP) else null
            )
            licensePopupOverlay.setBackgroundColor(Color.parseColor("#88020617"))
        } else {
            licensePopupOverlay.setBackgroundColor(Color.parseColor("#D9020617"))
        }
    }

    private fun openLicensePopup(statusMsg: String = lastLicenseErrorMsg, isError: Boolean = statusMsg.isNotBlank()) {
        menuOverlay.visibility = View.GONE
        welcomePopupOverlay.visibility = View.GONE
        applyBackdropLockEffect(true)
        btnCloseLicensePopup.visibility = if (isLicenseUnlocked) View.VISIBLE else View.GONE
        btnCancelLicensePopup.visibility = if (isLicenseUnlocked) View.VISIBLE else View.GONE
        (btnActivateLicense.layoutParams as? LinearLayout.LayoutParams)?.let { lp ->
            lp.marginStart = if (isLicenseUnlocked) (8 * resources.displayMetrics.density).toInt() else 0
            btnActivateLicense.layoutParams = lp
        }
        licensePopupOverlay.visibility = View.VISIBLE
        if (isCheckingSavedLicense) {
            btnActivateLicense.isEnabled = false
            btnActivateLicense.text = "Checking..."
            setPopupStatus("Checking saved license...", isError = false)
        } else {
            btnActivateLicense.isEnabled = true
            btnActivateLicense.text = "Activate License"
            setPopupStatus(statusMsg, isError = isError)
        }
    }

    private fun closeLicensePopup() {
        if (!isLicenseUnlocked) return
        openToolsAfterUnlock = false
        applyBackdropLockEffect(false)
        licensePopupOverlay.visibility = View.GONE
    }

    private fun initLicenseOnStartup() {
        val prefs = getSharedPreferences("wx_browser_prefs", Context.MODE_PRIVATE)
        val rawSaved = prefs.getString("igaf-license-key", "") ?: ""
        val savedKey = unwrapPrefString(rawSaved)
        if (savedKey != rawSaved) {
            prefs.edit().putString("igaf-license-key", savedKey).apply()
        }
        if (savedKey.isNotBlank()) {
            etLicenseKey.setText(savedKey)
            val cachedRaw = unwrapPrefString(prefs.getString("igaf-license-cache", "") ?: "")
            var warmUnlocked = false
            if (cachedRaw.startsWith("{")) {
                try {
                    val obj = JSONObject(cachedRaw)
                    val cValid = obj.optBoolean("valid", false)
                    val cKey = obj.optString("key", "").trim().uppercase()
                    val cExp = obj.optLong("expiresAtMs", 0L)
                    if (cValid && cKey == savedKey && cExp > System.currentTimeMillis()) {
                        val cDays = obj.optInt("planDays", 0)
                        val cHours = obj.optInt("planHours", 0)
                        val cRem = maxOf(0L, cExp - System.currentTimeMillis())
                        val warmRes = LicenseVerifyResult(
                            ok = true,
                            code = "OK",
                            message = "Active",
                            key = cKey,
                            planDays = cDays,
                            planHours = cHours,
                            expiresAtMs = cExp,
                            remainingMs = cRem,
                            remainingLabel = LicenseManager.formatRemaining(cRem)
                        )
                        warmUnlocked = true
                        applyNativeLicenseState(warmRes)
                    }
                } catch (_: Exception) {}
            }
            if (!warmUnlocked) {
                isCheckingSavedLicense = true
                openLicensePopup("Checking saved license...", isError = false)
            }
            bgExec.execute {
                val res = LicenseManager.verifyOrActivate(applicationContext, savedKey, false)
                mainHandler.post {
                    isCheckingSavedLicense = false
                    applyNativeLicenseState(res)
                }
            }
        } else {
            showLicenseGateUi("", showPopup = true)
        }
    }

    private fun applyNativeLicenseState(res: LicenseVerifyResult) {
        lastVerifyResult = if (res.ok) res else null
        isLicenseUnlocked = res.ok
        if (res.ok) {
            lastLicenseErrorMsg = ""
            applyBackdropLockEffect(false)
            licensePopupOverlay.visibility = View.GONE
            layoutMainTools.visibility = View.VISIBLE
            loadHomeUrlOnce()
            btnActivateLicense.isEnabled = true
            btnActivateLicense.text = "Activate License"
            setPopupStatus("", isError = false)
            tvToolbarMenuText.text = "Tools"
            val planTag = if (res.planHours > 0) "${res.planHours}H" else "${res.planDays}D"
            val rem = res.remainingLabel.ifBlank { LicenseManager.formatRemaining(res.remainingMs) }
            tvActiveBadge.text = "$planTag · $rem"
            tvLicenseHeader.text = "Active · $planTag · $rem"
            val curHost = Uri.parse(webView.url ?: "").host?.lowercase() ?: ""
            if (curHost.endsWith("instagram.com") || curHost.endsWith("facebook.com")) {
                injectAutomationEngine()
            }
            if (openToolsAfterUnlock) {
                openToolsAfterUnlock = false
                menuOverlay.visibility = View.VISIBLE
                evalBridge("window.__wxAndroidBridge && window.__wxAndroidBridge.pushState();")
            } else {
                showWelcomePopupIfNeeded()
            }
        } else {
            showLicenseGateUi(res.message, showPopup = true)
        }
        evalBridge("window.__wxAndroidBridge && window.__wxAndroidBridge.syncNativeLicense(" + JSONObject.quote(res.toEngineSnapshotJson()) + ");")
    }

    private fun showLicenseGateUi(errMsg: String, showPopup: Boolean = true) {
        isLicenseUnlocked = false
        lastVerifyResult = null
        lastLicenseErrorMsg = errMsg
        menuOverlay.visibility = View.GONE
        welcomePopupOverlay.visibility = View.GONE
        tvToolbarMenuText.text = "🔒 Tools"
        tvLicenseHeader.text = "Locked"
        if (showPopup) {
            openLicensePopup(errMsg, isError = errMsg.isNotBlank())
        } else {
            applyBackdropLockEffect(true)
            licensePopupOverlay.visibility = View.VISIBLE
            setPopupStatus(errMsg, isError = errMsg.isNotBlank())
        }
    }

    private fun normalizeIgLangParam(raw: String?): String {
        val clean = (raw ?: "").trim().replace("\"", "").replace("'", "").replace("_", "-").lowercase()
        if (clean.isBlank() || clean == "null" || clean == "undefined" || clean == "auto") return ""
        return if (Regex("^[a-z]{2,3}(-[a-z0-9]{2,4})?$").matches(clean)) clean else ""
    }

    private fun extractLangFromUrl(url: String?): String {
        if (url.isNullOrBlank()) return ""
        return try {
            normalizeIgLangParam(Uri.parse(url).getQueryParameter("hl"))
        } catch (_: Exception) {
            ""
        }
    }

    private fun appendLangToInstagramUrl(baseUrl: String, lang: String): String {
        val cleanLang = normalizeIgLangParam(lang)
        if (cleanLang.isBlank() || !baseUrl.lowercase().contains("instagram.com")) return baseUrl
        return try {
            val uri = Uri.parse(baseUrl)
            if (!uri.getQueryParameter("hl").isNullOrBlank()) baseUrl
            else uri.buildUpon().appendQueryParameter("hl", cleanLang).build().toString()
        } catch (_: Exception) {
            baseUrl
        }
    }

    private fun captureCurrentPageLangFromWebView(onReady: ((String) -> Unit)? = null) {
        val urlLang = extractLangFromUrl(webView.url)
        if (urlLang.isNotBlank()) activeIgLang = urlLang
        try {
            webView.evaluateJavascript(
                "(function(){try{var p=new URLSearchParams(location.search||'').get('hl');if(p)return p;var ss=document.querySelectorAll('select');for(var i=0;i<ss.length;i++){if(ss[i].options&&ss[i].options.length>=15&&ss[i].value)return ss[i].value;}return (document.documentElement&&document.documentElement.lang)||'';}catch(e){return '';}})();"
            ) { res ->
                val detected = normalizeIgLangParam(res)
                if (detected.isNotBlank()) {
                    activeIgLang = detected
                }
                onReady?.invoke(activeIgLang)
            }
        } catch (_: Exception) {
            onReady?.invoke(activeIgLang)
        }
    }

    private fun clearSessionCookiesPreservingLang(onDone: (() -> Unit)? = null) {
        val cm = CookieManager.getInstance()
        val preserved = mutableListOf<String>()
        try {
            val raw = cm.getCookie("https://www.instagram.com") ?: ""
            raw.split(";").forEach { part ->
                val trimmed = part.trim()
                val eq = trimmed.indexOf('=')
                if (eq > 0) {
                    val k = trimmed.substring(0, eq).trim().lowercase()
                    if (k == "ig_lang" || k == "locale" || k == "lang") {
                        preserved.add(trimmed)
                    }
                }
            }
        } catch (_: Exception) {}
        cm.removeAllCookies {
            try {
                preserved.forEach { kv ->
                    cm.setCookie("https://www.instagram.com", "$kv; Domain=.instagram.com; Path=/; Secure")
                }
                if (activeIgLang.isNotBlank() && preserved.none { it.lowercase().startsWith("ig_lang=") }) {
                    cm.setCookie("https://www.instagram.com", "ig_lang=$activeIgLang; Domain=.instagram.com; Path=/; Secure")
                }
                cm.flush()
            } catch (_: Exception) {}
            onDone?.invoke()
        }
    }

    private fun wipeBrowserSession() {
        captureCurrentPageLangFromWebView { lang ->
            clearSessionCookiesPreservingLang {
                mainHandler.post {
                    WebStorage.getInstance().deleteAllData()
                    webView.clearCache(true)
                    webView.clearHistory()
                    webView.clearFormData()
                    webView.evaluateJavascript("try{localStorage.clear();sessionStorage.clear();}catch(e){}", null)
                    webView.loadUrl(appendLangToInstagramUrl("https://www.instagram.com/accounts/emailsignup/", lang))
                    toast("All browser data cleared")
                }
            }
        }
    }

    private fun toggleMenu(open: Boolean) {
        if (open) {
            if (!isLicenseUnlocked) {
                openToolsAfterUnlock = true
                openLicensePopup(lastLicenseErrorMsg, isError = lastLicenseErrorMsg.isNotBlank())
                return
            }
            licensePopupOverlay.visibility = View.GONE
            layoutMainTools.visibility = View.VISIBLE
            menuOverlay.visibility = View.VISIBLE
            evalBridge("window.__wxAndroidBridge && window.__wxAndroidBridge.pushState();")
        } else {
            menuOverlay.visibility = View.GONE
        }
    }

    private fun switchMenuTab(tab: String) {
        if (!requireUnlocked()) return
        currentMenuTab = tab
        paneRun.visibility = if (tab == "run") View.VISIBLE else View.GONE
        pane2fa.visibility = if (tab == "2fa") View.VISIBLE else View.GONE
        paneBrowser.visibility = if (tab == "browser") View.VISIBLE else View.GONE
        paneSaved.visibility = if (tab == "saved") View.VISIBLE else View.GONE

        val map = mapOf(
            "run" to tabBtnRun,
            "2fa" to tabBtn2fa,
            "browser" to tabBtnBrowser,
            "saved" to tabBtnSaved
        )
        map.forEach { (k, btn) ->
            btn.backgroundTintList = ColorStateList.valueOf(if (k == tab) Color.parseColor("#0EA5E9") else Color.parseColor("#1E293B"))
        }
    }

    private fun setupMenuListeners() {
        findViewById<View>(R.id.btnOpenMenu).setOnClickListener { toggleMenu(true) }
        findViewById<Button>(R.id.btnCloseMenu).setOnClickListener { toggleMenu(false) }
        menuOverlay.setOnClickListener { toggleMenu(false) }
        btnCloseLicensePopup.setOnClickListener { closeLicensePopup() }
        btnCancelLicensePopup.setOnClickListener { closeLicensePopup() }
        licensePopupOverlay.setOnClickListener { if (isLicenseUnlocked) closeLicensePopup() }
        btnContactBuyLicense.setOnClickListener {
            try {
                startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(CONTACT_URL)))
            } catch (_: Exception) {
                toast("Unable to open contact link")
            }
        }

        val copyToolsFn = {
            copyClipboard(LicenseManager.getOrCreateDeviceId(this))
            toast("Tools ID copied")
        }
        findViewById<Button>(R.id.btnCopyDeviceId).setOnClickListener { copyToolsFn() }
        findViewById<Button>(R.id.btnCopyActiveToolsId).setOnClickListener { copyToolsFn() }

        btnActivateLicense.setOnClickListener {
            val entered = unwrapPrefString(etLicenseKey.text.toString()).trim().uppercase()
            if (entered.isBlank()) {
                setPopupStatus("Enter your WXM-... license key.", isError = true)
                return@setOnClickListener
            }
            btnActivateLicense.isEnabled = false
            btnActivateLicense.text = "Verifying..."
            setPopupStatus("Activating license...", isError = false)
            bgExec.execute {
                val res = LicenseManager.verifyOrActivate(applicationContext, entered, true)
                mainHandler.post {
                    btnActivateLicense.isEnabled = true
                    btnActivateLicense.text = "Activate License"
                    applyNativeLicenseState(res)
                    if (res.ok) toast("License Activated! Tools Unlocked.")
                }
            }
        }

        findViewById<Button>(R.id.btnSwitchLicense).setOnClickListener {
            val prefs = getSharedPreferences("wx_browser_prefs", Context.MODE_PRIVATE)
            prefs.edit().remove("igaf-license-key").remove("igaf-license-cache").apply()
            etLicenseKey.setText("")
            evalBridge("window.__wxAndroidBridge && window.__wxAndroidBridge.switchLicense();")
            openToolsAfterUnlock = true
            showLicenseGateUi("Enter your WXM-... license key.", showPopup = true)
        }

        tabBtnRun.setOnClickListener { switchMenuTab("run") }
        tabBtn2fa.setOnClickListener { switchMenuTab("2fa") }
        tabBtnBrowser.setOnClickListener { switchMenuTab("browser") }
        tabBtnSaved.setOnClickListener { switchMenuTab("saved") }

        btnModeManual.setOnClickListener {
            if (!requireUnlocked()) return@setOnClickListener
            val currentTxt = etAccountInput.text?.toString() ?: ""
            val editor = getSharedPreferences("wx_browser_prefs", Context.MODE_PRIVATE).edit()
            if (isAutoWorkflowMode) {
                autoListText = currentTxt
                editor.putString("wx-list-auto", currentTxt)
            } else {
                manualListText = currentTxt
                editor.putString("wx-list-manual", currentTxt)
            }
            editor.putString("wx-workflow-mode", "manual").apply()
            etAccountInput.clearFocus()
            applyWorkflowModeUi(false)
            evalBridge("window.__wxAndroidBridge && window.__wxAndroidBridge.setWorkflowMode('manual');")
        }
        btnModeAuto.setOnClickListener {
            if (!requireUnlocked()) return@setOnClickListener
            val currentTxt = etAccountInput.text?.toString() ?: ""
            val editor = getSharedPreferences("wx_browser_prefs", Context.MODE_PRIVATE).edit()
            if (isAutoWorkflowMode) {
                autoListText = currentTxt
                editor.putString("wx-list-auto", currentTxt)
            } else {
                manualListText = currentTxt
                editor.putString("wx-list-manual", currentTxt)
            }
            editor.putString("wx-workflow-mode", "auto").apply()
            etAccountInput.clearFocus()
            applyWorkflowModeUi(true)
            evalBridge("window.__wxAndroidBridge && window.__wxAndroidBridge.setWorkflowMode('auto');")
        }
        swAutoNextAccount.setOnCheckedChangeListener { _, checked ->
            autoNextAccount = checked
            getSharedPreferences("wx_browser_prefs", Context.MODE_PRIVATE).edit().putBoolean("wx-auto-next-account", checked).apply()
            if (!suppressingUiSync && isLicenseUnlocked) sendSettingsPatch(JSONObject().put("autoNextAccount", checked))
        }
        swHumanAutoSkip.setOnCheckedChangeListener { _, checked ->
            autoSkipHuman = checked
            getSharedPreferences("wx_browser_prefs", Context.MODE_PRIVATE).edit().putBoolean("wx-auto-skip-human", checked).apply()
            if (!suppressingUiSync && isLicenseUnlocked) sendSettingsPatch(JSONObject().put("autoSkipHuman", checked))
        }
        btnHumanContinueNext.setOnClickListener {
            humanPromptOverlay.visibility = View.GONE
            if (!requireUnlocked()) return@setOnClickListener
            if (humanPromptRemaining > 0) {
                evalBridge("window.__wxAndroidBridge && window.__wxAndroidBridge.resolveHumanPrompt(true);")
                toast("Logging out & starting next mail...")
            } else {
                evalBridge("window.__wxAndroidBridge && window.__wxAndroidBridge.resolveHumanPrompt(false);")
                clearSessionCookiesPreservingLang {
                    mainHandler.post {
                        webView.loadUrl(appendLangToInstagramUrl("https://www.instagram.com/accounts/emailsignup/", activeIgLang))
                    }
                }
                toast("Logged out — no more Hotmails left")
            }
        }
        btnHumanStop.setOnClickListener {
            humanPromptOverlay.visibility = View.GONE
            evalBridge("window.__wxAndroidBridge && window.__wxAndroidBridge.resolveHumanPrompt(false);")
            toast("Stopped on Human Verification")
        }
        btnUploadMailTxt.setOnClickListener {
            if (requireUnlocked()) pickMailFileLauncher.launch(arrayOf("text/plain", "*/*"))
        }

        etAccountInput.addTextChangedListener(object : TextWatcher {
            override fun beforeTextChanged(s: CharSequence?, start: Int, count: Int, after: Int) {}
            override fun onTextChanged(s: CharSequence?, start: Int, before: Int, count: Int) {}
            override fun afterTextChanged(s: Editable?) {
                if (suppressingUiSync || !isLicenseUnlocked) return
                val txt = s?.toString() ?: ""
                if (isAutoWorkflowMode) {
                    autoListText = txt
                    getSharedPreferences("wx_browser_prefs", Context.MODE_PRIVATE).edit().putString("wx-list-auto", txt).apply()
                } else {
                    manualListText = txt
                    getSharedPreferences("wx_browser_prefs", Context.MODE_PRIVATE).edit().putString("wx-list-manual", txt).apply()
                }
                evalBridge("window.__wxAndroidBridge && window.__wxAndroidBridge.setListText(" + JSONObject.quote(txt) + ");")
            }
        })

        findViewById<Button>(R.id.btnStartRun).setOnClickListener {
            if (!requireUnlocked()) return@setOnClickListener
            etAccountInput.clearFocus()
            val txt = etAccountInput.text.toString()
            val pwTxt = etCustomPw.text.toString()
            getSharedPreferences("wx_browser_prefs", Context.MODE_PRIVATE).edit()
                .putString("wx-common-password", pwTxt)
                .putString("wx-workflow-mode", if (isAutoWorkflowMode) "auto" else "manual")
                .putBoolean("wx-auto-next-account", autoNextAccount)
                .putBoolean("wx-auto-skip-human", autoSkipHuman)
                .apply()
            val curUrl = webView.url ?: ""
            val cm = CookieManager.getInstance()
            val existingIgCookies = cm.getCookie("https://www.instagram.com") ?: ""
            val hasLoggedInSession = existingIgCookies.contains("sessionid=") || existingIgCookies.contains("ds_user_id=")
            val isOnAuthRoute = curUrl.contains("/accounts/emailsignup") ||
                curUrl.contains("/accounts/signup") ||
                curUrl.contains("/accounts/login")
            val needCleanReload = swAutoClearSession.isChecked &&
                !curUrl.contains("accountscenter.instagram.com") &&
                (hasLoggedInSession || !isOnAuthRoute)
            val runPatchJson = JSONObject()
                .put("commonPassword", pwTxt)
                .put("workflowMode", if (isAutoWorkflowMode) "auto" else "manual")
                .put("autoNextAccount", autoNextAccount)
                .put("autoSkipHuman", autoSkipHuman)
                .toString()
            val startBridgeJs = "window.__wxAndroidBridge && (window.__wxAndroidBridge.updateSettings(" +
                JSONObject.quote(runPatchJson) +
                "), window.__wxAndroidBridge.startRun(" + JSONObject.quote(txt) + "));"
            if (needCleanReload) {
                captureCurrentPageLangFromWebView { lang ->
                    evalBridge(startBridgeJs)
                    clearSessionCookiesPreservingLang {
                        mainHandler.post {
                            webView.loadUrl(appendLangToInstagramUrl("https://www.instagram.com/accounts/emailsignup/", lang))
                        }
                    }
                }
            } else {
                captureCurrentPageLangFromWebView()
                if (!curUrl.contains("instagram.com")) {
                    webView.loadUrl(appendLangToInstagramUrl("https://www.instagram.com/accounts/emailsignup/", activeIgLang))
                }
                evalBridge(startBridgeJs)
            }
            toggleMenu(false)
        }
        findViewById<Button>(R.id.btnStopRun).setOnClickListener {
            if (requireUnlocked()) evalBridge("window.__wxAndroidBridge && window.__wxAndroidBridge.stopRun();")
        }
        findViewById<Button>(R.id.btnRunLogout).setOnClickListener {
            if (!requireUnlocked()) return@setOnClickListener
            evalBridge("window.__wxAndroidBridge && window.__wxAndroidBridge.triggerLogout();")
            toggleMenu(false)
        }
        findViewById<Button>(R.id.btnRunClear).setOnClickListener {
            if (!requireUnlocked()) return@setOnClickListener
            if (isAutoWorkflowMode) {
                autoListText = ""
                getSharedPreferences("wx_browser_prefs", Context.MODE_PRIVATE).edit().putString("wx-list-auto", "").apply()
            } else {
                manualListText = ""
                getSharedPreferences("wx_browser_prefs", Context.MODE_PRIVATE).edit().putString("wx-list-manual", "").apply()
            }
            etAccountInput.clearFocus()
            suppressingUiSync = true
            etAccountInput.setText("")
            suppressingUiSync = false
            tvQueueCount.visibility = View.GONE
            evalBridge("window.__wxAndroidBridge && window.__wxAndroidBridge.clearAll();")
        }
        btnRunCookiesToggle.setOnClickListener {
            if (!requireUnlocked()) return@setOnClickListener
            val next = !swSaveCookies.isChecked
            swSaveCookies.isChecked = next
            sendSettingsPatch(JSONObject().put("saveCookies", next))
        }

        swAutoTotp.setOnCheckedChangeListener { _, checked ->
            if (!suppressingUiSync && isLicenseUnlocked) sendSettingsPatch(JSONObject().put("autoTotp", checked))
        }
        swSave2fa.setOnCheckedChangeListener { _, checked ->
            if (!suppressingUiSync && isLicenseUnlocked) sendSettingsPatch(JSONObject().put("save2fa", checked))
        }
        findViewById<Button>(R.id.btnCopy2faKey).setOnClickListener {
            if (!requireUnlocked()) return@setOnClickListener
            val k = etLast2faKey.text.toString().trim()
            if (k.isNotBlank()) {
                copyClipboard(k)
                toast("2FA key copied")
            }
        }

        btnLoAuto.setOnClickListener { if (requireUnlocked()) sendSettingsPatch(JSONObject().put("logoutMode", "auto_logout")) }
        btnLoManual.setOnClickListener { if (requireUnlocked()) sendSettingsPatch(JSONObject().put("logoutMode", "manual_logout")) }
        btnLoFill.setOnClickListener { if (requireUnlocked()) sendSettingsPatch(JSONObject().put("logoutMode", "auto_fill")) }

        swSaveCookies.setOnCheckedChangeListener { _, c -> if (!suppressingUiSync && isLicenseUnlocked) sendSettingsPatch(JSONObject().put("saveCookies", c)) }
        swSaveAccounts.setOnCheckedChangeListener { _, c -> if (!suppressingUiSync && isLicenseUnlocked) sendSettingsPatch(JSONObject().put("saveAccounts", c)) }
        swSaveEmail.setOnCheckedChangeListener { _, c -> if (!suppressingUiSync && isLicenseUnlocked) sendSettingsPatch(JSONObject().put("saveEmail", c)) }
        swRandomPw.setOnCheckedChangeListener { _, c -> if (!suppressingUiSync && isLicenseUnlocked) sendSettingsPatch(JSONObject().put("randomPassword", c)) }
        swDesktopUa.setOnCheckedChangeListener { _, _ ->
            val enforced = true
            if (swDesktopUa.isChecked != enforced) swDesktopUa.isChecked = enforced
            if (isDesktopUa != enforced) {
                isDesktopUa = enforced
                saveBrowserViewPrefs()
                applyUserAgent()
            }
        }
        btnSettingsSetBrowser.setOnClickListener {
            showSetBrowserDialog()
        }
        swFirefoxProfile.setOnCheckedChangeListener { _, checked ->
            if (suppressingUiSync) return@setOnCheckedChangeListener
            selectBrowserProfile(if (checked) "firefox" else "chrome", reload = true, showToast = true)
        }
        swBraveProfile.setOnCheckedChangeListener { _, checked ->
            if (suppressingUiSync) return@setOnCheckedChangeListener
            selectBrowserProfile(if (checked) "brave" else "chrome", reload = true, showToast = true)
        }
        swAutoClearSession.setOnCheckedChangeListener { _, checked ->
            getSharedPreferences("wx_browser_prefs", Context.MODE_PRIVATE).edit()
                .putBoolean("wx-auto-clear-session", checked)
                .apply()
        }
        btnMenuZoomOut.setOnClickListener { adjustDesktopZoom(1) }
        btnMenuZoomIn.setOnClickListener { adjustDesktopZoom(-1) }

        etCustomPw.addTextChangedListener(object : TextWatcher {
            override fun beforeTextChanged(s: CharSequence?, start: Int, count: Int, after: Int) {}
            override fun onTextChanged(s: CharSequence?, start: Int, before: Int, count: Int) {}
            override fun afterTextChanged(s: Editable?) {
                val pw = s?.toString() ?: ""
                getSharedPreferences("wx_browser_prefs", Context.MODE_PRIVATE).edit()
                    .putString("wx-common-password", pw)
                    .apply()
                if (!suppressingUiSync && isLicenseUnlocked) sendSettingsPatch(JSONObject().put("commonPassword", pw))
            }
        })
        etDob.addTextChangedListener(object : TextWatcher {
            override fun beforeTextChanged(s: CharSequence?, start: Int, count: Int, after: Int) {}
            override fun onTextChanged(s: CharSequence?, start: Int, before: Int, count: Int) {}
            override fun afterTextChanged(s: Editable?) {
                if (!suppressingUiSync && isLicenseUnlocked) sendSettingsPatch(JSONObject().put("dob", s?.toString() ?: ""))
            }
        })

        findViewById<Button>(R.id.btnCopyLiveCookies).setOnClickListener {
            if (requireUnlocked()) evalBridge("window.__wxAndroidBridge && window.__wxAndroidBridge.fetchCookiesNow();")
        }
        findViewById<Button>(R.id.btnWipeBrowserSession).setOnClickListener { wipeBrowserSession() }

        btnVaultSavedTab.setOnClickListener {
            if (!requireUnlocked()) return@setOnClickListener
            currentVaultKind = "saved"
            refreshVaultPreviewUi()
        }
        btnVaultFailedTab.setOnClickListener {
            if (!requireUnlocked()) return@setOnClickListener
            currentVaultKind = "failed"
            refreshVaultPreviewUi()
        }
        findViewById<Button>(R.id.btnVaultCopy).setOnClickListener {
            if (requireUnlocked()) evalBridge("window.__wxAndroidBridge && window.__wxAndroidBridge.copyVault(" + JSONObject.quote(currentVaultKind) + ");")
        }
        findViewById<Button>(R.id.btnExportCsv).setOnClickListener {
            if (requireUnlocked()) evalBridge("window.__wxAndroidBridge && window.__wxAndroidBridge.exportVault(" + JSONObject.quote(currentVaultKind) + ", 'csv');")
        }
        findViewById<Button>(R.id.btnExportTxt).setOnClickListener {
            if (requireUnlocked()) evalBridge("window.__wxAndroidBridge && window.__wxAndroidBridge.exportVault(" + JSONObject.quote(currentVaultKind) + ", 'txt');")
        }
        findViewById<Button>(R.id.btnVaultRestore).setOnClickListener {
            if (requireUnlocked()) evalBridge("window.__wxAndroidBridge && window.__wxAndroidBridge.restoreVault(" + JSONObject.quote(currentVaultKind) + ");")
        }
        findViewById<Button>(R.id.btnVaultClear).setOnClickListener {
            if (requireUnlocked()) evalBridge("window.__wxAndroidBridge && window.__wxAndroidBridge.clearVault(" + JSONObject.quote(currentVaultKind) + ");")
        }
    }

    private fun sendSettingsPatch(patch: JSONObject) {
        if (!isLicenseUnlocked) return
        evalBridge("window.__wxAndroidBridge && window.__wxAndroidBridge.updateSettings(" + JSONObject.quote(patch.toString()) + ");")
    }

    private fun refreshVaultPreviewUi() {
        btnVaultSavedTab.backgroundTintList = ColorStateList.valueOf(if (currentVaultKind == "saved") Color.parseColor("#059669") else Color.parseColor("#1E293B"))
        btnVaultFailedTab.backgroundTintList = ColorStateList.valueOf(if (currentVaultKind == "failed") Color.parseColor("#DC2626") else Color.parseColor("#1E293B"))
        etVaultPreview.setText(if (currentVaultKind == "saved") lastSavedText else lastFailedText)
    }

    private fun copyClipboard(txt: String) {
        val cm = getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
        cm.setPrimaryClip(ClipData.newPlainText("WHITE X", txt))
    }

    private fun toast(msg: String) {
        mainHandler.post { Toast.makeText(this, msg, Toast.LENGTH_SHORT).show() }
    }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        if (!isLicenseUnlocked || licensePopupOverlay.visibility == View.VISIBLE) {
            if (isLicenseUnlocked) closeLicensePopup() else finish()
        } else if (humanPromptOverlay.visibility == View.VISIBLE) {
            humanPromptOverlay.visibility = View.GONE
            evalBridge("window.__wxAndroidBridge && window.__wxAndroidBridge.resolveHumanPrompt(false);")
        } else if (welcomePopupOverlay.visibility == View.VISIBLE) {
            welcomePopupOverlay.visibility = View.GONE
        } else if (menuOverlay.visibility == View.VISIBLE) {
            toggleMenu(false)
        } else if (webView.canGoBack()) {
            webView.goBack()
        } else {
            super.onBackPressed()
        }
    }

    inner class WxJsBridge {
        @JavascriptInterface
        fun getDeviceId(): String = LicenseManager.getOrCreateDeviceId(applicationContext)

        @JavascriptInterface
        fun getInstagramCookies(): String {
            if (!isLicenseUnlocked) return ""
            val cm = CookieManager.getInstance()
            val a = cm.getCookie("https://www.instagram.com") ?: ""
            val b = cm.getCookie("https://accountscenter.instagram.com") ?: ""
            return listOf(a, b).filter { it.isNotBlank() }.joinToString("; ")
        }

        @JavascriptInterface
        fun setActiveInstagramLang(lang: String) {
            val clean = normalizeIgLangParam(lang)
            if (clean.isNotBlank()) activeIgLang = clean
        }

        @JavascriptInterface
        fun clearSessionCookies() {
            if (!isLicenseUnlocked) return
            mainHandler.post {
                try {
                    clearSessionCookiesPreservingLang {
                        mainHandler.post {
                            try { WebStorage.getInstance().deleteAllData() } catch (_: Exception) {}
                        }
                    }
                } catch (_: Exception) {}
            }
        }

        @JavascriptInterface
        fun copyToClipboard(text: String) {
            if (!isLicenseUnlocked) return
            copyClipboard(text)
        }

        @JavascriptInterface
        fun exportTextFile(filename: String, mimeType: String, content: String) {
            if (!isLicenseUnlocked) return
            mainHandler.post {
                val ok = VaultExporter.shareExportFile(this@MainActivity, filename, mimeType, content)
                if (!ok) toast("Export failed")
            }
        }

        @JavascriptInterface
        fun storageGet(keysJson: String): String {
            val prefs = getSharedPreferences("wx_browser_prefs", Context.MODE_PRIVATE)
            val out = JSONObject()
            try {
                val arr = JSONArray(keysJson)
                for (i in 0 until arr.length()) {
                    val k = arr.optString(i, "")
                    if (k.isNotBlank() && prefs.contains(k)) {
                        out.put(k, prefs.getString(k, "") ?: "")
                    }
                }
            } catch (_: Exception) {}
            return out.toString()
        }

        @JavascriptInterface
        fun storageSet(objJson: String) {
            val prefs = getSharedPreferences("wx_browser_prefs", Context.MODE_PRIVATE).edit()
            try {
                val obj = JSONObject(objJson)
                val it = obj.keys()
                while (it.hasNext()) {
                    val k = it.next()
                    prefs.putString(k, obj.optString(k, ""))
                }
            } catch (_: Exception) {}
            prefs.apply()
        }

        @JavascriptInterface
        fun storageRemove(keysJson: String) {
            val prefs = getSharedPreferences("wx_browser_prefs", Context.MODE_PRIVATE).edit()
            try {
                val arr = JSONArray(keysJson)
                for (i in 0 until arr.length()) {
                    val k = arr.optString(i, "")
                    if (k.isNotBlank()) prefs.remove(k)
                }
            } catch (_: Exception) {}
            prefs.apply()
        }

        @JavascriptInterface
        fun sendMessageAsync(reqId: String, payloadJson: String) {
            bgExec.execute {
                val respStr = try {
                    val msg = JSONObject(payloadJson)
                    when (msg.optString("type", "")) {
                        "WX_API_CALL" -> {
                            JSONObject().put("ok", false).put("code", "OFFLINE_MODE").put("message", "Server API URL not configured.").toString()
                        }
                        "IG_LICENSE_CHECK" -> {
                            val res = LicenseManager.verifyOrActivate(
                                applicationContext,
                                msg.optString("key", ""),
                                msg.optBoolean("allowActivate", false)
                            )
                            val obj = JSONObject()
                            obj.put("ok", res.ok)
                            obj.put("code", res.code)
                            obj.put("message", res.message)
                            obj.put("key", res.key)
                            obj.put("targetPlatform", "mobile")
                            obj.put("planDays", res.planDays)
                            obj.put("planHours", res.planHours)
                            obj.put("expiresAtMs", res.expiresAtMs)
                            obj.put("remainingMs", res.remainingMs)
                            obj.put("remainingLabel", res.remainingLabel)
                            mainHandler.post { applyNativeLicenseState(res) }
                            obj.toString()
                        }
                        "WX_MAIL_FETCH" -> {
                            if (!isLicenseUnlocked) JSONObject().put("ok", false).put("error", "License locked").toString()
                            else MailFetcher.fetchInbox(msg.optJSONObject("entry"))
                        }
                        "IG_FETCH_ALL_COOKIES" -> {
                            if (!isLicenseUnlocked) {
                                JSONObject().put("ok", false).put("cookies", "").put("cookieString", "").put("count", 0).toString()
                            } else {
                                val ck = getInstagramCookies()
                                val cnt = if (ck.isBlank()) 0 else ck.split(";").count { it.isNotBlank() }
                                JSONObject().put("ok", ck.isNotBlank()).put("cookies", ck).put("cookieString", ck).put("count", cnt).toString()
                            }
                        }
                        "IG_COPY_CLIPBOARD" -> {
                            if (isLicenseUnlocked) copyClipboard(msg.optString("text", ""))
                            JSONObject().put("ok", isLicenseUnlocked).toString()
                        }
                        else -> JSONObject().put("ok", true).toString()
                    }
                } catch (e: Exception) {
                    JSONObject().put("ok", false).put("error", e.message ?: "Error").toString()
                }
                evalBridge("window.__wxAndroidResolveNative && window.__wxAndroidResolveNative(" + JSONObject.quote(reqId) + "," + JSONObject.quote(respStr) + ");")
            }
        }

        @JavascriptInterface
        fun onHumanVerification(infoJson: String) {
            mainHandler.post {
                try {
                    val info = JSONObject(infoJson)
                    val email = info.optString("email", "")
                    val rem = info.optInt("remainingCount", 0)
                    humanPromptRemaining = rem
                    val mailLabel = if (email.isNotBlank()) email else "this account"
                    tvHumanPromptMsg.text = if (rem > 0) {
                        "Human verification detected on $mailLabel.\n$rem Hotmail(s) remaining in queue. Logout and continue to the next account?"
                    } else {
                        "Human verification detected on $mailLabel.\nNo more Hotmails remaining in queue."
                    }
                    btnHumanContinueNext.text = if (rem > 0) "▶ Continue Next" else "Logout & Reset"
                    menuOverlay.visibility = View.GONE
                    humanPromptOverlay.visibility = View.VISIBLE
                } catch (_: Exception) {}
            }
        }

        @JavascriptInterface
        fun onEngineState(snapshotJson: String) {
            mainHandler.post {
                try {
                    val s = JSONObject(snapshotJson)
                    suppressingUiSync = true
                    tvEngineStatus.text = s.optString("statusLabel", "Ready")

                    val wf = s.optString("workflowMode", "manual")
                    val isAuto = wf == "auto"
                    if (s.has("manualListText")) {
                        manualListText = s.optString("manualListText", "")
                        getSharedPreferences("wx_browser_prefs", Context.MODE_PRIVATE).edit().putString("wx-list-manual", manualListText).apply()
                    }
                    if (s.has("autoListText")) {
                        autoListText = s.optString("autoListText", "")
                        getSharedPreferences("wx_browser_prefs", Context.MODE_PRIVATE).edit().putString("wx-list-auto", autoListText).apply()
                    }
                    val activeKey = if (isAuto) "autoListText" else "manualListText"
                    val incomingList = if (s.has(activeKey)) s.optString(activeKey, "") else s.optString("listText", "")
                    if (!etAccountInput.hasFocus() || incomingList.isEmpty()) {
                        if (isAuto) {
                            autoListText = incomingList
                            getSharedPreferences("wx_browser_prefs", Context.MODE_PRIVATE).edit().putString("wx-list-auto", incomingList).apply()
                        } else {
                            manualListText = incomingList
                            getSharedPreferences("wx_browser_prefs", Context.MODE_PRIVATE).edit().putString("wx-list-manual", incomingList).apply()
                        }
                    }
                    applyWorkflowModeUi(isAuto)
                    getSharedPreferences("wx_browser_prefs", Context.MODE_PRIVATE).edit()
                        .putString("wx-workflow-mode", if (isAuto) "auto" else "manual")
                        .apply()

                    if (s.has("autoNextAccount")) {
                        autoNextAccount = s.optBoolean("autoNextAccount", autoNextAccount)
                        swAutoNextAccount.isChecked = autoNextAccount
                    }
                    if (s.has("autoSkipHuman")) {
                        autoSkipHuman = s.optBoolean("autoSkipHuman", autoSkipHuman)
                        swHumanAutoSkip.isChecked = autoSkipHuman
                    }

                    val qc = s.optInt("queueCount", 0)
                    tvQueueCount.visibility = if (isAuto && qc > 0) View.VISIBLE else View.GONE
                    tvQueueCount.text = "Queued Mails: $qc"

                    if ((!etAccountInput.hasFocus() || incomingList.isEmpty()) && etAccountInput.text.toString() != incomingList) {
                        etAccountInput.setText(incomingList)
                    }

                    val saveCk = s.optBoolean("saveCookies", true)
                    btnRunCookiesToggle.text = if (saveCk) "Cookies: ON" else "Cookies: OFF"
                    btnRunCookiesToggle.backgroundTintList = ColorStateList.valueOf(if (saveCk) Color.parseColor("#059669") else Color.parseColor("#DC2626"))

                    swAutoTotp.isChecked = s.optBoolean("autoTotp", true)
                    swSave2fa.isChecked = s.optBoolean("save2fa", true)
                    etLast2faKey.setText(s.optString("twofaKey", ""))

                    val loMode = s.optString("logoutMode", "auto_logout")
                    btnLoAuto.backgroundTintList = ColorStateList.valueOf(if (loMode == "auto_logout") Color.parseColor("#059669") else Color.parseColor("#1E293B"))
                    btnLoManual.backgroundTintList = ColorStateList.valueOf(if (loMode == "manual_logout") Color.parseColor("#059669") else Color.parseColor("#1E293B"))
                    btnLoFill.backgroundTintList = ColorStateList.valueOf(if (loMode == "auto_fill") Color.parseColor("#059669") else Color.parseColor("#1E293B"))

                    swSaveCookies.isChecked = saveCk
                    swSaveAccounts.isChecked = s.optBoolean("saveAccounts", true)
                    swSaveEmail.isChecked = s.optBoolean("saveEmail", true)
                    swRandomPw.isChecked = s.optBoolean("randomPassword", true)

                    val cp = s.optString("commonPassword", "")
                    if (cp.isNotEmpty() && !etCustomPw.hasFocus() && etCustomPw.text.toString() != cp) etCustomPw.setText(cp)
                    val dob = s.optString("dob", "")
                    if (!etDob.hasFocus() && dob.isNotBlank() && etDob.text.toString() != dob) etDob.setText(dob)

                    val sCnt = s.optInt("savedCount", 0)
                    val fCnt = s.optInt("failedCount", 0)
                    tabBtnSaved.text = "Saved ($sCnt)"
                    btnVaultSavedTab.text = "Saved ($sCnt)"
                    btnVaultFailedTab.text = "Failed ($fCnt)"
                    lastSavedText = s.optString("savedText", "")
                    lastFailedText = s.optString("failedText", "")
                    refreshVaultPreviewUi()
                } catch (_: Exception) {
                } finally {
                    suppressingUiSync = false
                }
            }
        }
    }
}
