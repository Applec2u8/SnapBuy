import { useSyncExternalStore } from 'react';

const STORAGE_KEY = 'snapbuy_chat_sound_muted';
const DEBOUNCE_MS = 1400;

let audioCtx: AudioContext | null = null;
let lastPlayedAt = 0;
let lastPlayedMsgId: string | null = null;
let listenersAttached = false;

function readMutedFromStorage(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return localStorage.getItem(STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

let isMutedState = readMutedFromStorage();
const subscribers = new Set<() => void>();

function notifySubscribers() {
  subscribers.forEach((cb) => cb());
}

export function getChatSoundMuted(): boolean {
  return isMutedState;
}

export function setChatSoundMuted(muted: boolean): void {
  isMutedState = muted;
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(STORAGE_KEY, muted ? 'true' : 'false');
    } catch {
      // ignore storage errors
    }
  }
  if (!muted) {
    unlockChatAudio();
  }
  notifySubscribers();
}

export function toggleChatSoundMuted(): boolean {
  const next = !isMutedState;
  setChatSoundMuted(next);
  return next;
}

export function useChatSoundMuted(): boolean {
  return useSyncExternalStore(
    (cb) => {
      subscribers.add(cb);
      return () => subscribers.delete(cb);
    },
    () => isMutedState,
    () => false
  );
}

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    try {
      audioCtx = new Ctx();
    } catch {
      return null;
    }
  }
  return audioCtx;
}

export function unlockChatAudio(): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') {
    ctx.resume().catch(() => {
      // ignore autoplay policy rejections
    });
  }
}

function attachUnlockListeners() {
  if (typeof window === 'undefined' || listenersAttached) return;
  listenersAttached = true;

  const handleFirstInteraction = () => {
    unlockChatAudio();
    if (audioCtx && audioCtx.state === 'running') {
      window.removeEventListener('pointerdown', handleFirstInteraction);
      window.removeEventListener('keydown', handleFirstInteraction);
      window.removeEventListener('touchstart', handleFirstInteraction);
    }
  };

  window.addEventListener('pointerdown', handleFirstInteraction, { passive: true });
  window.addEventListener('keydown', handleFirstInteraction, { passive: true });
  window.addEventListener('touchstart', handleFirstInteraction, { passive: true });
}

attachUnlockListeners();

/**
 * Plays a subtle, short two-tone chime for incoming chat messages.
 * Safe against autoplay blocks, unmuted by default, and debounced to avoid audio spam.
 */
export function playChatNotificationSound(messageId?: string): void {
  if (isMutedState) return;

  const now = Date.now();
  if (messageId && messageId === lastPlayedMsgId) return;
  if (now - lastPlayedAt < DEBOUNCE_MS) return;

  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {
        // ignore if browser hasn't unlocked audio yet
      });
    }
    if (ctx.state !== 'running') return;

    lastPlayedAt = now;
    if (messageId) lastPlayedMsgId = messageId;

    const start = ctx.currentTime;

    // Distinct, warm multi-tone messenger chime (~1.05s total duration)
    // G5 -> B5 -> D6 -> G6 with gentle harmonic shimmer
    const notes: Array<{ freq: number; offset: number; duration: number; peak: number }> = [
      { freq: 783.99, offset: 0.0, duration: 0.18, peak: 0.085 },
      { freq: 987.77, offset: 0.13, duration: 0.18, peak: 0.09 },
      { freq: 1174.66, offset: 0.26, duration: 0.22, peak: 0.095 },
      { freq: 1567.98, offset: 0.41, duration: 0.62, peak: 0.105 },
    ];

    for (const note of notes) {
      const osc = ctx.createOscillator();
      const harmonic = ctx.createOscillator();
      const gain = ctx.createGain();
      const harmonicGain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(note.freq, start + note.offset);

      harmonic.type = 'triangle';
      harmonic.frequency.setValueAtTime(note.freq * 2, start + note.offset);

      gain.gain.setValueAtTime(0.0001, start + note.offset);
      gain.gain.exponentialRampToValueAtTime(note.peak, start + note.offset + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + note.offset + note.duration);

      harmonicGain.gain.setValueAtTime(0.0001, start + note.offset);
      harmonicGain.gain.exponentialRampToValueAtTime(note.peak * 0.22, start + note.offset + 0.015);
      harmonicGain.gain.exponentialRampToValueAtTime(0.0001, start + note.offset + note.duration * 0.75);

      osc.connect(gain);
      harmonic.connect(harmonicGain);
      gain.connect(ctx.destination);
      harmonicGain.connect(ctx.destination);

      osc.start(start + note.offset);
      harmonic.start(start + note.offset);
      osc.stop(start + note.offset + note.duration + 0.03);
      harmonic.stop(start + note.offset + note.duration + 0.03);
    }
  } catch {
    // safely ignore audio errors
  }
}
