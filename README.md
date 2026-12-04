# Taskify - Gamified Anti-Cheat Productivity Web App

A gamified productivity platform with PostgreSQL anti-cheat security, daily goals (40 pts benchmark), immutable financial/points ledger, verifiable reward economy, monthly analytics with streaks, AI task breakdown, and offline JSON export.

- **Vercel Project**: https://vercel.com/nilesh39s-projects/taskify-main
- **GitHub Repository**: https://github.com/Nilesh39/TaskifyMain

---

## 🛠️ Tech Stack

- **Framework**: Next.js 16 (App Router), React 19, TypeScript
- **Styling**: Tailwind CSS (Default Dark Mode with Neon/Gaming accents)
- **Data Visualization**: Recharts (Monthly progress bar chart with 40-pt reference benchmark)
- **AI Integration**: Google Gemini API (`gemini-1.5-flash`) via secure server-side route with rate limiting & heuristic fallback
- **Validation**: Zod v4 (strict input validation on every API endpoint)
- **Database & Auth**: PostgreSQL via Supabase (Auth + Database + Row Level Security)
- **Security Engine**: Supabase Service Role client executing atomic PostgreSQL stored procedures (`SECURITY DEFINER`) with `SELECT ... FOR UPDATE` row locking to prevent double-spending and race conditions.

---

## 📁 Project Structure

```
TaskifyMain/
├── app/
│   ├── api/
│   │   ├── tasks/
│   │   │   ├── route.ts              # POST /api/tasks (Create + Daily Planning Bonus), GET /api/tasks
│   │   │   ├── [id]/
│   │   │   │   ├── route.ts          # PATCH /api/tasks/[id], DELETE /api/tasks/[id] (with point reversals)
│   │   │   │   └── complete/
│   │   │   │       └── route.ts      # POST /api/tasks/[id]/complete (Atomic completion & level update)
│   │   ├── rewards/
│   │   │   └── unlock/
│   │   │       └── route.ts          # POST /api/rewards/unlock (50% bulk discount, instant/inventory)
│   │   ├── inventory/
│   │   │   └── [id]/
│   │   │       └── use/
│   │   │           └── route.ts      # POST /api/inventory/[id]/use (Activate voucher to active session)
│   │   ├── sessions/
│   │   │   ├── active/
│   │   │   │   └── route.ts          # GET /api/sessions/active (Server-time check & auto-expiry)
│   │   │   ├── top-up/
│   │   │   │   └── route.ts          # POST /api/sessions/top-up (Session extension with bulk discount)
│   │   │   └── cancel/
│   │   │       └── route.ts          # POST /api/sessions/cancel (Smart refund: <2m 100%, pro-rata after)
│   │   ├── daily-bonus/
│   │   │   └── route.ts              # POST /api/daily-bonus (Daily streak bonus)
│   │   ├── wallet/
│   │   │   └── ledger/
│   │   │       └── route.ts          # GET /api/wallet/ledger (Paginated immutable transaction passbook)
│   │   ├── analytics/
│   │   │   └── monthly/
│   │   │       └── route.ts          # GET /api/analytics/monthly (Daily points array & streak engine)
│   │   ├── ai/
│   │   │   └── suggest-tasks/
│   │   │       └── route.ts          # POST /api/ai/suggest-tasks (Gemini 1.5 Flash task breakdown)
│   │   └── export/
│   │       └── route.ts              # GET /api/export (Anti-cheat offline JSON archive download)
│   ├── auth/callback/                # GET /auth/callback (OAuth code exchange)
│   ├── login/                        # Supabase Auth Login (Email + Google)
│   ├── signup/                       # Supabase Auth Registration
│   ├── globals.css                   # Dark theme with custom gamer neon utilities
│   ├── layout.tsx                    # Root HTML layout with dark mode
│   └── page.tsx                      # Protected server component rendering AppShell
├── components/
│   ├── ai/
│   │   └── AiTaskSuggester.tsx       # Collapsible AI task decomposition card with "Add to Today"
│   ├── passbook/
│   │   └── WalletPassbookModal.tsx   # Bank-style passbook modal with type filter chips & pagination
│   ├── modals/
│   │   ├── TaskModal.tsx             # Quest creation & editing drawer
│   │   └── ConfirmReversalModal.tsx  # Confirmation warning for completed task edits/deletions
│   ├── shell/
│   │   ├── AppShell.tsx              # Persistent shell with zero-reload tab management
│   │   └── BottomNav.tsx             # Bottom Navigation Bar (Home, Calendar, Store, Analytics, Profile)
│   └── views/
│       ├── HomeView.tsx              # Today's focus, 40-pt energy bar, AI Suggester, active/completed lists
│       ├── CalendarView.tsx          # Date selector strip, timeline, points planned vs earned
│       ├── StoreView.tsx             # Reward shop, inventory vouchers, live countdown HUD & top-up/cancel
│       ├── AnalyticsView.tsx         # Recharts monthly bar chart (40 pt line), streaks, rank progression
│       └── ProfileView.tsx           # Player stats, level progression, passbook preview & JSON backup
├── lib/
│   ├── api-helpers.ts                # Authenticated JWT session check and Zod error formatter
│   ├── taskify-context.tsx           # Client-side state manager and optimistic mutations
│   └── supabase/
│       ├── admin.ts                  # Supabase Service Role client (API routes only)
│       ├── client.ts                 # Browser client for client components
│       ├── middleware.ts             # Session refresh and route protection helper
│       └── server.ts                 # Server component / route handler client
├── supabase/
│   └── schema.sql                    # Full PostgreSQL DDL, RLS policies, trigger & atomic RPC functions
├── types/
│   └── database.types.ts             # TypeScript Database interface matching schema
├── middleware.ts                     # Next.js protected routes middleware
├── .env.example                      # Environment variables template (Supabase + Gemini API)
└── package.json
```

