-- Stores each user's weekday-to-routine/rest/automatic plan.
-- A single row per user keeps the schedule atomic and easy to sync across devices.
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
