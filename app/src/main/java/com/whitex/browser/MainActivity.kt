package com.whitex.browser

import android.annotation.SuppressLint
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.graphics.Bitmap
import android.graphics.Color
import android.net.Uri
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.text.Editable
import android.text.TextWatcher
import android.view.Gravity
import android.view.KeyEvent
import android.view.View
import android.view.ViewGroup
import android.view.inputmethod.EditorInfo
import android.webkit.CookieManager
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebStorage
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.EditText
import android.widget.FrameLayout
import android.widget.ImageButton
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.ScrollView
import android.widget.TextView
import android.widget.Toast
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.appcompat.widget.SwitchCompat
import org.json.JSONArray
import org.json.JSONObject
import java.io.BufferedReader
import java.io.InputStreamReader
import java.util.concurrent.Executors

class MainActivity : AppCompatActivity() {

    private lateinit var webView: WebView
    private lateinit var etUrl: EditText
    private lateinit var progressPage: ProgressBar
    private lateinit var menuOverlay: FrameLayout
    private lateinit var menuContainer: LinearLayout
    private lateinit var layoutLicenseGate: ScrollView
    private lateinit var layoutMainTools: LinearLayout

    private lateinit var tvLicenseHeader: TextView
    private lateinit var tvDeviceId: TextView
    private lateinit var etLicenseKey: EditText
    private lateinit var btnActivateLicense: Button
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
    private lateinit var swAutoClearSession: SwitchCompat
    private lateinit var etCustomPw: EditText
    private lateinit var etDob: EditText
    private lateinit var btnVaultSavedTab: Button
    private lateinit var btnVaultFailedTab: Button
    private lateinit var etVaultPreview: EditText
    private lateinit var btnQuickUa: Button

    private val bgExec = Executors.newCachedThreadPool()
    private val mainHandler = Handler(Looper.getMainLooper())
    private var engineScriptCache: String? = null
    private var suppressingUiSync = false
    private var currentMenuTab = "run"
    private var currentVaultKind = "saved"
    private var lastSavedText = ""
    private var lastFailedText = ""
    private var isDesktopUa = false
    private var isLicenseUnlocked = false

    private val mobileUa = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.6478.122 Mobile Safari/537.36"
    private val desktopUa = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36"

