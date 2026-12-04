-- ==============================================================================
-- TASKIFY DATABASE SCHEMA & ANTI-CHEAT SECURITY MIGRATION (PHASE 1 & 2)
-- ==============================================================================
-- Extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ------------------------------------------------------------------------------
-- 1. HELPER: LEVEL CALCULATION
-- ------------------------------------------------------------------------------
-- 0-500: 'Beginner', 501-2000: 'Pro', 2001+: 'Master'
CREATE OR REPLACE FUNCTION public.calculate_level(p_lifetime_points INT)
RETURNS TEXT
LANGUAGE sql
IMMUTABLE
AS $$
    SELECT CASE
        WHEN p_lifetime_points > 2000 THEN 'Master'
        WHEN p_lifetime_points > 500 THEN 'Pro'
        ELSE 'Beginner'
    END;
$$;

-- ------------------------------------------------------------------------------
-- 2. PROFILES TABLE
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

CREATE INDEX IF NOT EXISTS idx_profiles_level ON public.profiles(level);

-- ------------------------------------------------------------------------------
-- 3. TASKS TABLE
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

CREATE INDEX IF NOT EXISTS idx_tasks_user_date ON public.tasks(user_id, scheduled_date);
CREATE INDEX IF NOT EXISTS idx_tasks_user_status ON public.tasks(user_id, status);

