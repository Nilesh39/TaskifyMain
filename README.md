# Taskify — Gamified Anti-Cheat Productivity Web App & PWA

**Taskify** is a full-stack gamified productivity platform built with **Next.js 16 (App Router)**, **Supabase (PostgreSQL + Auth + Row Level Security + Realtime)**, **Tailwind CSS**, **Recharts**, and **Google Gemini 2.5 Flash**. Users earn verifiable points from scheduled quests, hit a daily **40-point benchmark**, unlock time-gated gaming/entertainment passes with **50% bulk discounts**, track streaks, and install the app as a mobile/desktop **PWA**.

- **Live Deployment**: https://taskify-main-ten.vercel.app
- **Vercel Project**: https://vercel.com/nilesh39s-projects/taskify-main
- **GitHub Repository**: https://github.com/Nilesh39/TaskifyMain

---

## 🛠️ Tech Stack

- **Framework**: Next.js 16.4 (App Router, Turbopack, `proxy.ts` session handling), React 19, TypeScript
- **Styling**: Tailwind CSS v4 (Dark Mode default with custom neon/gaming animations in `app/globals.css`)
- **Database, Auth & Realtime**: PostgreSQL via Supabase (Email/Password + Google OAuth, strict RLS, Realtime `postgres_changes`)
- **Anti-Cheat Security Engine**: Supabase Service Role client executing atomic PostgreSQL stored procedures (`SECURITY DEFINER`) with `SELECT ... FOR UPDATE` row locking
- **Validation**: Zod v4 (`lib/api-helpers.ts`) across API routes
- **AI Integration**: Google Gemini 2.5 Flash (`gemini-2.5-flash` via server-side `x-goog-api-key` header) with per-user sliding-window rate limiting and heuristic fallback
- **Charts**: Recharts (Monthly progress bar chart with 40-pt reference line and green/red status bars)
- **PWA**: Web App Manifest (`public/manifest.json`), PNG icons, Service Worker (`public/sw.js`), and cross-platform install triggers

---

## ✨ Complete Feature Set

### 1. Authentication & Security (`proxy.ts`)
- Email/Password and Google OAuth authentication (`app/login/page.tsx`, `app/signup/page.tsx`, `app/auth/callback/route.ts`).
- Next.js 16 **`proxy.ts`** (`lib/supabase/middleware.ts`) protects private routes, bypasses redundant checks when no auth cookie is present or on API routes (which validate JWT independently), and excludes static PWA assets (`manifest.json`, `sw.js`, icons).
- Actionable auth error hints (`formatAuthError` in `lib/supabase/client.ts`).

### 2. Separate Laptop & Mobile UI Shells
- **Laptop / Desktop (`lg:` ≥ 1024px)**:
  - Persistent **Left Command Sidebar** (`components/shell/DesktopSidebar.tsx`) with live Rank/XP, Wallet balance, Daily 40-pt Quota progress bar, vertical view navigation, Quick Create Quest CTA, Desktop PWA Install button, and Sign Out.
  - Workspace Top Header (`components/shell/AppShell.tsx`) with live view title, **`Live` / `Syncing` / `Offline`** badge, reactive local date, wallet pill, and sticky unified Active Timer / Offline banner stack.
  - Multi-column 12-column bento/split grids inside all views.
- **Mobile (`< 1024px`)**:
  - Compact top bar + zero-overlap sticky timer/offline stack.
  - **4-Slot Floating Pill Bottom Navigation Bar** (`components/shell/BottomNav.tsx`): **Home**, **Calendar**, **Store** (with voucher badge), and **More** (opens a floating menu with **Analytics & Streaks**, **Locking Apps**, **Profile & Passbook**, **Install Taskify App**, and **Add New Quest**).

### 3. Today's Focus, Mandatory Quest Creation & Daily Bonus (`HomeView.tsx`)
- **Daily 40-Pt Energy Bar**: Tracks `daily_stats.points_earned` against the 40-point daily benchmark (`UNSUCCESSFUL` in red/amber vs glowing green `SUCCESSFUL` at 100%).
- **Daily Planning Bonus (`+10 pts`)**: Scheduling 5+ quests for today awards `+10` points atomically (`create_task_with_bonus` or `POST /api/daily-bonus`).
- **Mandatory Add/Edit Quest Modal** (`components/modals/TaskModal.tsx`):
  - Enforces **all fields mandatory** (`title`, `points`, `scheduled_date`, `start_time`, `end_time` with `end_time > start_time`).
  - Features interactive point tier cards (`+5` to `+40` + custom `1–100`), quick date chips (`Today` / `Tomorrow`), smart time defaults, and quick duration presets (`+15m`, `+30m`, `+60m`, `+90m`).
