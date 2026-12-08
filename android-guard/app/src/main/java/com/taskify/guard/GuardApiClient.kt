package com.taskify.guard

import org.json.JSONObject
import java.io.BufferedReader
import java.io.InputStreamReader
import java.net.HttpURLConnection
import java.net.URL
import java.time.LocalDate

data class RemoteGuardStatus(
    val locked: Boolean,
    val enabled: Boolean,
    val reason: String,
    val unlockExpiresAtIso: String?,
    val blockedPackages: Set<String>
)

object GuardApiClient {
    fun fetchStatus(apiBaseUrl: String, guardToken: String): RemoteGuardStatus? {
        if (apiBaseUrl.isBlank() || guardToken.isBlank()) return null

        val localDate = LocalDate.now().toString()
        val endpoint = "${apiBaseUrl.trimEnd('/')}/api/guard/status?local_date=$localDate"
        val conn = (URL(endpoint).openConnection() as HttpURLConnection).apply {
            requestMethod = "GET"
            connectTimeout = 8000
            readTimeout = 8000
            setRequestProperty("Authorization", "Bearer $guardToken")
            setRequestProperty("Accept", "application/json")
        }

        return try {
            val code = conn.responseCode
            if (code !in 200..299) {
                null
            } else {
                val body = BufferedReader(InputStreamReader(conn.inputStream)).use { it.readText() }
                val json = JSONObject(body)
                val pkgArr = json.optJSONArray("blocked_packages")
                val pkgs = mutableSetOf<String>()
                if (pkgArr != null) {
                    for (i in 0 until pkgArr.length()) {
                        val p = pkgArr.optString(i)
                        if (p.isNotBlank()) pkgs.add(p)
                    }
                }
                val expires = if (json.isNull("unlock_expires_at")) null else json.optString("unlock_expires_at")
                RemoteGuardStatus(
                    locked = json.optBoolean("locked", false),
                    enabled = json.optBoolean("enabled", false),
                    reason = json.optString("reason", "Locked by Taskify Focus Guard"),
                    unlockExpiresAtIso = expires,
                    blockedPackages = pkgs
                )
            }
        } catch (_: Exception) {
            null
        } finally {
            conn.disconnect()
        }
    }
}