-- ------------------------------------------------------------------------------
-- 4. WALLET LEDGER TABLE
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.wallet_ledger (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    type TEXT NOT NULL, -- 'login_bonus', 'task_earn', 'reversal', 'reward_spend', 'top_up', 'session_refund'
    amount INT NOT NULL, -- Positive for credits, negative for debits
    balance_after INT NOT NULL CHECK (balance_after >= 0),
    note TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_wallet_ledger_user ON public.wallet_ledger(user_id, created_at DESC);

-- ------------------------------------------------------------------------------
-- 5. INVENTORY TABLE
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.inventory (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    minutes INT NOT NULL CHECK (minutes > 0),
    points_paid INT NOT NULL CHECK (points_paid >= 0),
    status TEXT NOT NULL DEFAULT 'available' CHECK (status IN ('available', 'used')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_inventory_user_status ON public.inventory(user_id, status);

-- ------------------------------------------------------------------------------
-- 6. ACTIVE SESSIONS TABLE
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

CREATE INDEX IF NOT EXISTS idx_active_sessions_user_status ON public.active_sessions(user_id, status);

-- ------------------------------------------------------------------------------
-- 7. DAILY STATS TABLE
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.daily_stats (
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    stat_date DATE NOT NULL,
    points_earned INT NOT NULL DEFAULT 0 CHECK (points_earned >= 0),
    target_met BOOLEAN GENERATED ALWAYS AS (points_earned >= 40) STORED,
    PRIMARY KEY (user_id, stat_date)
);

CREATE INDEX IF NOT EXISTS idx_daily_stats_date ON public.daily_stats(user_id, stat_date DESC);

-- ------------------------------------------------------------------------------
-- 8. AUTOMATED USER REGISTRATION TRIGGER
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

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Backfill profiles for any users created before this migration
INSERT INTO public.profiles (id, wallet_balance, lifetime_points, level, created_at, updated_at)
SELECT id, 0, 0, 'Beginner', timezone('utc'::text, now()), timezone('utc'::text, now())
FROM auth.users
ON CONFLICT (id) DO NOTHING;

-- ------------------------------------------------------------------------------
-- 9. STRICT ANTI-CHEAT ROW LEVEL SECURITY (RLS) POLICIES
-- ------------------------------------------------------------------------------
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wallet_ledger ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.active_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.daily_stats ENABLE ROW LEVEL SECURITY;

-- Profiles: Users can only read own profile
CREATE POLICY "Users can view own profile"
    ON public.profiles FOR SELECT
    TO authenticated
    USING (auth.uid() = id);

-- Wallet Ledger: SELECT only (zero client mutations)
CREATE POLICY "Users can view own wallet ledger"
    ON public.wallet_ledger FOR SELECT
    TO authenticated
    USING (auth.uid() = user_id);

-- Inventory: SELECT only
CREATE POLICY "Users can view own inventory"
    ON public.inventory FOR SELECT
    TO authenticated
    USING (auth.uid() = user_id);

-- Active Sessions: SELECT only
CREATE POLICY "Users can view own active sessions"
    ON public.active_sessions FOR SELECT
    TO authenticated
    USING (auth.uid() = user_id);

-- Daily Stats: SELECT only
CREATE POLICY "Users can view own daily stats"
    ON public.daily_stats FOR SELECT
    TO authenticated
    USING (auth.uid() = user_id);

-- Tasks: SELECT own tasks
CREATE POLICY "Users can view own tasks"
    ON public.tasks FOR SELECT
    TO authenticated
    USING (auth.uid() = user_id);

-- Tasks: Clients can insert active tasks (or use server API)
CREATE POLICY "Users can insert own active tasks"
    ON public.tasks FOR INSERT
    TO authenticated
    WITH CHECK (
        auth.uid() = user_id
        AND status = 'active'
        AND completed_at IS NULL
    );

-- Tasks: Direct client status to completed is strictly blocked
CREATE POLICY "Users can update own active tasks"
    ON public.tasks FOR UPDATE
    TO authenticated
    USING (auth.uid() = user_id AND status = 'active')
    WITH CHECK (auth.uid() = user_id AND status = 'active' AND completed_at IS NULL);

CREATE POLICY "Users can delete own tasks"
    ON public.tasks FOR DELETE
    TO authenticated
    USING (auth.uid() = user_id AND status = 'active');


-- ------------------------------------------------------------------------------
-- 10. ATOMIC POSTGRESQL RPC FUNCTIONS (ANTI-CHEAT ECONOMY ENGINE)
-- ------------------------------------------------------------------------------

-- ------------------------------------------------------------------------------
-- RPC 1: CREATE TASK WITH DAILY LOGIN/PLANNING BONUS
-- ------------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.create_task_with_bonus(UUID, TEXT, INT, DATE, TIME, TIME);
CREATE OR REPLACE FUNCTION public.create_task_with_bonus(
    p_user_id UUID,
    p_title TEXT,
    p_points INT,
    p_scheduled_date DATE,
    p_start_time TIME DEFAULT NULL,
    p_end_time TIME DEFAULT NULL,
    p_local_date DATE DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_task_id UUID;
    v_today DATE;
    v_today_task_count INT;
    v_profile RECORD;
    v_bonus_awarded BOOLEAN := false;
    v_bonus_points INT := 10;
    v_new_balance INT;
    v_new_lifetime INT;
    v_new_level TEXT;
BEGIN
    IF p_points <= 0 THEN
        RAISE EXCEPTION 'Task points must be greater than 0';
    END IF;

    IF p_title IS NULL OR length(trim(p_title)) = 0 THEN
        RAISE EXCEPTION 'Task title cannot be empty';
    END IF;

    -- Anti-cheat timezone support: accept client local date only within +-1 day of UTC CURRENT_DATE
    v_today := CASE
        WHEN p_local_date IS NOT NULL AND p_local_date BETWEEN (CURRENT_DATE - 1) AND (CURRENT_DATE + 1)
            THEN p_local_date
        ELSE CURRENT_DATE
    END;

    -- 1. Insert the task
    INSERT INTO public.tasks (
        user_id, title, points, scheduled_date, start_time, end_time, status
    )
    VALUES (
        p_user_id, trim(p_title), p_points, p_scheduled_date, p_start_time, p_end_time, 'active'
    )
    RETURNING id INTO v_task_id;

    -- 2. Daily Planning / Login Bonus check:
    -- If scheduled for today AND user now has >= 5 tasks for today
    IF p_scheduled_date = v_today THEN
        SELECT COUNT(*) INTO v_today_task_count
        FROM public.tasks
        WHERE user_id = p_user_id AND scheduled_date = v_today;

        -- Lock profile to inspect last_bonus_date
        SELECT * INTO v_profile
        FROM public.profiles
        WHERE id = p_user_id
        FOR UPDATE;

        IF v_today_task_count >= 5 AND (v_profile.last_bonus_date IS NULL OR v_profile.last_bonus_date < v_today) THEN
            v_new_balance := v_profile.wallet_balance + v_bonus_points;
            v_new_lifetime := v_profile.lifetime_points + v_bonus_points;
            v_new_level := public.calculate_level(v_new_lifetime);

            UPDATE public.profiles
            SET wallet_balance = v_new_balance,
                lifetime_points = v_new_lifetime,
                level = v_new_level,
                last_bonus_date = v_today,
                updated_at = timezone('utc'::text, now())
            WHERE id = p_user_id;

            INSERT INTO public.wallet_ledger (
                user_id, type, amount, balance_after, note
            )
            VALUES (
                p_user_id,
                'login_bonus',
                v_bonus_points,
                v_new_balance,
                'Daily planning bonus (5+ quests scheduled for today)'
            );

            v_bonus_awarded := true;
        END IF;
    END IF;

    RETURN jsonb_build_object(
        'success', true,
        'task_id', v_task_id,
        'title', trim(p_title),
        'points', p_points,
        'scheduled_date', p_scheduled_date,
        'bonus_awarded', v_bonus_awarded,
        'bonus_points', CASE WHEN v_bonus_awarded THEN v_bonus_points ELSE 0 END,
        'wallet_balance', v_new_balance,
        'level', v_new_level
    );
END;
$$;


-- ------------------------------------------------------------------------------
-- RPC 1B: CLAIM DAILY PLANNING BONUS SECURE
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.claim_daily_bonus_secure(
    p_user_id UUID,
    p_local_date DATE DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_today DATE;
    v_today_task_count INT;
    v_profile RECORD;
    v_bonus_points INT := 10;
    v_new_balance INT;
    v_new_lifetime INT;
    v_new_level TEXT;
BEGIN
    v_today := CASE
        WHEN p_local_date IS NOT NULL AND p_local_date BETWEEN (CURRENT_DATE - 1) AND (CURRENT_DATE + 1)
            THEN p_local_date
        ELSE CURRENT_DATE
    END;

    SELECT COUNT(*) INTO v_today_task_count
    FROM public.tasks
    WHERE user_id = p_user_id AND scheduled_date = v_today;

    IF v_today_task_count < 5 THEN
        RAISE EXCEPTION 'Schedule at least 5 quests for today to claim the +10 daily bonus (currently %/5)', v_today_task_count;
    END IF;

    SELECT * INTO v_profile
    FROM public.profiles
    WHERE id = p_user_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Profile not found';
    END IF;

    IF v_profile.last_bonus_date IS NOT NULL AND v_profile.last_bonus_date >= v_today THEN
        RAISE EXCEPTION 'Daily planning bonus has already been claimed today';
    END IF;

    v_new_balance := v_profile.wallet_balance + v_bonus_points;
    v_new_lifetime := v_profile.lifetime_points + v_bonus_points;
    v_new_level := public.calculate_level(v_new_lifetime);

    UPDATE public.profiles
    SET wallet_balance = v_new_balance,
        lifetime_points = v_new_lifetime,
        level = v_new_level,
        last_bonus_date = v_today,
        updated_at = timezone('utc'::text, now())
    WHERE id = p_user_id;

    INSERT INTO public.wallet_ledger (
        user_id, type, amount, balance_after, note
    )
    VALUES (
        p_user_id,
        'login_bonus',
        v_bonus_points,
        v_new_balance,
        'Daily planning bonus (5+ quests scheduled for today)'
    );

    RETURN jsonb_build_object(
        'success', true,
        'points_awarded', v_bonus_points,
        'wallet_balance', v_new_balance,
        'lifetime_points', v_new_lifetime,
        'level', v_new_level
    );
END;
$$;


-- ------------------------------------------------------------------------------
-- RPC 2: COMPLETE TASK SECURE (WITH LEVEL PROGRESSION & DAILY STATS)
-- ------------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.complete_task_secure(UUID, UUID);
CREATE OR REPLACE FUNCTION public.complete_task_secure(
    p_task_id UUID,
    p_user_id UUID,
    p_stat_date DATE DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_task RECORD;
    v_profile RECORD;
    v_stat_date DATE;
    v_new_balance INT;
    v_new_lifetime INT;
    v_new_level TEXT;
    v_daily_points INT;
    v_target_met BOOLEAN;
BEGIN
    -- 1. Lock and verify task row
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

    -- Anti-cheat timezone support: use local stat date only within +-1 day of UTC CURRENT_DATE
    v_stat_date := CASE
        WHEN p_stat_date IS NOT NULL AND p_stat_date BETWEEN (CURRENT_DATE - 1) AND (CURRENT_DATE + 1)
            THEN p_stat_date
        ELSE CURRENT_DATE
    END;

    -- 2. Mark task completed
    UPDATE public.tasks
    SET status = 'completed',
        completed_at = timezone('utc'::text, now())
    WHERE id = p_task_id;

    -- 3. Lock profile & credit points
    SELECT * INTO v_profile
    FROM public.profiles
    WHERE id = p_user_id
    FOR UPDATE;

    v_new_balance := v_profile.wallet_balance + v_task.points;
    v_new_lifetime := v_profile.lifetime_points + v_task.points;
    v_new_level := public.calculate_level(v_new_lifetime);

    UPDATE public.profiles
    SET wallet_balance = v_new_balance,
        lifetime_points = v_new_lifetime,
        level = v_new_level,
        updated_at = timezone('utc'::text, now())
    WHERE id = p_user_id;

    -- 4. Record task_earn in wallet_ledger
    INSERT INTO public.wallet_ledger (
        user_id, type, amount, balance_after, note
    )
    VALUES (
        p_user_id,
        'task_earn',
        v_task.points,
        v_new_balance,
        'Completed task: ' || v_task.title
    );

    -- 5. Upsert daily_stats
    INSERT INTO public.daily_stats (user_id, stat_date, points_earned)
    VALUES (p_user_id, v_stat_date, v_task.points)
    ON CONFLICT (user_id, stat_date)
    DO UPDATE SET points_earned = public.daily_stats.points_earned + EXCLUDED.points_earned
    RETURNING points_earned, target_met INTO v_daily_points, v_target_met;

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


-- ------------------------------------------------------------------------------
-- RPC 3: UPDATE TASK (WITH POINT REVERSALS ON COMPLETED TASKS)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.update_task_secure(
    p_task_id UUID,
    p_user_id UUID,
    p_title TEXT DEFAULT NULL,
    p_points INT DEFAULT NULL,
    p_scheduled_date DATE DEFAULT NULL,
    p_start_time TIME DEFAULT NULL,
    p_end_time TIME DEFAULT NULL,
    p_status TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_old_task RECORD;
    v_profile RECORD;
    v_new_title TEXT;
    v_new_points INT;
    v_new_date DATE;
    v_new_start TIME;
    v_new_end TIME;
    v_new_status TEXT;
    v_point_diff INT := 0;
    v_new_balance INT;
    v_new_lifetime INT;
    v_new_level TEXT;
    v_daily_stat_date DATE;
BEGIN
    -- 1. Lock existing task
    SELECT * INTO v_old_task
    FROM public.tasks
    WHERE id = p_task_id AND user_id = p_user_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Task not found or access denied';
    END IF;

    -- Determine new field values
    v_new_title := COALESCE(p_title, v_old_task.title);
    v_new_points := COALESCE(p_points, v_old_task.points);
    v_new_date := COALESCE(p_scheduled_date, v_old_task.scheduled_date);
    v_new_start := CASE WHEN p_start_time IS NOT NULL THEN p_start_time ELSE v_old_task.start_time END;
    v_new_end := CASE WHEN p_end_time IS NOT NULL THEN p_end_time ELSE v_old_task.end_time END;
    v_new_status := COALESCE(p_status, v_old_task.status);

    IF v_new_points <= 0 THEN
        RAISE EXCEPTION 'Points must be greater than 0';
    END IF;

    IF v_new_status NOT IN ('active', 'completed') THEN
        RAISE EXCEPTION 'Invalid task status';
    END IF;

    -- 2. Handle financial mutations if task was already completed or changed status
    IF v_old_task.status = 'completed' THEN
        v_daily_stat_date := COALESCE(v_old_task.completed_at::DATE, v_old_task.scheduled_date);

        IF v_new_status = 'completed' THEN
            -- Case: Points changed on completed task
            v_point_diff := v_new_points - v_old_task.points;

            IF v_point_diff < 0 THEN
                -- Points reduced: reverse the difference
                SELECT * INTO v_profile
                FROM public.profiles
                WHERE id = p_user_id
                FOR UPDATE;

                IF v_profile.wallet_balance < ABS(v_point_diff) THEN
                    RAISE EXCEPTION 'Cannot reduce points: Insufficient balance to reverse points (requires %, available %)',
                        ABS(v_point_diff), v_profile.wallet_balance;
                END IF;

                v_new_balance := v_profile.wallet_balance + v_point_diff; -- negative diff
                v_new_lifetime := GREATEST(0, v_profile.lifetime_points + v_point_diff);
                v_new_level := public.calculate_level(v_new_lifetime);

                UPDATE public.profiles
                SET wallet_balance = v_new_balance,
                    lifetime_points = v_new_lifetime,
                    level = v_new_level,
                    updated_at = timezone('utc'::text, now())
                WHERE id = p_user_id;

                -- Log reversal
                INSERT INTO public.wallet_ledger (
                    user_id, type, amount, balance_after, note
                )
                VALUES (
                    p_user_id,
                    'reversal',
                    v_point_diff,
                    v_new_balance,
                    'Points reduced on completed task: ' || v_old_task.title
                );

                -- Deduct from daily stats
                UPDATE public.daily_stats
                SET points_earned = GREATEST(0, points_earned + v_point_diff)
                WHERE user_id = p_user_id AND stat_date = v_daily_stat_date;

            ELSIF v_point_diff > 0 THEN
                -- Points increased: credit the difference
                SELECT * INTO v_profile
                FROM public.profiles
                WHERE id = p_user_id
                FOR UPDATE;

                v_new_balance := v_profile.wallet_balance + v_point_diff;
                v_new_lifetime := v_profile.lifetime_points + v_point_diff;
                v_new_level := public.calculate_level(v_new_lifetime);

                UPDATE public.profiles
                SET wallet_balance = v_new_balance,
                    lifetime_points = v_new_lifetime,
                    level = v_new_level,
                    updated_at = timezone('utc'::text, now())
                WHERE id = p_user_id;

                INSERT INTO public.wallet_ledger (
                    user_id, type, amount, balance_after, note
                )
                VALUES (
                    p_user_id,
                    'task_earn',
                    v_point_diff,
                    v_new_balance,
                    'Points increased on completed task: ' || v_old_task.title
                );

                UPDATE public.daily_stats
                SET points_earned = points_earned + v_point_diff
                WHERE user_id = p_user_id AND stat_date = v_daily_stat_date;
            END IF;

        ELSIF v_new_status = 'active' THEN
            -- Changed from completed back to active: full reversal of old_task.points
            SELECT * INTO v_profile
            FROM public.profiles
            WHERE id = p_user_id
            FOR UPDATE;

            IF v_profile.wallet_balance < v_old_task.points THEN
                RAISE EXCEPTION 'Cannot revert task to active: Insufficient balance to reverse % points', v_old_task.points;
            END IF;

            v_new_balance := v_profile.wallet_balance - v_old_task.points;
            v_new_lifetime := GREATEST(0, v_profile.lifetime_points - v_old_task.points);
            v_new_level := public.calculate_level(v_new_lifetime);

            UPDATE public.profiles
            SET wallet_balance = v_new_balance,
                lifetime_points = v_new_lifetime,
                level = v_new_level,
                updated_at = timezone('utc'::text, now())
            WHERE id = p_user_id;

            INSERT INTO public.wallet_ledger (
                user_id, type, amount, balance_after, note
            )
            VALUES (
                p_user_id,
                'reversal',
                -v_old_task.points,
                v_new_balance,
                'Reverted completed task to active: ' || v_old_task.title
            );

            UPDATE public.daily_stats
            SET points_earned = GREATEST(0, points_earned - v_old_task.points)
            WHERE user_id = p_user_id AND stat_date = v_daily_stat_date;
        END IF;

    ELSIF v_old_task.status = 'active' AND v_new_status = 'completed' THEN
        -- Task completed via update
        SELECT * INTO v_profile
        FROM public.profiles
        WHERE id = p_user_id
        FOR UPDATE;

        v_new_balance := v_profile.wallet_balance + v_new_points;
        v_new_lifetime := v_profile.lifetime_points + v_new_points;
        v_new_level := public.calculate_level(v_new_lifetime);

        UPDATE public.profiles
        SET wallet_balance = v_new_balance,
            lifetime_points = v_new_lifetime,
            level = v_new_level,
            updated_at = timezone('utc'::text, now())
        WHERE id = p_user_id;

        INSERT INTO public.wallet_ledger (
            user_id, type, amount, balance_after, note
        )
        VALUES (
            p_user_id,
            'task_earn',
            v_new_points,
            v_new_balance,
            'Completed task: ' || v_new_title
        );

        INSERT INTO public.daily_stats (user_id, stat_date, points_earned)
        VALUES (p_user_id, CURRENT_DATE, v_new_points)
        ON CONFLICT (user_id, stat_date)
        DO UPDATE SET points_earned = public.daily_stats.points_earned + EXCLUDED.points_earned;
    END IF;

    -- 3. Update task record
    UPDATE public.tasks
    SET title = v_new_title,
        points = v_new_points,
        scheduled_date = v_new_date,
        start_time = v_new_start,
        end_time = v_new_end,
        status = v_new_status,
        completed_at = CASE
            WHEN v_new_status = 'completed' AND v_old_task.status <> 'completed' THEN timezone('utc'::text, now())
            WHEN v_new_status = 'active' THEN NULL
            ELSE v_old_task.completed_at
        END
    WHERE id = p_task_id;

    RETURN jsonb_build_object(
        'success', true,
        'task_id', p_task_id,
        'title', v_new_title,
        'points', v_new_points,
        'status', v_new_status,
        'wallet_balance', v_new_balance,
        'level', v_new_level
    );
END;
$$;


-- ------------------------------------------------------------------------------
-- RPC 4: DELETE TASK (WITH AUTOMATIC REVERSAL ON COMPLETED TASKS)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.delete_task_secure(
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
    v_profile RECORD;
    v_new_balance INT;
    v_new_lifetime INT;
    v_new_level TEXT;
    v_daily_stat_date DATE;
BEGIN
    -- 1. Lock and verify task
    SELECT * INTO v_task
    FROM public.tasks
    WHERE id = p_task_id AND user_id = p_user_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Task not found or access denied';
    END IF;

    -- 2. If task was completed, reverse points from wallet and daily stats
    IF v_task.status = 'completed' THEN
        SELECT * INTO v_profile
        FROM public.profiles
        WHERE id = p_user_id
        FOR UPDATE;

        IF v_profile.wallet_balance < v_task.points THEN
            RAISE EXCEPTION 'Cannot delete completed task: Insufficient balance to reverse % points (available %)',
                v_task.points, v_profile.wallet_balance;
        END IF;

        v_new_balance := v_profile.wallet_balance - v_task.points;
        v_new_lifetime := GREATEST(0, v_profile.lifetime_points - v_task.points);
        v_new_level := public.calculate_level(v_new_lifetime);

        UPDATE public.profiles
        SET wallet_balance = v_new_balance,
            lifetime_points = v_new_lifetime,
            level = v_new_level,
            updated_at = timezone('utc'::text, now())
        WHERE id = p_user_id;

        -- Log reversal entry in ledger
        INSERT INTO public.wallet_ledger (
            user_id, type, amount, balance_after, note
        )
        VALUES (
            p_user_id,
            'reversal',
            -v_task.points,
            v_new_balance,
            'Reversal: Deleted completed task: ' || v_task.title
        );

        -- Reverse from daily_stats (check scheduled_date fallback for local timezone safety)
        v_daily_stat_date := COALESCE(v_task.completed_at::DATE, v_task.scheduled_date);
        UPDATE public.daily_stats
        SET points_earned = GREATEST(0, points_earned - v_task.points)
        WHERE user_id = p_user_id AND stat_date = v_daily_stat_date;

        IF NOT FOUND AND v_task.scheduled_date IS DISTINCT FROM v_daily_stat_date THEN
            UPDATE public.daily_stats
            SET points_earned = GREATEST(0, points_earned - v_task.points)
            WHERE user_id = p_user_id AND stat_date = v_task.scheduled_date;
        END IF;
    END IF;

    -- 3. Delete task
    DELETE FROM public.tasks
    WHERE id = p_task_id;

    RETURN jsonb_build_object(
        'success', true,
        'deleted_task_id', p_task_id,
        'was_completed', (v_task.status = 'completed'),
        'points_reversed', CASE WHEN v_task.status = 'completed' THEN v_task.points ELSE 0 END,
        'wallet_balance', v_new_balance
    );
END;
$$;


-- ------------------------------------------------------------------------------
-- RPC 5: UNLOCK REWARD (PRICING + 50% BULK DISCOUNT + INSTANT/INVENTORY MODE)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.unlock_reward_secure(
    p_user_id UUID,
    p_minutes INT,
    p_mode TEXT -- 'instant' | 'inventory'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_points_paid INT;
    v_current_balance INT;
    v_new_balance INT;
    v_running_session RECORD;
    v_inventory_id UUID;
    v_session_id UUID;
    v_now TIMESTAMPTZ := timezone('utc'::text, now());
    v_ends_at TIMESTAMPTZ;
BEGIN
    IF p_minutes <= 0 THEN
        RAISE EXCEPTION 'Minutes must be greater than 0';
    END IF;

    IF p_mode NOT IN ('instant', 'inventory') THEN
        RAISE EXCEPTION 'Invalid mode. Must be "instant" or "inventory"';
    END IF;

    -- Pricing Logic: Base rate 1 pt = 1 min. If >= 60 min, 50% discount (CEIL)
    IF p_minutes >= 60 THEN
        v_points_paid := CEIL(p_minutes * 0.5)::INT;
    ELSE
        v_points_paid := p_minutes;
    END IF;

    -- Lock profile and check balance
    SELECT wallet_balance INTO v_current_balance
    FROM public.profiles
    WHERE id = p_user_id
    FOR UPDATE;

    IF v_current_balance IS NULL THEN
        RAISE EXCEPTION 'User profile not found';
    END IF;

    IF v_current_balance < v_points_paid THEN
        RAISE EXCEPTION 'Insufficient wallet balance. Required: %, Available: %', v_points_paid, v_current_balance;
    END IF;

    -- If instant mode, verify no session is currently running
    IF p_mode = 'instant' THEN
        SELECT * INTO v_running_session
        FROM public.active_sessions
        WHERE user_id = p_user_id AND status = 'running'
        FOR UPDATE;

        IF FOUND THEN
            IF v_now >= v_running_session.ends_at THEN
                -- Auto-expire the old session
                UPDATE public.active_sessions
                SET status = 'completed'
                WHERE id = v_running_session.id;
            ELSE
                RAISE EXCEPTION 'Another session is currently running. Top-up existing session or wait for it to finish.';
            END IF;
        END IF;
    END IF;

    -- Deduct points
    UPDATE public.profiles
    SET wallet_balance = wallet_balance - v_points_paid,
        updated_at = v_now
    WHERE id = p_user_id
    RETURNING wallet_balance INTO v_new_balance;

    -- Record in wallet_ledger
    INSERT INTO public.wallet_ledger (
        user_id, type, amount, balance_after, note
    )
    VALUES (
        p_user_id,
        'reward_spend',
        -v_points_paid,
        v_new_balance,
        'Unlocked ' || p_minutes || ' min session (' || p_mode || ')'
    );

    IF p_mode = 'inventory' THEN
        INSERT INTO public.inventory (
            user_id, minutes, points_paid, status
        )
        VALUES (
            p_user_id, p_minutes, v_points_paid, 'available'
        )
        RETURNING id INTO v_inventory_id;

        RETURN jsonb_build_object(
            'success', true,
            'mode', 'inventory',
            'inventory_id', v_inventory_id,
            'minutes', p_minutes,
            'points_paid', v_points_paid,
            'wallet_balance', v_new_balance
        );
    ELSE
        v_ends_at := v_now + (p_minutes || ' minutes')::INTERVAL;

        INSERT INTO public.active_sessions (
            user_id, started_at, ends_at, total_minutes, points_paid, status
        )
        VALUES (
            p_user_id, v_now, v_ends_at, p_minutes, v_points_paid, 'running'
        )
        RETURNING id INTO v_session_id;

        RETURN jsonb_build_object(
            'success', true,
            'mode', 'instant',
            'session_id', v_session_id,
            'started_at', v_now,
            'ends_at', v_ends_at,
            'total_minutes', p_minutes,
            'points_paid', v_points_paid,
            'wallet_balance', v_new_balance
        );
    END IF;
END;
$$;


-- ------------------------------------------------------------------------------
-- RPC 6: USE INVENTORY (CONVERT TO RUNNING ACTIVE SESSION)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.use_inventory_secure(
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
    v_running RECORD;
    v_session_id UUID;
    v_now TIMESTAMPTZ := timezone('utc'::text, now());
    v_ends_at TIMESTAMPTZ;
BEGIN
    -- 1. Lock inventory item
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

    -- 2. Verify no other running session
    SELECT * INTO v_running
    FROM public.active_sessions
    WHERE user_id = p_user_id AND status = 'running'
    FOR UPDATE;

    IF FOUND THEN
        IF v_now >= v_running.ends_at THEN
            UPDATE public.active_sessions
            SET status = 'completed'
            WHERE id = v_running.id;
        ELSE
            RAISE EXCEPTION 'Another session is currently running. Please wait for it to conclude before activating a new voucher.';
        END IF;
    END IF;

    -- 3. Mark inventory item used
    UPDATE public.inventory
    SET status = 'used'
    WHERE id = p_inventory_id;

    -- 4. Create active session
    v_ends_at := v_now + (v_item.minutes || ' minutes')::INTERVAL;

    INSERT INTO public.active_sessions (
        user_id, started_at, ends_at, total_minutes, points_paid, status
    )
    VALUES (
        p_user_id, v_now, v_ends_at, v_item.minutes, v_item.points_paid, 'running'
    )
    RETURNING id INTO v_session_id;

    RETURN jsonb_build_object(
        'success', true,
        'session_id', v_session_id,
        'started_at', v_now,
        'ends_at', v_ends_at,
        'total_minutes', v_item.minutes,
        'points_paid', v_item.points_paid
    );
END;
$$;


-- ------------------------------------------------------------------------------
-- RPC 7: GET ACTIVE SESSION (AUTO-EXPIRY & REMAINING TIME)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_active_session_secure(
    p_user_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_session RECORD;
    v_now TIMESTAMPTZ := timezone('utc'::text, now());
    v_remaining_seconds INT;
BEGIN
    SELECT * INTO v_session
    FROM public.active_sessions
    WHERE user_id = p_user_id AND status = 'running'
    FOR UPDATE;

    IF NOT FOUND THEN
        RETURN jsonb_build_object(
            'session', null,
            'server_now', v_now
        );
    END IF;

    -- Auto-complete if expired
    IF v_now >= v_session.ends_at THEN
        UPDATE public.active_sessions
        SET status = 'completed'
        WHERE id = v_session.id;

        RETURN jsonb_build_object(
            'session', null,
            'server_now', v_now
        );
    END IF;

    v_remaining_seconds := GREATEST(0, EXTRACT(EPOCH FROM (v_session.ends_at - v_now)))::INT;

    RETURN jsonb_build_object(
        'session', jsonb_build_object(
            'id', v_session.id,
            'started_at', v_session.started_at,
            'ends_at', v_session.ends_at,
            'total_minutes', v_session.total_minutes,
            'points_paid', v_session.points_paid,
            'status', v_session.status
        ),
        'server_now', v_now,
        'remaining_seconds', v_remaining_seconds
    );
END;
$$;


-- ------------------------------------------------------------------------------
-- RPC 8: TOP-UP SESSION (EXTEND RUNNING SESSION WITH BULK DISCOUNT)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.top_up_session_secure(
    p_user_id UUID,
    p_session_id UUID,
    p_extra_minutes INT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_session RECORD;
    v_cost INT;
    v_current_balance INT;
    v_new_balance INT;
    v_now TIMESTAMPTZ := timezone('utc'::text, now());
    v_new_ends_at TIMESTAMPTZ;
    v_remaining_seconds INT;
BEGIN
    IF p_extra_minutes <= 0 THEN
        RAISE EXCEPTION 'Extra minutes must be greater than 0';
    END IF;

    -- Pricing rule: 50% discount if extraMinutes >= 60
    IF p_extra_minutes >= 60 THEN
        v_cost := CEIL(p_extra_minutes * 0.5)::INT;
    ELSE
        v_cost := p_extra_minutes;
    END IF;

    -- 1. Lock and verify active session
    SELECT * INTO v_session
    FROM public.active_sessions
    WHERE id = p_session_id AND user_id = p_user_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Active session not found or access denied';
    END IF;

    IF v_session.status <> 'running' THEN
        RAISE EXCEPTION 'Cannot top up: Session is %', v_session.status;
    END IF;

    IF v_now >= v_session.ends_at THEN
        UPDATE public.active_sessions
        SET status = 'completed'
        WHERE id = v_session.id;
        RAISE EXCEPTION 'Session has already expired. Please start a new session instead.';
    END IF;

    -- 2. Lock profile & verify balance
    SELECT wallet_balance INTO v_current_balance
    FROM public.profiles
    WHERE id = p_user_id
    FOR UPDATE;

    IF v_current_balance < v_cost THEN
        RAISE EXCEPTION 'Insufficient balance to top up. Required: %, Available: %', v_cost, v_current_balance;
    END IF;

    -- Deduct balance
    UPDATE public.profiles
    SET wallet_balance = wallet_balance - v_cost,
        updated_at = v_now
    WHERE id = p_user_id
    RETURNING wallet_balance INTO v_new_balance;

    -- Extend session
    v_new_ends_at := v_session.ends_at + (p_extra_minutes || ' minutes')::INTERVAL;

    UPDATE public.active_sessions
    SET ends_at = v_new_ends_at,
        total_minutes = total_minutes + p_extra_minutes,
        points_paid = points_paid + v_cost
    WHERE id = p_session_id;

    -- Log top_up
    INSERT INTO public.wallet_ledger (
        user_id, type, amount, balance_after, note
    )
    VALUES (
        p_user_id,
        'top_up',
        -v_cost,
        v_new_balance,
        'Top-up: Added ' || p_extra_minutes || ' minutes to session'
    );

    v_remaining_seconds := GREATEST(0, EXTRACT(EPOCH FROM (v_new_ends_at - v_now)))::INT;

    RETURN jsonb_build_object(
        'success', true,
        'session_id', p_session_id,
        'extra_minutes', p_extra_minutes,
        'cost', v_cost,
        'new_ends_at', v_new_ends_at,
        'total_minutes', v_session.total_minutes + p_extra_minutes,
        'total_points_paid', v_session.points_paid + v_cost,
        'remaining_seconds', v_remaining_seconds,
        'wallet_balance', v_new_balance
    );
END;
$$;


-- ------------------------------------------------------------------------------
-- RPC 9: CANCEL SESSION WITH SMART REFUND
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.cancel_session_secure(
    p_user_id UUID,
    p_session_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_session RECORD;
    v_now TIMESTAMPTZ := timezone('utc'::text, now());
    v_elapsed_seconds NUMERIC;
    v_remaining_seconds NUMERIC;
    v_refund_points INT := 0;
    v_new_balance INT;
BEGIN
    -- 1. Lock and verify session
    SELECT * INTO v_session
    FROM public.active_sessions
    WHERE id = p_session_id AND user_id = p_user_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Active session not found or access denied';
    END IF;

    IF v_session.status <> 'running' THEN
        RAISE EXCEPTION 'Cannot cancel session: Status is already %', v_session.status;
    END IF;

    -- Compute durations
    v_elapsed_seconds := EXTRACT(EPOCH FROM (v_now - v_session.started_at));
    v_remaining_seconds := GREATEST(0, EXTRACT(EPOCH FROM (v_session.ends_at - v_now)));

    -- Smart Refund Formula:
    -- If under 2 minutes (120 seconds): 100% full refund
    -- Else if remaining_seconds > 0: Pro-rated refund
    -- Else: 0 refund
    IF v_elapsed_seconds < 120 THEN
        v_refund_points := v_session.points_paid;
    ELSIF v_remaining_seconds > 0 THEN
        v_refund_points := FLOOR(v_session.points_paid * (v_remaining_seconds / (v_session.total_minutes * 60)))::INT;
    ELSE
        v_refund_points := 0;
    END IF;

    -- Clamp refund
    v_refund_points := LEAST(v_session.points_paid, GREATEST(0, v_refund_points));

    -- Mark session cancelled
    UPDATE public.active_sessions
    SET status = 'cancelled'
    WHERE id = p_session_id;

    -- Credit refund if any
    IF v_refund_points > 0 THEN
        UPDATE public.profiles
        SET wallet_balance = wallet_balance + v_refund_points,
            updated_at = v_now
        WHERE id = p_user_id
        RETURNING wallet_balance INTO v_new_balance;

        INSERT INTO public.wallet_ledger (
            user_id, type, amount, balance_after, note
        )
        VALUES (
            p_user_id,
            'session_refund',
            v_refund_points,
            v_new_balance,
            'Smart refund for cancelled session (' || ROUND(v_elapsed_seconds) || 's elapsed)'
        );
    ELSE
        SELECT wallet_balance INTO v_new_balance
        FROM public.profiles
        WHERE id = p_user_id;
    END IF;

    RETURN jsonb_build_object(
        'success', true,
        'session_id', p_session_id,
        'status', 'cancelled',
        'elapsed_seconds', ROUND(v_elapsed_seconds),
        'remaining_seconds', ROUND(v_remaining_seconds),
        'refund_points', v_refund_points,
        'wallet_balance', v_new_balance
    );
END;
$$;

-- ------------------------------------------------------------------------------
-- 11. ENABLE SUPABASE REALTIME FOR LIVE UI UPDATES (RLS-FILTERED)
-- ------------------------------------------------------------------------------
DO $$
DECLARE
    v_tbl TEXT;
BEGIN
    FOREACH v_tbl IN ARRAY ARRAY[
        'profiles',
        'tasks',
        'daily_stats',
        'inventory',
        'active_sessions',
        'wallet_ledger'
    ]
    LOOP
        BEGIN
            EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', v_tbl);
        EXCEPTION
            WHEN duplicate_object THEN NULL;
            WHEN undefined_object THEN NULL;
        END;
    END LOOP;
END;
$$;
