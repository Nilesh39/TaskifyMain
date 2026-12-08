package com.taskify.guard

import android.content.Context
import java.time.Instant

data class GuardPolicy(
    val apiBaseUrl: String,
    val guardToken: String,
    val serviceEnabled: Boolean,
    val locked: Boolean,
    val reason: String,
    val unlockExpiresAtMs: Long,
    val blockedPackages: Set<String>
)

object GuardPolicyStore {
    private const val PREFS = "taskify_guard_prefs"
    private const val KEY_API_URL = "api_base_url"
    private const val KEY_TOKEN = "guard_token"
    private const val KEY_SERVICE_ENABLED = "service_enabled"
    private const val KEY_LOCKED = "locked"
    private const val KEY_REASON = "reason"
    private const val KEY_UNLOCK_EXPIRES_MS = "unlock_expires_ms"
    private const val KEY_BLOCKED_PACKAGES = "blocked_packages"

    private const val DEFAULT_URL = "https://taskify-main-ten.vercel.app"

    fun load(context: Context): GuardPolicy {
        val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        val packages = prefs.getStringSet(KEY_BLOCKED_PACKAGES, emptySet()) ?: emptySet()
        return GuardPolicy(
            apiBaseUrl = prefs.getString(KEY_API_URL, DEFAULT_URL) ?: DEFAULT_URL,
            guardToken = prefs.getString(KEY_TOKEN, "") ?: "",
            serviceEnabled = prefs.getBoolean(KEY_SERVICE_ENABLED, false),
            locked = prefs.getBoolean(KEY_LOCKED, true),
            reason = prefs.getString(KEY_REASON, "Complete quests or unlock a Reward Store pass.")
                ?: "Complete quests or unlock a Reward Store pass.",
            unlockExpiresAtMs = prefs.getLong(KEY_UNLOCK_EXPIRES_MS, 0L),
            blockedPackages = packages
        )
    }

    fun savePairing(context: Context, apiBaseUrl: String, guardToken: String) {
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
            .putString(KEY_API_URL, apiBaseUrl.trimEnd('/'))
            .putString(KEY_TOKEN, guardToken.trim())
            .apply()
    }

    fun setServiceEnabled(context: Context, enabled: Boolean) {
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
            .putBoolean(KEY_SERVICE_ENABLED, enabled)
            .apply()
    }

    fun updateRemotePolicy(
        context: Context,
        locked: Boolean,
        reason: String,
        unlockExpiresAtIso: String?,
        blockedPackages: Set<String>
    ) {
        val expiresMs = if (!unlockExpiresAtIso.isNullOrBlank()) {
            try {
                Instant.parse(unlockExpiresAtIso).toEpochMilli()
            } catch (_: Exception) {
                0L
            }
        } else {
            0L
        }

        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
            .putBoolean(KEY_LOCKED, locked)
            .putString(KEY_REASON, reason)
            .putLong(KEY_UNLOCK_EXPIRES_MS, expiresMs)
            .putStringSet(KEY_BLOCKED_PACKAGES, blockedPackages)
            .apply()
    }

    /**
     * Anti-cheat check: even if offline, if an active Reward Store pass expired locally,
     * treat the app as locked immediately.
     */
    fun shouldBlockPackage(context: Context, packageName: String): Boolean {
        val policy = load(context)
        if (!policy.serviceEnabled) return false
        if (packageName == context.packageName) return false
        if (!policy.blockedPackages.contains(packageName)) return false

        if (!policy.locked) {
            if (policy.unlockExpiresAtMs > 0L && System.currentTimeMillis() >= policy.unlockExpiresAtMs) {
                return true
            }
            return false
        }
        return true
    }
}
