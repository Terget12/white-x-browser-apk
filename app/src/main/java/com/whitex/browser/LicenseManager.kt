package com.whitex.browser

import android.annotation.SuppressLint
import android.content.Context
import android.os.Build
import android.provider.Settings
import org.json.JSONArray
import org.json.JSONObject
import java.io.BufferedReader
import java.io.InputStreamReader
import java.io.OutputStreamWriter
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import java.security.MessageDigest
import java.text.SimpleDateFormat
import java.util.Locale
import java.util.TimeZone

data class LicenseVerifyResult(
    val ok: Boolean,
    val code: String = "",
    val message: String = "",
    val key: String = "",
    val planDays: Int = 0,
    val planHours: Int = 0,
    val expiresAtMs: Long = 0L,
    val remainingMs: Long = 0L,
    val remainingLabel: String = ""
) {
    fun toEngineSnapshotJson(): String {
        val obj = JSONObject()
        obj.put("valid", ok)
        obj.put("key", key)
        obj.put("targetPlatform", "mobile")
        obj.put("planDays", planDays)
        obj.put("planHours", planHours)
        obj.put("expiresAtMs", expiresAtMs)
        obj.put("remainingLabel", remainingLabel.ifBlank { LicenseManager.formatRemaining(remainingMs) })
        obj.put("verifiedAt", System.currentTimeMillis())
        obj.put("error", message)
        return obj.toString()
    }
}

object LicenseManager {
    private const val PROJECT_ID = "ecstatic-mile-16vp2"
    private const val DATABASE_ID = "ai-studio-igautofillstudio-d32dbf98-ffe2-4d08-9d2a-7c699046fcd5"
    private const val API_KEY = "AIzaSyAmE3VG07H-a6rpS20-XRJSiCiI5ceCOHM"
    private val KEY_REGEX = Regex("^WX[PM]?-([1-9][0-9]{0,3}D|([1-9]|[1-9][0-9]|1[0-5][0-9]|16[0-8])H)-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$$")

    @SuppressLint("HardwareIds")
    fun getOrCreateDeviceId(context: Context): String {
        val prefs = context.getSharedPreferences("wx_browser_prefs", Context.MODE_PRIVATE)
        val rawSaved = (prefs.getString("igaf-device-id", "") ?: "").trim()
        val saved = if (rawSaved.startsWith("{\"__wxTyped\":1,")) {
            try { JSONObject(rawSaved).optString("v", "").trim() } catch (_: Exception) { "" }
        } else rawSaved
        if (saved.startsWith("TOOLS-WX-AND-") && saved.length >= 21) {
            if (saved != rawSaved) prefs.edit().putString("igaf-device-id", saved).apply()
            return saved
        }
        val androidId = (Settings.Secure.getString(context.contentResolver, Settings.Secure.ANDROID_ID) ?: "").trim()
        val hex12 = if (androidId.isNotBlank() && androidId != "unknown" && androidId != "9774d56d682e549c") {
            val raw = "wx-tools-id-v1|$androidId|${context.packageName}"
            val digest = MessageDigest.getInstance("SHA-256").digest(raw.toByteArray(Charsets.UTF_8))
            digest.take(6).joinToString("") { "%02X".format(it) }
        } else {
            java.util.UUID.randomUUID().toString().replace("-", "").take(12).uppercase()
        }
        val toolsId = "TOOLS-WX-AND-$hex12"
        prefs.edit().putString("igaf-device-id", toolsId).apply()
        return toolsId
    }

    fun formatRemaining(ms: Long): String {
        if (ms <= 0L) return "Expired"
        val mins = ms / 60000L
        val d = mins / 1440L
        val h = (mins % 1440L) / 60L
        val m = mins % 60L
        if (d > 0L) return "${d}d ${h}h left"
        if (h > 0L) return "${h}h ${m}m left"
        return "${maxOf(1L, m)}m left"
    }