- **Daily Routine & Repeat Tomorrow**:
  - **Routine** 1-tap starter button adds 3 balanced daily quests (`45 pts` potential).
  - **Repeat** (`Repeat` icon) clones any active or completed quest to tomorrow in 1 tap.
- **Completed Task Reversals**: Editing points downward or deleting a completed quest shows `ConfirmReversalModal.tsx` and atomically reverses points from `wallet_balance`, `lifetime_points`, `daily_stats`, and logs a `reversal` in `wallet_ledger`.

### 4. Deep-Work Focus Timer, Tab Countdown, Audio Chimes & Haptics
- **Quest Focus Mode** (`HomeView.tsx`): Start an in-page countdown timer (`5–120 mins`) directly on any active quest with Pause, Resume, Stop, and **"Finish & Claim"** controls.
- **Browser Tab Title Countdown** (`ActiveTimerWidget.tsx`): Updates `document.title` to `🎮 MM:SS | Taskify` while a gaming pass runs and restores default title when finished.
- **Web Audio Chimes & Haptics** (`lib/sound.ts`): Synthesized chimes for quest start/end reminders, focus block completion, gaming session expiry, and a celebratory milestone arpeggio when crossing `>= 40` points, paired with `navigator.vibrate()` mobile haptics.

### 5. Future Calendar Planning & Notifications (`CalendarView.tsx`)
- Interactive monthly grid showing quest counts per date, planned vs earned points, and **Done / Repeat / Edit / Delete** actions directly on scheduled timeline cards.
- Quests scheduled for future dates stay hidden from Today's Focus and unlock automatically at **12:00 AM** local time.
- Web Notification API toggle with local `start_time` & `end_time` alerts and in-app toast fallback (`ToastContainer.tsx`).

### 6. Reward Store, Inventory & Strict Anti-Cheat Timer (`StoreView.tsx`)
- Quick presets (`15m`, `30m`, `60m`, `90m`) + custom minute input (`1–720m`).
- **50% Bulk Discount**: Any purchase or top-up `>= 60` minutes costs `CEIL(minutes * 0.5)` points.
- Choose **Start Immediately** or **Save to Inventory** (`Use Now` later).
- **Server-Synced Timer**: Runs strictly against PostgreSQL `ends_at - NOW()`. Closing the browser never pauses the timer.
- **Top-Up & Smart Refund** (`TopUpModal.tsx`, `CancelSessionModal.tsx`):
  - `< 120s` elapsed: **100% full refund**
  - `>= 120s` elapsed: Pro-rata refund based on remaining server seconds.

### 7. Wallet Passbook, Monthly Analytics & Offline JSON Backup
- **Wallet Passbook** (`WalletPassbookModal.tsx`, `GET /api/wallet/ledger`): Paginated bank-passbook view with type filters (`all`, `task_earn`, `login_bonus`, `reward_spend`, `top_up`, `session_refund`, `reversal`), signed amounts, and running `balance_after`.
- **Monthly Progress & Streak Engine** (`AnalyticsView.tsx`, `GET /api/analytics/monthly`): Recharts bar chart with 40-pt reference line, month switcher, `current_streak`, `longest_streak`, and `success_rate`.
- **Level Progression & Export-Only Backup** (`ProfileView.tsx`, `GET /api/export`): Ranks (`Beginner` `0–500`, `Pro` `501–2000`, `Master` `2001+`) and timestamped `taskify-backup-YYYY-MM-DD.json` download (intentionally no JSON import to prevent local tampering).

### 8. AI Questline Suggester (`AiTaskSuggester.tsx`)
- Server-side `POST /api/ai/suggest-tasks` calls **Gemini 2.5 Flash** (`process.env.GEMINI_API_KEY` via `x-goog-api-key` header) with structured JSON output, rate limiting (`6 req/min/user`), and intelligent heuristic fallback.
- Includes one-tap **"Add to Today"** with auto-computed valid `start_time` / `end_time`.

