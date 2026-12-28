// All the recipes as one file, to keep as a backup or open on another phone.

const FORMAT = 'recipes-backup';

export const backupText = recipes => JSON.stringify({ format: FORMAT, version: 1, recipes }, null, 1);

const text = (value, most = 500) => (typeof value === 'string' ? value.slice(0, most) : '');
const number = value => (Number.isFinite(value) && value > 0 ? value : null);
const list = value => (Array.isArray(value) ? value : []);

// The file could have been changed by hand, so each recipe is built again from only what the app knows
function cleaned(recipe) {
  const parts = list(recipe?.parts).map(part => ({
    name: text(part?.name),
    items: list(part?.items).map(item => ({ name: text(item?.name), amount: number(item?.amount), unit: text(item?.unit, 20), note: text(item?.note) }))
      .filter(item => item.name),
  })).filter(part => part.items.length);
  if (!text(recipe?.title) || !text(recipe?.id) || !parts.length) return null;
  return {
    id: text(recipe.id, 100).replace(/[^\w-]/g, ''),
    changed: number(recipe.changed) ?? 0,
    title: text(recipe.title),
    source: { name: text(recipe.source?.name, 100) || 'Other', url: text(recipe.source?.url, 2000) || null },
    serves: number(recipe.serves),
    parts,
    method: list(recipe.method).map(step => text(step, 5000)).filter(Boolean),
  };
}

/** The recipes in a backup file's text, or null if it isn't one. */
export function recipesFromBackup(file) {
  let data;
  try { data = JSON.parse(file); } catch { return null; }
  return data?.format === FORMAT && Array.isArray(data.recipes) ? data.recipes.map(cleaned).filter(recipe => recipe?.id) : null;
}

/** Adds imported recipes to those here. Where both have a recipe, the one changed last is kept; none are removed. */
export function merged(here, imported) {
  const all = new Map(here.map(recipe => [recipe.id, recipe]));
  let added = 0;
  let updated = 0;
  for (const recipe of imported) {
    const mine = all.get(recipe.id);
    if (mine && (mine.changed ?? 0) >= recipe.changed) continue;
    if (mine) updated++; else added++;
    all.set(recipe.id, recipe);
  }
  return { recipes: [...all.values()], added, updated };
}
