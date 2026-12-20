// Light/dark preference, stored per device. 'system' follows prefers-color-scheme.
// public/theme-init.js applies the saved value before first paint.
export type ThemePref = 'system' | 'light' | 'dark';

const KEY = 'wren-theme';

export function getThemePref(): ThemePref {
  try {
    const v = localStorage.getItem(KEY);
    return v === 'light' || v === 'dark' ? v : 'system';
  } catch {
    return 'system';
  }
}

export function setThemePref(pref: ThemePref) {
  const root = document.documentElement;
  if (pref === 'system') delete root.dataset.theme;
  else root.dataset.theme = pref;
  try {
    if (pref === 'system') localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, pref);
  } catch {
    // storage unavailable (private mode): the choice lasts for this page only
  }
}