---

## ⚡ Backend API Endpoints & PostgreSQL RPC Functions

### 1. Task Management & Daily Bonus APIs

#### `POST /api/tasks`
- **Body**: `{ title: string, points: number (> 0), scheduled_date: string (YYYY-MM-DD), start_time?: string, end_time?: string }`
- **Validation**: Strict Zod schema.
- **RPC**: `create_task_with_bonus(p_user_id, p_title, p_points, p_scheduled_date, p_start_time, p_end_time)`
- **Anti-Cheat Daily Bonus**:
  - Checks if the user has $\ge 5$ tasks scheduled for today (`CURRENT_DATE`).
  - If `profiles.last_bonus_date` is not today, atomically credits `+10` points to `wallet_balance` and `lifetime_points`, sets `last_bonus_date = CURRENT_DATE`, recalculates `level`, and writes a `login_bonus` entry to `wallet_ledger`.

#### `POST /api/tasks/[id]/complete`
- **Params**: `id` (UUID).
- **RPC**: `complete_task_secure(p_task_id, p_user_id)`
- **Anti-Cheat Logic**:
  - Row locking: `SELECT * FROM tasks WHERE id = p_task_id AND user_id = p_user_id FOR UPDATE`.
  - Verifies `status = 'active'`, marks `'completed'`, sets `completed_at = NOW()`.
  - Credits points to `wallet_balance` and `lifetime_points`.
  - Recalculates `level`:
    - `0 - 500`: `'Beginner'`
    - `501 - 2000`: `'Pro'`
    - `2001+`: `'Master'`
  - Upserts `daily_stats` (`points_earned += points`), where PostgreSQL automatically computes stored generated column `target_met = points_earned >= 40`.
  - Logs `task_earn` in `wallet_ledger`.

#### `PATCH /api/tasks/[id]`
- **Params**: `id` (UUID).
- **Body**: Partial update (`title`, `points`, `scheduled_date`, `start_time`, `end_time`, `status`).
- **RPC**: `update_task_secure(p_task_id, p_user_id, ...)`
- **Anti-Cheat Point Reversal**:
  - Allows editing both active and completed tasks.
  - If points are reduced on a `'completed'` task or status is changed back to `'active'`, the difference is atomically reversed from `wallet_balance` (verifying `wallet_balance >= diff`), `lifetime_points`, and `daily_stats`.
  - Logs a `reversal` entry in `wallet_ledger`.

