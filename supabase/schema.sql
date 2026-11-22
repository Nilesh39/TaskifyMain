-- ==============================================================================
-- TASKIFY DATABASE SCHEMA & ANTI-CHEAT SECURITY MIGRATION
-- ==============================================================================
-- Extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ------------------------------------------------------------------------------
-- 1. PROFILES TABLE
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    wallet_balance INT NOT NULL DEFAULT 0 CHECK (wallet_balance >= 0),
    lifetime_points INT NOT NULL DEFAULT 0 CHECK (lifetime_points >= 0),
    level TEXT NOT NULL DEFAULT 'Beginner' CHECK (level IN ('Beginner', 'Pro', 'Master')),
    last_bonus_date DATE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- Index for performance
CREATE INDEX IF NOT EXISTS idx_profiles_level ON public.profiles(level);

-- ------------------------------------------------------------------------------
-- 2. TASKS TABLE
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.tasks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    points INT NOT NULL CHECK (points > 0),
    scheduled_date DATE NOT NULL,
    start_time TIME,
    end_time TIME,
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed')),
    completed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- Indexes for querying by user, date and status
CREATE INDEX IF NOT EXISTS idx_tasks_user_date ON public.tasks(user_id, scheduled_date);
CREATE INDEX IF NOT EXISTS idx_tasks_user_status ON public.tasks(user_id, status);

