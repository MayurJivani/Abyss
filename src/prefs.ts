import { useSyncExternalStore } from 'react';

export interface Prefs { mute: boolean; ambient: boolean; fx: number; motion: 'auto' | 'reduce'; contrast: 'normal' | 'high' }
const DEFAULT: Prefs = { mute: false, ambient: true, fx: 0.7, motion: 'auto', contrast: 'normal' };
let prefs: Prefs = { ...DEFAULT, ...JSON.parse(localStorage.getItem('abyss:prefs') ?? '{}') };
const subs = new Set<() => void>();

const apply = () => {
  document.documentElement.dataset.motion = prefs.motion;
  document.documentElement.dataset.contrast = prefs.contrast;
};
apply();

export const getPrefs = () => prefs;
export function setPrefs(p: Partial<Prefs>) {
  prefs = { ...prefs, ...p };
  localStorage.setItem('abyss:prefs', JSON.stringify(prefs));
  apply();
  subs.forEach(f => f());
}
export const usePrefs = () => useSyncExternalStore(f => (subs.add(f), () => subs.delete(f)), () => prefs);
export const reducedMotion = () => prefs.motion === 'reduce' || matchMedia('(prefers-reduced-motion: reduce)').matches;
