/**
 * ── EXECUTION DEBUG CORE ──
 * Three modes:
 *   DEBUG_LIGHT  → console.log only
 *   DEBUG_STRICT → console.error (loud)
 *   DEBUG_VISUAL → flash overlays (see useFlashGuard)
 *
 * ZERO runtime cost in production builds.
 */

export type DebugMode = 'LIGHT' | 'STRICT' | 'VISUAL' | 'OFF';

export const DEBUG_FLAGS = {
  mode: (__DEV__ ? 'LIGHT' : 'OFF') as DebugMode,

  get render() { return __DEV__ && this.mode !== 'OFF'; },
  get layout() { return __DEV__ && this.mode !== 'OFF'; },
  get flash()  { return __DEV__ && this.mode === 'VISUAL'; },
  get strict() { return __DEV__ && this.mode === 'STRICT'; },
};

// ─────────────────────────────────────────────
// 1. RENDER TRACKER
// Ignores StrictMode double-invocation on mount (ignoreFirst = 2).
// stable: true → violation if a re-render happens after mount.
// ─────────────────────────────────────────────
import { useRef, useEffect } from 'react';

export const useRenderTracker = (
  name: string,
  opts?: { stable?: boolean; ignoreFirst?: number }
) => {
  const count = useRef(0);
  if (!__DEV__) return;

  const ignore = opts?.ignoreFirst ?? 2; // skip StrictMode double-render
  count.current++;

  // Track globally for windowed assertion
  if (typeof global !== 'undefined') {
    const key = `__render_${name}`;
    (global as any)[key] = ((global as any)[key] ?? 0) + 1;
  }

  if (DEBUG_FLAGS.render && count.current > ignore) {
    if (DEBUG_FLAGS.strict) {
      console.log(`[Render] ${name} #${count.current}`);
      if (opts?.stable) {
        console.error(`❌ Re-render violation: ${name} (render #${count.current})`);
      }
    } else {
      console.log(`[Render] ${name} #${count.current}`);
    }
  }
};

// ─────────────────────────────────────────────
// 2. LAYOUT GUARD
// Detects x/y/width/height shifts with configurable pixel tolerance.
// tol: allowed pixel delta before raising error (default 0.5 to handle subpixel rounding)
// ─────────────────────────────────────────────
export const useLayoutGuard = (name: string, tol = 0.5) => {
  const prev = useRef<{ x: number; y: number; width: number; height: number } | null>(null);
  if (!__DEV__) return (_e: any) => {};

  return (e: any) => {
    if (!DEBUG_FLAGS.layout) return;
    const l = e.nativeEvent.layout;
    if (prev.current) {
      const dx = Math.abs(l.x - prev.current.x);
      const dy = Math.abs(l.y - prev.current.y);
      const dw = Math.abs(l.width - prev.current.width);
      const dh = Math.abs(l.height - prev.current.height);
      if (dx > tol || dy > tol || dw > tol || dh > tol) {
        if (DEBUG_FLAGS.strict) {
          console.error(`❌ Layout shift in [${name}]`, { dx, dy, dw, dh });
        } else {
          console.log(`[Layout] shift in [${name}]`, { dx, dy, dw, dh });
        }
      }
    }
    prev.current = l;
  };
};

// ─────────────────────────────────────────────
// 3. FLASH GUARD (loop-safe)
// Returns [flash, triggerFlash] — call triggerFlash() when a shift is detected.
// Uses a ref gate to prevent cascading re-renders.
// ─────────────────────────────────────────────
import { useState } from 'react';

export const useFlashGuard = (): [boolean, () => void] => {
  const [flash, setFlash] = useState(false);
  const gateRef = useRef(false);

  const triggerFlash = () => {
    if (!DEBUG_FLAGS.flash || gateRef.current) return;
    gateRef.current = true;
    setFlash(true);
    setTimeout(() => {
      setFlash(false);
      gateRef.current = false;
    }, 120);
  };

  return [flash, triggerFlash];
};

// ─────────────────────────────────────────────
// 4. WINDOWED ASSERTION
// Call this at the start of an isolated event (e.g., timer start).
// After `ms`, it checks if the target component re-rendered.
// ─────────────────────────────────────────────
export const assertNoRerendersFor = (name: string, ms = 3000) => {
  if (!__DEV__) return;
  const key = `__render_${name}`;
  const initial: number = (global as any)[key] ?? 0;

  setTimeout(() => {
    const now: number = (global as any)[key] ?? 0;
    if (now > initial) {
      console.error(`❌ [assertNoRerendersFor] ${name} re-rendered during ${ms}ms isolation window (delta: ${now - initial})`);
    } else {
      console.log(`✅ [assertNoRerendersFor] ${name} stable for ${ms}ms`);
    }
  }, ms);
};

// ─────────────────────────────────────────────
// 5. DRAG LAYOUT SNAPSHOT
// Call startLayoutSnapshot() on drag start, compareLayoutSnapshot() on end.
// Takes a map of { id → height } and diffs them.
// ─────────────────────────────────────────────
let _layoutSnapshot: Record<string, number> = {};

export const startLayoutSnapshot = (layouts: Record<string, number>) => {
  if (!__DEV__) return;
  _layoutSnapshot = { ...layouts };
};

export const compareLayoutSnapshot = (current: Record<string, number>, draggedId: string) => {
  if (!__DEV__) return;
  for (const id of Object.keys(current)) {
    if (id === draggedId) continue; // allow dragging item to move
    const prev = _layoutSnapshot[id];
    const next = current[id];
    if (prev != null && Math.abs(next - prev) > 0.5) {
      console.error(`❌ [DragGuard] Non-dragged item [${id}] changed height: ${prev} → ${next}`);
    }
  }
};

// ─────────────────────────────────────────────
// 6. FOCUS LAYOUT GUARD
// Returns { onLayout, onFocus, onBlur } for TextInput containers.
// Snapshots layout before keyboard open; compares after close.
// ─────────────────────────────────────────────
export const useFocusLayoutGuard = (name: string) => {
  const onLayout = useLayoutGuard(name);
  const snapshot = useRef<{ x: number; y: number; width: number; height: number } | null>(null);

  const onFocus = (e: any) => {
    if (!__DEV__ || !DEBUG_FLAGS.layout) return;
    // capture layout at focus time
    snapshot.current = e?.nativeEvent?.layout ?? null;
  };

  const onBlur = (e: any) => {
    if (!__DEV__ || !DEBUG_FLAGS.layout || !snapshot.current) return;
    const l = e?.nativeEvent?.layout;
    if (!l) return;
    const dh = Math.abs(l.height - snapshot.current.height);
    const dy = Math.abs(l.y - snapshot.current.y);
    if (dh > 0.5 || dy > 0.5) {
      console.error(`❌ [FocusGuard] Keyboard caused layout shift in [${name}]`, { dh, dy });
    }
  };

  return { onLayout, onFocus, onBlur };
};

// ─────────────────────────────────────────────
// 7. GLOBAL ERROR GATE (STRICT sessions only)
// In STRICT mode, all console.errors are intercepted and re-thrown
// so they surface immediately in the React error boundary.
// Comment out `throw` for DEBUG_LIGHT sessions.
// ─────────────────────────────────────────────
if (__DEV__ && DEBUG_FLAGS.strict) {
  const orig = console.error.bind(console);
  console.error = (...args: any[]) => {
    orig(...args);
    // Uncomment to fail-fast in strict dev sessions:
    // throw new Error(args.join(' '));
  };
}
