// Light/dark theme. 'system' follows the OS; 'light'/'dark' force it (data-theme on <html>).
// Also tints the browser and status bar via the theme-color meta tags.

const THEME_COLORS = { light: '#14532d', dark: '#0b1210' };

export function applyTheme(theme) {
  const root = document.documentElement;
  if (theme === 'system') root.removeAttribute('data-theme');
  else root.setAttribute('data-theme', theme);
  for (const m of document.querySelectorAll('meta[name="theme-color"]')) {
    const scheme = /dark/.test(m.getAttribute('media') || '') ? 'dark' : 'light';
    m.setAttribute('content', THEME_COLORS[theme === 'system' ? scheme : theme]);
  }
}
