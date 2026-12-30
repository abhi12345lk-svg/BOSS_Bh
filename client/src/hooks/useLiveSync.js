import { useEffect, useRef } from 'react';
import api, { API_BASE_URL } from '../api/axios';

export const SYNC_EVENT = 'workdesk:sync';
export const NOTIFICATIONS_EVENT = 'workdesk:notifications';
const CHANNEL_NAME = 'workdesk_sync_channel';
const STORAGE_PING_KEY = 'workdesk_sync_ping';

let broadcastChannel = null;
try {
  if (typeof BroadcastChannel !== 'undefined') {
    broadcastChannel = new BroadcastChannel(CHANNEL_NAME);
  }
} catch {
  broadcastChannel = null;
}

let listenerCount = 0;
let lastVersion = null;
let lastLocalEmitAt = 0;
let pulseTimer = null;
let sseSource = null;
let sseDisabled = false;
let sseRetryTimer = null;
let remoteDebounceTimer = null;
let pulseInFlight = false;
let globalListenersAttached = false;
let hiddenTickCount = 0;

const dispatchSyncListeners = ({ includeNotifications = false } = {}) => {
  window.dispatchEvent(new Event(SYNC_EVENT));
  if (includeNotifications) {
    window.dispatchEvent(new Event(NOTIFICATIONS_EVENT));
  }
};

const scheduleRemoteSync = () => {
  // Coalesce rapid back-to-back pushes (e.g., local emitSync followed by SSE)
  if (Date.now() - lastLocalEmitAt < 450) return;
  if (remoteDebounceTimer) clearTimeout(remoteDebounceTimer);
  remoteDebounceTimer = setTimeout(() => {
    remoteDebounceTimer = null;
    dispatchSyncListeners();
  }, 80);
};

const checkPulse = async ({ forceDispatchOnFirst = false, allowHidden = false } = {}) => {
  const token = localStorage.getItem('workdesk_token');
  if (!token || pulseInFlight) return;
  if (document.visibilityState !== 'visible' && !allowHidden) {
    hiddenTickCount = (hiddenTickCount + 1) % 3;
    if (hiddenTickCount !== 0) return;
  } else {
    hiddenTickCount = 0;
  }

  pulseInFlight = true;
  try {
    const { data } = await api.get('/sync/pulse');
    if (data?.version) {
      if (lastVersion === null) {
        lastVersion = data.version;
        if (forceDispatchOnFirst) {
          scheduleRemoteSync();
        }
      } else if (data.version !== lastVersion) {
        lastVersion = data.version;
        scheduleRemoteSync();
      }
    }

    if (data?.sse === false) {
      const switched = !sseDisabled;
      sseDisabled = true;
      closeSse();
      if (switched && pulseTimer) {
        clearInterval(pulseTimer);
        pulseTimer = setInterval(() => {
          checkPulse().catch(() => {});
        }, 2500);
      }
    } else if (data?.sse === true && !sseSource && !sseDisabled) {
      openSse();
    }
  } catch {
    // 401/network errors handled cleanly by axios interceptor / next pulse
  } finally {
    pulseInFlight = false;
  }
};

function closeSse() {
  if (sseRetryTimer) {
    clearTimeout(sseRetryTimer);
    sseRetryTimer = null;
  }
  if (sseSource) {
    sseSource.close();
    sseSource = null;
  }
}

function openSse() {
  if (sseDisabled || typeof EventSource === 'undefined') return;
  const token = localStorage.getItem('workdesk_token');
  if (!token) {
    closeSse();
    return;
  }
  if (sseSource && sseSource.readyState !== EventSource.CLOSED) return;

  closeSse();

  const streamUrl = `${API_BASE_URL.replace(/\/$/, '')}/sync/stream?token=${encodeURIComponent(token)}`;
  const source = new EventSource(streamUrl);
  sseSource = source;

  source.addEventListener('sync', () => {
    scheduleRemoteSync();
    // Refresh version baseline silently so next pulse stays aligned
    checkPulse({ allowHidden: true }).catch(() => {});
  });

  source.onerror = () => {
    if (source.readyState === EventSource.CLOSED) {
      if (sseSource === source) sseSource = null;
      if (!sseDisabled && listenerCount > 0 && !sseRetryTimer) {
        sseRetryTimer = setTimeout(() => {
          sseRetryTimer = null;
          openSse();
        }, 15000);
      }
    }
  };
}

const handleBroadcastMessage = (event) => {
  if (event?.data?.type === 'sync') {
    scheduleRemoteSync();
    checkPulse().catch(() => {});
  }
};

const handleStoragePing = (event) => {
  if (event.key === STORAGE_PING_KEY) {
    scheduleRemoteSync();
  }
};

const handleWindowActive = () => {
  if (document.visibilityState === 'visible') {
    checkPulse({ forceDispatchOnFirst: false }).catch(() => {});
  }
};

const ensureSyncEngineStarted = () => {
  const token = localStorage.getItem('workdesk_token');
  if (!token) return;

  if (!globalListenersAttached) {
    globalListenersAttached = true;
    broadcastChannel?.addEventListener('message', handleBroadcastMessage);
    window.addEventListener('storage', handleStoragePing);
    window.addEventListener('focus', handleWindowActive);
    document.addEventListener('visibilitychange', handleWindowActive);
  }

  if (!pulseTimer) {
    const interval = sseDisabled ? 2500 : 4000;
    pulseTimer = setInterval(() => {
      checkPulse().catch(() => {});
    }, interval);
    checkPulse().catch(() => {});
  }
};

const stopSyncEngine = () => {
  if (pulseTimer) {
    clearInterval(pulseTimer);
    pulseTimer = null;
  }
  closeSse();
  if (remoteDebounceTimer) {
    clearTimeout(remoteDebounceTimer);
    remoteDebounceTimer = null;
  }
  if (globalListenersAttached) {
    globalListenersAttached = false;
    broadcastChannel?.removeEventListener('message', handleBroadcastMessage);
    window.removeEventListener('storage', handleStoragePing);
    window.removeEventListener('focus', handleWindowActive);
    document.removeEventListener('visibilitychange', handleWindowActive);
  }
  lastVersion = null;
};

export const notifyAuthChanged = () => {
  lastVersion = null;
  sseDisabled = false;
  closeSse();
  if (pulseTimer) {
    clearInterval(pulseTimer);
    pulseTimer = null;
  }
  if (localStorage.getItem('workdesk_token') && listenerCount > 0) {
    ensureSyncEngineStarted();
  } else {
    stopSyncEngine();
  }
};

export const emitSync = () => {
  lastLocalEmitAt = Date.now();
  dispatchSyncListeners({ includeNotifications: true });

  try {
    broadcastChannel?.postMessage({ type: 'sync', ts: lastLocalEmitAt });
  } catch {
    // ignore closed channel
  }
  try {
    localStorage.setItem(STORAGE_PING_KEY, String(lastLocalEmitAt));
  } catch {
    // ignore storage restrictions
  }
};

export const useLiveSync = (callback) => {
  const callbackRef = useRef(callback);
  callbackRef.current = callback;

  useEffect(() => {
    listenerCount += 1;
    ensureSyncEngineStarted();

    const handleSync = () => {
      callbackRef.current?.();
    };

    window.addEventListener(SYNC_EVENT, handleSync);

    return () => {
      window.removeEventListener(SYNC_EVENT, handleSync);
      listenerCount = Math.max(0, listenerCount - 1);
      if (listenerCount === 0) {
        stopSyncEngine();
      }
    };
  }, []);
};
