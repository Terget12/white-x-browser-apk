package com.whitex.browser

import org.json.JSONArray
import org.json.JSONObject
import java.io.BufferedReader
import java.io.InputStreamReader
import java.io.OutputStreamWriter
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder

object MailFetcher {
    private fun postJson(urlStr: String, body: JSONObject, timeoutMs: Int = 15000): Pair<Int, JSONObject?> {
        var conn: HttpURLConnection? = null
        return try {
            conn = (URL(urlStr).openConnection() as HttpURLConnection).apply {
                requestMethod = "POST"
                connectTimeout = timeoutMs
                readTimeout = timeoutMs
                doOutput = true
                setRequestProperty("Content-Type", "application/json; charset=utf-8")
                setRequestProperty("Accept", "application/json")
            }
            OutputStreamWriter(conn.outputStream, Charsets.UTF_8).use { it.write(body.toString()) }
            val code = conn.responseCode
            val stream = if (code in 200..299) conn.inputStream else (conn.errorStream ?: conn.inputStream)
            val txt = stream?.let { BufferedReader(InputStreamReader(it, Charsets.UTF_8)).readText() } ?: ""
            val obj = try { if (txt.isNotBlank()) JSONObject(txt) else null } catch (_: Exception) { null }
            Pair(code, obj)
        } catch (_: Exception) {
            Pair(0, null)
        } finally {
            conn?.disconnect()
        }
    }

    private fun normalizeMessages(arr: JSONArray?): JSONArray {
        val out = JSONArray()
        if (arr == null) return out
        for (i in 0 until arr.length()) {
            val m = arr.optJSONObject(i) ?: continue
            val norm = JSONObject()
            val fromObj = m.optJSONObject("from")?.optJSONObject("emailAddress")?.optString("address", "")
            norm.put("from", if (!fromObj.isNullOrBlank()) fromObj else m.optString("from", ""))
            norm.put("subject", m.optString("subject", ""))
            norm.put("preview", m.optString("preview", m.optString("bodyPreview", "")))
            val bodyObj = m.optJSONObject("body")?.optString("content", "")
            norm.put("message", if (!bodyObj.isNullOrBlank()) bodyObj else m.optString("message", m.optString("html", m.optString("body", ""))))
            norm.put("code", m.optString("code", ""))
            norm.put("date", m.optString("date", m.optString("receivedDateTime", "")))
            out.put(norm)
        }
        return out
    }