### 9. Locking Apps Showcase (`LockingAppsView.tsx`)
- Animated cyber-shield orbital showcase displaying *"It Will Release Soon On App — Stay Tuned!"* with upcoming Focus App Blocker integration previews and persistent `localStorage` waitlist confirmation.

### 10. Real-Time Live Updates & Installable PWA
- **Zero-Refresh Live Sync** (`lib/taskify-context.tsx`):
  - **Layer 1**: Parallel SSR hydration (`Promise.all` in `app/page.tsx`) + Supabase Realtime `postgres_changes` across all 6 tables (`profiles`, `tasks`, `daily_stats`, `inventory`, `active_sessions`, `wallet_ledger`).
  - **Layer 2**: Cross-tab `BroadcastChannel('taskify-live-sync')` instant synchronization.
  - **Layer 3**: Online reconnect sync, visible-tab `20s` heartbeat, and `15s` midnight (`12:00 AM`) date rollover detector.
  - `dataVersion` triggers live updates inside `AnalyticsView` and `WalletPassbookModal`.
- **PWA Support**: `public/manifest.json`, `public/sw.js` (with branded dark offline fallback HTML + `navigator.onLine` offline banner), `public/icons/*.png`, `public/apple-touch-icon.png`, and `lib/use-pwa-install.ts`.

---

## 📁 Project Structure

```
TaskifyMain/
├── app/
│   ├── api/
│   │   ├── ai/suggest-tasks/route.ts      # POST: Gemini 2.5 Flash breakdown + fallback
│   │   ├── analytics/monthly/route.ts     # GET: Monthly chart array & streak engine
│   │   ├── daily-bonus/route.ts           # POST: Atomic 5-quest daily planning bonus
│   │   ├── export/route.ts                # GET: Timestamped JSON archive download
│   │   ├── inventory/[id]/use/route.ts    # POST: Activate voucher to running session
│   │   ├── rewards/unlock/route.ts        # POST: Unlock pass (50% discount >= 60m)
│   │   ├── rewards/purchase/route.ts      # Legacy alias -> unlock_reward_secure
│   │   ├── sessions/active/route.ts       # GET: Server clock sync & auto-expiry
│   │   ├── sessions/top-up/route.ts       # POST: Extend active session
│   │   ├── sessions/cancel/route.ts       # POST: Smart grace/pro-rata refund
│   │   ├── sessions/start/route.ts        # Legacy alias -> use_inventory_secure
│   │   ├── tasks/route.ts                 # GET / POST (all fields mandatory)
│   │   ├── tasks/[id]/route.ts            # PATCH / DELETE (with point reversal)
│   │   ├── tasks/[id]/complete/route.ts   # POST: Atomic completion + timezone stat_date
│   │   ├── tasks/create/route.ts          # Legacy task create alias
│   │   ├── tasks/complete/route.ts        # Legacy task complete alias
│   │   └── wallet/ledger/route.ts         # GET: Paginated passbook entries
│   ├── auth/callback/route.ts             # GET: OAuth code exchange
│   ├── login/page.tsx                     # Email + Google Login
│   ├── signup/page.tsx                    # Email + Google Signup
│   ├── globals.css                        # Dark theme & orbital/float keyframes
│   ├── layout.tsx                         # Viewport, themeColor, PWA metadata & icons
│   └── page.tsx                           # SSR parallel fetch & AppShell mount
├── components/
│   ├── ai/AiTaskSuggester.tsx             # Collapsible Gemini task breakdown card
│   ├── modals/
│   │   ├── TaskModal.tsx                  # Mandatory Add/Edit Quest modal
│   │   ├── ConfirmReversalModal.tsx       # Completed quest reversal confirmation
│   │   ├── TopUpModal.tsx                 # Active timer top-up modal
│   │   ├── CancelSessionModal.tsx         # Smart refund cancellation modal
│   │   └── CreateTaskModal.tsx            # Legacy modal component
│   ├── notifications/ToastContainer.tsx   # Mobile/Desktop safe toast stack
│   ├── passbook/WalletPassbookModal.tsx   # Live-updating filterable passbook modal
│   ├── shell/
│   │   ├── AppShell.tsx                   # Dual Mobile/Laptop shell + offline & live pills
│   │   ├── BottomNav.tsx                  # Mobile 4-slot floating pill bar + More menu
│   │   └── DesktopSidebar.tsx             # Laptop left command sidebar
│   ├── timer/ActiveTimerWidget.tsx        # Sticky server-synced HUD + tab title clock
│   └── views/
│       ├── HomeView.tsx                   # Focus lists, 40-pt bar, Deep-Work timer, Routine
│       ├── CalendarView.tsx               # Monthly planner + Done/Repeat/Edit/Delete
│       ├── StoreView.tsx                  # 50% bulk store & inventory vouchers
│       ├── AnalyticsView.tsx              # Recharts monthly bar chart & streaks
│       ├── LockingAppsView.tsx            # Animated "Release Soon on App" showcase
│       └── ProfileView.tsx                # Rank progress, passbook preview & JSON export
├── lib/
│   ├── api-helpers.ts                     # Auth check & Zod error formatter
│   ├── sound.ts                           # Web Audio chimes & mobile haptics
│   ├── taskify-context.tsx                # Realtime, BroadcastChannel, midnight rollover
│   ├── use-pwa-install.ts                 # Service worker registration & install hook
│   └── supabase/
│       ├── admin.ts                       # Service Role client (server routes only)
│       ├── client.ts                      # Browser client + formatAuthError
│       ├── middleware.ts                  # Cookie fast-path & session refresh helper
│       └── server.ts                      # SSR / Route Handler Supabase client
├── public/
│   ├── icons/                             # 192px, 512px, maskable-512px PNG icons
│   ├── apple-touch-icon.png               # 180px iOS icon
│   ├── manifest.json                      # Standalone PWA manifest
│   └── sw.js                              # Static cache + dark offline HTML fallback
├── supabase/schema.sql                    # Tables, triggers, RLS, RPCs & Realtime pub
├── types/database.types.ts                # PostgreSQL TypeScript definitions
├── proxy.ts                               # Next.js 16 Proxy entry point
├── .env.example                           # Environment variable template
└── package.json
```

