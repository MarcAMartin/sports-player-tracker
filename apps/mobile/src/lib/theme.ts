import { Appearance } from 'react-native';
import { palette } from '@player-radar/shared';
import { kv } from './storage';

/**
 * App colours, dark (default) or light. `c` is one object whose values are swapped in place when
 * the appearance changes, and the root layout re-mounts the screens so everything re-reads it.
 * Anything built from `c` once at module load must go through `themed()` so it is rebuilt too.
 * The home screen widget and Live Activity keep their own fixed (dark) colours.
 */
const dark = {
  ...palette,
  onAccent: '#FFFFFF',
  tint: 'rgba(255,255,255,0.03)',
  sunken: 'rgba(0,0,0,0.25)',
  /** Quiet outline for pills and chips. */
  hairline: 'rgba(255,255,255,0.12)',
  /** Selected segment in a segmented control. */
  segActive: palette.surfaceRaised,
  /** Card Scanner accent: the scan button outline and the card frame. */
  gold: '#E9C46A',
  goldSoft: 'rgba(233,196,106,0.14)',
};

type Palette = { [K in keyof typeof dark]: string };

const light: Palette = {
  bg: '#F2F5FA',
  surface: '#FFFFFF',
  surfaceRaised: '#F5F7FB',
  border: '#DCE3EE',
  text: '#0D1828',
  textMuted: '#55627A',
  textDim: '#8A96AB',
  accent: '#2F6FEB',
  accentSoft: 'rgba(47, 111, 235, 0.12)',
  accent2: '#EF5A1C',
  accent2Soft: 'rgba(239, 90, 28, 0.12)',
  cream: '#0D1828',
  win: '#0E9F6E',
  loss: '#E23B5C',
  warn: '#B7791F',
  onAccent: '#FFFFFF',
  tint: 'rgba(13,24,40,0.025)',
  sunken: 'rgba(13,24,40,0.06)',
  hairline: 'rgba(13,24,40,0.14)',
  segActive: '#FFFFFF',
  gold: '#A87A12',
  goldSoft: 'rgba(168,122,18,0.12)',
};

export type AppearancePref = 'dark' | 'light' | 'system';
export const APPEARANCE_KEY = 'statline.appearance';
export const APPEARANCES = ['dark', 'light', 'system'] as const;

export const c: Palette = { ...dark };

const builders: (() => void)[] = [];

/** A style object (or StyleSheet) built from `c`, rebuilt in place whenever the appearance changes. */
export function themed<T extends object>(make: () => T): T {
  const out = {} as T;
  const build = () => Object.assign(out, make());
  build();
  builders.push(build);
  return out;
}

export function storedAppearance(): AppearancePref {
  try {
    const v = kv.get(APPEARANCE_KEY);
    if (v === 'light' || v === 'system' || v === 'dark') return v;
  } catch {}
  return 'dark';
}

/** 'dark' or 'light' for an appearance setting ('system' follows the phone). */
export function resolveScheme(a: AppearancePref): 'dark' | 'light' {
  if (a !== 'system') return a;
  return Appearance.getColorScheme() === 'light' ? 'light' : 'dark';
}

let current: 'dark' | 'light' | undefined;

/** The palette in use. */
export function scheme(): 'dark' | 'light' {
  return current ?? 'dark';
}

/** Swaps the palette to `scheme`; returns true if it changed. */
export function applyScheme(scheme: 'dark' | 'light'): boolean {
  if (scheme === current) return false;
  current = scheme;
  Object.assign(c, scheme === 'light' ? light : dark);
  builders.forEach((b) => b());
  return true;
}

applyScheme(resolveScheme(storedAppearance()));

/** Changing the appearance re-mounts the screens (back to the first tab); this sends Settings users back. */
let backToSettings = false;
export function setAppearance(pref: AppearancePref, set: (key: string, value: string) => void) {
  backToSettings = true;
  set(APPEARANCE_KEY, pref);
}
export function takeBackToSettings(): boolean {
  const v = backToSettings;
  backToSettings = false;
  return v;
}

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 } as const;
export const font = { xs: 11, sm: 12.5, md: 14, lg: 16, xl: 20, xxl: 26 } as const;
