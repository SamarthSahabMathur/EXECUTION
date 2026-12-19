-- Stores each user's custom reminders (creatine, hydration, weigh-in, etc.) for cross-device sync.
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
