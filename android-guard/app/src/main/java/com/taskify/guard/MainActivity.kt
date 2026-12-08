package com.taskify.guard

import android.app.AppOpsManager
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Process
import android.provider.Settings
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import android.widget.Toast
import androidx.appcompat.app.AppCompatActivity
import java.util.concurrent.Executors

class MainActivity : AppCompatActivity() {
    private val executor = Executors.newSingleThreadExecutor()
    private lateinit var urlInput: EditText
    private lateinit var tokenInput: EditText
    private lateinit var statusView: TextView

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        val scroll = ScrollView(this).apply {
            setBackgroundColor(Color.parseColor("#090B10"))
        }
        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(48, 64, 48, 64)
        }

        val header = TextView(this).apply {
            text = "Taskify Android Focus Guard"
            textSize = 22f
            setTextColor(Color.WHITE)
        }

        statusView = TextView(this).apply {
            textSize = 13f
            setTextColor(Color.parseColor("#22D3EE"))
            setPadding(0, 16, 0, 28)
        }

        urlInput = EditText(this).apply {
            hint = "Taskify URL (e.g. https://taskify-main-ten.vercel.app)"
            setTextColor(Color.WHITE)
            setHintTextColor(Color.parseColor("#64748B"))
        }

        tokenInput = EditText(this).apply {
            hint = "Paste Guard Token (tk_...)"
            setTextColor(Color.WHITE)
            setHintTextColor(Color.parseColor("#64748B"))
        }

        val saveSyncBtn = Button(this).apply {
            text = "Save & Sync Policy"
            setBackgroundColor(Color.parseColor("#4F46E5"))
            setTextColor(Color.WHITE)
            setOnClickListener {
                GuardPolicyStore.savePairing(
                    this@MainActivity,
                    urlInput.text.toString(),
                    tokenInput.text.toString()
                )
                syncNow()
            }
        }

        val usagePermBtn = Button(this).apply {
            text = "1. Grant Usage Access"
            setOnClickListener {
                startActivity(Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS))
            }
        }

        val overlayPermBtn = Button(this).apply {
            text = "2. Grant Display Over Other Apps"
            setOnClickListener {
                val intent = Intent(
                    Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                    Uri.parse("package:$packageName")
                )
                startActivity(intent)
            }
        }

        val startGuardBtn = Button(this).apply {
            text = "Start Guard Service"
            setBackgroundColor(Color.parseColor("#059669"))
            setTextColor(Color.WHITE)
            setOnClickListener {
                if (!hasUsageStatsPermission() || !Settings.canDrawOverlays(this@MainActivity)) {
                    Toast.makeText(
                        this@MainActivity,
                        "Grant Usage Access and Overlay permissions first",
                        Toast.LENGTH_LONG
                    ).show()
                    return@setOnClickListener
                }
                GuardPolicyStore.savePairing(
                    this@MainActivity,
                    urlInput.text.toString(),
                    tokenInput.text.toString()
                )
                GuardPolicyStore.setServiceEnabled(this@MainActivity, true)
                val svc = Intent(this@MainActivity, AppMonitorService::class.java)
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    startForegroundService(svc)
                } else {
                    startService(svc)
                }
                refreshUi()
            }
        }

        val stopGuardBtn = Button(this).apply {
            text = "Pause Guard Service"
            setOnClickListener {
                GuardPolicyStore.setServiceEnabled(this@MainActivity, false)
                stopService(Intent(this@MainActivity, AppMonitorService::class.java))
                refreshUi()
            }
        }

        root.addView(header)
        root.addView(statusView)
        root.addView(urlInput)
        root.addView(tokenInput)
        root.addView(saveSyncBtn)
        root.addView(usagePermBtn)
        root.addView(overlayPermBtn)
        root.addView(startGuardBtn)
        root.addView(stopGuardBtn)
        scroll.addView(root)
        setContentView(scroll)

        handlePairDeepLink(intent)
        refreshUi()
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        handlePairDeepLink(intent)
        refreshUi()
    }

    override fun onResume() {
        super.onResume()
        refreshUi()
    }

    override fun onDestroy() {
        executor.shutdownNow()
        super.onDestroy()
    }

    private fun handlePairDeepLink(intent: Intent?) {
        val data = intent?.data ?: return
        if (data.scheme == "taskifyguard" && data.host == "pair") {
            val api = data.getQueryParameter("api") ?: ""
            val token = data.getQueryParameter("token") ?: ""
            if (api.isNotBlank() && token.isNotBlank()) {
                GuardPolicyStore.savePairing(this, api, token)
                Toast.makeText(this, "Paired with Taskify!", Toast.LENGTH_SHORT).show()
                syncNow()
            }
        }
    }

    private fun syncNow() {
        val policy = GuardPolicyStore.load(this)
        executor.execute {
            val remote = GuardApiClient.fetchStatus(policy.apiBaseUrl, policy.guardToken)
            runOnUiThread {
                if (remote != null) {
                    GuardPolicyStore.updateRemotePolicy(
                        this,
                        locked = remote.enabled && remote.locked,
                        reason = remote.reason,
                        unlockExpiresAtIso = remote.unlockExpiresAtIso,
                        blockedPackages = remote.blockedPackages
                    )
                    Toast.makeText(this, "Policy synced (${remote.blockedPackages.size} apps)", Toast.LENGTH_SHORT).show()
                } else {
                    Toast.makeText(this, "Sync failed — verify URL & Guard Token", Toast.LENGTH_SHORT).show()
                }
                refreshUi()
            }
        }
    }

    private fun hasUsageStatsPermission(): Boolean {
        val appOps = getSystemService(Context.APP_OPS_SERVICE) as AppOpsManager
        val mode = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            appOps.unsafeCheckOpNoThrow(
                AppOpsManager.OPSTR_GET_USAGE_STATS,
                Process.myUid(),
                packageName
            )
        } else {
            @Suppress("DEPRECATION")
            appOps.checkOpNoThrow(
                AppOpsManager.OPSTR_GET_USAGE_STATS,
                Process.myUid(),
                packageName
            )
        }
        return mode == AppOpsManager.MODE_ALLOWED
    }

    private fun refreshUi() {
        val policy = GuardPolicyStore.load(this)
        if (urlInput.text.isBlank()) urlInput.setText(policy.apiBaseUrl)
        if (tokenInput.text.isBlank() && policy.guardToken.isNotBlank()) {
            tokenInput.setText(policy.guardToken)
        }
        val usageOk = hasUsageStatsPermission()
        val overlayOk = Settings.canDrawOverlays(this)
        statusView.text = buildString {
            appendLine("Service: ${if (policy.serviceEnabled) "RUNNING" else "STOPPED"}")
            appendLine("Lock State: ${if (policy.locked) "LOCKED" else "UNLOCKED"}")
            appendLine("Tracked Apps: ${policy.blockedPackages.size}")
            appendLine("Usage Access: ${if (usageOk) "OK" else "MISSING"} | Overlay: ${if (overlayOk) "OK" else "MISSING"}")
        }
    }
}
