# Taskify Main - Gamified Anti-Cheat Productivity Web App

A gamified productivity platform with PostgreSQL anti-cheat security, daily goals (40 pts target), immutable financial/points ledger, and verifiable reward unlocks.

---

## 🛠️ Tech Stack

- **Framework**: Next.js 16 (App Router), TypeScript
- **Styling**: Tailwind CSS (Default Dark Mode with Neon/Gaming accents)
- **Database & Auth**: PostgreSQL via Supabase (Auth + Database + Row Level Security)
- **Security**: Supabase Service Role client for atomic server-side API routes & PostgreSQL stored procedures (`SECURITY DEFINER`)
- **Icons**: Lucide React

---

## 📁 Project Structure

```
TaskifyMain/
├── app/
│   ├── api/
│   │   ├── daily-bonus/        # POST /api/daily-bonus (claim daily streak bonus)
│   │   ├── rewards/purchase/   # POST /api/rewards/purchase (unlock gaming passes)
│   │   ├── sessions/start/     # POST /api/sessions/start (start timer session)
│   │   ├── tasks/complete/     # POST /api/tasks/complete (atomic completion & points)
│   │   └── tasks/create/       # POST /api/tasks/create (add new task)
│   ├── auth/callback/          # GET /auth/callback (OAuth code exchange)
│   ├── login/                  # Supabase Auth Login (Email + Google)
│   ├── signup/                 # Supabase Auth Registration
│   ├── globals.css             # Tailwind v4 dark theme with custom neon utilities
│   ├── layout.tsx              # Root HTML layout with dark mode
│   └── page.tsx                # Protected server component rendering AppShell
├── components/
│   ├── modals/
│   │   └── CreateTaskModal.tsx # Quest creation drawer
│   ├── shell/
│   │   ├── AppShell.tsx        # Persistent shell with zero-reload tab management
│   │   └── BottomNav.tsx       # Bottom Navigation Bar (Home, Calendar, Store, Analytics, Profile)
│   └── views/
│       ├── HomeView.tsx        # Today's quests, 40-pt daily target bar, streak bonus
│       ├── CalendarView.tsx    # Date selector strip, timeline, points planned vs earned
│       ├── StoreView.tsx       # Reward store, inventory passes, live session HUD
│       ├── AnalyticsView.tsx   # Level progression (Beginner/Pro/Master), streak stats
│       └── ProfileView.tsx     # Player stats, immutable wallet ledger audit trail
├── lib/
│   └── supabase/
│       ├── admin.ts            # Supabase Service Role client (API routes only)
│       ├── client.ts           # Browser client for client components
│       ├── middleware.ts       # Session refresh and route protection helper
│       └── server.ts           # Server component / route handler client
├── supabase/
│   └── schema.sql              # PostgreSQL DDL, RLS policies, trigger & RPC functions
├── types/
│   └── database.types.ts       # TypeScript Database interface matching schema
├── middleware.ts               # Next.js protected routes middleware
├── .env.example                # Supabase environment variables template
└── package.json
```

---

## 🛡️ Anti-Cheat & PostgreSQL Security Architecture

### 1. Database Schema (`supabase/schema.sql`)

Normalized PostgreSQL tables with strict constraints:

- **`profiles`**:
  - `id` (UUID PK references `auth.users(id)` ON DELETE CASCADE)
  - `wallet_balance` (INT NOT NULL DEFAULT 0 CHECK (`wallet_balance >= 0`))
  - `lifetime_points` (INT NOT NULL DEFAULT 0 CHECK (`lifetime_points >= 0`))
  - `level` (TEXT NOT NULL DEFAULT `'Beginner'` CHECK (`level IN ('Beginner', 'Pro', 'Master')`))
  - `last_bonus_date` (DATE)
  - `created_at` (TIMESTAMPTZ)
  - `updated_at` (TIMESTAMPTZ)

- **`tasks`**:
  - `id` (UUID PK DEFAULT `gen_random_uuid()`)
  - `user_id` (UUID FK references `auth.users(id)` ON DELETE CASCADE)
  - `title` (TEXT NOT NULL)
  - `points` (INT NOT NULL CHECK (`points > 0`))
  - `scheduled_date` (DATE NOT NULL)
  - `start_time` (TIME)
  - `end_time` (TIME)
  - `status` (TEXT NOT NULL DEFAULT `'active'` CHECK (`status IN ('active', 'completed')`))
  - `completed_at` (TIMESTAMPTZ)
  - `created_at` (TIMESTAMPTZ)

