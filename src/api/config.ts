import { Platform } from 'react-native';

/**
 * API base URL configuration
 *
 * Priority:
 * 1. EXPO_PUBLIC_API_URL (production / EAS / .env)
 * 2. Local fallback (LAN / emulator)
 */

// 🔥 Your deployed backend
const PROD_API_BASE = 'https://execution-vjen.onrender.com';

// 🔧 Your local IP (only used if env not set)
const DEV_LAN_IP = '10.93.69.232';

// Remove trailing slash
function normalizeApiUrl(raw: string): string {
  return raw.replace(/\/$/, '');
}

// Ensure `/api` is appended
function ensureApiSuffix(url: string): string {
  return url.endsWith('/api') ? url : `${url}/api`;
}

function resolveApiUrl(): string {
  // ✅ 1. Use environment variable if provided
  const fromEnv = process.env.EXPO_PUBLIC_API_URL?.trim();

  if (fromEnv) {
    const normalized = normalizeApiUrl(fromEnv);
    return ensureApiSuffix(normalized);
  }

  // 🌐 2. Web (localhost)
  if (Platform.OS === 'web') {
    return 'http://localhost:5000/api';
  }

  // 🤖 3. Android (real device or emulator)
  if (Platform.OS === 'android') {
    return `http://${DEV_LAN_IP}:5000/api`;
  }

  // 🍎 4. iOS / fallback
  return `http://${DEV_LAN_IP}:5000/api`;
}

// ✅ Final exported API URL
export const API_URL = resolveApiUrl();

// 🔍 Debug log
console.log(`[SYS] API Target: ${API_URL}`);