#### `DELETE /api/tasks/[id]`
- **Params**: `id` (UUID).
- **RPC**: `delete_task_secure(p_task_id, p_user_id)`
- **Anti-Cheat Point Reversal**:
  - If a `'completed'` task is deleted, reverses its points from `wallet_balance` (checks non-negative balance), `lifetime_points`, and `daily_stats`.
  - Logs a `reversal` entry in `wallet_ledger`.

---

### 2. Reward Economy & Inventory APIs

#### `POST /api/rewards/unlock`
- **Body**: `{ minutes: number (> 0), mode: 'instant' | 'inventory' }`
- **RPC**: `unlock_reward_secure(p_user_id, p_minutes, p_mode)`
- **Pricing & Bulk Discount**:
  - Base rate: `1 point = 1 minute`.
  - If `minutes >= 60`: **50% bulk discount** $\to$ `points_paid = CEIL(minutes * 0.5)`.
    - *30 mins = 30 pts*
    - *60 mins = 30 pts (50% off)*
    - *120 mins = 60 pts (50% off)*
- **Anti-Cheat Row Locking**:
  - Locks profile, checks `wallet_balance >= points_paid`, debits balance, and logs `reward_spend` in `wallet_ledger`.
  - If `mode === 'inventory'`: Inserts item into `inventory` (`status = 'available'`).
  - If `mode === 'instant'`: Verifies no other running session exists, then starts a new row in `active_sessions` (`started_at = NOW()`, `ends_at = NOW() + make_interval(mins => minutes)`).

#### `POST /api/inventory/[id]/use`
- **Params**: `id` (UUID).
- **RPC**: `use_inventory_secure(p_user_id, p_inventory_id)`
- **Logic**:
  - Locks voucher row, verifies `status = 'available'`.
  - Verifies no other running session exists (auto-expires any old session if `NOW() >= ends_at`).
  - Marks voucher `'used'` and inserts into `active_sessions` (`status = 'running'`).

---

### 3. Anti-Cheat Timer, Top-Up & Smart Refund APIs

#### `GET /api/sessions/active`
- **RPC**: `get_active_session_secure(p_user_id)`
- **Server Clock Synchronization**:
  - Fetches the user's running session.
  - If `NOW() >= ends_at`, automatically marks session `'completed'` in the database and returns `{ session: null }`.
  - Computes `remaining_seconds = GREATEST(0, EXTRACT(EPOCH FROM (ends_at - NOW())))`.
  - **The timer never pauses** when the browser is closed or backgrounded.

#### `POST /api/sessions/top-up`
- **Body**: `{ sessionId: string (UUID), extraMinutes: number (> 0) }`
- **RPC**: `top_up_session_secure(p_user_id, p_session_id, p_extra_minutes)`
- **Pricing**: Applies the same **50% discount** if `extraMinutes >= 60` (`cost = CEIL(extraMinutes * 0.5)`).
- **Logic**: Deducts points from `wallet_balance`, extends `ends_at = ends_at + make_interval(mins => extraMinutes)`, increments `total_minutes` and `points_paid`, and logs `top_up` in `wallet_ledger`.

#### `POST /api/sessions/cancel`
- **Body**: `{ sessionId: string (UUID) }`
- **RPC**: `cancel_session_secure(p_user_id, p_session_id)`
- **Smart Refund Formula**:
  - Computes `elapsed_seconds = EXTRACT(EPOCH FROM (NOW() - started_at))`
  - Computes `remaining_seconds = GREATEST(0, EXTRACT(EPOCH FROM (ends_at - NOW())))`
  - **Grace Period**: If `elapsed_seconds < 120` (within 2 minutes of start), grants **100% full refund** (`refund_points = session.points_paid`).
  - **Pro-Rata Refund**: If `elapsed_seconds >= 120` and `remaining_seconds > 0`:
    $$\text{refund\_points} = \left\lfloor \text{points\_paid} \times \left(\frac{\text{remaining\_seconds}}{\text{total\_minutes} \times 60}\right) \right\rfloor$$
  - Marks session `'cancelled'`.
  - Credits `refund_points` back to `wallet_balance` and logs `session_refund` in `wallet_ledger`.

