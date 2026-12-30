const SOUND_KEY = 'workdesk_sound_enabled';
export const SOUND_EVENT = 'workdesk:sound';

let audioCtx = null;
let unlockAttached = false;
let lastChimeAt = 0;

export const isNotificationSoundEnabled = () => {
  try {
    return localStorage.getItem(SOUND_KEY) !== '0';
  } catch {
    return true;
  }
};

export const setNotificationSoundEnabled = (enabled) => {
  const next = Boolean(enabled);
  try {
    localStorage.setItem(SOUND_KEY, next ? '1' : '0');
  } catch {
    // ignore storage error
  }
  window.dispatchEvent(new CustomEvent(SOUND_EVENT, { detail: next }));
  return next;
};

const getAudioContext = () => {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    try {
      audioCtx = new Ctx();
    } catch {
      return null;
    }
  }
  return audioCtx;
};

export const initNotificationAudioUnlock = () => {
  if (unlockAttached || typeof window === 'undefined') return;
  unlockAttached = true;

  const unlock = () => {
    const ctx = getAudioContext();
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
  };

  window.addEventListener('pointerdown', unlock, { passive: true });
  window.addEventListener('keydown', unlock, { passive: true });
};

/** Plays a short pleasant two-tone bell chime via Web Audio API. */
export const playNotificationSound = ({ force = false } = {}) => {
  if (!force && !isNotificationSoundEnabled()) return false;

  const nowMs = Date.now();
  if (!force && nowMs - lastChimeAt < 1200) return false;

  const ctx = getAudioContext();
  if (!ctx) return false;

  const triggerNotes = () => {
    lastChimeAt = Date.now();
    const start = ctx.currentTime + 0.01;
    // Two soft bell notes: A5 (880 Hz) -> C#6 (1108.73 Hz)
    const notes = [
      { freq: 880, offset: 0, duration: 0.16 },
      { freq: 1108.73, offset: 0.11, duration: 0.24 },
    ];

    notes.forEach(({ freq, offset, duration }) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start + offset);

      gain.gain.setValueAtTime(0.0001, start + offset);
      gain.gain.exponentialRampToValueAtTime(0.14, start + offset + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + offset + duration);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start + offset);
      osc.stop(start + offset + duration + 0.02);
    });
  };

  try {
    if (ctx.state === 'suspended') {
      ctx
        .resume()
        .then(triggerNotes)
        .catch(() => {});
    } else {
      triggerNotes();
    }
    return true;
  } catch {
    return false;
  }
};