    private fun parseIsoMs(iso: String): Long {
        if (iso.isBlank()) return 0L
        val patterns = listOf(
            "yyyy-MM-dd'T'HH:mm:ss.SSSSSSSSS'Z'",
            "yyyy-MM-dd'T'HH:mm:ss.SSS'Z'",
            "yyyy-MM-dd'T'HH:mm:ss'Z'"
        )
        val trimmed = if (iso.contains(".") && iso.endsWith("Z")) {
            val dot = iso.indexOf('.')
            val frac = iso.substring(dot + 1, iso.length - 1).take(3).padEnd(3, '0')
            iso.substring(0, dot + 1) + frac + "Z"
        } else iso
        for (p in patterns) {
            try {
                val sdf = SimpleDateFormat(p, Locale.US)
                sdf.timeZone = TimeZone.getTimeZone("UTC")
                val dt = sdf.parse(trimmed)
                if (dt != null) return dt.time
            } catch (_: Exception) {}
        }
        return 0L
    }

    private fun httpJson(method: String, urlStr: String, body: JSONObject?): Triple<Int, JSONObject?, String> {
        var conn: HttpURLConnection? = null
        return try {
            conn = (URL(urlStr).openConnection() as HttpURLConnection).apply {
                requestMethod = method
                connectTimeout = 5000
                readTimeout = 6000
                setRequestProperty("Accept", "application/json")
                if (body != null) {
                    doOutput = true
                    setRequestProperty("Content-Type", "application/json; charset=utf-8")
                }
            }
            if (body != null) {
                OutputStreamWriter(conn.outputStream, Charsets.UTF_8).use { it.write(body.toString()) }
            }
            val code = conn.responseCode
            val stream = if (code in 200..299) conn.inputStream else (conn.errorStream ?: conn.inputStream)
            val txt = stream?.let { BufferedReader(InputStreamReader(it, Charsets.UTF_8)).readText() } ?: ""
            val json = try { if (txt.isNotBlank()) JSONObject(txt) else null } catch (_: Exception) { null }
            Triple(code, json, txt)
        } catch (e: Exception) {
            Triple(0, null, e.message ?: "Network error")
        } finally {
            conn?.disconnect()
        }
    }

