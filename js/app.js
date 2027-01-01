// The app: one page, with a screen for each address after the #.

import { h, icon, confirmBox } from './shared/dom.js';
import { CUPBOARD_PART, formatAmount, ingredientKey, parseIngredient, scaled, shoppingList } from './shared/ingredients.js';
import { AISLE_NAMES, aisle, byAisle } from './shared/aisles.js';
import { CATEGORIES, categoriesIn, categoriesOf, guessed } from './shared/categories.js';
import { ORDERS, ordered, search, suggestions, using } from './shared/find-recipes.js';
import { suggestBox } from './shared/suggest-box.js';
import { keepInView } from './shared/keep-in-view.js';
import { LIST_SEARCH, batches, stillToBuy } from './shared/shop-text.js';
import { recipeFromText } from './shared/recipe-text.js';
import { cropBox } from './shared/crop-box.js';
import { cutOut, openPhoto, readPhoto, turned } from './shared/photo.js';
import { backupText, favouritesFromBackup, recipesFromBackup } from './shared/backup.js';
import { canStayAwake, getSettings, setSetting, stayAwake } from './shared/settings.js';
import { change, deleteAll, deleteRecipe, importRecipes, isFavourite, mealFor, meals, recipeById, removeMeal, saveRecipe, saved, setFavourite, setMeal } from './shared/store.js';

const main = document.querySelector('main');
const NOT_SAVED = 'This couldn’t be saved. Your browser may be in private mode or out of space.';

// Where a recipe is from, and its colour
const SOURCES = { HelloFresh: 'var(--green)', Gousto: 'var(--red)', Website: 'var(--blue)', Other: 'var(--yellow)' };
const colour = recipe => SOURCES[recipe.source.name] ?? SOURCES.Other;

let draft = null; // a recipe that's been read or is being edited, until it's saved
let scanned = null; // the photo a draft was read from, { draft, photo }, to check it against
// On Choose recipes, kept while you look at a recipe and come back
const ALL = { kind: 'all', name: '' };
let showing = ALL; // the category: { kind: 'all' | 'favourites' | 'category', name }
let find = { text: '', exact: false }; // the search; exact is an ingredient picked from the suggestions

const go = hash => { location.hash = hash; };
const people = recipe => mealFor(recipe.id)?.people ?? getSettings().people ?? recipe.serves ?? 2;

const top = (title, back, ...buttons) => h('header', { class: 'top' },
  back !== undefined && h('a', { class: 'icon-btn', href: `#${back}`, 'aria-label': 'Back' }, icon('back')),
  h('h1', { tabindex: '-1' }, title), buttons);

const label = text => h('h2', { class: 'label' }, text);
const addButton = () => h('a', { class: 'square-btn', href: '#add', 'aria-label': 'Add a recipe' }, icon('plus'));


// ---------- The menu ----------

const menuButton = () => h('button', { class: 'square-btn', type: 'button', 'aria-label': 'Menu', 'aria-haspopup': 'dialog', onclick: openMenu }, icon('menu'));

function openMenu() {
  const dialog = h('dialog', { class: 'sheet', 'aria-labelledby': 'menu-title' });
  const row = (name, hash, text) => h('a', { class: 'menu-row', href: hash, onclick: () => dialog.close() }, icon(name), text);
  dialog.append(
    h('div', { class: 'menu-head' }, h('h2', { id: 'menu-title' }, 'Menu'),
      h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Close', onclick: () => dialog.close() }, icon('close'))),
    h('nav', { 'aria-labelledby': 'menu-title' },
      row('list', '#choose', 'All recipes'), row('share', '#move', 'Export or import'), row('sliders', '#settings', 'Settings')),
    h('p', { class: 'menu-note' }, 'Your recipes are saved in this browser only.'));
  dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); }); // a tap outside it
  dialog.addEventListener('close', () => dialog.remove());
  document.body.append(dialog);
  dialog.showModal();
}

// ---------- This week ----------

