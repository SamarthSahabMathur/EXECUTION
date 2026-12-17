-- Additive, idempotent migration for AI Coach Intelligence refinement:
-- Adds optional RIR/RPE tracking on sets, sleep hours on workout sessions, and cyclic sequence order on routines.

alter table if exists workout_sets
  add column if not exists rir decimal check (rir is null or (rir >= 0 and rir <= 10)),
  add column if not exists rpe decimal check (rpe is null or (rpe >= 1 and rpe <= 10));

alter table if exists workout_sessions
  add column if not exists sleep_hours decimal check (sleep_hours is null or (sleep_hours >= 0 and sleep_hours <= 24));

alter table if exists routines
  add column if not exists sequence_order integer;
