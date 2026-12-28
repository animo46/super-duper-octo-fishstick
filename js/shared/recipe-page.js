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

const siteName = url => {
  const host = new URL(url).hostname.replace(/^www\./, '');
  return host.startsWith('hellofresh.') ? 'HelloFresh' : host;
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
      source: { name: siteName(url), url },
      serves: serves(found.recipeYield),
      parts: [{ name: '', items }],
      method: steps(found.recipeInstructions),
    };
  }
  return null;
}

/** Where a Gousto recipe's details are, from the address of its page, or null for any other page. Gousto's pages are
 *  empty until their script runs, so the details have to come from where that script gets them. */
export function goustoDetails(url) {
  const { hostname, pathname } = new URL(url);
  const slug = /(^|\.)gousto\.co\.uk$/.test(hostname) && pathname.match(/^\/cookbook\/(?:[\w-]+\/)+([\w-]+)\/?$/)?.[1];
  return slug ? `https://production-api.gousto.co.uk/cmsreadbroker/v1/recipe/${slug}` : null;
}

/** The recipe in those details, for two people, or null. */
export function recipeFromGousto(details, url) {
  const entry = details?.data?.entry;
  if (!entry?.ingredients?.length) return null;
  // Newer recipes list the packs for every number of people together, and say which are in the box for two
  const box = entry.portion_sizes?.find(size => size.portions === 2)?.ingredients_skus;
  const inBox = box && new Map(box.map(({ id, quantities }) => [id, quantities.in_box]));
  const items = entry.ingredients
    .filter(({ gousto_uuid: id }) => !inBox || inBox.get(id))
    .map(({ label, gousto_uuid: id }) => {
      if (!inBox) return parseIngredient(plain(label));
      return parseIngredient(`${plain(label).replace(/\s+x\s?\d+$/i, '')} x${inBox.get(id)}`);
    });
  const basics = (entry.basics ?? []).map(({ title }) => parseIngredient(plain(title)));
  return {
    title: plain(entry.title),
    source: { name: 'Gousto', url },
    serves: 2,
    parts: [{ name: '', items }, ...(basics.length ? [{ name: 'From your cupboard', items: basics }] : [])],
    method: steps([...(entry.cooking_instructions ?? [])].sort((a, b) => a.order - b.order).map(step => step.instruction)),
  };
}
