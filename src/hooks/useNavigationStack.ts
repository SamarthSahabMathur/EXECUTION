import { useState, useRef, useEffect } from 'react';
import { BackHandler, AppState } from 'react-native';

export type ViewMode = 
  | 'HOME' 
  | 'SETUP' 
  | 'ACTIVE' 
  | 'ADD_EXERCISE' 
  | 'ROUTINE_BUILDER' 
  | 'FINISH_SESSION' 
  | 'HISTORY_DETAIL' 
  | 'ONBOARDING' 
  | 'SETTINGS' 
  | 'WEIGHT_HISTORY' 
  | 'RECIPE' 
  | 'NUTRITION_HISTORY' 
  | 'ROUTINES_LIST' 
  | 'START_WORKOUT'
  | 'WORKOUT_SUMMARY'
  | 'PROGRESS_CHART'
  | 'WEIGHT_LOG';

export const useNavigationStack = (initialView: ViewMode = 'HOME') => {
  const [stack, setStack] = useState<ViewMode[]>([initialView]);
  const isTransitioning = useRef(false);
  const lastPop = useRef(0);

  const currentView = stack[stack.length - 1];

  const pushView = (v: ViewMode) => {
    if (isTransitioning.current) return;
    setStack(s => {
      if (s[s.length - 1] === v) return s;
      isTransitioning.current = true;
      // Watchdog safety: unlock after 400ms regardless of animation feedback
      setTimeout(() => { isTransitioning.current = false; }, 400);
      return [...s, v];
    });
  };

  const popView = () => {
    if (isTransitioning.current) return;
    setStack(s => {
      if (s.length <= 1) return s;
      isTransitioning.current = true;
      setTimeout(() => { isTransitioning.current = false; }, 400);
      return s.slice(0, -1);
    });
  };

  const replaceView = (v: ViewMode) => {
    if (isTransitioning.current) return;
    setStack(s => {
      if (!s.length) return [v];
      if (s[s.length - 1] === v) return s;
      isTransitioning.current = true;
      setTimeout(() => { isTransitioning.current = false; }, 400);
      return [...s.slice(0, -1), v];
    });
  };
   

  const onTransitionEnd = () => {
    isTransitioning.current = false;
  };

  useEffect(() => {
    let active = true;

    const onBack = () => {
      if (!active) return false;
      const now = Date.now();

      if (stack.length > 1) {
        if (now - lastPop.current < 120) return true; // ignore spam
        lastPop.current = now;
        popView();
        return true;
      }
      return false; // let OS exit
    };

    const sub = BackHandler.addEventListener('hardwareBackPress', onBack);
    const appSub = AppState.addEventListener('change', (s) => {
      active = s === 'active';
    });

    return () => {
      active = false;
      sub.remove();
      appSub.remove();
    };
  }, [stack]);

  return {
    stack,
    currentView,
    pushView,
    popView,
    replaceView,
    onTransitionEnd,
    isTransitioning: isTransitioning.current
  };
};
