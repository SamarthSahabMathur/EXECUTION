# Execution — Full Codebase Audit & Extension Plan

> **App Stack:** React Native (Expo) + Node.js/Express + MongoDB
> **Theme in use:** Dark (`#0A0A0A`) + Cyan (`#00E5FF`) accent — needs to shift to **Yellow/Gold**
> **Audit Date:** 2026-04-14

---

## 1. What Is Already Built (and Working)

| Area | Status | Notes |
|------|--------|-------|
| User Onboarding (SetupScreen) | DONE | Collects weight/height/age/goal/experience/days/equipment/session time/injuries |
| BMR / TDEE / Calorie engine | DONE | Mifflin-St Jeor formula, activity multipliers, goal offsets |
| Protein targets | DONE | Goal-based multipliers |
| Workout split generation | DONE | Full Body / Upper-Lower / PPL based on days/week |
| Exercise library | DONE | 19 exercises tagged by equipment + muscle group |
| Sets/Reps/Weight logger | DONE | Per-set weight + reps + completion toggle with swipe |
| Previous session ghost data | DONE | Shows prev weight x reps per set row |
| Rest timer (display only) | PARTIAL | Auto-filled from rep range, editable — but no countdown |
| Progressive overload (weekly) | DONE | ISO-week keyed, single source of truth |
| Deload logic (3-strike) | DONE | 3 consecutive drops => 10% weight reduction + -1 set |
| Effort check-in modal | DONE | Easy/Challenging/Max effort chips post-set |
| Streak tracking | DONE | Day-accurate, best streak stored |
| 7-day consistency dots | DONE | Visual calendar strip on Home |
| Progress screen | BASIC | Streak, weekly %, total workouts, strength gains |
| Settings / Reset | DONE | Full data wipe and re-setup |
| Nutrition daily tracker | BASIC | Protein logged/target + diet on-track flag only |
| 90-log rolling cap | DONE | Prevents document bloat |
| Double-progression bug | FIXED | applyWeeklyProgression removed |

---

## 2. What Is Missing or Incomplete

### CRITICAL (Blockers / User-Facing Gaps)

| # | Gap | Impact |
|---|-----|--------|
| M1 | No ACTIVE Rest Timer | Timer is display-only. No countdown, no vibration, no auto-advance. Core UX promise broken |
| M2 | No Rewards / Trophy system | Stars/achievements for PRs and streaks entirely absent |
| M3 | No body weight tracker | Can't log weekly weight, can't compute fat loss/bulk trend |
| M4 | Weekly Adaptation Engine not hooked to body weight | Calorie targets are NEVER updated after setup — the "smart adaptive" loop is absent |
| M5 | Nutrition logging is only protein | No calorie intake logger, no meal log |
| M6 | No Profile screen | User can't view their own stats without resetting |

### SCIENCE / LOGIC BUGS

| # | Bug | Current | Correct |
|---|-----|---------|---------|
| L1 | Protein multipliers ignore experience level | Uses goal only (fat/strength/else) | Beginner 1.6g, Intermediate 1.8g, Advanced 2.0-2.2g / kg |
| L2 | 3-day split template wrong | ['Full Body','Upper','Lower'] | ['Push','Pull','Legs'] |
| L3 | Rep ranges hardcoded [6,12] for all exercises | Every exercise gets same range | Compound [4-6] strength, [6-10] hypertrophy; isolation [10-15] |
| L4 | No compound vs isolation rest-time split | Derived from rep range only | Compound 90-120s, isolation 30-60s per spec |
| L5 | Progression increment 2.5kg min for isolations | Lateral raise +2.5kg is dangerous | Isolation cap at 1.0-1.25kg |
| L6 | nutritionEngine.js is orphaned | Used only by dead apiController | Fold into server.js or coachLogic.js |
| L7 | apiController.js and routes/api.js are dead code | Not loaded by server.js | Delete or integrate |
| L8 | WorkoutLog model partially orphaned | apiController uses it; server.js uses embedded User.workoutLogs | Two parallel persistence paths |

### UI / THEME ISSUES

| # | Issue |
|---|-------|
| U1 | Color theme is Cyan #00E5FF, not Yellow/Gold as spec requires |
| U2 | HomeScreen is functionally bare — plain text exercise rows, no card design |
| U3 | SetupScreen lacks Name field (spec Step 1 requires it) |
| U4 | No bottom tab bar — navigation is ad-hoc buttons |
| U5 | Progress screen has no chart — text-only strength gains |

---

## 3. Architecture (Current)

```
React Native (Expo)
App.tsx                  Stack: Setup -> Home -> Workout -> Progress -> Settings
src/api/config.ts        API_URL
src/screens/
  SetupScreen.tsx        Onboarding form
  HomeScreen.tsx         Dashboard (streak, today preview, nutrition)
  WorkoutScreen.tsx      Full logger (sets x reps x weight)
  ProgressScreen.tsx     Stats
  SettingsScreen.tsx     Reset only

Backend (Node/Express)
backend/src/server.js              ALL routes inline
backend/src/workoutEngine.js       generateRoutine()
backend/src/weeklyProgression.js   maybeAdvanceWeeklyProgression()
backend/src/coachLogic.js          deload, peaks, nutrition payload
backend/src/nutritionEngine.js     [DEAD - only used by dead controller]
backend/src/models/User.js         Single-doc user, embedded logs
backend/src/models/WorkoutLog.js   [MOSTLY DEAD]
backend/src/controllers/apiController.js  [DEAD CODE]
backend/src/routes/api.js          [DEAD CODE]
```

