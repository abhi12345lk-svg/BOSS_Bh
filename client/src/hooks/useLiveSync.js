import { useEffect, useRef } from 'react';

export const SYNC_EVENT = 'workdesk:sync';
export const NOTIFICATIONS_EVENT = 'workdesk:notifications';

export const emitSync = () => {
  window.dispatchEvent(new Event(SYNC_EVENT));
  window.dispatchEvent(new Event(NOTIFICATIONS_EVENT));
};

export const useLiveSync = (callback, intervalMs = 25000) => {
  const callbackRef = useRef(callback);
  callbackRef.current = callback;

  useEffect(() => {
    const runIfVisible = () => {
      if (document.visibilityState === 'visible') {
        callbackRef.current?.();
      }
    };

    const handleSync = () => {
      callbackRef.current?.();
    };

    window.addEventListener(SYNC_EVENT, handleSync);
    window.addEventListener('focus', runIfVisible);
    document.addEventListener('visibilitychange', runIfVisible);

    const timer = intervalMs > 0 ? setInterval(runIfVisible, intervalMs) : null;

    return () => {
      window.removeEventListener(SYNC_EVENT, handleSync);
      window.removeEventListener('focus', runIfVisible);
      document.removeEventListener('visibilitychange', runIfVisible);
      if (timer) clearInterval(timer);
    };
  }, [intervalMs]);
};
