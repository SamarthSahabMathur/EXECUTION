-- ENABLING EXTENSIONS
create extension if not exists "uuid-ossp";

-- PROFILES
create table if not exists profiles (
  id uuid primary key references auth.users(id) on delete cascade not null,
  display_name text,
  avatar_url text,
  is_deleted boolean default false
);
alter table profiles enable row level security;
drop policy if exists "User access own profile" on profiles;
create policy "User access own profile" on profiles for all using (auth.uid() = id) with check (auth.uid() = id);

-- GOALS
create table if not exists user_goals (
  user_id uuid primary key references auth.users(id) on delete cascade not null,
  target_weight decimal,
  current_weight decimal,
  target_protein int check (target_protein > 0),
  target_calories int check (target_calories > 0),
  target_carbs int,
  target_fat int,
  goal_type text check (goal_type in ('cut','bulk','recomp','maintain')),
  workout_days int default 3,
  progression_mode text check (progression_mode in ('beginner','hypertrophy','advanced')) default 'beginner',
  updated_at timestamp with time zone default now(),
  is_deleted boolean default false
);
alter table user_goals enable row level security;
drop policy if exists "User access own goals" on user_goals;
create policy "User access own goals" on user_goals for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- NUTRITION LOGS
create table if not exists nutrition_logs (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid references auth.users(id) on delete cascade not null,
  date date not null,
  protein int not null default 0,
  calories int not null default 0,
  carbs decimal not null default 0,
  fat decimal not null default 0,
  whey_taken boolean not null default false,
  eggs_count int not null default 0,
  created_at timestamp default now(),
  unique (user_id, date)
);
create index if not exists idx_nut_user_date on nutrition_logs(user_id, date desc);
alter table nutrition_logs enable row level security;
drop policy if exists "User access own nutrition" on nutrition_logs;
create policy "User access own nutrition" on nutrition_logs for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- RECOVERY LOGS
create table if not exists recovery_logs (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid references auth.users(id) on delete cascade not null,
  date date not null,
  sleep_hours decimal check (sleep_hours >= 0 and sleep_hours <= 24),
  fatigue int check (fatigue >= 1 and fatigue <= 10),
  unique (user_id, date)
);
create index if not exists idx_rec_user_date on recovery_logs(user_id, date desc);
alter table recovery_logs enable row level security;
drop policy if exists "User access own recovery" on recovery_logs;
create policy "User access own recovery" on recovery_logs for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- WORKOUT SESSIONS
create table if not exists workout_sessions (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid references auth.users(id) on delete cascade not null,
  date timestamp not null,
  name text,
  duration int,
  total_volume decimal default 0,
  max_weight decimal default 0,
  fatigue int,
  sleep_hours decimal,
  notes text
);
create index if not exists idx_ses_user_date on workout_sessions(user_id, date desc);
alter table workout_sessions enable row level security;
drop policy if exists "User access own sessions" on workout_sessions;
create policy "User access own sessions" on workout_sessions for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- WORKOUT SETS
create table if not exists workout_sets (
  id uuid primary key default uuid_generate_v4(),
  session_id uuid references workout_sessions(id) on delete cascade not null,
  user_id uuid references auth.users(id) on delete cascade not null,
  exercise text not null,
  reps int not null,
  weight decimal not null,
  set_type text default 'N',
  duration_sec int,
  assistance_weight decimal,
  rir decimal,
  rpe decimal,
  created_at timestamp default now()
);
create index if not exists idx_sets_auto_prog on workout_sets(user_id, exercise, created_at desc);
alter table workout_sets enable row level security;
drop policy if exists "User access own sets" on workout_sets;
create policy "User access own sets" on workout_sets for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
-- MIGRATION: LOGGING ENGINE V2
alter table user_goals
add column if not exists age integer,
add column if not exists height_cm integer,
add column if not exists gender text check (gender in ('male', 'female')),
add column if not exists activity_level text check (activity_level in ('sedentary', 'light', 'moderate', 'active', 'extra_active')),
add column if not exists activity_multiplier decimal,
add column if not exists bmr integer,
add column if not exists tdee integer,
add column if not exists calc_version text,
add column if not exists effective_weight decimal check (effective_weight > 30 and effective_weight < 250),
add column if not exists eff_window_size integer;