    fun verifyOrActivate(context: Context, rawKey: String, allowActivate: Boolean): LicenseVerifyResult {
        val cleanKey = rawKey.trim().uppercase().replace(Regex("\\s+"), "")
        if (cleanKey.startsWith("IG")) {
            return LicenseVerifyResult(
                ok = false,
                code = "PRODUCT_MISMATCH",
                message = "IG Creator keys only work in IG Creator. Enter a WHITE X Phone key (WXM-...)."
            )
        }
        if (!KEY_REGEX.matches(cleanKey)) {
            return LicenseVerifyResult(
                ok = false,
                code = "INVALID_FORMAT",
                message = "Invalid key format. Expected Phone key WXM-7D-XXXX-XXXX-XXXX or WXM-2H-XXXX-XXXX-XXXX."
            )
        }
        if (cleanKey.startsWith("WXP-")) {
            return LicenseVerifyResult(
                ok = false,
                code = "LICENSE_PLATFORM_MISMATCH",
                message = "PC License Blocked: Keys starting with WXP-... only work on PC extensions. Enter a Phone key (WXM-...)."
            )
        }

        val deviceId = getOrCreateDeviceId(context)
        val base = "https://firestore.googleapis.com/v1/projects/$PROJECT_ID/databases/$DATABASE_ID/documents"
        val docName = "projects/$PROJECT_ID/databases/$DATABASE_ID/documents/licenses/$cleanKey"
        val getUrl = "$base/licenses/${URLEncoder.encode(cleanKey, "UTF-8")}?key=${URLEncoder.encode(API_KEY, "UTF-8")}"

        val (getStatus, getData, _) = httpJson("GET", getUrl, null)
        if (getStatus == 0) {
            return LicenseVerifyResult(false, "NETWORK", "Cannot reach license server. Check mobile internet/Wi-Fi.")
        }
        val fields = getData?.optJSONObject("fields")
        if (getStatus == 404 || getStatus !in 200..299 || fields == null) {
            return LicenseVerifyResult(false, "NOT_FOUND", "Invalid license key. Key not found.")
        }

        val status = fields.optJSONObject("status")?.optString("stringValue", "") ?: ""
        val docTarget = fields.optJSONObject("targetPlatform")?.optString("stringValue", "")?.trim()?.lowercase() ?: ""
        if (docTarget == "pc") {
            return LicenseVerifyResult(
                ok = false,
                code = "LICENSE_PLATFORM_MISMATCH",
                message = "PC License Blocked: This key is locked to Desktop PC. Use a Phone key (WXM-...)."
            )
        }
        if (status != "active") {
            return LicenseVerifyResult(false, "REVOKED", "This license key has been banned or revoked by admin.")
        }

        val planDays = fields.optJSONObject("planDays")?.optString("integerValue", "0")?.toIntOrNull() ?: 0
        val planHours = fields.optJSONObject("planHours")?.optString("integerValue", "0")?.toIntOrNull() ?: 0
        val docDevice = fields.optJSONObject("deviceId")?.optString("stringValue", "")?.trim() ?: ""
        val activatedIso = fields.optJSONObject("activatedAt")?.optString("timestampValue", "") ?: ""

        // Anti-duplicate Free Trial Lock: ONLY applies to WHITE X Trial keys (planHours > 0).
        // Paid day-plan licenses (planDays >= 1, planHours == 0) NEVER check or block on /trialLocks!
        val isWhiteXTrial = planHours > 0
        if (isWhiteXTrial && allowActivate) {
            val lockUrl = "$base/trialLocks/${URLEncoder.encode(deviceId, "UTF-8")}?key=${URLEncoder.encode(API_KEY, "UTF-8")}"
            val (lockStatus, lockData, _) = httpJson("GET", lockUrl, null)
            if (lockStatus in 200..299 && lockData != null) {
                val lockedKey = lockData.optJSONObject("fields")?.optJSONObject("licenseKey")?.optString("stringValue", "")?.trim()?.uppercase() ?: ""
                if (lockedKey.isNotBlank() && lockedKey != cleanKey) {
                    return LicenseVerifyResult(
                        ok = false,
                        code = "TRIAL_ALREADY_USED",
                        message = "Already Trial Used: This phone Tools ID has already used a free trial. Purchase a paid license to activate."
                    )
                }
            }
        }

        val boundList = mutableListOf<String>()
        val boundArr = fields.optJSONObject("boundDevices")?.optJSONObject("arrayValue")?.optJSONArray("values")
        if (boundArr != null) {
            for (i in 0 until boundArr.length()) {
                val dv = boundArr.optJSONObject(i)?.optString("stringValue", "")?.trim() ?: ""
                if (dv.isNotBlank()) boundList.add(dv)
            }
        }
        val maxActsObj = fields.optJSONObject("maxActivations")
        val hasMaxActs = maxActsObj != null && maxActsObj.has("integerValue")
        val maxActs = maxOf(1, maxActsObj?.optString("integerValue", "1")?.toIntOrNull() ?: 1)
        val usedActsObj = fields.optJSONObject("usedActivations")
        val usedActs = if (usedActsObj != null && usedActsObj.has("integerValue")) {
            maxOf(0, usedActsObj.optString("integerValue", "0").toIntOrNull() ?: 0)
        } else {
            maxOf(boundList.size, if (activatedIso.isNotBlank()) 1 else 0)
        }

        val isKnown = (docDevice.isNotBlank() && docDevice == deviceId) || boundList.contains(deviceId)
        val existingList = if (boundList.isNotEmpty()) boundList else if (docDevice.isNotBlank()) listOf(docDevice) else emptyList()
        val currentCount = maxOf(usedActs, existingList.size)
        val canRebind = hasMaxActs && currentCount < maxActs && existingList.size < 50 && (docDevice.isBlank() || allowActivate)

        if (docDevice.isNotBlank() && !isKnown && !canRebind) {
            val errMsg = if (maxActs > 1) {
                "App / Clone Limit Reached ($currentCount/$maxActs apps already bound to this key)."
            } else {
                "Tools ID Mismatch: This key is locked exclusively to another phone's Tools ID."
            }
            return LicenseVerifyResult(false, "DEVICE_MISMATCH", errMsg)
        }

        fun toFsArray(items: List<String>): JSONObject {
            val vals = JSONArray()
            items.forEach { vals.put(JSONObject().put("stringValue", it)) }
            return JSONObject().put("arrayValue", JSONObject().put("values", vals))
        }

        val writeObj = JSONObject()
        if (docDevice.isBlank() && activatedIso.isBlank()) {
            if (!allowActivate) {
                return LicenseVerifyResult(false, "NEEDS_ACTIVATION", "Enter your phone license key (WXM-...) and tap Activate.")
            }
            val uFields = JSONObject()
                .put("deviceId", JSONObject().put("stringValue", deviceId))
                .put("boundDevices", toFsArray(listOf(deviceId)))
                .put("usedActivations", JSONObject().put("integerValue", "1"))
            val mask = JSONArray().put("deviceId").put("boundDevices").put("usedActivations")
            val transforms = JSONArray()
                .put(JSONObject().put("fieldPath", "activatedAt").put("setToServerValue", "REQUEST_TIME"))
                .put(JSONObject().put("fieldPath", "lastSeenAt").put("setToServerValue", "REQUEST_TIME"))
            writeObj.put("update", JSONObject().put("name", docName).put("fields", uFields))
            writeObj.put("updateMask", JSONObject().put("fieldPaths", mask))
            writeObj.put("updateTransforms", transforms)
            writeObj.put("currentDocument", JSONObject().put("exists", true))
        } else if (docDevice.isBlank() && activatedIso.isNotBlank()) {
            val uFields = JSONObject().put("deviceId", JSONObject().put("stringValue", deviceId))
            val mask = JSONArray().put("deviceId")
            if (hasMaxActs) {
                uFields.put("boundDevices", toFsArray(listOf(deviceId)))
                uFields.put("usedActivations", JSONObject().put("integerValue", "1"))
                mask.put("boundDevices").put("usedActivations")
            }
            writeObj.put("update", JSONObject().put("name", docName).put("fields", uFields))
            writeObj.put("updateMask", JSONObject().put("fieldPaths", mask))
            writeObj.put("updateTransforms", JSONArray().put(JSONObject().put("fieldPath", "lastSeenAt").put("setToServerValue", "REQUEST_TIME")))
            writeObj.put("currentDocument", JSONObject().put("exists", true))
        } else if (docDevice.isNotBlank() && activatedIso.isBlank() && isKnown) {
            if (!allowActivate) {
                return LicenseVerifyResult(false, "NEEDS_ACTIVATION", "Enter your phone license key (WXM-...) and tap Activate.")
            }
            val transforms = JSONArray()
                .put(JSONObject().put("fieldPath", "activatedAt").put("setToServerValue", "REQUEST_TIME"))
                .put(JSONObject().put("fieldPath", "lastSeenAt").put("setToServerValue", "REQUEST_TIME"))
            writeObj.put(
                "transform",
                JSONObject()
                    .put("document", docName)
                    .put("fieldTransforms", transforms)
            )
            writeObj.put("currentDocument", JSONObject().put("exists", true))
        } else if (docDevice.isNotBlank() && !isKnown && canRebind) {
            if (!allowActivate) {
                return LicenseVerifyResult(false, "NEEDS_ACTIVATION", "Enter your phone license key (WXM-...) and tap Activate.")
            }
            val nextList = existingList + deviceId
            val nextUsed = if (boundList.isNotEmpty()) nextList.size else usedActs + 1
            val uFields = JSONObject()
                .put("deviceId", JSONObject().put("stringValue", deviceId))
                .put("boundDevices", toFsArray(nextList))
                .put("usedActivations", JSONObject().put("integerValue", nextUsed.toString()))
            val rebindTransforms = JSONArray()
            if (activatedIso.isBlank()) {
                rebindTransforms.put(JSONObject().put("fieldPath", "activatedAt").put("setToServerValue", "REQUEST_TIME"))
            }
            rebindTransforms.put(JSONObject().put("fieldPath", "lastSeenAt").put("setToServerValue", "REQUEST_TIME"))
            writeObj.put("update", JSONObject().put("name", docName).put("fields", uFields))
            writeObj.put("updateMask", JSONObject().put("fieldPaths", JSONArray().put("deviceId").put("boundDevices").put("usedActivations")))
            writeObj.put("updateTransforms", rebindTransforms)
            writeObj.put("currentDocument", JSONObject().put("exists", true))
        } else {
            writeObj.put(
                "transform",
                JSONObject()
                    .put("document", docName)
                    .put("fieldTransforms", JSONArray().put(JSONObject().put("fieldPath", "lastSeenAt").put("setToServerValue", "REQUEST_TIME")))
            )
            writeObj.put("currentDocument", JSONObject().put("exists", true))
        }

        val commitUrl = "$base:commit?key=${URLEncoder.encode(API_KEY, "UTF-8")}"
        val commitPayload = JSONObject().put("writes", JSONArray().put(writeObj))
        val (commitStatus, commitData, _) = httpJson("POST", commitUrl, commitPayload)
        if (commitStatus == 0) {
            return LicenseVerifyResult(false, "NETWORK", "Network error verifying license with server.")
        }
        if (commitStatus !in 200..299) {
            return LicenseVerifyResult(false, "EXPIRED_OR_DENIED", "License expired or rejected by server.")
        }

        val commitIso = commitData?.optString("commitTime", "") ?: ""
        val srvNowMs = parseIsoMs(commitIso).takeIf { it > 0L } ?: System.currentTimeMillis()
        val actMs = parseIsoMs(activatedIso).takeIf { it > 0L } ?: srvNowMs
        val durationMs = if (planHours > 0) planHours * 3600_000L else planDays * 86_400_000L
        val expiresAtMs = actMs + durationMs
        val remainingMs = maxOf(0L, expiresAtMs - srvNowMs)
        if (remainingMs <= 0L) {
            return LicenseVerifyResult(false, "EXPIRED", "License has expired. Renew to continue.")
        }

        if (isWhiteXTrial && allowActivate) {
            try {
                val lockDocName = "projects/$PROJECT_ID/databases/$DATABASE_ID/documents/trialLocks/$deviceId"
                val lockFields = JSONObject()
                    .put("lockId", JSONObject().put("stringValue", deviceId))
                    .put("licenseKey", JSONObject().put("stringValue", cleanKey))
                    .put("targetPlatform", JSONObject().put("stringValue", "mobile"))
                val lockWrite = JSONObject()
                    .put("update", JSONObject().put("name", lockDocName).put("fields", lockFields))
                    .put("updateTransforms", JSONArray().put(JSONObject().put("fieldPath", "lockedAt").put("setToServerValue", "REQUEST_TIME")))
                    .put("currentDocument", JSONObject().put("exists", false))
                httpJson("POST", commitUrl, JSONObject().put("writes", JSONArray().put(lockWrite)))
            } catch (_: Exception) {}
        }

        val res = LicenseVerifyResult(
            ok = true,
            code = "OK",
            message = "Active",
            key = cleanKey,
            planDays = planDays,
            planHours = planHours,
            expiresAtMs = expiresAtMs,
            remainingMs = remainingMs,
            remainingLabel = formatRemaining(remainingMs)
        )
        val prefs = context.getSharedPreferences("wx_browser_prefs", Context.MODE_PRIVATE)
        prefs.edit()
            .putString("igaf-license-key", cleanKey)
            .putString("igaf-license-cache", res.toEngineSnapshotJson())
            .apply()
        return res
    }
}
