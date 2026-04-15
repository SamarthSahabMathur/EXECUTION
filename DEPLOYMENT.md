# Deployment Blueprint: Execution Training Platform

This document outlines the professional deployment sequence for the "Execution" ecosystem on Render (Backend) and EAS (Mobile).

---

## 1. Backend Deployment (Render)

### Environment Variables (.env)
Set these in the Render Dashboard:
- `NODE_ENV`: `production`
- `MONGODB_URI`: `mongodb+srv://...` (Atlas connection string)
- `DEBUG_KEY`: `[YourSecretUuid]` (Used for Coach Dashboard access)
- `DEBUG_ENABLED`: `true` (Set to `false` to disable diagnostic routes)
- `JWT_SECRET`: `[HighEntropyString]` (Prepared for future authentication)
- `PORT`: `5000`

### Reliability Tweak: Keep-Alive
Render's free tier sleeps after 15 mins of inactivity.
- **Recommendation**: Set up a free **UptimeRobot** monitor to `GET /health` every 5-10 minutes. This prevents cold-start delays for users.

---

## 2. Mobile Deployment (EAS / Android)

### Configuration
The app uses environment-based configuration for the API URL.
- **Local Dev**: Uses `DEV_LAN_IP`.
- **Production**: Uses `EXPO_PUBLIC_API_URL`.

### Build Sequence
```bash
# Set prod URL
set EXPO_PUBLIC_API_URL=https://your-app.onrender.com

# Build APK
eas build --profile preview --platform android
```

---

## 3. Automated Production Smoke Test

We have provided a PowerShell script to verify deployment integrity in seconds.

### Usage
```powershell
.\smoke-test.ps1 https://your-app.onrender.com
```

### Checks Performed:
1. **Health**: DB status, uptime, and app version telemetry.
2. **Traceability**: Verification of `X-Request-Id` and `X-App-Version` headers.
3. **Smart Caching**: Ensuring dynamic data is not cached by browsers.
4. **Debug Guard**: Confirming diagnostic routes are restricted by `x-debug-key`.
5. **Rate Limiting**: Verifying the IP-based 429 lockout logic works.
6. **Anonymization**: Confirming stack traces are hidden in production error responses.

---

## 4. Operational Audit: Logging
After deployment, open the Render Logs and verify:
- **Structure**: Logs show Request IDs correlating to client calls.
- **Performance**: Morgan logs reveal response times (e.g., `120 ms`).
- **Anonymity**: No internal file paths or stack traces appear during errors.

---

## 🏆 Final Verdict
The infrastructure is now deployment-grade. You have full observability into slow requests, memory pressure, and training trends. 

**Execution is officially ready for real-world sessions.**