-- WEIGHT LOGS: THE SIGNAL LAYER
create table if not exists weight_logs (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid references auth.users(id) on delete cascade not null,
  date date not null,
  weight decimal not null check (weight > 30 and weight < 250),
  created_at timestamp with time zone default now(),
  unique(user_id, date)
);

create index if not exists idx_weight_logs_user_date on weight_logs(user_id, date desc);
alter table weight_logs enable row level security;
drop policy if exists "Users can access own logs" on weight_logs;
create policy "Users can access own logs" 
on weight_logs for all 
using (auth.uid() = user_id) 
with check (auth.uid() = user_id);

-- ROUTINES: TEMPLATE ENGINE
create table if not exists routines (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid references auth.users(id) on delete cascade not null,
  name text not null,
  planned_exercises text[] not null, -- Array of exercise IDs/Names
  sequence_order integer,
  created_at timestamp with time zone default now()
);

create index if not exists idx_routines_user on routines(user_id);
alter table routines enable row level security;
drop policy if exists "Users can access own routines" on routines;
create policy "Users can access own routines"
on routines for all
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

-- WEEKLY TRAINING SCHEDULE: ROUTINES, AUTOMATIC SPLIT DAYS, AND REST DAYS
create table if not exists weekly_schedules (
  user_id uuid primary key references auth.users(id) on delete cascade,
  schedule jsonb not null default '{"monday":{"type":"auto"},"tuesday":{"type":"auto"},"wednesday":{"type":"auto"},"thursday":{"type":"auto"},"friday":{"type":"auto"},"saturday":{"type":"auto"},"sunday":{"type":"auto"}}'::jsonb,
  updated_at timestamp with time zone not null default now()
);

alter table weekly_schedules enable row level security;
drop policy if exists "Users can access own weekly schedule" on weekly_schedules;
create policy "Users can access own weekly schedule"
on weekly_schedules for all
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

-- NUTRITION MEAL ENTRIES
create table if not exists nutrition_meal_entries (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid references auth.users(id) on delete cascade not null,
  date date not null,
  calories int not null default 0 check (calories >= 0),
  protein decimal not null default 0 check (protein >= 0),
  carbs decimal not null default 0 check (carbs >= 0),
  fat decimal not null default 0 check (fat >= 0),
  items_summary text not null default '',
  created_at timestamp with time zone default now()
);
create index if not exists idx_nut_entries_user_date on nutrition_meal_entries(user_id, date desc);
alter table nutrition_meal_entries enable row level security;
drop policy if exists "User access own nutrition meal entries" on nutrition_meal_entries;
create policy "User access own nutrition meal entries"
on nutrition_meal_entries for all
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

-- CUSTOM FOODS
create table if not exists custom_foods (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid references auth.users(id) on delete cascade not null,
  name text not null,
  category text not null default 'Other',
  prep_state text not null default 'ready' check (prep_state in ('raw', 'cooked', 'dry', 'ready')),
  serving_unit text not null default 'g' check (serving_unit in ('g', 'ml', 'piece', 'scoop', 'serving')),
  reference_quantity decimal not null default 100 check (reference_quantity > 0),
  calories decimal not null default 0 check (calories >= 0),
  protein decimal not null default 0 check (protein >= 0),
  carbs decimal not null default 0 check (carbs >= 0),
  fat decimal not null default 0 check (fat >= 0),
  created_at timestamp with time zone default now(),
  updated_at timestamp with time zone default now()
);
create index if not exists idx_custom_foods_user_category on custom_foods(user_id, category);
alter table custom_foods enable row level security;
drop policy if exists "User access own custom foods" on custom_foods;
create policy "User access own custom foods"
on custom_foods for all
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

-- CUSTOM REMINDERS
create table if not exists custom_reminders (
  user_id uuid primary key references auth.users(id) on delete cascade,
  reminders jsonb not null default '[]'::jsonb,
  updated_at timestamp with time zone not null default now()
);
alter table custom_reminders enable row level security;
drop policy if exists "Users can access own custom reminders" on custom_reminders;
create policy "Users can access own custom reminders"
on custom_reminders for all
using (auth.uid() = user_id)
with check (auth.uid() = user_id);