    private fun fetchDirectMsGraph(email: String, rt: String, cid: String, csec: String): JSONObject {
        val tokenUrls = listOf(
            "https://login.microsoftonline.com/consumers/oauth2/v2.0/token",
            "https://login.microsoftonline.com/common/oauth2/v2.0/token"
        )
        val scopes = listOf(
            "https://graph.microsoft.com/Mail.Read offline_access",
            "https://graph.microsoft.com/.default offline_access",
            ""
        )
        var accessToken = ""
        var rotatedRt = ""
        var lastErr = "MS Graph auth failed"

        for (tUrl in tokenUrls) {
            if (accessToken.isNotBlank()) break
            for (sc in scopes) {
                var conn: HttpURLConnection? = null
                try {
                    val params = mutableListOf(
                        "client_id=${URLEncoder.encode(cid, "UTF-8")}",
                        "grant_type=refresh_token",
                        "refresh_token=${URLEncoder.encode(rt, "UTF-8")}"
                    )
                    if (sc.isNotBlank()) params.add("scope=${URLEncoder.encode(sc, "UTF-8")}")
                    if (csec.isNotBlank()) params.add("client_secret=${URLEncoder.encode(csec, "UTF-8")}")
                    conn = (URL(tUrl).openConnection() as HttpURLConnection).apply {
                        requestMethod = "POST"
                        connectTimeout = 9000
                        readTimeout = 10000
                        doOutput = true
                        setRequestProperty("Content-Type", "application/x-www-form-urlencoded")
                    }
                    OutputStreamWriter(conn.outputStream, Charsets.UTF_8).use { it.write(params.joinToString("&")) }
                    val code = conn.responseCode
                    val stream = if (code in 200..299) conn.inputStream else (conn.errorStream ?: conn.inputStream)
                    val txt = stream?.let { BufferedReader(InputStreamReader(it, Charsets.UTF_8)).readText() } ?: ""
                    val j = JSONObject(txt)
                    if (code in 200..299 && j.has("access_token")) {
                        accessToken = j.optString("access_token", "")
                        rotatedRt = j.optString("refresh_token", "")
                        break
                    }
                    lastErr = j.optString("error", "HTTP $code")
                } catch (e: Exception) {
                    lastErr = e.message ?: "Graph token error"
                } finally {
                    conn?.disconnect()
                }
            }
        }
        if (accessToken.isBlank()) {
            return JSONObject().put("ok", false).put("messages", JSONArray()).put("error", lastErr)
        }

        var gConn: HttpURLConnection? = null
        return try {
            gConn = (URL("https://graph.microsoft.com/v1.0/me/messages?\$top=15&\$orderby=receivedDateTime%20desc").openConnection() as HttpURLConnection).apply {
                requestMethod = "GET"
                connectTimeout = 9000
                readTimeout = 10000
                setRequestProperty("Authorization", "Bearer $accessToken")
                setRequestProperty("Accept", "application/json")
            }
            val code = gConn.responseCode
            val stream = if (code in 200..299) gConn.inputStream else (gConn.errorStream ?: gConn.inputStream)
            val txt = stream?.let { BufferedReader(InputStreamReader(it, Charsets.UTF_8)).readText() } ?: ""
            val gj = JSONObject(txt)
            val msgs = gj.optJSONArray("value")
            if (code in 200..299 && msgs != null) {
                JSONObject()
                    .put("ok", true)
                    .put("messages", normalizeMessages(msgs))
                    .put("source", "ms-graph-direct")
                    .put("rotatedRefreshToken", rotatedRt)
                    .put("error", "")
            } else {
                JSONObject().put("ok", false).put("messages", JSONArray()).put("error", "Graph HTTP $code")
            }
        } catch (e: Exception) {
            JSONObject().put("ok", false).put("messages", JSONArray()).put("error", e.message ?: "Graph error")
        } finally {
            gConn?.disconnect()
        }
    }

    fun fetchInbox(entry: JSONObject?): String {
        if (entry == null) {
            return JSONObject().put("ok", false).put("messages", JSONArray()).put("error", "No mail entry").toString()
        }
        val email = entry.optString("email", "").trim()
        val pw = entry.optString("mail_password", "").trim()
        val rt = entry.optString("refresh_token", "").trim()
        val cid = entry.optString("client_id", "").trim()
        val csec = entry.optString("client_secret", "").trim()

        if (rt.isBlank() || cid.isBlank()) {
            val (code, data) = postJson("https://mailgen.shop/api/edu-mail", JSONObject().put("email", email))
            val msgs = data?.optJSONArray("messages")
            if (code == 200 && msgs != null) {
                return JSONObject().put("ok", true).put("messages", normalizeMessages(msgs)).put("source", "edu-mail").put("error", "").toString()
            }
            return JSONObject().put("ok", false).put("messages", JSONArray()).put("error", data?.optString("error", "Edu mail failed") ?: "Edu mail failed").toString()
        }

        val dataStr = buildString {
            append(email)
            if (pw.isNotBlank()) { append("|"); append(pw) }
            append("|"); append(rt)
            append("|"); append(cid)
            if (csec.isNotBlank() || pw.isBlank()) { append("|"); append(csec) }
        }
        for (mode in listOf("oauth", "graph")) {
            val (code, data) = postJson("https://mailgen.shop/api/get-inbox", JSONObject().put("data", dataStr).put("mode", mode))
            val msgs = data?.optJSONArray("messages")
            if (code == 200 && msgs != null && msgs.length() > 0) {
                return JSONObject()
                    .put("ok", true)
                    .put("messages", normalizeMessages(msgs))
                    .put("source", "get-inbox:$mode")
                    .put("workingMode", mode)
                    .put("workingData", dataStr)
                    .put("error", "")
                    .toString()
            }
        }
        return fetchDirectMsGraph(email, rt, cid, csec).toString()
    }
}
