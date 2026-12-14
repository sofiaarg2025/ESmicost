(() => {
  'use strict';
  const KEY = 'esfin-theme-v1';
  let saved;
  try { saved = localStorage.getItem(KEY); } catch { /* The theme also works without storage. */ }
  const systemDark = window.matchMedia?.('(prefers-color-scheme: dark)').matches;
  let theme = ['light', 'dark'].includes(saved) ? saved : systemDark ? 'dark' : 'light';
  function apply() {
    const dark = theme === 'dark';
    document.documentElement.dataset.theme = theme;
    document.documentElement.style.colorScheme = theme;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = dark ? '#111827' : '#f6f7fb';
    for (const button of document.querySelectorAll('[data-theme-toggle]')) {
      button.textContent = dark ? '☀️ Claro' : '🌙 Oscuro';
      button.setAttribute('aria-label', dark ? 'Activar tema claro' : 'Activar tema oscuro');
      button.setAttribute('aria-pressed', String(dark));
      button.title = dark ? 'Activar tema claro' : 'Activar tema oscuro';
    }
  }
  apply();
  document.addEventListener('DOMContentLoaded', apply);
  document.addEventListener('click', event => {
    if (!event.target.closest('[data-theme-toggle]')) return;
    theme = theme === 'dark' ? 'light' : 'dark';
    try { localStorage.setItem(KEY, theme); } catch { /* Keep the choice for this session. */ }
    apply();
    document.dispatchEvent(new Event('themechange'));
  });
})();
