// Light/dark mode: defaults to the device/system setting; tapping the
// sun/moon toggle in the header saves the choice on this device.
export type ThemeMode = "light" | "dark";

const KEY = "rb-theme";

export function loadTheme(): ThemeMode {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === "light" || saved === "dark") return saved;
  } catch { /* storage unavailable */ }
  return window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

export function applyTheme(mode: ThemeMode) {
  document.documentElement.dataset.theme = mode;
  document.documentElement.style.colorScheme = mode;
}

export function saveTheme(mode: ThemeMode) {
  applyTheme(mode);
  try { localStorage.setItem(KEY, mode); } catch { /* ignore */ }
}
