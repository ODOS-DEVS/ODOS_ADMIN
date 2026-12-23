/**
 * Per-browser alert settings: which channels to use, snoozed tasks and
 * dismissed banners. Stored locally because they are about this admin at this
 * desk, not about the account.
 */

export type AlertPrefs = {
  /** Browser notifications while the tab is in the background. */
  desktop: boolean;
  /** A short tone when new work arrives. */
  sound: boolean;
  /** Desktop notifications and sound only for urgent items. */
  onlyUrgent: boolean;
};

const PREFS_KEY = "odos_admin_alert_prefs";
const SNOOZE_KEY = "odos_admin_alert_snoozes";
const BANNER_KEY = "odos_admin_alert_banner_dismissed";

export const DEFAULT_ALERT_PREFS: AlertPrefs = { desktop: false, sound: false, onlyUrgent: false };

function read<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? ({ ...fallback, ...JSON.parse(raw) } as T) : fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage full or blocked: settings last for this session only.
  }
}

export const readAlertPrefs = () => read<AlertPrefs>(PREFS_KEY, DEFAULT_ALERT_PREFS);
export const writeAlertPrefs = (prefs: AlertPrefs) => write(PREFS_KEY, prefs);

/** task key → epoch ms until which it is snoozed. */
export type SnoozeMap = Record<string, number>;

export function readSnoozes(now = Date.now()): SnoozeMap {
  const all = read<SnoozeMap>(SNOOZE_KEY, {});
  return Object.fromEntries(Object.entries(all).filter(([, until]) => until > now));
}
export const writeSnoozes = (map: SnoozeMap) => write(SNOOZE_KEY, map);

/** 08:00 tomorrow, local time. */
export function tomorrowMorning(now = new Date()) {
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 8, 0, 0, 0);
  return next.getTime();
}

export function todayKey(now = new Date()) {
  return `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`;
}

/** banner item key → the day it was dismissed. */
export type BannerDismissals = Record<string, string>;

export function readBannerDismissals(): BannerDismissals {
  const all = read<BannerDismissals>(BANNER_KEY, {});
  const today = todayKey();
  return Object.fromEntries(Object.entries(all).filter(([, day]) => day === today));
}
export const writeBannerDismissals = (map: BannerDismissals) => write(BANNER_KEY, map);

/**
 * A short, quiet two-note tone made in the browser, so there is no audio file
 * to ship. Only ever called after the admin switched sound on.
 */
export function playAlertTone(urgent: boolean) {
  try {
    const AudioContextClass =
      window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextClass) return;
    const context = new AudioContextClass();
    const notes = urgent ? [880, 660, 880] : [660, 880];
    notes.forEach((frequency, index) => {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = "sine";
      oscillator.frequency.value = frequency;
      const start = context.currentTime + index * 0.14;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.08, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.12);
      oscillator.connect(gain).connect(context.destination);
      oscillator.start(start);
      oscillator.stop(start + 0.13);
    });
    window.setTimeout(() => void context.close(), 800);
  } catch {
    // Audio blocked by the browser; the toast still shows.
  }
}
