// Searching the recipes, the suggestions under the search box, and the order they're listed in.

import { categoriesIn, categoriesOf } from './categories.js';
import { CUPBOARD_PART, ingredientKey } from './ingredients.js';

const plain = text => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase(); // "creme" finds "crème"
const wordsOf = text => plain(text).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
const byName = (a, b) => a.localeCompare(b, 'en-GB', { sensitivity: 'base' });

/** Whether each word typed starts a word of the text, whichever of them is plural. */
function matches(typed, text) {
  const there = [...wordsOf(text), ...wordsOf(ingredientKey(text))];
  return wordsOf(typed).every(word => [word, ingredientKey(word)].some(w => there.some(t => t.startsWith(w))));
}

const bought = recipe => recipe.parts.filter(part => part.name !== CUPBOARD_PART).flatMap(part => part.items);
const everything = recipe => [recipe.title, recipe.source.name, ...categoriesOf(recipe), ...recipe.parts.flatMap(part => part.items.map(item => item.name))].join(' ');

/** The recipes with every word typed in their name, source, categories or ingredients. */
export const search = (recipes, typed) => recipes.filter(recipe => matches(typed, everything(recipe)));

/** The recipes that use exactly this ingredient, so choosing "Peas" doesn't bring up peanuts. */
export const using = (recipes, name) => recipes.filter(recipe => bought(recipe).some(item => ingredientKey(item.name) === ingredientKey(name)));

/** What to suggest for the words typed so far, as { kind: 'category' | 'ingredient' | 'recipe', name, count or id }. */
export function suggestions(recipes, typed) {
  if (!wordsOf(typed).length) return [];
  const categories = categoriesIn(recipes).filter(name => matches(typed, name))
    .map(name => ({ kind: 'category', name, count: recipes.filter(recipe => categoriesOf(recipe).includes(name)).length }));

  const ingredients = new Map();
  for (const recipe of recipes) {
    const items = new Map(bought(recipe).map(item => [ingredientKey(item.name), item.name])); // once each, however many parts it's in
    for (const [key, name] of items) {
      if (!ingredients.has(key)) ingredients.set(key, { kind: 'ingredient', name, count: 0 });
      ingredients.get(key).count++;
    }
  }
  const common = [...ingredients.values()].filter(({ name }) => matches(typed, name)).sort((a, b) => b.count - a.count || byName(a.name, b.name));

  const titles = recipes.filter(({ title }) => matches(typed, title)).sort((a, b) => byName(a.title, b.title))
    .map(({ id, title }) => ({ kind: 'recipe', name: title, id }));
  return [...categories.slice(0, 2), ...common.slice(0, 3), ...titles.slice(0, 3)];
}

export const ORDERS = { name: 'A to Z', newest: 'Newest first', favourites: 'Favourites first', fewest: 'Fewest ingredients' };

/** The recipes in one of the ORDERS. They're saved in the order they were added. */
export function ordered(recipes, order, favourites = []) {
  const named = [...recipes].sort((a, b) => byName(a.title, b.title));
  if (order === 'newest') return [...recipes].reverse();
  if (order === 'favourites') return named.sort((a, b) => favourites.includes(b.id) - favourites.includes(a.id));
  if (order === 'fewest') return named.sort((a, b) => bought(a).length - bought(b).length);
  return named;
}