function weekScreen() {
  const chosen = meals();
  const settings = getSettings();
  // Cupboard things are listed apart, and never go on the shopping list
  const only = cupboard => chosen.map(meal => ({ ...meal, recipe: { ...meal.recipe, parts: meal.recipe.parts.filter(part => (part.name === CUPBOARD_PART) === cupboard) } }));
  const list = shoppingList(only(false)).sort(byAisle);
  const basics = shoppingList(only(true)).sort((a, b) => a.name.localeCompare(b.name));
  const { extras, recipes } = saved();

  if (!recipes.length) {
    return [top('This week', undefined, menuButton()),
      h('p', {}, 'Add the recipes you like to cook. Then pick the week’s meals, and your shopping list writes itself.'),
      h('a', { class: 'btn btn-primary', href: '#add' }, 'Add your first recipe', icon('arrow'))];
  }

  const cooking = h('section', { class: 'stack' }, label('Cooking'),
    chosen.map(({ recipe }) => h('div', { class: 'card meal', style: { '--edge': colour(recipe) } },
      h('a', { class: 'card-main', href: `#recipe/${recipe.id}` },
        h('span', { class: 'card-title' }, recipe.title)),
      h('button', { class: 'icon-btn', type: 'button', 'aria-label': `Remove ${recipe.title}`, onclick: () => { removeMeal(recipe.id); show(); } }, icon('close')))),
    h('a', { class: 'btn', href: '#choose' }, 'Choose recipes'));

  const extra = h('input', { class: 'text', type: 'text', 'aria-label': 'Something else to buy', placeholder: 'Something else', autocomplete: 'off', enterkeyhint: 'done' });
  const buying = h('section', { class: 'group' },
    // The shop's sections are heading enough
    h('h2', { class: settings.sections && list.length + extras.length ? 'sr-only' : 'label' }, 'To buy'),
    shopRows(list, extras, settings),
    h('form', {
      style: { 'margin-top': '14px', flex: 'none' },
      onsubmit: event => {
        event.preventDefault();
        const text = extra.value.trim();
        if (!text) return;
        change(d => { if (!d.extras.includes(text)) d.extras.push(text); });
        show();
        main.querySelector('.add-line input').focus();
      },
    }, h('div', { class: 'add-line' }, extra, h('button', { class: 'btn' }, 'Add'))),
    list.length + extras.length > 0 && shopCopy(list, extras));

  return [top('This week', undefined, addButton(), menuButton()), cooking, buying, basics.length > 0 && cupboardList(basics, extras),
    (chosen.length > 0 || extras.length > 0) && h('div', { class: 'foot' }, h('button', {
      class: 'btn', type: 'button', onclick: async () => {
        if (!await confirmBox('Clear this week’s meals and shopping list?', 'Clear')) return;
        change(d => Object.assign(d, { week: [], ticked: [], extras: [] }));
        show();
      },
    }, 'Start a new week'))];
}

/** What the meals take from the cupboard. Running low on one? It can go on the shopping list. */
function cupboardList(basics, extras) {
  return h('section', { class: 'group' }, label(CUPBOARD_PART),
    h('p', { class: 'note' }, 'Not on the shopping list. Tap + on anything you’re out of to add it.'),
    h('ul', { class: 'rows shop' }, basics.map(entry => {
      const added = extras.some(text => ingredientKey(text) === entry.key);
      return h('li', {}, h('div', { class: 'row' },
        h('span', { class: 'row-text' }, h('span', { class: 'row-name' }, entry.name), entry.from.length > 1 && h('span', { class: 'row-sub' }, entry.from.join(', '))),
        h('span', { class: 'row-amount' }, entry.amounts.map(formatAmount).join(' + '))),
      h('button', {
        class: 'icon-btn', type: 'button', disabled: added, 'aria-label': added ? `${entry.name} is on the shopping list` : `Add ${entry.name} to the shopping list`, onclick: () => {
          const text = entry.name.charAt(0).toUpperCase() + entry.name.slice(1);
          change(d => { if (!d.extras.some(x => ingredientKey(x) === entry.key)) d.extras.push(text); });
          show();
        },
      }, icon(added ? 'tick' : 'plus')));
    })));
}

/** A button that copies what's still to buy, and a link to Sainsbury's list search to paste it into. Long lists go in batches it can take. */
function shopCopy(list, extras) {
  let next = 0; // the batch the button copies next
  const said = h('p', { role: 'status' });
  const button = h('button', {
    class: 'btn', type: 'button', onclick: async () => {
      const parts = batches(stillToBuy(list, extras, saved().ticked));
      said.className = '';
      if (!parts.length) { said.textContent = 'Everything’s ticked, so there’s nothing left to copy.'; return; }
      if (next >= parts.length) next = 0;
      const text = parts[next];
      const lines = text.split('\n').length;
      if (!await copyText(text)) { said.className = 'error'; said.textContent = 'This browser wouldn’t copy it.'; return; }
      const items = `${lines} ${lines === 1 ? 'item' : 'items'}`;
      said.textContent = parts.length === 1
        ? `Copied ${items}. Open Sainsbury’s list search, paste them into the box and tap Find Products.`
        : `Copied ${items} (part ${next + 1} of ${parts.length}: Sainsbury’s takes 60 at a time). Paste them into Sainsbury’s list search${next + 1 < parts.length ? ', then come back for the rest.' : '. That’s the last of them.'}`;
      next++;
      button.lastChild.textContent = next < parts.length ? `Copy the next ${parts[next].split('\n').length}` : 'Copy for Sainsbury’s';
    },
  }, icon('copy'), h('span', {}, 'Copy for Sainsbury’s'));
  // The website's list search, not the app's SmartLists: those won't take a pasted list
  const open = h('a', { class: 'btn', href: LIST_SEARCH, target: '_blank', rel: 'noopener' }, 'Open Sainsbury’s list search', icon('arrow'));
  return h('div', { class: 'stack', style: { 'margin-top': '20px' } }, button, open, said);
}

/** Puts text on the clipboard. False if the browser wouldn't. */
async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Older browsers: the selection way
    const box = h('textarea', { readonly: true, style: { position: 'fixed', opacity: '0' } }, text);
    document.body.append(box);
    box.select();
    const done = document.execCommand?.('copy') ?? false;
    box.remove();
    return done;
  }
}

