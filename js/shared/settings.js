// The settings, kept in this browser: { theme: 'light' | 'dark', text: 'large', people: 1 to 4, sections: true,
// ticked: 'last', cupboard: false, awake: true, order: one of ORDERS in find-recipes.js }. Only what differs from the defaults is kept.
// js/shared/apply-settings.js puts the look of the app on the page.

const KEY = 'recipes:settings';

export function getSettings() {
  try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; }
}

/** Changes one setting; undefined goes back to the default. */
export function setSetting(name, value) {
  try { localStorage.setItem(KEY, JSON.stringify({ ...getSettings(), [name]: value })); } catch { /* private mode: not kept */ }
  window.applySettings?.();
}

/** Whether this browser can keep the screen on. */
export const canStayAwake = 'wakeLock' in navigator;

let lock = null;
let wanted = false;

/** Keeps the screen on, or lets it go off again. The browser lets go by itself whenever the app is out of sight. */
export async function stayAwake(on) {
  wanted = on && canStayAwake;
  if (!wanted) {
    const held = lock;
    lock = null;
    await held?.release().catch(() => {});
  } else if ((!lock || lock.released) && document.visibilityState === 'visible') {
    try {
      const got = await navigator.wakeLock.request('screen');
      if (!wanted || (lock && !lock.released)) await got.release(); else lock = got;
    } catch { /* low battery, for one: the screen goes off as usual */ }
  }
}
document.addEventListener('visibilitychange', () => { if (wanted) stayAwake(true); });