---

## 4. Database Schema Extensions Needed

### New fields for User document
```js
// Profile
name: String                  // MISSING

// Body weight tracking
bodyWeightLog: [{ date: String, weight: Number }]
lastBodyWeightCheckWeek: String

// Calorie tracking
targetCalories: Number
caloriesLoggedToday: Number
calorieDayKey: String

// Rewards
trophies: [{ id, name, earnedAt, type }]
totalStars: Number
```

---

## 5. API Endpoints Needed

### Existing
| Method | Path | Purpose |
|--------|------|---------|
| POST | /api/user/setup | Onboard |
| GET | /api/workout/today | Today's workout |
| POST | /api/workout/log | Save session |
| POST | /api/nutrition/quick | Log protein |
| GET | /api/progress/summary | Streak + consistency |
| GET | /api/progress | Per-exercise history |
| DELETE | /api/user/reset | Full wipe |

### Missing (to add)
| Method | Path | Purpose |
|--------|------|---------|
| GET | /api/user/profile | Fetch profile |
| POST | /api/body-weight/log | Log weekly weight |
| GET | /api/body-weight/trend | Trend + calorie adaptation signal |
| GET | /api/rewards | Trophies + stars |
| POST | /api/nutrition/calories | Log calorie intake |

---

## 6. Implementation Priority

### Phase 1 — Fix Science & Dead Code (1-2 hours)
1. Delete apiController.js, routes/api.js, WorkoutLog model (dead code)
2. Fix L2 — 3-day split => Push/Pull/Legs
3. Fix L3 — Rep ranges by exercise type
4. Fix L1 — Protein targets by experience level
5. Fix L5 — Isolation increment cap at 1.25kg
6. Add name field to User schema + SetupScreen

### Phase 2 — Core Missing Features (3-4 hours)
7. Active Rest Timer — countdown with haptic at 0
8. Body Weight Logger — weekly modal
9. Weekly Adaptation Engine — body weight trend => adjust targetCalories
10. Profile Screen — stats, goals, body weight chart, trophies

### Phase 3 — Engagement Loop (2-3 hours)
11. Rewards System — trophy/star events on PR, streak, perfect week
12. Bottom Tab Bar — Dashboard / Lift / Progress / Profile
13. Theme — change accent to #F5C518 (gold/yellow)

### Phase 4 — Progress Visualization (2 hours)
14. Line chart on Progress screen — weight per exercise over time
15. Calorie logging — daily calorie counter alongside protein

---

## 7. Core Logic Notes

### Rest Timer (M1)
When user taps DONE on a set -> start countdown from restSecById[ex.id]
Display: sticky footer bar or overlay
At 0: triggerHaptic + flash yellow, auto-dismiss after 10s

### Weekly Adaptation Engine (M4)
On GET /api/body-weight/trend:
  Compare last 2 weekly weigh-ins
  Fat loss goal:
    Weight drop < 0.2kg/week -> reduce targetCalories by 150
    Weight drop > 0.8kg/week -> increase targetCalories by 150
  Bulk goal:
    Weight gain < 0.1kg/week -> increase targetCalories by 150
    Weight gain > 0.5kg/week -> reduce targetCalories by 100

### Rewards Events (M2)
Trophy triggers (checked in POST /workout/log):
  "First Blood"   - first workout ever
  "Iron Willed"   - 7-day streak
  "PR Crusher"    - any strength peak
  "Flawless Week" - 100% weekly completion
  "The Grind"     - grindThisSession=true
Star points: +1 workout, +2 PR, +5 trophy

---

## 8. Design Token Changes

FROM (current):
  Primary accent: #00E5FF (cyan)
  Done state:     #00C853 (green)

TO (spec):
  Primary accent: #F5C518 (gold/yellow)
  Done state:     keep #00C853 (green for completion is fine)
  Warning / deload: #FFB74D (amber — already correct)

---

## 9. Future AI Features

| Feature | Description |
|---------|-------------|
| Smart Warm-up Generator | Auto 40/60/80% working weight warm-up sets |
| Plateau Detector | 3+ weeks same weight -> suggest rep range shift or exercise swap |
| Sleep/Recovery Score | Nightly sleep quality (1-5) modulates next-day intensity |
| Meal Plan Generator | Based on calorie/protein targets -> meal templates |
| AI Coach Chat | Explain why weights changed, answer training Q&A |
| Auto-deload Week | Every 4-6 weeks force 60-70% deload regardless of performance |

---

## Summary

The app has a STRONG scientific foundation. The nutrition math, progressive overload engine, deload logic, and streak tracking are all correct and production-grade.

Main problems:
1. Dead code (apiController, WorkoutLog model, routes/api.js)
2. Three science bugs (rep ranges, protein per experience, 3-day split)
3. Three major missing features (active rest timer, body weight tracker, rewards)
4. Theme mismatch (cyan vs gold)
5. Thin HomeScreen UI

Recommended approach: FIX -> EXTEND. Do NOT rewrite. Backend logic is solid.
Start with Phase 1 science fixes, then Phase 2 features, then UI polish.
