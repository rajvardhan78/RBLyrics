import { useCallback, useEffect, useRef, useState } from 'react';

export function useWakeLock({ active = false } = {}) {
  const sentinelRef = useRef(null);
  const [wakeLockStatus, setWakeLockStatus] = useState(() => {
    if (typeof window === 'undefined') return 'unsupported';
    if (window.Capacitor?.Plugins?.KeepAwake) return 'released';
    if (!window.isSecureContext) return 'insecure_context';
    if (!('wakeLock' in navigator)) return 'unsupported';
    return 'released';
  });
  const [isFullscreen, setIsFullscreen] = useState(() =>
    typeof document !== 'undefined' ? Boolean(document.fullscreenElement) : false
  );

  const acquireWakeLock = useCallback(async () => {
    if (typeof window === 'undefined') return 'unsupported';

    const capKeepAwake = window.Capacitor?.Plugins?.KeepAwake;
    if (capKeepAwake?.keepAwake) {
      try {
        await capKeepAwake.keepAwake();
        setWakeLockStatus('native_active');
        return 'native_active';
      } catch {
        setWakeLockStatus('error');
        return 'error';
      }
    }

    if (!window.isSecureContext) {
      setWakeLockStatus('insecure_context');
      return 'insecure_context';
    }

    if (!('wakeLock' in navigator)) {
      setWakeLockStatus('unsupported');
      return 'unsupported';
    }

    try {
      if (sentinelRef.current && !sentinelRef.current.released) {
        setWakeLockStatus('active');
        return 'active';
      }
      const sentinel = await navigator.wakeLock.request('screen');
      sentinelRef.current = sentinel;
      setWakeLockStatus('active');

      sentinel.addEventListener('release', () => {
        if (sentinelRef.current === sentinel) {
          sentinelRef.current = null;
          setWakeLockStatus('released');
        }
      });
      return 'active';
    } catch {
      setWakeLockStatus('error');
      return 'error';
    }
  }, []);

  const releaseWakeLock = useCallback(async () => {
    const capKeepAwake = typeof window !== 'undefined' ? window.Capacitor?.Plugins?.KeepAwake : null;
    if (capKeepAwake?.allowSleep) {
      try {
        await capKeepAwake.allowSleep();
      } catch {
        // ignore native release errors
      }
    }
    if (sentinelRef.current) {
      try {
        await sentinelRef.current.release();
      } catch {
        // ignore release errors
      }
      sentinelRef.current = null;
    }
    if (typeof window !== 'undefined' && window.isSecureContext && 'wakeLock' in navigator) {
      setWakeLockStatus('released');
    }
  }, []);

  const toggleFullscreen = useCallback(async () => {
    if (typeof document === 'undefined') return false;
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen?.();
        return false;
      }
      if (document.documentElement?.requestFullscreen) {
        await document.documentElement.requestFullscreen();
        return true;
      }
    } catch {
      // Browser may block fullscreen without direct gesture or on iOS Safari
    }
    return Boolean(document.fullscreenElement);
  }, []);

  const armDevice = useCallback(async () => {
    const lockResult = await acquireWakeLock();
    if (typeof document !== 'undefined' && !document.fullscreenElement) {
      try {
        await document.documentElement?.requestFullscreen?.();
      } catch {
        // Fullscreen may be unsupported on iOS Safari or blocked; keep going cleanly
      }
    }
    return lockResult;
  }, [acquireWakeLock]);

  useEffect(() => {
    if (typeof document === 'undefined') return undefined;
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  useEffect(() => {
    if (!active) {
      releaseWakeLock();
      return undefined;
    }

    acquireWakeLock();

    const onVisibility = () => {
      if (document.visibilityState === 'visible' && active) {
        acquireWakeLock();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [active, acquireWakeLock, releaseWakeLock]);

  useEffect(() => {
    return () => {
      releaseWakeLock();
    };
  }, [releaseWakeLock]);

  return {
    wakeLockStatus,
    isFullscreen,
    acquireWakeLock,
    releaseWakeLock,
    toggleFullscreen,
    armDevice,
  };
}
