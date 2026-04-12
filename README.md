# 🚀 Building "Execution" - Beginner-Friendly Guide

Welcome, future developer! I am going to teach you how to build **Execution**, a powerful, scientifically proven strength training app. 

We are going to use the **MERN** stack for the backend (MongoDB, Express, React Native, Node.js) and **React Native (Expo)** for the mobile app.

---

## 📁 Step 1: Overall Folder Structure
I have already set this up for you in your workspace (`d:\routine app - Copy`), but here is how the folders are organized:

```text
execution-app/
│
├── backend/                  <- Your Node.js Server & Database Logic
│   ├── .env                  <- Environment variables (Database URL)
│   ├── package.json          <- Backend dependencies
│   └── src/
│       ├── server.js         <- Standard Express entry point
│       ├── workoutEngine.js  <- Core logic for creating plans!
│       ├── models/           <- MongoDB schemas (User, WorkoutLog)
│       ├── controllers/      <- Handle API logic
│       └── routes/           <- API endpoints
│
├── App.tsx                   <- Entry point holding your screens
├── package.json              <- Frontend dependencies 
└── src/
    └── screens/              <- User Interface
        ├── SetupScreen.tsx    <- User inputs weight/goals
        ├── HomeScreen.tsx     <- Shows today's workout
        ├── WorkoutScreen.tsx  <- Live session logger
        └── ProgressScreen.tsx <- Stats and analytics
```

---

## 🧠 Step 2: How It Works

1. **User Setup**: A user enters their stats (weight, goal, level) in the **SetupScreen**.
2. **Routine Generation**: The backend (`workoutEngine.js`) generates a personalized routine based on their level.
   - *Beginner*: Full Body (3 days)
   - *Intermediate*: Upper / Lower (4 days)
   - *Advanced*: Push / Pull / Legs (6 days)
3. **Daily Use**: The user opens the app, sees "Push 1" (or whatever day it is), and hits **START WORKOUT**.
4. **Logging**: The app pre-fills the weights. The user just taps "✓" to complete sets.
5. **Progression**: After a week, the **Evolution Engine** runs! 
   - If they hit high reps → Weight increases by 2.5kg!
   - If they fail low reps → Weight drops by 2.5kg.
   - If they plateau for 2 weeks → The exercise is automatically rotated!

---

## ⚙️ Step 3: Run the Backend
The backend is the "brain" of the app. It holds your routines, logic, and saves data to a database.

1. **Database setup**: We use MongoDB. Ensure MongoDB is running on your machine on port `27017` (the default port).
2. **Open a terminal** and navigate to your backend folder:
   ```bash
   cd "backend"
   ```
3. **Install dependencies**:
   ```bash
   npm install
   ```
4. **Start the server**:
   ```bash
   npm run dev
   ```
   > You should see: `✅ MongoDB connected` and `🚀 Backend on http://localhost:5000`

---

## 📱 Step 4: Run the Frontend
The frontend is the mobile application that users will interact with.

1. **Open a new terminal** and navigate to your frontend folder:
   ```bash
   cd "d:\routine app - Copy"
   ```
2. **Install dependencies**:
   ```bash
   npm install
   ```
3. **Start Expo**:
   ```bash
   npx expo start
   ```
4. Press `a` to run on an Android emulator, or scan the QR code using the **Expo Go** app on your real phone!

> **Warning**: If testing on a real phone via Wi-Fi, remember to change the `API` url in your Screen files (e.g. `HomeScreen.tsx`, `SetupScreen.tsx`) from `http://10.0.2.2:5000/api` to `http://YOUR.WIFI.IP.ADDRESS:5000/api`.

---

## 📦 Step 5: How to Build an Android APK
Once you love the app and want to install a permanent `.apk` file on your Android phone, follow these magical steps!

1. **Install EAS CLI**:
   ```bash
   npm install -g eas-cli
   ```
2. **Login to Expo** (Create a free account at expo.dev if you don't have one):
   ```bash
   eas login
   ```
3. **Configure the Project** (We've already set up your `eas.json`!):
   ```bash
   eas build:configure
   ```
4. **Start the Cloud Build**:
   ```bash
   eas build -p android --profile preview
   ```
5. **Wait and Download**: Expo's servers will crunch the code. Once done, they will provide a link to download the `.apk` file directly to your phone. Install it, and start lifting! 🏋️

---

## 🔍 Step 6: Code Explanations
Here is a highlight of the key architectures we just built:

### Backend: Progressive Overload Engine
Check out: `backend/src/workoutEngine.js`
This file holds the logic. Let's look at the progression snippet:
```javascript
if (avgReps >= maxRep) {
  // If you crushed your set, add 2.5kg for next week!
  routineEx.targetWeight = Math.round((routineEx.targetWeight + 2.5) * 10) / 10;
  routineEx.noProgressWeeks = 0;
} else if (avgReps < minRep) {
  // If you struggled, drop the weight defensively
  routineEx.targetWeight = Math.max(0, Math.round((routineEx.targetWeight - 2.5) * 10) / 10);
}
```

### Frontend: Clean React Native Component
Check out: `src/screens/HomeScreen.tsx`
We use pure React Native `StyleSheet` for maximum performance, no bloated CSS libraries. We fetch data using `fetch` and handle Loading states smoothly so the user never sees a broken screen.

### API: Core Endpoints
- **POST `/api/user/setup`**: Takes bodyweight & goals, returns a complete custom plan.
- **GET `/api/workout/today`**: Fast fetch to get the 4-6 exercises for today.
- **POST `/api/workout/log`**: Saves the user's completed reps and advances them to the next day.
- **GET `/api/workout/next-week`**: Triggers the `applyProgression` function to update weights.

You are now a full-stack developer with a working MERN mobile application. Go crush your workouts!
