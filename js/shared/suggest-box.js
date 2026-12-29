// A search box with suggestions under it as you type.

import { h, icon } from './dom.js';

const KINDS = { category: 'Category', recipe: 'Recipe' };
const note = ({ kind, count }) => (kind === 'ingredient' ? `${count} ${count === 1 ? 'recipe' : 'recipes'}` : KINDS[kind]);

/** `suggest` gives the suggestions for some text, `typed` hears each change, and `choose` acts on a suggestion and returns
 *  what the box should then say (or nothing, if it's leaving the screen). */
export function suggestBox({ label, placeholder, value, suggest, typed, choose }) {
  let shown = [];
  let at = -1; // the one picked out with the arrow keys

  const close = () => {
    shown = [];
    at = -1;
    list.hidden = true;
    input.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-activedescendant');
  };
  const point = to => {
    at = to;
    [...list.children].forEach((item, i) => item.setAttribute('aria-selected', String(i === at)));
    if (at >= 0) input.setAttribute('aria-activedescendant', `suggestion-${at}`); else input.removeAttribute('aria-activedescendant');
  };
  const pick = suggestion => {
    close();
    const text = choose(suggestion);
    if (text === undefined) return;
    input.value = text;
    clear.hidden = !text;
    input.blur(); // puts the phone's keyboard away, to show what was found
  };
  const open = () => {
    shown = suggest(input.value);
    if (!shown.length) { close(); return; }
    list.replaceChildren(...shown.map((suggestion, i) => h('li', { id: `suggestion-${i}`, role: 'option', 'aria-selected': 'false', onclick: () => pick(suggestion) },
      h('span', { class: 'suggest-name' }, suggestion.name), h('span', { class: 'suggest-kind' }, note(suggestion)))));
    point(-1);
    list.hidden = false;
    input.setAttribute('aria-expanded', 'true');
  };

  const list = h('ul', { id: 'suggestions', role: 'listbox', 'aria-label': 'Suggestions', hidden: true, onmousedown: event => event.preventDefault() }); // so the box keeps the focus until the tap lands
  const clear = h('button', {
    class: 'icon-btn', type: 'button', 'aria-label': 'Clear search', hidden: !value, onclick: () => {
      input.value = '';
      clear.hidden = true;
      close();
      typed('');
      input.focus();
    },
  }, icon('close'));
  const input = h('input', {
    class: 'text', type: 'search', role: 'combobox', 'aria-label': label, 'aria-autocomplete': 'list', 'aria-controls': 'suggestions', 'aria-expanded': 'false',
    placeholder, value, autocomplete: 'off', autocorrect: 'off', autocapitalize: 'none', spellcheck: 'false', enterkeyhint: 'search',
    oninput: () => { clear.hidden = !input.value; typed(input.value); open(); },
    onblur: close,
    onkeydown: event => {
      if (event.isComposing) return;
      if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && shown.length) {
        event.preventDefault();
        const step = event.key === 'ArrowDown' ? 1 : -1;
        point(at < 0 && step < 0 ? shown.length - 1 : at + step >= shown.length ? -1 : at + step);
      } else if (event.key === 'Enter') {
        event.preventDefault();
        if (at >= 0) pick(shown[at]); else input.blur();
      } else if (event.key === 'Escape' && shown.length) {
        event.preventDefault(); // the first press only closes the suggestions
        close();
      }
    },
  });
  return h('div', { class: 'suggest' }, input, clear, list);
}