---

## 🔒 Row Level Security (RLS) & Anti-Cheat Model

| Table | `SELECT` | Client `INSERT` / `UPDATE` / `DELETE` | Mutated By |
|---|---|---|---|
| `profiles` | `auth.uid() = id` | Blocked | Service Role RPC only |
| `tasks` | `auth.uid() = user_id` | Active only (no `status='completed'`) | Service Role RPC for complete/reversal |
| `wallet_ledger` | `auth.uid() = user_id` | Blocked | Service Role RPC only |
| `inventory` | `auth.uid() = user_id` | Blocked | Service Role RPC only |
| `active_sessions` | `auth.uid() = user_id` | Blocked | Service Role RPC only |
| `daily_stats` | `auth.uid() = user_id` | Blocked | Service Role RPC only |

---

## 🚀 Setup & Deployment Guide

### 1. Database Migration (Supabase)
1. Open your Supabase **SQL Editor** and execute [`supabase/schema.sql`](file:///c:/Users/LENOVO/Desktop/TaskifyMain/supabase/schema.sql).
2. In **Authentication → URL Configuration**, set:
   - **Site URL**: `http://localhost:3000` (or your Vercel production URL)
   - **Redirect URLs**: `http://localhost:3000/auth/callback` and `https://taskify-main-ten.vercel.app/auth/callback`
3. *(Optional)* Verify **Database → Publications → `supabase_realtime`** includes all 6 Taskify tables for instant cross-device WebSocket pushes.

### 2. Environment Variables (`.env.local` & Vercel)
Copy [`.env.example`](file:///c:/Users/LENOVO/Desktop/TaskifyMain/.env.example) to `.env.local` and configure the same values in **Vercel → Settings → Environment Variables**:

```env
NEXT_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-supabase-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-supabase-service-role-key
NEXT_PUBLIC_SITE_URL=http://localhost:3000
GEMINI_API_KEY=your-gemini-api-key
```

### 3. Run Locally
```bash
npm install
npm run dev      # Development server (http://localhost:3000)
# OR
npm run build && npm run start
```
