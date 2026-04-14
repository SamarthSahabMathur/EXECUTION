# Execution — Implementation Task Tracker

## Phase 1: Fix Science + Remove Dead Code
- [x] Install @react-navigation/bottom-tabs
- [x] User.js schema — added name, isCompound, bodyWeightLog, targetCalories, calorieLogs, trophies, totalStars
- [x] workoutEngine.js — Push/Pull/Legs 3-day split, rep ranges by focus+compound, expanded 33-exercise library
- [x] coachLogic.js — protein by experience level (1.6/1.8/2.0-2.2g/kg), isolation bump capped 1.25kg, restGuidanceFromExercise
- [x] weeklyProgression.js — isCompound passed to weeklyBumpKg
- [x] Delete: apiController.js, routes/api.js, WorkoutLog.js model, nutritionEngine.js

## Phase 2: Backend New Features
- [x] server.js — targetCalories calculated at setup (Mifflin-St Jeor TDEE)
- [x] server.js — calorie reset on new day (alongside protein)
- [x] server.js — GET /api/user/profile
- [x] server.js — POST /api/body-weight/log
- [x] server.js — GET /api/body-weight/trend + calorie adaptation engine
- [x] server.js — GET /api/rewards
- [x] server.js — POST /api/nutrition/calories
- [x] server.js — Trophy engine (5 trophies, star system)
- [x] server.js — Trophy awarding in POST /workout/log

## Phase 3: Frontend
- [x] App.tsx — Bottom Tab Navigator (Dashboard / Progress / Profile) + gold theme
- [x] SetupScreen.tsx — Name field, gender, activity level, gold theme
- [x] HomeScreen.tsx — Card UI, streak card, macro bars, body weight modal, star/trophy badges
- [x] WorkoutScreen.tsx — ACTIVE rest countdown timer, compound/isolation tags, trophy celebration
- [x] ProgressScreen.tsx — Gold theme, 3-col stats row, strength gains cards
- [x] NEW ProfileScreen.tsx — bio card, nutrition targets, body weight sparkline, all trophies, reset
- [x] SettingsScreen.tsx — DELETED (merged into ProfileScreen)
- [x] Theme — 100% gold (#F5C518), zero cyan (#00E5FF) remaining