- **`wallet_ledger`**:
  - `id` (UUID PK DEFAULT `gen_random_uuid()`)
  - `user_id` (UUID FK references `auth.users(id)` ON DELETE CASCADE)
  - `type` (TEXT NOT NULL)
  - `amount` (INT NOT NULL)
  - `balance_after` (INT NOT NULL CHECK (`balance_after >= 0`))
  - `note` (TEXT)
  - `created_at` (TIMESTAMPTZ)

- **`inventory`**:
  - `id` (UUID PK DEFAULT `gen_random_uuid()`)
  - `user_id` (UUID FK references `auth.users(id)` ON DELETE CASCADE)
  - `minutes` (INT NOT NULL CHECK (`minutes > 0`))
  - `points_paid` (INT NOT NULL CHECK (`points_paid >= 0`))
  - `status` (TEXT NOT NULL DEFAULT `'available'` CHECK (`status IN ('available', 'used')`))
  - `created_at` (TIMESTAMPTZ)

- **`active_sessions`**:
  - `id` (UUID PK DEFAULT `gen_random_uuid()`)
  - `user_id` (UUID FK references `auth.users(id)` ON DELETE CASCADE)
  - `started_at` (TIMESTAMPTZ NOT NULL)
  - `ends_at` (TIMESTAMPTZ NOT NULL)
  - `total_minutes` (INT NOT NULL CHECK (`total_minutes > 0`))
  - `points_paid` (INT NOT NULL CHECK (`points_paid >= 0`))
  - `status` (TEXT NOT NULL DEFAULT `'running'` CHECK (`status IN ('running', 'completed', 'cancelled')`))
  - `created_at` (TIMESTAMPTZ)

- **`daily_stats`**:
  - `user_id` (UUID FK references `auth.users(id)` ON DELETE CASCADE)
  - `stat_date` (DATE NOT NULL)
  - `points_earned` (INT NOT NULL DEFAULT 0 CHECK (`points_earned >= 0`))
  - `target_met` (BOOLEAN GENERATED ALWAYS AS (`points_earned >= 40`) STORED)
  - `PRIMARY KEY (user_id, stat_date)`

### 2. Strict Row Level Security (RLS) Rules

- **SELECT**: Authenticated users can only read rows where `auth.uid() = user_id` (or `id` on `profiles`).
- **NO Direct INSERT / UPDATE / DELETE**:
  - `wallet_ledger`: Zero INSERT/UPDATE/DELETE policies for authenticated users.
  - `daily_stats`: Zero INSERT/UPDATE/DELETE policies for authenticated users.
  - `inventory`: Zero INSERT/UPDATE/DELETE policies for authenticated users.
  - `active_sessions`: Zero INSERT/UPDATE/DELETE policies for authenticated users.
  - `profiles`: Balance, lifetime points, level, and bonus dates are strictly read-only for clients.
  - `tasks`: Authenticated users can only insert or update active task metadata. Setting `status = 'completed'` directly from client is blocked so users cannot counterfeit points.

### 3. Atomic Stored Procedures (RPC Functions)

All point transfers, reward unlocks, and sessions run exclusively through server-side ACID procedures:
1. `complete_task_secure(p_task_id, p_user_id)`:
   Locks the task, verifies ownership and non-completed status, marks it completed, increments `wallet_balance` and `lifetime_points`, updates level (`Beginner` -> `Pro` -> `Master`), appends to `wallet_ledger`, and updates `daily_stats`.
2. `purchase_reward_secure(p_user_id, p_minutes, p_cost)`:
   Locks user profile, validates balance, deducts points, logs to `wallet_ledger`, and grants item into `inventory`.
3. `start_session_secure(p_user_id, p_inventory_id)`:
   Validates inventory voucher, transitions to `'used'`, and records timed session into `active_sessions`.
4. `claim_daily_bonus_secure(p_user_id, p_bonus_points)`:
   Verifies `last_bonus_date <> CURRENT_DATE`, adds bonus points, updates ledger and daily stats.

---

## 🚀 Getting Started

### 1. Environment Configuration

Copy `.env.example` to `.env.local` and add your Supabase credentials:

```bash
cp .env.example .env.local
```

```env
NEXT_PUBLIC_SUPABASE_URL=https://your-supabase-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-supabase-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-supabase-service-role-key
NEXT_PUBLIC_SITE_URL=http://localhost:3000
```

### 2. Run Database Migration in Supabase

Open your Supabase Project Dashboard -> **SQL Editor**, and run the SQL migration located at:
`supabase/schema.sql`

### 3. Run Development Server

```bash
npm run dev
```

Visit [http://localhost:3000](http://localhost:3000) to access Taskify.
