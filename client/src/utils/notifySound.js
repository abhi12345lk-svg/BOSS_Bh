const SOUND_KEY = 'workdesk_sound_enabled';
export const SOUND_EVENT = 'workdesk:sound';
export const AUDIO_STATE_EVENT = 'workdesk:audio-state';

let audioCtx = null;
let unlockAttached = false;
let lastChimeAt = 0;
let pendingChime = false;
let lastKnownUnlocked = false;

export const isNotificationSoundEnabled = () => {
  try {
    return localStorage.getItem(SOUND_KEY) !== '0';
  } catch {
    return true;
  }
};

export const setNotificationSoundEnabled = (enabled) => {
  const next = Boolean(enabled);
  if (!next) pendingChime = false;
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

export const isAudioUnlocked = () => Boolean(audioCtx && audioCtx.state === 'running');

const emitAudioState = () => {
  if (typeof window === 'undefined') return;
  const unlocked = isAudioUnlocked();
  if (unlocked !== lastKnownUnlocked) {
    lastKnownUnlocked = unlocked;
    window.dispatchEvent(new CustomEvent(AUDIO_STATE_EVENT, { detail: unlocked }));
  }
};

const renderBellNotes = (ctx) => {
  lastChimeAt = Date.now();
  pendingChime = false;
  const start = ctx.currentTime + 0.015;
  // Crisp three-note ascending chime: A5 -> C#6 -> E6
  const notes = [
    { freq: 880, offset: 0, duration: 0.16, peak: 0.2 },
    { freq: 1108.73, offset: 0.1, duration: 0.18, peak: 0.2 },
    { freq: 1318.51, offset: 0.2, duration: 0.28, peak: 0.18 },
  ];

  notes.forEach(({ freq, offset, duration, peak }) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, start + offset);

    gain.gain.setValueAtTime(0.0001, start + offset);
    gain.gain.exponentialRampToValueAtTime(peak, start + offset + 0.018);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + offset + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start + offset);
    osc.stop(start + offset + duration + 0.02);
  });
};

export const unlockNotificationAudio = async () => {
  const ctx = getAudioContext();
  if (!ctx) return false;
  try {
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
    emitAudioState();
    return ctx.state === 'running';
  } catch {
    emitAudioState();
    return false;
  }
};

export const initNotificationAudioUnlock = () => {
  if (unlockAttached || typeof window === 'undefined') return;
  unlockAttached = true;

  const unlock = () => {
    const ctx = getAudioContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      ctx
        .resume()
        .then(() => {
          emitAudioState();
          if (pendingChime && isNotificationSoundEnabled()) {
            renderBellNotes(ctx);
          }
        })
        .catch(() => {
          emitAudioState();
        });
    } else {
      emitAudioState();
      if (pendingChime && isNotificationSoundEnabled()) {
        renderBellNotes(ctx);
      }
    }
  };

  window.addEventListener('pointerdown', unlock, { capture: true, passive: true });
  window.addEventListener('keydown', unlock, { capture: true, passive: true });
  window.addEventListener('touchstart', unlock, { capture: true, passive: true });
  window.addEventListener('click', unlock, { capture: true, passive: true });
};

/** Plays a short pleasant bell chime via Web Audio API. */
export const playNotificationSound = ({ force = false } = {}) => {
  if (!force && !isNotificationSoundEnabled()) return false;

  const nowMs = Date.now();
  if (!force && nowMs - lastChimeAt < 700) return false;

  const ctx = getAudioContext();
  if (!ctx) return false;

  try {
    if (ctx.state === 'suspended') {
      if (!force) pendingChime = true;
      ctx
        .resume()
        .then(() => {
          emitAudioState();
          renderBellNotes(ctx);
        })
        .catch(() => {
          emitAudioState();
        });
      return true;
    }

    emitAudioState();
    renderBellNotes(ctx);
    return true;
  } catch {
    return false;
  }
};
