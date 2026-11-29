import { useCallback, useRef, useState } from "react";

export interface SubmitGuard<T extends string = string> {
  isBusy: (key: T) => boolean;
  run: (key: T, task: () => Promise<void>) => Promise<void>;
}

/**
 * يمنع الضغط المكرر على أزرار الإرسال حتى ينتهي الطلب، ثم يعيد الزر
 * إلى حالته القابلة للاستخدام حتى لو فشل الطلب.
 */
export function useSubmitGuard<T extends string = string>(): SubmitGuard<T> {
  const busyRef = useRef<Set<T>>(new Set());
  const [busyKeys, setBusyKeys] = useState<Partial<Record<T, boolean>>>({});

  const isBusy = useCallback(
    (key: T) => Boolean(busyKeys[key]),
    [busyKeys]
  );

  const run = useCallback(async (key: T, task: () => Promise<void>) => {
    if (busyRef.current.has(key)) return;
    busyRef.current.add(key);
    setBusyKeys((prev) => ({ ...prev, [key]: true }));
    try {
      await task();
    } finally {
      busyRef.current.delete(key);
      setBusyKeys((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
  }, []);

  return { isBusy, run };
}
