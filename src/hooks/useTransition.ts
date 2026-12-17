import { useEffect } from 'react';
import { 
  useSharedValue, 
  withTiming, 
  cancelAnimation, 
  Easing, 
  runOnJS 
} from 'react-native-reanimated';

interface TransitionOptions {
  duration?: number;
  onEnd?: () => void;
}

export const useTransition = (trigger: any, options: TransitionOptions = {}) => {
  const progress = useSharedValue(0);
  const isAnimating = useSharedValue(false);
  
  const { duration = 240, onEnd } = options;

  useEffect(() => {
    let mounted = true;

    // Reset and start
    cancelAnimation(progress);
    isAnimating.value = true;
    progress.value = 0;

    progress.value = withTiming(
      1, 
      { 
        duration, 
        easing: Easing.out(Easing.cubic) 
      }, 
      (finished) => {
        if (onEnd && mounted) {
          runOnJS(onEnd)();
        }
        isAnimating.value = false;
      }
    );

    return () => {
      mounted = false;
      cancelAnimation(progress);
      isAnimating.value = false;
    };
  }, [trigger]);

  return {
    progress,
    isAnimating
  };
};
