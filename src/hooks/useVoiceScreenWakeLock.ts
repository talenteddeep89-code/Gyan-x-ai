import { useEffect, useRef, useState } from 'react';

interface WakeLockSentinelLike {
  readonly released: boolean;
  release: () => Promise<void>;
  addEventListener?: (type: string, listener: () => void) => void;
  removeEventListener?: (type: string, listener: () => void) => void;
}

interface NavigatorWithWakeLock {
  wakeLock?: {
    request: (type: 'screen') => Promise<WakeLockSentinelLike>;
  };
}

export interface AndroidVoiceWakeBridge {
  onVoiceSessionStart?: () => void;
  onVoiceSessionEnd?: () => void;
}

declare global {
  interface Window {
    AndroidBridge?: AndroidVoiceWakeBridge;
    Android?: AndroidVoiceWakeBridge;
    GyanXAndroid?: AndroidVoiceWakeBridge;
    onVoiceSessionStart?: () => void;
    onVoiceSessionEnd?: () => void;
  }
}

/**
 * Safely notifies an optional Android WebView shell to toggle
 * WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON.
 * Completely no-op on standard web browsers.
 */
function notifyAndroidBridge(action: 'start' | 'end'): void {
  if (typeof window === 'undefined') return;

  const bridges: Array<AndroidVoiceWakeBridge | undefined> = [
    window.GyanXAndroid,
    window.AndroidBridge,
    window.Android,
  ];

  for (const bridge of bridges) {
    try {
      if (action === 'start' && typeof bridge?.onVoiceSessionStart === 'function') {
        bridge.onVoiceSessionStart();
      } else if (action === 'end' && typeof bridge?.onVoiceSessionEnd === 'function') {
        bridge.onVoiceSessionEnd();
      }
    } catch {
      // Never break the voice call if native bridge throws
    }
  }

  try {
    if (action === 'start' && typeof window.onVoiceSessionStart === 'function') {
      window.onVoiceSessionStart();
    } else if (action === 'end' && typeof window.onVoiceSessionEnd === 'function') {
      window.onVoiceSessionEnd();
    }
  } catch {
    // Ignore optional global wrapper hook errors
  }
}

export interface UseVoiceScreenWakeLockResult {
  isScreenWakeLockActive: boolean;
  isSupported: boolean;
}

/**
 * Keeps the device screen awake automatically while a live voice session is active.
 * - Web / Browser: uses Screen Wake Lock API (navigator.wakeLock.request('screen')),
 *   re-acquires on visibilitychange when returning to a visible tab while active,
 *   and handles unsupported browsers, low-battery rejections, and permission errors silently.
 * - Android WebView: invokes optional onVoiceSessionStart / onVoiceSessionEnd bridge hooks
 *   so the native Activity can toggle FLAG_KEEP_SCREEN_ON.
 */
export function useVoiceScreenWakeLock(isActive: boolean): UseVoiceScreenWakeLockResult {
  const sentinelRef = useRef<WakeLockSentinelLike | null>(null);
  const inFlightRef = useRef(false);
  const activeRef = useRef(isActive);
  const bridgeActiveRef = useRef(false);
  const [isScreenWakeLockActive, setIsScreenWakeLockActive] = useState(false);

  const isSupported =
    typeof navigator !== 'undefined' &&
    Boolean((navigator as unknown as NavigatorWithWakeLock).wakeLock?.request);

  useEffect(() => {
    activeRef.current = isActive;
  }, [isActive]);

  useEffect(() => {
    let cancelled = false;

    const releaseSentinel = async () => {
      const current = sentinelRef.current;
      sentinelRef.current = null;
      if (current && !current.released) {
        try {
          await current.release();
        } catch {
          // Ignore errors when releasing an already-dropped wake lock
        }
      }
      if (!cancelled) {
        setIsScreenWakeLockActive(false);
      }
    };

    const acquireSentinel = async () => {
      if (!activeRef.current || cancelled || inFlightRef.current) return;
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      if (sentinelRef.current && !sentinelRef.current.released) return;
      if (typeof navigator === 'undefined') return;

      const wakeLock = (navigator as unknown as NavigatorWithWakeLock).wakeLock;
      if (!wakeLock?.request) {
        if (!cancelled) setIsScreenWakeLockActive(false);
        return;
      }

      inFlightRef.current = true;
      try {
        const sentinel = await wakeLock.request('screen');
        if (cancelled || !activeRef.current) {
          try {
            if (!sentinel.released) await sentinel.release();
          } catch {
            // Silent cleanup
          }
          return;
        }

        sentinelRef.current = sentinel;
        setIsScreenWakeLockActive(true);

        const handleRelease = () => {
          if (sentinelRef.current === sentinel) {
            sentinelRef.current = null;
          }
          if (!cancelled) {
            setIsScreenWakeLockActive(false);
          }
        };

        sentinel.addEventListener?.('release', handleRelease);
      } catch {
        // Silently ignore low-battery rejections, policy blocks, or NotAllowedError
        if (!cancelled) {
          setIsScreenWakeLockActive(false);
        }
      } finally {
        inFlightRef.current = false;
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible' && activeRef.current) {
        void acquireSentinel();
      }
    };

    if (isActive) {
      if (!bridgeActiveRef.current) {
        bridgeActiveRef.current = true;
        notifyAndroidBridge('start');
      }
      void acquireSentinel();
      document.addEventListener('visibilitychange', handleVisibilityChange);
    } else {
      if (bridgeActiveRef.current) {
        bridgeActiveRef.current = false;
        notifyAndroidBridge('end');
      }
      void releaseSentinel();
    }

    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      if (bridgeActiveRef.current) {
        bridgeActiveRef.current = false;
        notifyAndroidBridge('end');
      }
      void releaseSentinel();
    };
  }, [isActive]);

  return { isScreenWakeLockActive, isSupported };
}