    private val pickMailFileLauncher = registerForActivityResult(ActivityResultContracts.OpenDocument()) { uri: Uri? ->
        if (uri == null) return@registerForActivityResult
        try {
            contentResolver.openInputStream(uri)?.use { stream ->
                val txt = BufferedReader(InputStreamReader(stream, Charsets.UTF_8)).readText()
                suppressingUiSync = true
                etAccountInput.setText(txt)
                suppressingUiSync = false
                evalBridge("window.__wxAndroidBridge && window.__wxAndroidBridge.setListText(" + JSONObject.quote(txt) + ");")
                toast("Loaded mail queue file")
            }
        } catch (e: Exception) {
            toast("Could not read file: ${e.message}")
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)

        bindViews()
        setupWebView()
        setupMenuListeners()
        initLicenseOnStartup()

        webView.loadUrl("https://www.instagram.com/accounts/emailsignup/")

        // Re-check Phone license status every 5 minutes against Firestore
        val checker = object : Runnable {
            override fun run() {
                val prefs = getSharedPreferences("wx_browser_prefs", Context.MODE_PRIVATE)
                val savedKey = prefs.getString("igaf-license-key", "") ?: ""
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

    private fun bindViews() {
        webView = findViewById(R.id.webView)
        etUrl = findViewById(R.id.etUrl)
        progressPage = findViewById(R.id.progressPage)
        menuOverlay = findViewById(R.id.menuOverlay)
        menuContainer = findViewById(R.id.menuContainer)
        layoutLicenseGate = findViewById(R.id.layoutLicenseGate)
        layoutMainTools = findViewById(R.id.layoutMainTools)

        tvLicenseHeader = findViewById(R.id.tvLicenseHeader)
        tvDeviceId = findViewById(R.id.tvDeviceId)
        etLicenseKey = findViewById(R.id.etLicenseKey)
        btnActivateLicense = findViewById(R.id.btnActivateLicense)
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
        swAutoClearSession = findViewById(R.id.swAutoClearSession)
        etCustomPw = findViewById(R.id.etCustomPw)
        etDob = findViewById(R.id.etDob)
        btnVaultSavedTab = findViewById(R.id.btnVaultSavedTab)
        btnVaultFailedTab = findViewById(R.id.btnVaultFailedTab)
        etVaultPreview = findViewById(R.id.etVaultPreview)
        btnQuickUa = findViewById(R.id.btnQuickUa)

        tvDeviceId.text = LicenseManager.getOrCreateDeviceId(this)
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
            useWideViewPort = true
            loadWithOverviewMode = true
            builtInZoomControls = true
            displayZoomControls = false
            mixedContentMode = WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE
            userAgentString = if (isDesktopUa) desktopUa else mobileUa
        }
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

            override fun onPageStarted(view: WebView?, url: String?, favicon: Bitmap?) {
                super.onPageStarted(view, url, favicon)
                if (!url.isNullOrBlank()) etUrl.setText(url)
            }

            override fun onPageFinished(view: WebView?, url: String?) {
                super.onPageFinished(view, url)
                if (!url.isNullOrBlank()) etUrl.setText(url)
                val host = Uri.parse(url ?: "").host?.lowercase() ?: ""
                if (host.endsWith("instagram.com") || host.endsWith("facebook.com")) {
                    injectAutomationEngine()
                }
            }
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
            webView.loadUrl("https://www.instagram.com/accounts/emailsignup/")
        }
        findViewById<Button>(R.id.btnNavHome).setOnClickListener {
            webView.loadUrl("https://www.instagram.com/")
        }
        findViewById<Button>(R.id.btnNav2fa).setOnClickListener {
            webView.loadUrl("https://accountscenter.instagram.com/password_and_security/two_factor/")
        }
        findViewById<Button>(R.id.btnNavLogout).setOnClickListener {
            webView.loadUrl("https://www.instagram.com/accounts/logout/")
        }
        findViewById<Button>(R.id.btnQuickWipe).setOnClickListener { wipeBrowserSession() }
        btnQuickUa.setOnClickListener {
            isDesktopUa = !isDesktopUa
            swDesktopUa.isChecked = isDesktopUa
            applyUserAgent()
        }
    }

    private fun applyUserAgent() {
        webView.settings.userAgentString = if (isDesktopUa) desktopUa else mobileUa
        updateUaButtonLabel()
        webView.reload()
    }

    private fun updateUaButtonLabel() {
        btnQuickUa.text = if (isDesktopUa) "UA: Desktop" else "UA: Mobile"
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
        try {
            val js = loadEngineJs()
            webView.evaluateJavascript(js, null)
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

    private fun initLicenseOnStartup() {
        val prefs = getSharedPreferences("wx_browser_prefs", Context.MODE_PRIVATE)
        val savedKey = prefs.getString("igaf-license-key", "") ?: ""
        if (savedKey.isNotBlank()) {
            etLicenseKey.setText(savedKey)
            tvLicenseError.text = "Checking phone license..."
            bgExec.execute {
                val res = LicenseManager.verifyOrActivate(applicationContext, savedKey, false)
                mainHandler.post { applyNativeLicenseState(res) }
            }
        } else {
            showLicenseGateUi("Enter your Phone License Key (WXM-...) to unlock tools.")
        }
    }

    private fun applyNativeLicenseState(res: LicenseVerifyResult) {
        isLicenseUnlocked = res.ok
        if (res.ok) {
            layoutLicenseGate.visibility = View.GONE
            layoutMainTools.visibility = View.VISIBLE
            val planTag = if (res.planHours > 0) "${res.planHours}H Trial" else "${res.planDays}D"
            val rem = LicenseManager.formatRemaining(res.remainingMs)
            tvActiveBadge.text = "Licensed · $planTag · $rem"
            tvLicenseHeader.text = "Active · $planTag · $rem"
            tvLicenseError.text = ""
        } else {
            showLicenseGateUi(res.message)
        }
        evalBridge("window.__wxAndroidBridge && window.__wxAndroidBridge.syncNativeLicense(" + JSONObject.quote(res.toEngineSnapshotJson()) + ");")
    }

    private fun showLicenseGateUi(errMsg: String) {
        isLicenseUnlocked = false
        layoutLicenseGate.visibility = View.VISIBLE
        layoutMainTools.visibility = View.GONE
        tvLicenseHeader.text = "Phone License Required (WXM-...)"
        tvLicenseError.text = errMsg
    }

    private fun wipeBrowserSession() {
        val cm = CookieManager.getInstance()
        cm.removeAllCookies { cm.flush() }
        WebStorage.getInstance().deleteAllData()
        webView.clearCache(true)
        webView.clearHistory()
        webView.loadUrl("https://www.instagram.com/accounts/emailsignup/")
        toast("All Instagram cookies & cache cleared")
    }

    private fun toggleMenu(open: Boolean) {
        menuOverlay.visibility = if (open) View.VISIBLE else View.GONE
        if (open) {
            evalBridge("window.__wxAndroidBridge && window.__wxAndroidBridge.pushState();")
        }
    }

    private fun switchMenuTab(tab: String) {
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
            btn.setBackgroundColor(if (k == tab) Color.parseColor("#0EA5E9") else Color.parseColor("#1E293B"))
        }
    }

    private fun setupMenuListeners() {
        findViewById<Button>(R.id.btnOpenMenu).setOnClickListener { toggleMenu(true) }
        findViewById<ImageButton>(R.id.fabMenu).setOnClickListener { toggleMenu(true) }
        findViewById<Button>(R.id.btnCloseMenu).setOnClickListener { toggleMenu(false) }
        menuOverlay.setOnClickListener { toggleMenu(false) }

        findViewById<Button>(R.id.btnCopyDeviceId).setOnClickListener {
            copyClipboard(LicenseManager.getOrCreateDeviceId(this))
            toast("Android Device ID copied")
        }

        btnActivateLicense.setOnClickListener {
            val entered = etLicenseKey.text.toString().trim().uppercase()
            if (entered.isBlank()) {
                tvLicenseError.text = "Paste your WXM-... phone license key first."
                return@setOnClickListener
            }
            btnActivateLicense.isEnabled = false
            btnActivateLicense.text = "Verifying..."
            tvLicenseError.text = ""
            bgExec.execute {
                val res = LicenseManager.verifyOrActivate(applicationContext, entered, true)
                mainHandler.post {
                    btnActivateLicense.isEnabled = true
                    btnActivateLicense.text = "Activate & Unlock Browser Tools"
                    applyNativeLicenseState(res)
                    if (res.ok) toast("Phone License Activated!")
                }
            }
        }

        findViewById<Button>(R.id.btnSwitchLicense).setOnClickListener {
            val prefs = getSharedPreferences("wx_browser_prefs", Context.MODE_PRIVATE)
            prefs.edit().remove("igaf-license-key").remove("igaf-license-cache").apply()
            etLicenseKey.setText("")
            evalBridge("window.__wxAndroidBridge && window.__wxAndroidBridge.switchLicense();")
            showLicenseGateUi("Enter a new Phone License key (WXM-...).")
        }

        tabBtnRun.setOnClickListener { switchMenuTab("run") }
        tabBtn2fa.setOnClickListener { switchMenuTab("2fa") }
        tabBtnBrowser.setOnClickListener { switchMenuTab("browser") }
        tabBtnSaved.setOnClickListener { switchMenuTab("saved") }

        btnModeManual.setOnClickListener {
            evalBridge("window.__wxAndroidBridge && window.__wxAndroidBridge.setWorkflowMode('manual');")
        }
        btnModeAuto.setOnClickListener {
            evalBridge("window.__wxAndroidBridge && window.__wxAndroidBridge.setWorkflowMode('auto');")
        }
        btnUploadMailTxt.setOnClickListener {
            pickMailFileLauncher.launch(arrayOf("text/plain", "*/*"))
        }

        etAccountInput.addTextChangedListener(object : TextWatcher {
            override fun beforeTextChanged(s: CharSequence?, start: Int, count: Int, after: Int) {}
            override fun onTextChanged(s: CharSequence?, start: Int, before: Int, count: Int) {}
            override fun afterTextChanged(s: Editable?) {
                if (suppressingUiSync) return
                val txt = s?.toString() ?: ""
                evalBridge("window.__wxAndroidBridge && window.__wxAndroidBridge.setListText(" + JSONObject.quote(txt) + ");")
            }
        })

        findViewById<Button>(R.id.btnStartRun).setOnClickListener {
            val txt = etAccountInput.text.toString()
            if (swAutoClearSession.isChecked) {
                val curUrl = webView.url ?: ""
                if (!curUrl.contains("accountscenter.instagram.com")) {
                    CookieManager.getInstance().removeAllCookies { CookieManager.getInstance().flush() }
                }
            }
            evalBridge("window.__wxAndroidBridge && window.__wxAndroidBridge.startRun(" + JSONObject.quote(txt) + ");")
            toggleMenu(false)
        }
        findViewById<Button>(R.id.btnStopRun).setOnClickListener {
            evalBridge("window.__wxAndroidBridge && window.__wxAndroidBridge.stopRun();")
        }
        findViewById<Button>(R.id.btnRunLogout).setOnClickListener {
            evalBridge("window.__wxAndroidBridge && window.__wxAndroidBridge.triggerLogout();")
            toggleMenu(false)
        }
        findViewById<Button>(R.id.btnRunClear).setOnClickListener {
            evalBridge("window.__wxAndroidBridge && window.__wxAndroidBridge.clearAll();")
        }
        btnRunCookiesToggle.setOnClickListener {
            val next = !swSaveCookies.isChecked
            swSaveCookies.isChecked = next
            sendSettingsPatch(JSONObject().put("saveCookies", next))
        }

        swAutoTotp.setOnCheckedChangeListener { _, checked ->
            if (!suppressingUiSync) sendSettingsPatch(JSONObject().put("autoTotp", checked))
        }
        swSave2fa.setOnCheckedChangeListener { _, checked ->
            if (!suppressingUiSync) sendSettingsPatch(JSONObject().put("save2fa", checked))
        }
        findViewById<Button>(R.id.btnCopy2faKey).setOnClickListener {
            val k = etLast2faKey.text.toString().trim()
            if (k.isNotBlank()) {
                copyClipboard(k)
                toast("2FA key copied")
            }
        }

        btnLoAuto.setOnClickListener { sendSettingsPatch(JSONObject().put("logoutMode", "auto_logout")) }
        btnLoManual.setOnClickListener { sendSettingsPatch(JSONObject().put("logoutMode", "manual_logout")) }
        btnLoFill.setOnClickListener { sendSettingsPatch(JSONObject().put("logoutMode", "auto_fill")) }

        swSaveCookies.setOnCheckedChangeListener { _, c -> if (!suppressingUiSync) sendSettingsPatch(JSONObject().put("saveCookies", c)) }
        swSaveAccounts.setOnCheckedChangeListener { _, c -> if (!suppressingUiSync) sendSettingsPatch(JSONObject().put("saveAccounts", c)) }
        swSaveEmail.setOnCheckedChangeListener { _, c -> if (!suppressingUiSync) sendSettingsPatch(JSONObject().put("saveEmail", c)) }
        swRandomPw.setOnCheckedChangeListener { _, c -> if (!suppressingUiSync) sendSettingsPatch(JSONObject().put("randomPassword", c)) }
        swDesktopUa.setOnCheckedChangeListener { _, checked ->
            if (isDesktopUa != checked) {
                isDesktopUa = checked
                applyUserAgent()
            }
        }

        etCustomPw.addTextChangedListener(object : TextWatcher {
            override fun beforeTextChanged(s: CharSequence?, start: Int, count: Int, after: Int) {}
            override fun onTextChanged(s: CharSequence?, start: Int, before: Int, count: Int) {}
            override fun afterTextChanged(s: Editable?) {
                if (!suppressingUiSync) sendSettingsPatch(JSONObject().put("commonPassword", s?.toString() ?: ""))
            }
        })
        etDob.addTextChangedListener(object : TextWatcher {
            override fun beforeTextChanged(s: CharSequence?, start: Int, count: Int, after: Int) {}
            override fun onTextChanged(s: CharSequence?, start: Int, before: Int, count: Int) {}
            override fun afterTextChanged(s: Editable?) {
                if (!suppressingUiSync) sendSettingsPatch(JSONObject().put("dob", s?.toString() ?: ""))
            }
        })

        findViewById<Button>(R.id.btnCopyLiveCookies).setOnClickListener {
            evalBridge("window.__wxAndroidBridge && window.__wxAndroidBridge.fetchCookiesNow();")
        }
        findViewById<Button>(R.id.btnWipeBrowserSession).setOnClickListener { wipeBrowserSession() }

        btnVaultSavedTab.setOnClickListener {
            currentVaultKind = "saved"
            refreshVaultPreviewUi()
        }
        btnVaultFailedTab.setOnClickListener {
            currentVaultKind = "failed"
            refreshVaultPreviewUi()
        }
        findViewById<Button>(R.id.btnVaultCopy).setOnClickListener {
            evalBridge("window.__wxAndroidBridge && window.__wxAndroidBridge.copyVault(" + JSONObject.quote(currentVaultKind) + ");")
        }
        findViewById<Button>(R.id.btnExportCsv).setOnClickListener {
            evalBridge("window.__wxAndroidBridge && window.__wxAndroidBridge.exportVault(" + JSONObject.quote(currentVaultKind) + ", 'csv');")
        }
        findViewById<Button>(R.id.btnExportTxt).setOnClickListener {
            evalBridge("window.__wxAndroidBridge && window.__wxAndroidBridge.exportVault(" + JSONObject.quote(currentVaultKind) + ", 'txt');")
        }
        findViewById<Button>(R.id.btnVaultRestore).setOnClickListener {
            evalBridge("window.__wxAndroidBridge && window.__wxAndroidBridge.restoreVault(" + JSONObject.quote(currentVaultKind) + ");")
        }
        findViewById<Button>(R.id.btnVaultClear).setOnClickListener {
            evalBridge("window.__wxAndroidBridge && window.__wxAndroidBridge.clearVault(" + JSONObject.quote(currentVaultKind) + ");")
        }
    }

    private fun sendSettingsPatch(patch: JSONObject) {
        evalBridge("window.__wxAndroidBridge && window.__wxAndroidBridge.updateSettings(" + JSONObject.quote(patch.toString()) + ");")
    }

    private fun refreshVaultPreviewUi() {
        btnVaultSavedTab.setBackgroundColor(if (currentVaultKind == "saved") Color.parseColor("#059669") else Color.parseColor("#1E293B"))
        btnVaultFailedTab.setBackgroundColor(if (currentVaultKind == "failed") Color.parseColor("#DC2626") else Color.parseColor("#1E293B"))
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
        if (menuOverlay.visibility == View.VISIBLE) {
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
            val cm = CookieManager.getInstance()
            val a = cm.getCookie("https://www.instagram.com") ?: ""
            val b = cm.getCookie("https://accountscenter.instagram.com") ?: ""
            return listOf(a, b).filter { it.isNotBlank() }.joinToString("; ")
        }

        @JavascriptInterface
        fun copyToClipboard(text: String) {
            copyClipboard(text)
        }

        @JavascriptInterface
        fun exportTextFile(filename: String, mimeType: String, content: String) {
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
                            mainHandler.post { applyNativeLicenseState(res) }
                            obj.toString()
                        }
                        "WX_MAIL_FETCH" -> MailFetcher.fetchInbox(msg.optJSONObject("entry"))
                        "IG_FETCH_ALL_COOKIES" -> {
                            val ck = getInstagramCookies()
                            val cnt = if (ck.isBlank()) 0 else ck.split(";").count { it.isNotBlank() }
                            JSONObject().put("ok", ck.isNotBlank()).put("cookies", ck).put("count", cnt).toString()
                        }
                        "IG_COPY_CLIPBOARD" -> {
                            copyClipboard(msg.optString("text", ""))
                            JSONObject().put("ok", true).toString()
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
        fun onEngineState(snapshotJson: String) {
            mainHandler.post {
                try {
                    val s = JSONObject(snapshotJson)
                    suppressingUiSync = true
                    tvEngineStatus.text = s.optString("statusLabel", "Ready")

                    val wf = s.optString("workflowMode", "manual")
                    val isAuto = wf == "auto"
                    btnModeManual.setBackgroundColor(if (!isAuto) Color.parseColor("#0EA5E9") else Color.parseColor("#1E293B"))
                    btnModeAuto.setBackgroundColor(if (isAuto) Color.parseColor("#0EA5E9") else Color.parseColor("#1E293B"))
                    val qc = s.optInt("queueCount", 0)
                    tvQueueCount.visibility = if (isAuto && qc > 0) View.VISIBLE else View.GONE
                    tvQueueCount.text = "Queued Mails: $qc"

                    val incomingList = s.optString("listText", "")
                    if (!etAccountInput.hasFocus() && etAccountInput.text.toString() != incomingList) {
                        etAccountInput.setText(incomingList)
                    }

                    val saveCk = s.optBoolean("saveCookies", true)
                    btnRunCookiesToggle.text = if (saveCk) "Cookies: ON" else "Cookies: OFF"
                    btnRunCookiesToggle.setBackgroundColor(if (saveCk) Color.parseColor("#059669") else Color.parseColor("#DC2626"))

                    swAutoTotp.isChecked = s.optBoolean("autoTotp", true)
                    swSave2fa.isChecked = s.optBoolean("save2fa", true)
                    etLast2faKey.setText(s.optString("twofaKey", ""))

                    val loMode = s.optString("logoutMode", "auto_logout")
                    btnLoAuto.setBackgroundColor(if (loMode == "auto_logout") Color.parseColor("#059669") else Color.parseColor("#1E293B"))
                    btnLoManual.setBackgroundColor(if (loMode == "manual_logout") Color.parseColor("#059669") else Color.parseColor("#1E293B"))
                    btnLoFill.setBackgroundColor(if (loMode == "auto_fill") Color.parseColor("#059669") else Color.parseColor("#1E293B"))

                    swSaveCookies.isChecked = saveCk
                    swSaveAccounts.isChecked = s.optBoolean("saveAccounts", true)
                    swSaveEmail.isChecked = s.optBoolean("saveEmail", true)
                    swRandomPw.isChecked = s.optBoolean("randomPassword", true)

                    val cp = s.optString("commonPassword", "")
                    if (!etCustomPw.hasFocus() && etCustomPw.text.toString() != cp) etCustomPw.setText(cp)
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
