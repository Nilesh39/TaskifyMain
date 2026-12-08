package com.taskify.guard

import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.os.Bundle
import android.view.Gravity
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView
import androidx.activity.OnBackPressedCallback
import androidx.appcompat.app.AppCompatActivity

class LockScreenActivity : AppCompatActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        // Prevent Back button from returning to the blocked app
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                goToHomeScreen()
            }
        })

        val policy = GuardPolicyStore.load(this)
        val blockedPkg = intent.getStringExtra("blocked_package") ?: "Distraction App"

        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            setBackgroundColor(Color.parseColor("#090B10"))
            setPadding(64, 64, 64, 64)
        }

        val badge = TextView(this).apply {
            text = "TASKIFY FOCUS GUARD"
            textSize = 12f
            setTextColor(Color.parseColor("#22D3EE"))
            gravity = Gravity.CENTER
        }

        val title = TextView(this).apply {
            text = "App Locked"
            textSize = 28f
            setTextColor(Color.WHITE)
            gravity = Gravity.CENTER
            setPadding(0, 24, 0, 12)
        }

        val pkgLabel = TextView(this).apply {
            text = blockedPkg
            textSize = 13f
            setTextColor(Color.parseColor("#94A3B8"))
            gravity = Gravity.CENTER
        }

        val reasonText = TextView(this).apply {
            text = policy.reason
            textSize = 15f
            setTextColor(Color.parseColor("#FBBF24"))
            gravity = Gravity.CENTER
            setPadding(0, 32, 0, 48)
        }

        val openTaskifyBtn = Button(this).apply {
            text = "Open Taskify to Earn / Unlock"
            setBackgroundColor(Color.parseColor("#4F46E5"))
            setTextColor(Color.WHITE)
            setOnClickListener {
                val url = policy.apiBaseUrl.ifBlank { "https://taskify-main-ten.vercel.app" }
                startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)))
                finish()
            }
        }

        val homeBtn = Button(this).apply {
            text = "Return to Home Screen"
            setBackgroundColor(Color.parseColor("#1E263D"))
            setTextColor(Color.parseColor("#CBD5E1"))
            setOnClickListener { goToHomeScreen() }
        }

        root.addView(badge)
        root.addView(title)
        root.addView(pkgLabel)
        root.addView(reasonText)
        root.addView(openTaskifyBtn)
        root.addView(homeBtn)
        setContentView(root)
    }

    private fun goToHomeScreen() {
        val home = Intent(Intent.ACTION_MAIN).apply {
            addCategory(Intent.CATEGORY_HOME)
            flags = Intent.FLAG_ACTIVITY_NEW_TASK
        }
        startActivity(home)
        finish()
    }
}
