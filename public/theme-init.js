// Applies the saved theme before first paint (external file: the CSP forbids inline scripts).
// 'system' (or nothing saved) leaves it to prefers-color-scheme.
try {
  const t = localStorage.getItem('wren-theme');
  if (t === 'light' || t === 'dark') document.documentElement.dataset.theme = t;
} catch {
  // storage unavailable: follow the system
}