/** The list as rows, in shop order, with headings and ticked things last if the settings say so. */
function shopRows(list, extras, { sections, ticked }) {
  const things = [
    ...list.map(entry => ({ place: AISLE_NAMES[aisle(entry.name)], key: entry.key, row: () => shopRow(entry.key, entry.name, entry.amounts.map(formatAmount).join(' + '), entry.from.length > 1 && entry.from.join(', ')) })),
    ...extras.map(text => ({ place: 'Other', key: `extra:${text}`, row: () => shopRow(`extra:${text}`, text, '', false, () => {
      change(d => { d.extras = d.extras.filter(x => x !== text); d.ticked = d.ticked.filter(x => x !== `extra:${text}`); });
      show();
    }) })),
  ];
  const groups = new Map();
  const done = [];
  for (const thing of things) {
    if (ticked === 'last' && saved().ticked.includes(thing.key)) { done.push(thing); continue; }
    const name = sections ? thing.place : '';
    groups.set(name, [...(groups.get(name) ?? []), thing]);
  }
  if (done.length) groups.set('Ticked', done);
  return [...groups].flatMap(([name, group]) => [
    name && h('h3', { class: 'label' }, name),
    h('ul', { class: 'rows shop' }, group.map(thing => thing.row())),
  ]);
}

function shopRow(key, name, amount, sub, remove) {
  const box = h('input', {
    class: 'tick', type: 'checkbox', 'data-key': key, checked: saved().ticked.includes(key), onchange: () => {
      change(d => { d.ticked = d.ticked.filter(k => k !== key); if (box.checked) d.ticked.push(key); });
      if (getSettings().ticked !== 'last') return;
      show();
      main.querySelector(`.tick[data-key="${CSS.escape(key)}"]`)?.focus({ preventScroll: true });
    },
  });
  return h('li', {}, h('label', { class: 'row' }, box,
    h('span', { class: 'row-text' }, h('span', { class: 'row-name' }, name), sub && h('span', { class: 'row-sub' }, sub)),
    h('span', { class: 'row-amount' }, amount)),
  remove && h('button', { class: 'icon-btn', type: 'button', 'aria-label': `Remove ${name}`, onclick: remove }, icon('close')));
}

// ---------- Choose recipes ----------

function chooseScreen() {
  const holder = h('div', { class: 'stack' });
  const total = h('p', { class: 'list-count', role: 'status' });
  const { order = 'name' } = getSettings();
  const sort = h('select', { class: 'sort', 'aria-label': 'Sort', onchange: () => { setSetting('order', sort.value === 'name' ? undefined : sort.value); draw(); } },
    Object.entries(ORDERS).map(([value, text]) => h('option', { value, selected: value === order }, text)));

  const draw = () => {
    const { recipes, favourites } = saved();
    const inCategory = recipes.filter(recipe => (showing.kind === 'favourites' ? isFavourite(recipe.id) : showing.kind === 'all' || categoriesOf(recipe).includes(showing.name)));
    const found = ordered(find.exact ? using(inCategory, find.text) : search(inCategory, find.text), sort.value, favourites);
    total.textContent = count(found.length);
    holder.replaceChildren(...found.map(chooseCard));
    if (found.length) return;
    const noFavourites = showing.kind === 'favourites' && !inCategory.length;
    holder.append(h('p', {}, !recipes.length ? 'No recipes yet.' : noFavourites ? 'No favourites yet. Tap the star on a recipe to add it here.' : 'No recipes match.'));
    if (find.text && showing.kind !== 'all') holder.append(h('button', { class: 'link-btn start', type: 'button', onclick: () => { showing = ALL; drawChips(); draw(); } }, 'Look in all recipes'));
  };

  const chips = h('div', { class: 'chips', role: 'radiogroup', 'aria-label': 'Category' });
  const drawChips = () => {
    const names = categoriesIn(saved().recipes);
    if (showing.kind === 'category' && !names.includes(showing.name)) showing = ALL; // its last recipe has gone
    const chip = (kind, name, text) => h('label', { class: 'chip' },
      h('input', { type: 'radio', name: 'category', checked: showing.kind === kind && showing.name === name, onchange: () => { showing = { kind, name }; draw(); } }),
      h('span', {}, kind === 'favourites' && icon('star'), text));
    chips.replaceChildren(chip('all', '', 'All'), chip('favourites', '', 'Favourites'), ...names.map(name => chip('category', name, name)));
    // Bring the chosen one into sight, once it's on the page
    requestAnimationFrame(() => {
      const chosen = chips.querySelector('input:checked')?.parentElement;
      if (chosen) chips.scrollLeft = chosen.offsetLeft - chips.offsetLeft - 40;
    });
  };

  const choose = suggestion => {
    if (suggestion.kind === 'recipe') { go(`recipe/${suggestion.id}`); return; }
    if (suggestion.kind === 'category') {
      showing = { kind: 'category', name: suggestion.name };
      find = { text: '', exact: false };
    } else {
      showing = ALL; // the number beside it counts every recipe
      find = { text: suggestion.name, exact: true };
    }
    drawChips();
    draw();
    return find.text;
  };
  const box = suggestBox({
    label: 'Search recipes and ingredients', placeholder: 'Recipe or ingredient', value: find.text,
    suggest: text => suggestions(saved().recipes, text), choose, typed: text => { find = { text, exact: false }; draw(); },
  });
  drawChips();
  draw();
  const some = saved().recipes.length > 0;
  return [top('Choose recipes', '', addButton()), some && box, some && chips,
    h('div', { class: 'stack' }, some && h('div', { class: 'list-head' }, total, sort), holder),
    h('div', { class: 'foot stuck' }, h('a', { class: 'btn btn-primary', href: '#' }, 'Done'))];
}

