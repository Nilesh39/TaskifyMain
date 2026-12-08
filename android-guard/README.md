# Taskify Guard — Native Android App Blocker Companion

This Android Kotlin companion connects directly to Taskify's `/api/guard/status` anti-cheat endpoint to lock distracting Android apps (`YouTube`, `Instagram`, `Discord`, games, etc.) until you complete your daily 40-pt target or activate a timed Reward Store pass.

## How to Build & Install
1. Open `android-guard/` in **Android Studio** (JDK 17+, Android SDK 35).
2. Let Gradle sync, then connect your Android phone via USB (with USB Debugging enabled) or build an APK via **Build → Build Bundle(s) / APK(s) → Build APK(s)**.
3. Install the APK on your Android phone.
4. Open **Taskify** in Chrome/PWA on your **Android phone**, open **More → Locking Apps**, enable **Android Focus Guard**, pick apps to lock, and tap **Generate Guard Token → 1-Tap Pair Android App** (or paste the token manually in Taskify Guard).
5. Inside **Taskify Guard**, grant the 2 Android permissions:
   - **Usage Access** (`Settings → Apps → Special app access → Usage access`)
   - **Display Over Other Apps** (`Settings → Apps → Special app access → Display over other apps`)
6. Tap **Start Guard Service**. Whenever a locked app is opened while locked, Taskify Guard intercepts it with a full-screen lock overlay and keeps enforcing `unlock_expires_at` even offline.
