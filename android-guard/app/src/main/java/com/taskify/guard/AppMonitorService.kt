package com.taskify.guard

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.app.usage.UsageEvents
import android.app.usage.UsageStatsManager
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import androidx.core.app.NotificationCompat
import java.util.concurrent.Executors

class AppMonitorService : Service() {
    private val handler = Handler(Looper.getMainLooper())
    private val networkExecutor = Executors.newSingleThreadExecutor()
    private var lastSyncedMs = 0L
    private var lastForegroundPackage: String? = null
    private var lastBlockedLaunchMs = 0L

    private val pollRunnable = object : Runnable {
        override fun run() {
            val now = System.currentTimeMillis()
            if (now - lastSyncedMs >= 15_000L) {
                lastSyncedMs = now
                syncPolicyInBackground()
            }

            checkForegroundApp(now)
            handler.postDelayed(this, 900L)
        }
    }

    override fun onCreate() {
        super.onCreate()
        ensureChannel()
        startForeground(NOTIFICATION_ID, buildNotification("Taskify Guard active"))
        handler.post(pollRunnable)
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        return START_STICKY
    }

    override fun onDestroy() {
        handler.removeCallbacks(pollRunnable)
        networkExecutor.shutdownNow()
        super.onDestroy()
    }

    override fun onBind(intent: Intent?): IBinder? = null

    private fun syncPolicyInBackground() {
        networkExecutor.execute {
            val current = GuardPolicyStore.load(this)
            val remote = GuardApiClient.fetchStatus(current.apiBaseUrl, current.guardToken)
            if (remote != null) {
                GuardPolicyStore.updateRemotePolicy(
                    this,
                    locked = remote.enabled && remote.locked,
                    reason = remote.reason,
                    unlockExpiresAtIso = remote.unlockExpiresAtIso,
                    blockedPackages = remote.blockedPackages
                )
                val statusText = if (remote.enabled && remote.locked) {
                    "Locking ${remote.blockedPackages.size} distraction apps"
                } else {
                    "Apps currently unlocked"
                }
                val mgr = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
                mgr.notify(NOTIFICATION_ID, buildNotification(statusText))
            }
        }
    }

    private fun checkForegroundApp(now: Long) {
        val usm = getSystemService(Context.USAGE_STATS_SERVICE) as? UsageStatsManager ?: return
        val events = usm.queryEvents(now - 5_000L, now)
        val event = UsageEvents.Event()
        var latestPkg = lastForegroundPackage
        var latestTs = 0L

        while (events.hasNextEvent()) {
            events.getNextEvent(event)
            if (event.eventType == UsageEvents.Event.ACTIVITY_RESUMED && event.timeStamp >= latestTs) {
                latestTs = event.timeStamp
                latestPkg = event.packageName
            }
        }

        if (!latestPkg.isNullOrBlank()) {
            lastForegroundPackage = latestPkg
            if (GuardPolicyStore.shouldBlockPackage(this, latestPkg) && now - lastBlockedLaunchMs > 1_200L) {
                lastBlockedLaunchMs = now
                val lockIntent = Intent(this, LockScreenActivity::class.java).apply {
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
                    putExtra("blocked_package", latestPkg)
                }
                startActivity(lockIntent)
            }
        }
    }

    private fun ensureChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                CHANNEL_ID,
                "Taskify Focus Guard",
                NotificationManager.IMPORTANCE_LOW
            )
            val mgr = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            mgr.createNotificationChannel(channel)
        }
    }

    private fun buildNotification(text: String): Notification {
        val openIntent = PendingIntent.getActivity(
            this,
            0,
            Intent(this, MainActivity::class.java),
            PendingIntent.FLAG_IMMUTABLE
        )
        return NotificationCompat.Builder(this, CHANNEL_ID)
            .setContentTitle("Taskify Guard")
            .setContentText(text)
            .setSmallIcon(android.R.drawable.ic_lock_lock)
            .setOngoing(true)
            .setContentIntent(openIntent)
            .build()
    }

    companion object {
        private const val CHANNEL_ID = "taskify_guard_service"
        private const val NOTIFICATION_ID = 4040
    }
}