const starButton = recipe => {
  const button = h('button', {
    class: 'icon-btn star', type: 'button', 'aria-label': `Favourite ${recipe.title}`, 'aria-pressed': String(isFavourite(recipe.id)), onclick: () => {
      setFavourite(recipe.id, !isFavourite(recipe.id));
      button.setAttribute('aria-pressed', String(isFavourite(recipe.id)));
    },
  }, icon('star'));
  return button;
};

function chooseCard(recipe) {
  const box = h('input', {
    class: 'tick', type: 'checkbox', 'aria-label': `Cook ${recipe.title} this week`, checked: Boolean(mealFor(recipe.id)), onchange: () => {
      if (box.checked) setMeal(recipe.id, people(recipe)); else removeMeal(recipe.id);
      card.classList.toggle('chosen', box.checked);
    },
  });
  const card = h('div', { class: `card${box.checked ? ' chosen' : ''}`, style: { '--edge': colour(recipe) } },
    h('a', { class: 'card-main', href: `#recipe/${recipe.id}` },
      h('span', { class: 'card-title' }, recipe.title), h('span', { class: 'card-sub' }, recipe.source.name)),
    starButton(recipe),
    h('label', { class: 'tick-area' }, box));
  return card;
}

// ---------- A recipe ----------

function recipeScreen(id) {
  const recipe = recipeById(id);
  if (!recipe) return [top('Recipe not found', 'choose')];
  let number = people(recipe);

  const parts = h('div', { class: 'stack', style: { gap: '20px' } });
  const drawParts = () => parts.replaceChildren(...recipe.parts.map(part => h('section', { class: 'group' },
    label(part.name || 'Ingredients'),
    h('ul', { class: 'rows' }, scaled({ ...recipe, parts: [part] }, number).map(item => h('li', { class: 'row' },
      h('span', { class: 'row-text' }, h('span', { class: 'row-name' }, item.name), item.note && h('span', { class: 'row-sub' }, item.note)),
      h('span', { class: 'row-amount' }, formatAmount(item))))))));
  drawParts();

  const choices = [...new Set([2, 3, 4, number, recipe.serves ?? number])].sort((a, b) => a - b);
  const button = h('button', {
    class: 'btn btn-primary', type: 'button', onclick: () => {
      if (mealFor(id)) removeMeal(id); else setMeal(id, number);
      name();
    },
  });
  const name = () => { button.textContent = mealFor(id) ? 'Remove from this week' : 'Cook this week'; };
  name();

  const { url } = recipe.source;
  return [top(recipe.title, 'choose', starButton(recipe)),
    recipe.serves && h('fieldset', { class: 'choices' }, h('legend', { class: 'sr-only' }, 'How many people'),
      choices.map(n => h('label', {},
        h('input', {
          type: 'radio', name: 'people', value: String(n), checked: n === number, onchange: () => {
            number = n;
            if (mealFor(id)) setMeal(id, n);
            drawParts();
          },
        }), h('span', {}, `For ${n}`)))),
    parts,
    h('section', { class: 'group' }, label('Source'),
      h('div', { class: 'row' }, /^https?:\/\//.test(url ?? '') ? h('a', { href: url, target: '_blank', rel: 'noopener noreferrer' }, recipe.source.name) : h('span', { class: 'row-name' }, recipe.source.name))),
    h('div', { class: 'link-row' },
      h('button', { class: 'link-btn', type: 'button', onclick: () => { draft = structuredClone(recipe); go('edit'); } }, 'Edit'),
      h('button', {
        class: 'link-btn', type: 'button', onclick: async () => {
          if (!await confirmBox(`Delete ${recipe.title}?`, 'Delete')) return;
          deleteRecipe(id);
          go('choose');
        },
      }, 'Delete')),
    h('div', { class: 'foot' }, button)];
}

// ---------- Add a recipe ----------

const blank = source => ({ title: '', source: { name: source, url: null }, serves: 2, parts: [{ name: '', items: [] }], method: [] });

const way = (name, title, text, href, fill, onclick) => h('a', { class: `way${fill ? ' filled' : ''}`, href, style: fill ? { '--fill': fill } : {}, ...(onclick && { onclick }) },
  icon(name), h('span', { class: 'way-text' }, h('span', { class: 'way-title' }, title), text), icon('arrow'));

const addScreen = () => [top('Add a recipe', saved().recipes.length ? 'choose' : ''),
  h('div', { class: 'stack' },
    way('camera', 'Scan a card', 'HelloFresh, Gousto or any paper recipe', '#scan', 'var(--yellow)'),
    way('copy', 'Copy from a website', 'Paste in the recipe’s text', '#paste', 'var(--blue)'),
    way('pen', 'Type it in', 'Name and ingredients', '#edit', '', () => { draft = blank('Other'); }))];

function scanScreen() {
  const body = h('div', { class: 'stack scan' });
  const picker = (id, text, name, attributes) => {
    const file = h('input', {
      class: 'sr-only', type: 'file', id, accept: 'image/*', ...attributes, onchange: async () => {
        const [chosen] = file.files;
        if (!chosen) return;
        file.value = ''; // so the same photo can be chosen again
        try { crop(await openPhoto(chosen)); } catch { start('That photo couldn’t be opened. Try another.'); }
      },
    });
    return [file, h('label', { class: `btn${attributes.capture ? ' btn-primary' : ''}`, for: id }, name && icon(name), text)];
  };

  const start = (error = '') => body.replaceChildren(
    h('p', {}, 'Lay the card flat in good light. Fill the photo with the ingredients list and the amounts beside it.'),
    ...picker('camera', 'Take a photo', 'camera', { capture: 'environment' }),
    ...picker('photos', 'Choose a photo', '', {}),
    h('p', { class: 'error', role: 'alert' }, error),
    h('a', { class: 'link-btn', href: '#text' }, 'Paste the text instead'));

  const crop = photo => {
    const { element, area } = cropBox(photo);
    const error = h('p', { class: 'error', role: 'alert' });
    const status = h('p', { class: 'sr-only', role: 'status' });
    const button = h('button', {
      class: 'btn btn-primary', type: 'button', onclick: async () => {
        const part = cutOut(photo, area());
        const kept = part.toDataURL('image/jpeg', 0.8); // before it's cleaned up for reading
        body.inert = true;
        error.textContent = '';
        status.textContent = 'Reading the photo';
        button.textContent = 'Getting ready…';
        let read = null;
        try {
          read = recipeFromText((await readPhoto(part, done => { button.textContent = `Reading ${Math.round(done * 100)}%`; })).join('\n'));
          if (!read.parts.length) error.textContent = 'No ingredients found. Move the box closer around them, or take another photo in better light.';
        } catch { error.textContent = 'The photo couldn’t be read. The first time, you need to be online.'; }
        if (!body.isConnected) return; // they've gone to another screen
        body.inert = false;
        status.textContent = '';
        button.replaceChildren(...READ);
        if (!read?.parts.length) return;
        draft = { ...blank('HelloFresh'), ...read };
        scanned = { draft, photo: kept };
        go('edit');
      },
    }, ...READ);
    body.replaceChildren(
      h('p', {}, 'Drag the corners around the ingredients and the amounts beside them.'), element,
      h('div', { class: 'link-row' },
        h('button', { class: 'link-btn', type: 'button', onclick: () => crop(turned(photo)) }, 'Turn'),
        h('button', { class: 'link-btn', type: 'button', onclick: () => start() }, 'Use another photo')),
      h('div', { class: 'foot stuck' }, error, status, button));
    scrollTo(0, 0);
  };
  const READ = ['Read ingredients', icon('arrow')];

  start();
  return [top('Scan a card', 'add'), body];
}

const STEPS = {
  text: ['Press and hold in the box, then tap Scan Text.', 'Point the camera at the ingredients, then tap Insert.', 'Tap Read recipe, and check what it found.'],
  paste: ['Open the recipe and select its ingredients, or the whole page.', 'Copy, then paste into the box.', 'Tap Read recipe, and check what it found.'],
};

function textScreen(kind) {
  const text = h('textarea', { id: 'text', autocomplete: 'off', spellcheck: 'false', oninput: () => { error.textContent = ''; } });
  const link = h('input', { class: 'text', id: 'link', type: 'url', placeholder: 'https://', autocomplete: 'off' });
  const error = h('p', { class: 'error', role: 'alert' });
  return [top(kind === 'text' ? 'Paste a card’s text' : 'Copy from a website', kind === 'text' ? 'scan' : 'add'),
    h('ol', { class: 'steps' }, STEPS[kind].map(step => h('li', {}, step))),
    h('form', {
      novalidate: true,
      onsubmit: event => {
        event.preventDefault();
        const read = recipeFromText(text.value);
        if (!read.parts.length) {
          error.textContent = text.value.trim() ? 'No ingredients found. Check the text has them in, or go back and type it in.' : 'Put the recipe’s text in the box first.';
          text.focus();
          return;
        }
        draft = { ...blank(kind === 'text' ? 'HelloFresh' : 'Website'), ...read };
        if (kind === 'paste' && link.value.trim()) draft.source = sourceFromLink(link.value.trim());
        go('edit');
      },
    },
    h('div', { class: 'field' }, h('label', { class: 'label', for: 'text' }, 'Recipe text'), text, error),
    kind === 'paste' && h('div', { class: 'field' }, h('label', { class: 'label', for: 'link' }, 'Link to keep with it (optional)'), link),
    h('div', { class: 'foot' }, h('button', { class: 'btn btn-primary' }, 'Read recipe', icon('arrow'))))];
}

function sourceFromLink(link) {
  try {
    const url = new URL(/^https?:/i.test(link) ? link : `https://${link}`);
    const name = /(^|\.)hellofresh\./.test(url.hostname) ? 'HelloFresh' : /(^|\.)gousto\./.test(url.hostname) ? 'Gousto' : 'Website';
    return { name, url: url.href };
  } catch { return { name: 'Website', url: null }; }
}

// ---------- Check it, and edit ----------

function editScreen() {
  draft ??= blank('Other');
  const recipe = draft;
  const text = (value, attributes) => h('input', { class: 'text', type: 'text', value, autocomplete: 'off', autocorrect: 'off', ...attributes });

  const title = text(recipe.title, { id: 'title', autocapitalize: 'sentences' });
  const serves = text(String(recipe.serves ?? ''), { id: 'serves', inputmode: 'numeric', style: { width: '6rem' } });
  const error = h('p', { class: 'error', role: 'alert' });

  const NO_ITEM = { name: '', amount: null, unit: '' };
  // Enter, or Next on the phone's keyboard, moves on instead of saving the recipe
  const onEnter = (input, then) => input.addEventListener('keydown', event => {
    if (event.key !== 'Enter' || event.isComposing) return;
    event.preventDefault();
    then();
  });
  const itemRow = item => {
    const name = text([item.name, item.note].filter(Boolean).join(', '), { 'aria-label': 'Ingredient', placeholder: 'Ingredient', autocapitalize: 'sentences', enterkeyhint: 'next' });
    const amount = text(formatAmount(item), { 'aria-label': 'Amount', placeholder: 'Amount', autocapitalize: 'none', enterkeyhint: 'next' });
    const row = h('div', { class: 'item' }, name, amount,
      h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Remove ingredient', onclick: () => row.remove() }, icon('close')));
    onEnter(name, () => amount.focus());
    // From the amount, on to a new ingredient under this one (or the empty one already there)
    onEnter(amount, () => {
      if (!name.value.trim()) { name.focus(); return; }
      const next = row.nextElementSibling;
      if (next && !next.querySelector('input').value.trim()) { next.querySelector('input').focus(); return; }
      const fresh = itemRow(NO_ITEM);
      row.after(fresh);
      fresh.querySelector('input').focus();
    });
    return row;
  };
  const partBox = part => {
    const name = text(part.name, { 'aria-label': 'Part of the dish', placeholder: 'Part, such as the sauce', autocapitalize: 'sentences', enterkeyhint: 'next' });
    const cupboard = part.name === CUPBOARD_PART;
    const items = h('div', { class: 'stack', style: { gap: '8px' } }, (part.items.length || cupboard ? part.items : [NO_ITEM]).map(itemRow));
    onEnter(name, () => {
      if (!items.firstElementChild) items.append(itemRow(NO_ITEM));
      items.querySelector('input').focus();
    });
    // Tap the usual basics in, instead of typing them
    const quick = cupboard && h('div', { class: 'chips wrap', role: 'group', 'aria-label': 'Add a basic' }, usualBasics().map(basic => h('button', {
      class: 'chip', type: 'button', onclick: event => {
        const row = itemRow({ ...NO_ITEM, name: basic });
        const empty = [...items.children].find(r => !r.querySelector('input').value.trim());
        empty ? empty.replaceWith(row) : items.append(row);
        event.currentTarget.remove();
        row.querySelectorAll('input')[1].focus();
      },
    }, h('span', {}, `+ ${basic}`))));
    return h('section', { class: 'stack part', style: { gap: '8px' } }, name, items, quick,
      h('button', {
        class: 'link-btn', type: 'button', style: { 'align-self': 'flex-start', 'margin-left': '-8px' }, onclick: () => {
          items.append(itemRow(NO_ITEM));
          items.lastChild.querySelector('input').focus();
        },
      }, 'Add ingredient'));
  };
  const parts = h('div', { class: 'stack', style: { gap: '24px' } }, recipe.parts.map(partBox));
  const hasCupboard = () => [...parts.children].some(section => section.querySelector(':scope > input').value.trim().toLowerCase() === CUPBOARD_PART.toLowerCase());
  const addCupboard = h('button', {
    class: 'btn', type: 'button', onclick: () => {
      const box = partBox({ name: CUPBOARD_PART, items: [] });
      parts.append(box);
      toggleCupboard();
      box.querySelector('.chip')?.focus();
    },
  }, icon('plus'), h('span', {}, 'From your cupboard'));
  const toggleCupboard = () => { addCupboard.hidden = hasCupboard(); };
  parts.addEventListener('input', toggleCupboard);
  toggleCupboard();

  // Guessed from the name until one is ticked or unticked
  let picked = recipe.categories ?? null;
  const kinds = h('div', { class: 'chips wrap' });
  const drawKinds = () => {
    const chosen = picked ?? guessed(title.value);
    kinds.replaceChildren(...[...new Set([...CATEGORIES, ...categoriesIn(saved().recipes), ...chosen])].map(name => h('label', { class: 'chip' },
      h('input', { type: 'checkbox', value: name, checked: chosen.includes(name), onchange: () => { picked = [...kinds.querySelectorAll('input:checked')].map(box => box.value); } }),
      h('span', {}, name))));
  };
  drawKinds();
  title.addEventListener('input', () => { if (!picked) drawKinds(); });
  const own = text('', { 'aria-label': 'Another category', placeholder: 'Another category', autocapitalize: 'sentences', maxlength: '40', enterkeyhint: 'done' });
  const addKind = () => {
    const name = own.value.trim();
    if (!name) return;
    const known = [...kinds.querySelectorAll('input')].find(box => box.value.toLowerCase() === name.toLowerCase())?.value ?? name;
    picked = [...new Set([...(picked ?? guessed(title.value)), known])];
    own.value = '';
    drawKinds();
  };
  own.addEventListener('keydown', event => { if (event.key === 'Enter') { event.preventDefault(); addKind(); } });

  const collect = () => ({
    ...recipe,
    ...(picked && { categories: picked }),
    title: title.value.trim(),
    serves: Math.min(Math.max(Math.round(Number(serves.value)) || 0, 0), 50) || null,
    source: { ...recipe.source, name: form.querySelector('[name="source"]:checked').value },
    parts: [...parts.children].map(section => ({
      name: section.querySelector(':scope > input').value.trim(),
      items: [...section.querySelectorAll('.item')].map(row => [...row.querySelectorAll('input')].map(input => input.value.trim()))
        .filter(([name]) => name).map(([name, amount]) => parseIngredient(`${amount} ${name}`)),
    })).filter(part => part.items.length),
  });

  const form = h('form', {
    novalidate: true,
    'data-keep-in-view': '',
    onsubmit: event => {
      event.preventDefault();
      addKind(); // typed, but Add wasn't tapped
      const done = collect();
      if (!done.title) { error.textContent = 'Give the recipe a name.'; title.focus(); return; }
      if (!done.parts.length) { error.textContent = 'Add at least one ingredient.'; return; }
      const id = saveRecipe(done);
      if (!id) { error.textContent = NOT_SAVED; return; }
      draft = scanned = null;
      location.replace(`#recipe/${id}`);
    },
  },
  h('div', { class: 'field' }, h('label', { class: 'label', for: 'title' }, 'Recipe'), title),
  h('div', { class: 'field' }, h('span', { class: 'label', id: 'source-label' }, 'From'),
    h('div', { class: 'choices', role: 'radiogroup', 'aria-labelledby': 'source-label' }, Object.keys(SOURCES).map(name => h('label', {},
      h('input', { type: 'radio', name: 'source', value: name, checked: name === recipe.source.name }), h('span', {}, name))))),
  h('div', { class: 'field', role: 'group', 'aria-labelledby': 'kinds-label' }, h('span', { class: 'label', id: 'kinds-label' }, 'Categories'), kinds,
    h('div', { class: 'add-line' }, own, h('button', { class: 'btn', type: 'button', onclick: addKind }, 'Add'))),
  h('div', { class: 'field' }, h('label', { class: 'label', for: 'serves' }, 'For how many'), serves),
  h('div', { class: 'stack' }, label('Ingredients'),
    scanned?.draft === recipe && h('div', { class: 'scanned' },
      h('div', { class: 'scanned-photo', tabindex: '0', role: 'group', 'aria-label': 'Photo of the card' }, h('img', { src: scanned.photo, alt: '' })),
      h('p', {}, 'Check the amounts against your photo. Fractions such as ½ are easy to misread.')),
    parts,
    h('div', { class: 'two' },
      h('button', { class: 'btn', type: 'button', onclick: () => { const box = partBox({ name: '', items: [] }); parts.append(box); box.querySelector('input').focus(); } }, 'Add a part'),
      addCupboard)),
  h('div', { class: 'foot' }, error, h('button', { class: 'btn btn-primary' }, 'Save recipe'),
    h('button', { class: 'btn', type: 'button', onclick: () => cancel() }, recipe.id ? 'Cancel changes' : 'Cancel')));

  // Leave without saving, the back arrow too. Asks first if anything has changed
  const back = recipe.id ? `recipe/${recipe.id}` : 'add';
  const before = JSON.stringify(collect());
  const cancel = async () => {
    if (JSON.stringify(collect()) !== before
      && !await confirmBox(recipe.id ? 'Lose the changes you’ve made to this recipe?' : 'Lose this recipe?', recipe.id ? 'Lose changes' : 'Lose it', 'Keep editing')) return;
    draft = scanned = null;
    location.replace(`#${back}`);
  };
  const header = top(recipe.id ? 'Edit recipe' : recipe.parts[0].items.length ? 'Check it' : 'Type it in', back);
  header.querySelector('a').addEventListener('click', event => { event.preventDefault(); cancel(); });

  return [header, form];
}

const BASICS = ['Olive oil', 'Salt', 'Pepper', 'Sugar', 'Butter', 'Vegetable oil', 'Plain flour', 'Honey'];

/** The cupboard things your recipes use most, then the usual ones, eight in all. */
function usualBasics() {
  const seen = new Map();
  for (const recipe of saved().recipes) {
    for (const item of recipe.parts.filter(part => part.name === CUPBOARD_PART).flatMap(part => part.items)) {
      const key = ingredientKey(item.name);
      if (!key) continue;
      const known = seen.get(key) ?? { name: item.name.charAt(0).toUpperCase() + item.name.slice(1), uses: 0 };
      known.uses++;
      seen.set(key, known);
    }
  }
  const mine = [...seen.values()].sort((a, b) => b.uses - a.uses).map(({ name }) => name);
  const keys = new Set();
  return [...mine, ...BASICS].filter(name => !keys.has(ingredientKey(name)) && keys.add(ingredientKey(name))).slice(0, 8);
}

// ---------- Export and import ----------

const count = n => `${n} ${n === 1 ? 'recipe' : 'recipes'}`;

function moveScreen() {
  const { recipes } = saved();
  const sent = h('p', { role: 'status' });
  const got = h('p', { role: 'status' });
  const file = h('input', {
    class: 'sr-only', type: 'file', id: 'file', accept: '.json,.txt,application/json,text/plain', onchange: async () => {
      const [chosen] = file.files;
      if (!chosen) return;
      const text = await chosen.text().catch(() => '');
      const imported = recipesFromBackup(text);
      file.value = ''; // so the same file can be chosen again
      const counts = imported?.length ? importRecipes(imported, favouritesFromBackup(text)) : null;
      got.className = counts ? '' : 'error';
      if (!imported?.length) got.textContent = 'There are no recipes in that file. Choose the one you exported.';
      else if (!counts) got.textContent = NOT_SAVED;
      else if (!counts.added && !counts.updated && !counts.starred) got.textContent = 'You already have all of these.';
      else got.textContent = [counts.added && `${count(counts.added)} added`, counts.updated && `${count(counts.updated)} updated`, counts.starred && `${counts.starred} ${counts.starred === 1 ? 'favourite' : 'favourites'} added`].filter(Boolean).join(', ') + '.';
    },
  });
  return [top('Export or import', ''),
    recipes.length > 0 && h('section', { class: 'stack' }, h('h2', {}, 'Export'),
      h('p', {}, `Makes one file of your ${count(recipes.length)}. Send it to your other phone, or keep it as a backup.`),
      h('button', { class: 'btn btn-primary', type: 'button', onclick: async () => { sent.textContent = await sendFile(backupText(saved().recipes, saved().favourites)); } }, 'Export recipes'), sent),
    h('section', { class: 'stack' }, h('h2', {}, 'Import'),
      h('p', {}, 'On the other phone, open this page from the menu and choose the file. It adds to the recipes there and removes none.'),
      file, h('label', { class: 'btn', for: 'file' }, 'Choose file'), got)];
}

/** Opens the phone's share sheet with the file, or downloads it where there isn't one. What to tell the person. */
async function sendFile(text) {
  const date = new Date();
  const name = `recipes-${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  // Some phones only share a .txt
  const file = [new File([text], `${name}.json`, { type: 'application/json' }), new File([text], `${name}.txt`, { type: 'text/plain' })]
    .find(f => navigator.canShare?.({ files: [f] }));
  if (file && matchMedia('(pointer: coarse)').matches) {
    try {
      await navigator.share({ files: [file] });
      return '';
    } catch (error) {
      if (error.name === 'AbortError') return ''; // they closed the share sheet
    }
  }
  const link = h('a', { href: URL.createObjectURL(new Blob([text], { type: 'application/json' })), download: `${name}.json` });
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60000);
  return 'Saved to your downloads.';
}

// ---------- Settings ----------

function settingsScreen() {
  const settings = getSettings();
  const { recipes } = saved();
  const text = (title, note) => h('span', {}, h('b', {}, title), note && h('small', {}, note));
  // `on` and `off` are what's kept for each: undefined for the default
  const toggle = (name, title, note, on, off) => {
    const box = h('input', { class: 'switch', type: 'checkbox', checked: settings[name] === on, onchange: () => setSetting(name, box.checked ? on : off) });
    return h('label', { class: 'setting' }, text(title, note), box);
  };
  const choice = (name, title, options) => h('fieldset', { class: 'setting' }, h('legend', {}, title),
    h('div', { class: 'choices' }, options.map(([value, words, className]) => h('label', {},
      h('input', { type: 'radio', name, checked: settings[name] === value, onchange: () => setSetting(name, value) }),
      h('span', { class: className ?? false }, words)))));

  return [top('Settings', ''), h('div', { class: 'settings' },
    h('h2', { class: 'label setting-group' }, 'Look'),
    choice('theme', 'Appearance', [[undefined, 'Match phone'], ['light', 'Light'], ['dark', 'Dark']]),
    choice('text', 'Text size', [[undefined, 'Standard'], ['large', 'Large', 'larger']]),
    h('h2', { class: 'label setting-group' }, 'Cooking'),
    choice('people', 'How many you cook for', [[undefined, 'As written'], [1, '1'], [2, '2'], [3, '3'], [4, '4']]),
    h('h2', { class: 'label setting-group' }, 'Shopping list'),
    toggle('sections', 'Group by shop section', 'Fruit and veg, chilled and so on', true, undefined),
    toggle('ticked', 'Move ticked items to the end', '', 'last', undefined),
    canStayAwake && toggle('awake', 'Keep the screen on', 'While This week is open', true, undefined),
    recipes.length > 0 && [h('h2', { class: 'label setting-group' }, 'Your recipes'),
      h('button', {
        class: 'setting', type: 'button', onclick: async () => {
          if (!await confirmBox(`Delete ${count(recipes.length)}, this week’s meals and the shopping list? This can’t be undone.`, 'Delete all')) return;
          deleteAll();
          show();
        },
      }, text('Delete all recipes', 'Export them first to keep a copy'), icon('close'))])];
}

// ---------- Which screen ----------

const SCREENS = { '': weekScreen, choose: chooseScreen, add: addScreen, scan: scanScreen, text: () => textScreen('text'), paste: () => textScreen('paste'), edit: editScreen, recipe: recipeScreen, move: moveScreen, settings: settingsScreen };

function show() {
  const [name, id] = location.hash.slice(1).split('/');
  main.replaceChildren(...(SCREENS[name] ?? weekScreen)(id).filter(Boolean));
  const heading = main.querySelector('h1').textContent;
  stayAwake(heading === 'This week' && Boolean(getSettings().awake));
  document.title = heading === 'This week' ? 'Recipes' : `${heading} | Recipes`;
}

window.addEventListener('hashchange', () => {
  document.querySelector('dialog[open]')?.close(); // left open by the phone's back button
  show();
  scrollTo(0, 0);
  main.querySelector('h1').focus({ preventScroll: true });
});
// Saved in another tab. A form being filled in is left alone
window.addEventListener('recipes:changed', () => { if (!/^#(edit|scan|text|paste)/.test(location.hash)) show(); });

show();
keepInView();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {}); // it still works online without
