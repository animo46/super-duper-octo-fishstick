// Applies the settings that change how the app looks. A plain script in the head, not a module, so a chosen appearance
// or text size is there from the first paint. js/shared/settings.js reads and changes them.
(() => {
  const root = document.documentElement;
  const THEME_COLOUR = { light: '#ffffff', dark: '#0d0d0d' };

  window.applySettings = () => {
    let s = {};
    try { s = JSON.parse(localStorage.getItem('recipes:settings')) || {}; } catch { /* the defaults */ }
    const set = (key, value) => (value ? root.setAttribute(key, value) : root.removeAttribute(key));
    set('data-theme', THEME_COLOUR[s.theme] ? s.theme : null); // none: match the phone
    set('data-text', s.text === 'large' ? 'large' : null);
    // The browser's own bars follow a chosen appearance too
    document.querySelectorAll('meta[name="theme-color"]').forEach(meta => {
      meta.content = THEME_COLOUR[s.theme] || (/dark/.test(meta.media) ? THEME_COLOUR.dark : THEME_COLOUR.light);
    });
  };

  window.applySettings();
  document.addEventListener('DOMContentLoaded', window.applySettings); // once the theme-color tags have been read
  window.addEventListener('storage', window.applySettings); // changed in another tab
})();
