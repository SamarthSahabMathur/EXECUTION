# Deployment Blueprint: Execution Gym Notebook

This document outlines the professional deployment sequence for the "Execution" Gym Notebook. The app is now fully self-contained and uses local-first storage, requiring no external backend.

---

## 1. Hosting (Web Preview & Android)

### Option A: Web (Automated Render Hosting)
We have included a `render.yaml` file. Render will automatically detect this "Blueprint" and configure the correct settings:
- **Build Command**: `npm install && npm run build:web`
- **Publish Directory**: `dist`
- **Routing**: Automatic SPA routing (redirects to `index.html`).

### Option B: Mobile (Primary Experience)
The core experience is designed for Android. Use **EAS** (Expo Application Services) to generate production builds.
```bash
# Login to Expo
npx eas login

# Build APK (Preview)
npx eas build --profile preview --platform android
```

---

## 2. Architecture: Sovereign Lockdown
The system is designed for maximum privacy and resilience:
- **Data**: Stored locally via `@react-native-async-storage/async-storage`.
- **Logic**: All Personal Best tracking and history management happens on-device.
- **Reporting**: PDF reports are generated locally using `expo-print` and `expo-sharing`.

---

## 3. Operations & Maintenance
- **Backups**: Currently local-only. To migrate data, use the **PDF Export** tool to capture your training history.
- **Updates**: Push code to GitHub; Render (if used) will auto-deploy the web build, and EAS can handle Over-the-Air (OTA) updates for mobile.

---

## 🏆 Final Verdict
The "Execution" Gym Notebook is a lean, reliable, and high-performance training tool. It eliminates server latency and database costs, putting your training logs entirely in your control.