-- ------------------------------------------------------------------------------
-- 3. WALLET LEDGER TABLE
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.wallet_ledger (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    type TEXT NOT NULL, -- 'task_completion', 'reward_purchase', 'daily_bonus', 'session_reward', etc.
    amount INT NOT NULL, -- Positive for credits, negative for debits
    balance_after INT NOT NULL CHECK (balance_after >= 0),
    note TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- Index for user ledger queries
CREATE INDEX IF NOT EXISTS idx_wallet_ledger_user ON public.wallet_ledger(user_id, created_at DESC);

-- ------------------------------------------------------------------------------
-- 4. INVENTORY TABLE
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.inventory (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    minutes INT NOT NULL CHECK (minutes > 0),
    points_paid INT NOT NULL CHECK (points_paid >= 0),
    status TEXT NOT NULL DEFAULT 'available' CHECK (status IN ('available', 'used')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- Index for available inventory
CREATE INDEX IF NOT EXISTS idx_inventory_user_status ON public.inventory(user_id, status);

-- ------------------------------------------------------------------------------
-- 5. ACTIVE SESSIONS TABLE
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.active_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    started_at TIMESTAMPTZ NOT NULL,
    ends_at TIMESTAMPTZ NOT NULL,
    total_minutes INT NOT NULL CHECK (total_minutes > 0),
    points_paid INT NOT NULL CHECK (points_paid >= 0),
    status TEXT NOT NULL DEFAULT 'running' CHECK (status IN ('running', 'completed', 'cancelled')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- Index for session status
CREATE INDEX IF NOT EXISTS idx_active_sessions_user_status ON public.active_sessions(user_id, status);

-- ------------------------------------------------------------------------------
-- 6. DAILY STATS TABLE
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.daily_stats (
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    stat_date DATE NOT NULL,
    points_earned INT NOT NULL DEFAULT 0 CHECK (points_earned >= 0),
    target_met BOOLEAN GENERATED ALWAYS AS (points_earned >= 40) STORED,
    PRIMARY KEY (user_id, stat_date)
);

-- Index for date queries
CREATE INDEX IF NOT EXISTS idx_daily_stats_date ON public.daily_stats(user_id, stat_date DESC);

-- ------------------------------------------------------------------------------
-- 7. AUTOMATED USER REGISTRATION TRIGGER
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
    INSERT INTO public.profiles (id, wallet_balance, lifetime_points, level, created_at, updated_at)
    VALUES (NEW.id, 0, 0, 'Beginner', timezone('utc'::text, now()), timezone('utc'::text, now()))
    ON CONFLICT (id) DO NOTHING;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Trigger on auth.users
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ------------------------------------------------------------------------------
-- 8. STRICT ANTI-CHEAT ROW LEVEL SECURITY (RLS) POLICIES
-- ------------------------------------------------------------------------------
-- Enable RLS across all tables
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wallet_ledger ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.active_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.daily_stats ENABLE ROW LEVEL SECURITY;

-- -----------------------------------------
-- PROFILES POLICIES
-- -----------------------------------------
-- Users can only read their own profile
CREATE POLICY "Users can view own profile"
    ON public.profiles FOR SELECT
    TO authenticated
    USING (auth.uid() = id);

-- BLOCK all client-side direct update of financial/level fields.
-- Only service_role can update balance, points, level, and bonus date.
-- (No UPDATE, INSERT, or DELETE policy for authenticated role on profiles)

-- -----------------------------------------
-- WALLET LEDGER POLICIES
-- -----------------------------------------
-- Users can only SELECT their own transaction history
CREATE POLICY "Users can view own wallet ledger"
    ON public.wallet_ledger FOR SELECT
    TO authenticated
    USING (auth.uid() = user_id);

-- Strictly NO INSERT / UPDATE / DELETE policies for authenticated role.
-- Any client mutation attempt fails RLS automatically.

-- -----------------------------------------
-- INVENTORY POLICIES
-- -----------------------------------------
-- Users can only view their own inventory
CREATE POLICY "Users can view own inventory"
    ON public.inventory FOR SELECT
    TO authenticated
    USING (auth.uid() = user_id);

-- Strictly NO INSERT / UPDATE / DELETE policies for authenticated role.
-- Unlocks and usage must occur via Server Actions / RPC functions.

-- -----------------------------------------
-- ACTIVE SESSIONS POLICIES
-- -----------------------------------------
-- Users can only view their own sessions
CREATE POLICY "Users can view own active sessions"
    ON public.active_sessions FOR SELECT
    TO authenticated
    USING (auth.uid() = user_id);

-- Strictly NO INSERT / UPDATE / DELETE policies for authenticated role.

-- -----------------------------------------
-- DAILY STATS POLICIES
-- -----------------------------------------
-- Users can only view their own daily stats
CREATE POLICY "Users can view own daily stats"
    ON public.daily_stats FOR SELECT
    TO authenticated
    USING (auth.uid() = user_id);

-- Strictly NO INSERT / UPDATE / DELETE policies for authenticated role.

-- -----------------------------------------
-- TASKS POLICIES
-- -----------------------------------------
-- Users can view their own tasks
CREATE POLICY "Users can view own tasks"
    ON public.tasks FOR SELECT
    TO authenticated
    USING (auth.uid() = user_id);

-- Users can create active tasks for themselves
CREATE POLICY "Users can insert own active tasks"
    ON public.tasks FOR INSERT
    TO authenticated
    WITH CHECK (
        auth.uid() = user_id
        AND status = 'active'
        AND completed_at IS NULL
    );

-- Users can update non-completed tasks (title, scheduling)
-- Note: direct change of status to 'completed' is strictly blocked
-- to prevent cheating points!
CREATE POLICY "Users can update own active tasks"
    ON public.tasks FOR UPDATE
    TO authenticated
    USING (auth.uid() = user_id AND status = 'active')
    WITH CHECK (auth.uid() = user_id AND status = 'active' AND completed_at IS NULL);

-- Users can delete their own active tasks
CREATE POLICY "Users can delete own tasks"
    ON public.tasks FOR DELETE
    TO authenticated
    USING (auth.uid() = user_id AND status = 'active');


-- ------------------------------------------------------------------------------
-- 9. ATOMIC ANTI-CHEAT STORED PROCEDURES (RPC FUNCTIONS)
-- ------------------------------------------------------------------------------

-- Function A: Atomically Complete Task & Award Points with Level Progression
CREATE OR REPLACE FUNCTION public.complete_task_secure(
    p_task_id UUID,
    p_user_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_task RECORD;
    v_new_balance INT;
    v_new_lifetime INT;
    v_new_level TEXT;
    v_daily_points INT;
    v_target_met BOOLEAN;
BEGIN
    -- 1. Lock and fetch task row
    SELECT * INTO v_task
    FROM public.tasks
    WHERE id = p_task_id AND user_id = p_user_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Task not found or access denied';
    END IF;

    IF v_task.status = 'completed' THEN
        RAISE EXCEPTION 'Task is already marked as completed';
    END IF;

    -- 2. Mark task as completed
    UPDATE public.tasks
    SET status = 'completed',
        completed_at = timezone('utc'::text, now())
    WHERE id = p_task_id;

    -- 3. Lock profile row & update wallet balance and lifetime points
    UPDATE public.profiles
    SET wallet_balance = wallet_balance + v_task.points,
        lifetime_points = lifetime_points + v_task.points,
        level = CASE
            WHEN (lifetime_points + v_task.points) >= 500 THEN 'Master'
            WHEN (lifetime_points + v_task.points) >= 200 THEN 'Pro'
            ELSE 'Beginner'
        END,
        updated_at = timezone('utc'::text, now())
    WHERE id = p_user_id
    RETURNING wallet_balance, lifetime_points, level INTO v_new_balance, v_new_lifetime, v_new_level;

    -- 4. Record entry in immutable wallet ledger
    INSERT INTO public.wallet_ledger (user_id, type, amount, balance_after, note)
    VALUES (
        p_user_id,
        'task_completion',
        v_task.points,
        v_new_balance,
        'Completed task: ' || v_task.title
    );

    -- 5. Upsert daily stats
    INSERT INTO public.daily_stats (user_id, stat_date, points_earned)
    VALUES (p_user_id, CURRENT_DATE, v_task.points)
    ON CONFLICT (user_id, stat_date)
    DO UPDATE SET points_earned = public.daily_stats.points_earned + EXCLUDED.points_earned
    RETURNING points_earned, target_met INTO v_daily_points, v_target_met;

    -- 6. Return response
    RETURN jsonb_build_object(
        'success', true,
        'task_id', p_task_id,
        'points_awarded', v_task.points,
        'wallet_balance', v_new_balance,
        'lifetime_points', v_new_lifetime,
        'level', v_new_level,
        'daily_points', v_daily_points,
        'daily_target_met', v_target_met
    );
END;
$$;

-- Function B: Atomically Purchase Reward / Inventory Session
CREATE OR REPLACE FUNCTION public.purchase_reward_secure(
    p_user_id UUID,
    p_minutes INT,
    p_cost INT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_current_balance INT;
    v_new_balance INT;
    v_inventory_id UUID;
BEGIN
    IF p_cost < 0 THEN
        RAISE EXCEPTION 'Invalid purchase cost';
    END IF;

    IF p_minutes <= 0 THEN
        RAISE EXCEPTION 'Minutes must be greater than 0';
    END IF;

    -- Lock and verify balance
    SELECT wallet_balance INTO v_current_balance
    FROM public.profiles
    WHERE id = p_user_id
    FOR UPDATE;

    IF v_current_balance IS NULL THEN
        RAISE EXCEPTION 'User profile not found';
    END IF;

    IF v_current_balance < p_cost THEN
        RAISE EXCEPTION 'Insufficient balance: required %, available %', p_cost, v_current_balance;
    END IF;

    -- Deduct balance
    UPDATE public.profiles
    SET wallet_balance = wallet_balance - p_cost,
        updated_at = timezone('utc'::text, now())
    WHERE id = p_user_id
    RETURNING wallet_balance INTO v_new_balance;

    -- Add to immutable ledger
    INSERT INTO public.wallet_ledger (user_id, type, amount, balance_after, note)
    VALUES (
        p_user_id,
        'reward_purchase',
        -p_cost,
        v_new_balance,
        'Purchased ' || p_minutes || ' min focus/gaming unlock'
    );

    -- Create inventory item
    INSERT INTO public.inventory (user_id, minutes, points_paid, status)
    VALUES (p_user_id, p_minutes, p_cost, 'available')
    RETURNING id INTO v_inventory_id;

    RETURN jsonb_build_object(
        'success', true,
        'inventory_id', v_inventory_id,
        'minutes', p_minutes,
        'points_paid', p_cost,
        'wallet_balance', v_new_balance
    );
END;
$$;

-- Function C: Atomically Start Session from Inventory
CREATE OR REPLACE FUNCTION public.start_session_secure(
    p_user_id UUID,
    p_inventory_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_item RECORD;
    v_session_id UUID;
    v_starts_at TIMESTAMPTZ := timezone('utc'::text, now());
    v_ends_at TIMESTAMPTZ;
BEGIN
    -- Lock and verify inventory item
    SELECT * INTO v_item
    FROM public.inventory
    WHERE id = p_inventory_id AND user_id = p_user_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Inventory item not found or access denied';
    END IF;

    IF v_item.status <> 'available' THEN
        RAISE EXCEPTION 'Inventory item is already used';
    END IF;

    -- Mark item as used
    UPDATE public.inventory
    SET status = 'used'
    WHERE id = p_inventory_id;

    v_ends_at := v_starts_at + (v_item.minutes || ' minutes')::INTERVAL;

    -- Create active session
    INSERT INTO public.active_sessions (
        user_id, started_at, ends_at, total_minutes, points_paid, status
    )
    VALUES (
        p_user_id, v_starts_at, v_ends_at, v_item.minutes, v_item.points_paid, 'running'
    )
    RETURNING id INTO v_session_id;

    RETURN jsonb_build_object(
        'success', true,
        'session_id', v_session_id,
        'started_at', v_starts_at,
        'ends_at', v_ends_at,
        'total_minutes', v_item.minutes
    );
END;
$$;

-- Function D: Atomically Claim Daily Bonus
CREATE OR REPLACE FUNCTION public.claim_daily_bonus_secure(
    p_user_id UUID,
    p_bonus_points INT DEFAULT 15
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_profile RECORD;
    v_new_balance INT;
    v_new_lifetime INT;
    v_new_level TEXT;
    v_daily_points INT;
    v_target_met BOOLEAN;
BEGIN
    SELECT * INTO v_profile
    FROM public.profiles
    WHERE id = p_user_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Profile not found';
    END IF;

    IF v_profile.last_bonus_date = CURRENT_DATE THEN
        RAISE EXCEPTION 'Daily bonus already claimed today';
    END IF;

    -- Update profile
    UPDATE public.profiles
    SET wallet_balance = wallet_balance + p_bonus_points,
        lifetime_points = lifetime_points + p_bonus_points,
        last_bonus_date = CURRENT_DATE,
        level = CASE
            WHEN (lifetime_points + p_bonus_points) >= 500 THEN 'Master'
            WHEN (lifetime_points + p_bonus_points) >= 200 THEN 'Pro'
            ELSE 'Beginner'
        END,
        updated_at = timezone('utc'::text, now())
    WHERE id = p_user_id
    RETURNING wallet_balance, lifetime_points, level INTO v_new_balance, v_new_lifetime, v_new_level;

    -- Record in ledger
    INSERT INTO public.wallet_ledger (user_id, type, amount, balance_after, note)
    VALUES (
        p_user_id,
        'daily_bonus',
        p_bonus_points,
        v_new_balance,
        'Daily login streak bonus'
    );

    -- Update daily stats
    INSERT INTO public.daily_stats (user_id, stat_date, points_earned)
    VALUES (p_user_id, CURRENT_DATE, p_bonus_points)
    ON CONFLICT (user_id, stat_date)
    DO UPDATE SET points_earned = public.daily_stats.points_earned + EXCLUDED.points_earned
    RETURNING points_earned, target_met INTO v_daily_points, v_target_met;

    RETURN jsonb_build_object(
        'success', true,
        'points_awarded', p_bonus_points,
        'wallet_balance', v_new_balance,
        'lifetime_points', v_new_lifetime,
        'level', v_new_level,
        'daily_points', v_daily_points,
        'daily_target_met', v_target_met
    );
END;
$$;
