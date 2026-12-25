import { useCallback, useEffect, useState } from 'react';

export function useLocalStorageState<T>(
  key: string,
  initialValue: T | (() => T)
): [T, React.Dispatch<React.SetStateAction<T>>] {
  const [state, setState] = useState<T>(() => {
    try {
      const raw = window.localStorage.getItem(key);
      if (raw !== null) {
        return JSON.parse(raw) as T;
      }
    } catch {
      // Fallback to initial value if storage unreadable/corrupt
    }
    return typeof initialValue === 'function'
      ? (initialValue as () => T)()
      : initialValue;
  });

  useEffect(() => {
    try {
      window.localStorage.setItem(key, JSON.stringify(state));
    } catch {
      // Storage quota exceeded or unavailable
    }
  }, [key, state]);

  const setSafeState: React.Dispatch<React.SetStateAction<T>> = useCallback((value) => {
    setState(value);
  }, []);

  return [state, setSafeState];
}