---

### 4. Wallet Passbook, Analytics, AI & Export APIs (Phase 4)

#### `GET /api/wallet/ledger`
- **Query Params**: `type=all|task_earn|login_bonus|reward_spend|top_up|session_refund|reversal`, `page=1`, `limit=25`.
- **Response**: `{ entries: LedgerEntry[], pagination: { page, limit, total, totalPages } }`.
- **UI**: Bank-passbook-style modal with transaction type chips, signed amounts (`+` green / `-` red), running `balance_after`, and pagination.

#### `GET /api/analytics/monthly`
- **Query Params**: `month=YYYY-MM` (defaults to current month).
- **Response**:
  - `days`: Complete array of every calendar day in the month with `points_earned` and `target_met` ($\ge 40$).
  - `stats`: `current_streak`, `longest_streak`, `total_points`, `successful_days`, `total_days`.
- **UI**: Interactive Recharts bar chart with horizontal reference line at $40\text{ pts}$, dynamic bar color coding (Green for successful, Red for unsuccessful), and month switcher controls.

#### `POST /api/ai/suggest-tasks`
- **Body**: `{ goal: string }`.
- **Model**: Server-side Google Gemini 1.5 Flash (`process.env.GEMINI_API_KEY`) with structured JSON schema output, rate limiting, and heuristic decomposition fallback.
- **Output**: 3–5 actionable subtasks with estimated times and point values ($5–25\text{ pts}$).
- **UI**: Collapsible Home Screen card with one-click "Add to Today" integration.

#### `GET /api/export`
- **Authentication**: Verified Supabase JWT session.
- **Response**: Direct file download `taskify-backup-YYYY-MM-DD.json` containing complete timestamped tables (`profile`, `tasks`, `wallet_ledger`, `daily_stats`, `inventory`, `active_sessions`).
- **Anti-Cheat Integrity**: Intentionally export-only (no client-side JSON import) to prevent tampering with balances, levels, or vouchers.

---

## 🔒 Row Level Security (RLS) & Anti-Cheat Summary

| Table | SELECT | INSERT | UPDATE | DELETE | Mutated By |
|---|---|---|---|---|---|
| `profiles` | `auth.uid() = id` | Blocked | Blocked | Blocked | Supabase Service Role RPC only |
| `tasks` | `auth.uid() = user_id` | Active only | Active only (no status='completed') | Active only | Client (active) & Service Role (completed/reversals) |
| `wallet_ledger` | `auth.uid() = user_id` | Blocked | Blocked | Blocked | Supabase Service Role RPC only |
| `inventory` | `auth.uid() = user_id` | Blocked | Blocked | Blocked | Supabase Service Role RPC only |
| `active_sessions` | `auth.uid() = user_id` | Blocked | Blocked | Blocked | Supabase Service Role RPC only |
| `daily_stats` | `auth.uid() = user_id` | Blocked | Blocked | Blocked | Supabase Service Role RPC only |

---

## 🚀 Running the Project

1. Run the database migration script in your Supabase SQL Editor:
   [`supabase/schema.sql`](file:///c:/Users/LENOVO/Desktop/TaskifyMain/supabase/schema.sql)
2. Ensure environment variables are configured in `.env.local`:
   ```env
   NEXT_PUBLIC_SUPABASE_URL=https://your-supabase-project.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=your-supabase-anon-key
   SUPABASE_SERVICE_ROLE_KEY=your-supabase-service-role-key
   NEXT_PUBLIC_SITE_URL=http://localhost:3000
   GEMINI_API_KEY=your-gemini-api-key # optional, falls back to heuristic engine
   ```
3. Start the dev server:
   ```bash
   npm run dev
   ```
