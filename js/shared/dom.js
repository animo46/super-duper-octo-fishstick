import { ICONS } from './icons.js';

/** An element. Recipes come from other people's cards and websites, so text only ever goes in as text, never HTML. */
export function h(tag, attributes = {}, ...children) {
  const el = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) {
    if (name.startsWith('on')) el.addEventListener(name.slice(2), value);
    else if (name === 'style') for (const [key, v] of Object.entries(value)) el.style.setProperty(key, v);
    else if (['value', 'checked', 'hidden', 'selected'].includes(name)) el[name] = value;
    else if (value !== false && value !== null && value !== undefined) el.setAttribute(name, value === true ? '' : value);
  }
  el.append(...children.flat().filter(child => child !== null && child !== undefined && child !== false));
  return el;
}

export function icon(name) {
  const holder = document.createElement('template');
  holder.innerHTML = ICONS[name];
  return holder.content.firstChild;
}

/** A question with two answers. Resolves true if they go ahead. */
export function confirmBox(question, yes, no = 'Cancel') {
  return new Promise(done => {
    const dialog = h('dialog', { 'aria-labelledby': 'question' },
      h('form', { method: 'dialog' },
        h('h2', { id: 'question' }, question),
        h('div', { class: 'dialog-actions' },
          h('button', { class: 'btn', value: '' }, no),
          h('button', { class: 'btn btn-danger', value: 'yes' }, yes))));
    dialog.addEventListener('close', () => { dialog.remove(); done(dialog.returnValue === 'yes'); });
    document.body.append(dialog); // outside main, whose contents are hidden behind it
    dialog.showModal();
  });
}
