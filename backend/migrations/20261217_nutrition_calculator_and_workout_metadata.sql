-- Migration: 20261217_nutrition_calculator_and_workout_metadata
-- Safe, repeatable, non-destructive migration preserving all existing records.

-- 1. Extend nutrition_logs with carbohydrates and fats (defaults preserve existing rows)
alter table if exists nutrition_logs
  add column if not exists carbs decimal not null default 0,
  add column if not exists fat decimal not null default 0;

-- 2. Independent meal logging entries (created on each "Log Total to Today" action)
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

create index if not exists idx_nut_entries_user_date
  on nutrition_meal_entries(user_id, date desc);

alter table nutrition_meal_entries enable row level security;
drop policy if exists "User access own nutrition meal entries" on nutrition_meal_entries;
create policy "User access own nutrition meal entries"
  on nutrition_meal_entries for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- 3. Persistent custom foods per user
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

create index if not exists idx_custom_foods_user_category
  on custom_foods(user_id, category);

alter table custom_foods enable row level security;
drop policy if exists "User access own custom foods" on custom_foods;
create policy "User access own custom foods"
  on custom_foods for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- 4. Optional workout_sets metadata (warm-up, duration, assistance load)
alter table if exists workout_sets
  add column if not exists set_type text not null default 'N' check (set_type in ('N', 'W', 'D', 'F')),
  add column if not exists duration_sec int,
  add column if not exists assistance_weight decimal;

-- 5. Extend user_goals to support macro targets and 'maintain' goal / 'extra_active' activity
alter table if exists user_goals
  add column if not exists target_carbs int,
  add column if not exists target_fat int,
  add column if not exists activity_multiplier decimal;

do $$
begin
  alter table if exists user_goals drop constraint if exists user_goals_goal_type_check;
  alter table if exists user_goals add constraint user_goals_goal_type_check check (goal_type in ('cut','bulk','recomp','maintain'));
exception when others then null;
end $$;

do $$
begin
  alter table if exists user_goals drop constraint if exists user_goals_activity_level_check;
  alter table if exists user_goals add constraint user_goals_activity_level_check check (activity_level in ('sedentary','light','moderate','active','extra_active'));
exception when others then null;
end $$;
