import { Platform } from 'react-native';

/**
 * API base URL configuration
 *
 * Priority:
 * 1. EXPO_PUBLIC_API_URL (EAS / .env)
 * 2. Production fallback (Render)
 * 3. Local dev fallback (LAN / localhost)
 */

// 🔥 Your deployed backend (ALWAYS works in APK)
const PROD_API_BASE = 'https://execution-vjen.onrender.com';

// 🔧 Your local IP (for dev only)
const DEV_LAN_IP = '10.93.69.232';

// Remove trailing slash
function normalizeApiUrl(raw: string): string {
  return raw.replace(/\/$/, '');
}

// Ensure `/api` is appended
function ensureApiSuffix(url: string): string {
  return url.endsWith('/api') ? url : `${url}/api`;
}

// Resolve API URL safely
function resolveApiUrl(): string {
  // ✅ 1. Use environment variable (EAS / .env)
  const fromEnv = process.env.EXPO_PUBLIC_API_URL?.trim();

  if (fromEnv) {
    return ensureApiSuffix(normalizeApiUrl(fromEnv));
  }

  // ✅ 2. Production fallback (CRITICAL for APK)
  if (!__DEV__) {
    return ensureApiSuffix(PROD_API_BASE);
  }

  // 🌐 3. Web
  if (Platform.OS === 'web') {
    // If we're on web, prioritize Render for testing unless a local env is specified
    return fromEnv ? ensureApiSuffix(normalizeApiUrl(fromEnv)) : ensureApiSuffix(PROD_API_BASE);
  }

  // 🤖 4. Android (local dev)
  if (Platform.OS === 'android') {
    return `http://${DEV_LAN_IP}:5000/api`;
  }

  // 🍎 5. iOS fallback (local dev)
  return `http://${DEV_LAN_IP}:5000/api`;
}

// ✅ Final API URL
export const API_URL = resolveApiUrl();

// 🔍 Debug logs (remove in production if needed)
console.log(`[SYS] ENV: ${process.env.EXPO_PUBLIC_API_URL}`);
console.log(`[SYS] API Target: ${API_URL}`);