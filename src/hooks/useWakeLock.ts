import { useEffect, useRef, useState } from 'react';

interface WakeLockSentinelLike {
  released: boolean;
  release: () => Promise<void>;
  addEventListener?: (type: string, listener: () => void) => void;
}

export function useWakeLock(enabled: boolean) {
  const sentinelRef = useRef<WakeLockSentinelLike | null>(null);
  const [isWakeLockActive, setIsWakeLockActive] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function acquire() {
      if (!enabled || typeof navigator === 'undefined') return;
      const nav = navigator as unknown as {
        wakeLock?: { request: (type: 'screen') => Promise<WakeLockSentinelLike> };
      };
      if (!nav.wakeLock) {
        setIsWakeLockActive(false);
        return;
      }

      try {
        const sentinel = await nav.wakeLock.request('screen');
        if (cancelled) {
          await sentinel.release();
          return;
        }
        sentinelRef.current = sentinel;
        setIsWakeLockActive(true);
        sentinel.addEventListener?.('release', () => {
          if (!cancelled) {
            setIsWakeLockActive(false);
          }
        });
      } catch {
        setIsWakeLockActive(false);
      }
    }

    async function release() {
      if (sentinelRef.current && !sentinelRef.current.released) {
        try {
          await sentinelRef.current.release();
        } catch {
          // Ignore release errors when document is hidden
        }
      }
      sentinelRef.current = null;
      setIsWakeLockActive(false);
    }

    if (enabled) {
      acquire();
    } else {
      release();
    }

    const handleVisibilityChange = () => {
      if (enabled && document.visibilityState === 'visible') {
        acquire();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      release();
    };
  }, [enabled]);

  return { isWakeLockActive };
}
