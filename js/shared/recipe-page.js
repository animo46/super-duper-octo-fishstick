// Finds the recipe in a website's HTML. Most recipe sites describe theirs for search engines as schema.org data in a
// JSON-LD script, which holds the title, servings, ingredients and method. It works on text alone, with no DOM, so it
// runs the same in a browser, on a server and in the checks. Everything it returns is plain text from another site:
// put it on a page with textContent, never as HTML.

import { parseIngredient } from './ingredients.js';

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', frac12: '½', frac14: '¼', frac34: '¾', deg: '°', eacute: 'é' };

const character = code => (code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '');

const plain = text => String(text ?? '')
  .replace(/<[^>]*>/g, ' ')
  .replace(/&(?:#x([\da-f]+)|#(\d+)|(\w+));/gi, (all, hex, dec, name) =>
    hex ? character(parseInt(hex, 16)) : dec ? character(Number(dec)) : ENTITIES[name] ?? all)
  .replace(/\s+/g, ' ')
  .trim();

const list = x => (Array.isArray(x) ? x : x === undefined || x === null ? [] : [x]);

const isRecipe = node => list(node['@type']).some(type => /(^|\/)Recipe$/.test(type));

function findRecipe(node) {
  if (!node || typeof node !== 'object') return null;
  if (Array.isArray(node)) {
    for (const child of node) {
      const found = findRecipe(child);
      if (found) return found;
    }
    return null;
  }
  return isRecipe(node) ? node : findRecipe(node['@graph']) ?? findRecipe(node.mainEntity);
}

// Steps come as one string, a list of strings, HowToStep objects, or HowToSection objects holding steps
const steps = x => list(x).flatMap(step => {
  if (typeof step === 'string') return step.split(/\n+|<\/(?:p|li)>/i).map(plain);
  if (step?.itemListElement) return steps(step.itemListElement);
  return [plain(step?.text ?? step?.name)];
}).filter(Boolean);

const serves = x => {
  for (const text of list(x)) {
    const n = String(text).match(/\d+/);
    if (n) return Number(n[0]);
  }
  return null;
};

/** The recipe on a page, in the shape README.md describes, or null if the page has none it can read. */
export function recipeFromPage(html, url) {
  for (const [, json] of html.matchAll(/<script\b[^>]*type\s*=\s*["']?application\/ld\+json\b[^>]*>([\s\S]*?)<\/script>/gi)) {
    let data;
    try { data = JSON.parse(json.trim()); } catch { continue; } // a broken block: another may be fine
    const found = findRecipe(data);
    const items = list(found?.recipeIngredient ?? found?.ingredients).map(plain).filter(Boolean).map(parseIngredient);
    if (!items.length) continue;
    return {
      title: plain(found.name),
      source: { name: new URL(url).hostname.replace(/^www\./, ''), url },
      serves: serves(found.recipeYield),
      parts: [{ name: '', items }],
      method: steps(found.recipeInstructions),
    };
  }
  return null;
}
