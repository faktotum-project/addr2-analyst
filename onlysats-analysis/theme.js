// Runs in the head, before the first paint: picks the saved theme or the one set on the device.
(() => {
  const STORAGE_KEY = 'onlysats-theme';
  const BROWSER_BAR_COLOURS = { light: '#ffdcb5', dark: '#0a1119' };
  const page = document.documentElement;
  const deviceLight = window.matchMedia('(prefers-color-scheme: light)');

  // Storage can be blocked in private windows: the switch still works for the open page.
  function readSavedTheme() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return saved in BROWSER_BAR_COLOURS ? saved : null;
    } catch {
      return null;
    }
  }

  function saveTheme(theme) {
    try {
      localStorage.setItem(STORAGE_KEY, theme);
    } catch {}
  }

  function applyTheme(theme) {
    page.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', BROWSER_BAR_COLOURS[theme]);
    const label = theme === 'light' ? 'Passa al tema scuro' : 'Passa al tema chiaro';
    const toggle = document.getElementById('theme-toggle');
    toggle?.setAttribute('aria-label', label);
    toggle?.setAttribute('title', label);
    window.dispatchEvent(new Event('onlysats-theme'));
  }

  const deviceTheme = () => (deviceLight.matches ? 'light' : 'dark');
  applyTheme(readSavedTheme() || deviceTheme());

  deviceLight.addEventListener('change', () => {
    if (!readSavedTheme()) applyTheme(deviceTheme());
  });
  document.addEventListener('DOMContentLoaded', () => {
    const toggle = document.getElementById('theme-toggle');
    if (!toggle) return;
    applyTheme(page.dataset.theme);
    toggle.hidden = false;
    toggle.addEventListener('click', () => {
      const theme = page.dataset.theme === 'light' ? 'dark' : 'light';
      saveTheme(theme);
      applyTheme(theme);
    });
  });
})();
