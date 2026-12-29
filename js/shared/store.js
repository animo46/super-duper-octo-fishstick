// Everything saved, in this browser: the recipes, the favourites, the week's meals, and what's ticked or added on the shopping list.

import { merged } from './backup.js';

const KEY = 'recipes:data';
const EMPTY = { recipes: [], favourites: [], week: [], ticked: [], extras: [] };

function read() {
  try { return { ...structuredClone(EMPTY), ...JSON.parse(localStorage.getItem(KEY)) }; } catch { return structuredClone(EMPTY); }
}

let data = read();

/** Saves a change, made by a function given the data. False if the browser wouldn't keep it. */
export function change(edit) {
  const next = read(); // another tab may have saved since
  edit(next);
  try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { return false; }
  data = next;
  navigator.storage?.persist?.().catch(() => {}); // asks the browser not to clear it when space is short
  return true;
}

export const saved = () => data;
export const recipeById = id => data.recipes.find(recipe => recipe.id === id);
export const isFavourite = id => data.favourites.includes(id);
export const mealFor = id => data.week.find(meal => meal.id === id);

/** The week's meals with their recipes, for shoppingList. */
export const meals = () => data.week.map(meal => ({ ...meal, recipe: recipeById(meal.id) })).filter(meal => meal.recipe);

export const setMeal = (id, people) => change(d => {
  const meal = d.week.find(m => m.id === id);
  if (meal) meal.people = people; else d.week.push({ id, people });
});

export const removeMeal = id => change(d => { d.week = d.week.filter(meal => meal.id !== id); });

export const setFavourite = (id, on) => change(d => {
  d.favourites = d.favourites.filter(favourite => favourite !== id);
  if (on) d.favourites.push(id);
});

export function saveRecipe(recipe) {
  const id = recipe.id ?? crypto.randomUUID();
  const dated = { ...recipe, id, changed: Date.now() }; // so an import knows which copy is newer
  const ok = change(d => {
    const i = d.recipes.findIndex(r => r.id === id);
    if (i >= 0) d.recipes[i] = dated; else d.recipes.push(dated);
  });
  return ok ? id : null;
}

export const deleteRecipe = id => change(d => {
  d.recipes = d.recipes.filter(recipe => recipe.id !== id);
  d.favourites = d.favourites.filter(favourite => favourite !== id);
  d.week = d.week.filter(meal => meal.id !== id);
});

/** Adds the recipes and favourites from a backup. The counts of what changed, or null if the browser wouldn't keep them. */
export function importRecipes(imported, favourites = []) {
  let counts;
  const ok = change(d => {
    const { recipes, ...rest } = merged(d.recipes, imported);
    d.recipes = recipes;
    const starred = [...new Set(favourites)].filter(id => !d.favourites.includes(id) && recipes.some(recipe => recipe.id === id));
    d.favourites.push(...starred);
    counts = { ...rest, starred: starred.length };
  });
  return ok ? counts : null;
}

export const deleteAll = () => change(d => Object.assign(d, structuredClone(EMPTY)));

window.addEventListener('storage', event => {
  if (event.key !== KEY) return;
  data = read();
  window.dispatchEvent(new Event('recipes:changed'));
});
