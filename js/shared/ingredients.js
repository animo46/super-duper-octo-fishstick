// Reads written ingredients, and adds the week's recipes up into one shopping list.

/** The part of a recipe that lists what a recipe box leaves out: oil, salt and so on. */
export const CUPBOARD_PART = 'From your cupboard';

const FRACTIONS = { '½': 1 / 2, '⅓': 1 / 3, '⅔': 2 / 3, '¼': 1 / 4, '¾': 3 / 4, '⅛': 1 / 8, '⅜': 3 / 8, '⅝': 5 / 8, '⅞': 7 / 8 };

// Every spelling of a unit, and the unit it's stored as
const UNITS = {};
for (const [unit, spellings] of Object.entries({
  g: 'g gram grams gm',
  kg: 'kg kilo kilos kilogram kilograms',
  ml: 'ml millilitre millilitres milliliter milliliters',
  l: 'l litre litres liter liters',
  oz: 'oz ounce ounces',
  lb: 'lb lbs pound pounds',
  tsp: 'tsp tsps teaspoon teaspoons',
  tbsp: 'tbsp tbsps tablespoon tablespoons',
  cup: 'cup cups',
  tin: 'tin tins can cans',
  pack: 'pack packs packet packets',
  sachet: 'sachet sachets',
  pot: 'pot pots',
  block: 'block blocks',
  bag: 'bag bags',
  jar: 'jar jars',
  bunch: 'bunch bunches',
  handful: 'handful handfuls',
  pinch: 'pinch pinches',
  slice: 'slice slices',
  rasher: 'rasher rashers',
  '': 'unit units', // HelloFresh's word for a plain number
})) for (const spelling of spellings.split(' ')) UNITS[spelling] = unit;

// Units that add together: how many of the first in each
const SCALES = { kg: ['g', 1000], l: ['ml', 1000], lb: ['oz', 16], tbsp: ['tsp', 3] };

const NUMBER = String.raw`\d+(?:\.\d+)?(?:\s*/\s*\d+)?`;
const AMOUNT = new RegExp(String.raw`^(${NUMBER})(?:\s+(\d+\s*/\s*\d+))?(?:\s*(?:-|–|to)\s*(${NUMBER}))?\s*`, 'i');

/** Matches an amount standing alone, with its unit if it has one: "450g", "½", "2 tins". */
export const AMOUNT_ONLY = String.raw`(?:${NUMBER}\s*)?[½⅓⅔¼¾⅛⅜⅝⅞]?\s*(?:(?<=[\d½⅓⅔¼¾⅛⅜⅝⅞]\s?)(?:${
  Object.keys(UNITS).sort((a, b) => b.length - a.length).join('|')})(?:\(s\))?(?![a-z]))?(?<=\S)`;
const ALONE = new RegExp(`^(?:${AMOUNT_ONLY})$`, 'i');
export const isAmount = text => /[\d½⅓⅔¼¾⅛⅜⅝⅞]/.test(text) && ALONE.test(text);

const value = text => {
  const [top, bottom] = text.split('/').map(Number);
  return bottom ? top / bottom : top;
};

/** "2 tbsp olive oil, plus extra" as { name, amount, unit, note }. For a range ("2-3") it takes the larger, to be sure
 *  there's enough. `amount` is null where none is written. */
export function parseIngredient(text) {
  let rest = String(text).replace(/(\w)\(s\)/g, '$1').replace(/\s+/g, ' ').trim().replace(/^[•*·-]\s*/, '')
    .replace(/(\d)?\s*([½⅓⅔¼¾⅛⅜⅝⅞])/g, (_, whole, f) => `${Number(whole ?? 0) + FRACTIONS[f]} `);
  let amount = null;
  let unit = '';

  // "2 x 400g tins chopped tomatoes": two tins, with the size as a note
  const multiple = rest.match(/^(\d+)\s*[x×]\s*(\d+(?:\.\d+)?\s*[a-z]+)\s+(.+)$/i);
  let size = '';
  if (multiple) {
    size = `${multiple[2].replace(/\s/g, '')} each`;
    rest = `${multiple[1]} ${multiple[3]}`;
  }

  // Gousto's ways: "Natural yoghurt (80g)", "Tomato x2", and "1 80g natural yoghurt" for one pot of 80 g
  const packs = rest.match(/^(\D.*?)\s+x\s?(\d+)$/i);
  if (packs) rest = packs[1];
  const sized = rest.match(/^(\D[^(]*?)\s*\((\d+(?:\.\d+)?)\s*([a-z]+)\)$/i);
  if (sized && Object.hasOwn(UNITS, sized[3].toLowerCase())) {
    return { name: sized[1], amount: Number(sized[2]) * Number(packs?.[2] ?? 1), unit: UNITS[sized[3].toLowerCase()], note: '' };
  }
  if (packs) return { name: rest, amount: Number(packs[2]), unit: '', note: '' };
  const pot = rest.match(/^(\d+)\s+(\d+(?:\.\d+)?)\s?(g|kg|ml|l)\s+(.+)$/i);
  if (pot) rest = `${pot[1] * pot[2]}${pot[3]} ${pot[4]}`;

  const found = rest.match(AMOUNT);
  if (found) {
    amount = value(found[3] ?? found[1]) + (found[2] && !found[3] ? value(found[2]) : 0);
    rest = rest.slice(found[0].length);
  }
  // "1 small pack potatoes": a pack, with its size as a note
  const packSize = amount === null ? null : rest.match(/^(small|medium|large)\s+(?=(?:pack|pot|bag|bunch|tin|jar|sachet|block)s?\s)/i);
  if (packSize) {
    size = packSize[1].toLowerCase();
    rest = rest.slice(packSize[0].length);
  }
  const word = rest.match(/^([a-z]+)\.?(?=\s|$)/i);
  const known = word && Object.hasOwn(UNITS, word[1].toLowerCase()) && UNITS[word[1].toLowerCase()];
  if (typeof known === 'string' && rest.length > word[0].length && (amount !== null || ['pinch', 'handful', 'bunch'].includes(known))) {
    amount ??= 1;
    unit = known;
    rest = rest.slice(word[0].length).trim();
  }
  if (amount === null) {
    const some = rest.match(/^an?\s+(pinch|handful|bunch)\s+(?:of\s+)?(.+)$/i);
    if (some) [amount, unit, rest] = [1, some[1].toLowerCase(), some[2]];
  }
  rest = rest.replace(/^of\s+/i, '');

  const notes = size ? [size] : [];
  const use = rest.match(/^(.+?)\s+(for the .+)$/i); // "olive oil for the dressing" is still olive oil to buy
  if (use) {
    rest = use[1];
    notes.push(use[2]);
  }
  rest = rest.replace(/\s*\(([^)]*)\)/g, (_, note) => { notes.push(note.trim()); return ''; });
  const comma = rest.indexOf(',');
  if (comma > 0) {
    notes.push(rest.slice(comma + 1).trim());
    rest = rest.slice(0, comma);
  }
  return { name: rest.trim(), amount, unit, note: notes.filter(Boolean).join(', ') };
}

// Words that end in s but are one thing already
const SINGULAR = /(ss|us|is|hummus|couscous|asparagus|molasses)$/;

const singular = word => {
  if (word.length < 4 || SINGULAR.test(word)) return word;
  if (/(tomato|potato|mango)es$/.test(word)) return word.slice(0, -2);
  if (/(leaves|loaves|halves)$/.test(word)) return `${word.slice(0, -3)}f`;
  if (/ies$/.test(word)) return `${word.slice(0, -3)}y`;
  if (/(ch|sh|x)es$/.test(word)) return word.slice(0, -2);
  return word.replace(/s$/, '');
};

/** What two ingredients must share to be the same thing to buy: "Red onions" and "red onion". */
export const ingredientKey = name => name.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').trim().split(/\s+/).map(singular).join(' ');

/** Amounts of one recipe for another number of people. */
export const scaled = (recipe, people) =>
  recipe.parts.flatMap(part => part.items).map(item => ({
    ...item,
    amount: item.amount === null ? null : (item.amount * (people || recipe.serves || 1)) / (recipe.serves || people || 1),
  }));

/** The shopping list for some meals, [{ recipe, people }]: one entry per thing to buy, as
 *  { key, name, amounts: [{ amount, unit }], from: [titles] }. Amounts that can't be added (2 onions and 100 g onions)
 *  stay apart, so nothing is guessed. */
export function shoppingList(meals) {
  const list = new Map();
  for (const { recipe, people } of meals) {
    for (const item of scaled(recipe, people)) {
      const key = ingredientKey(item.name);
      if (!key) continue;
      if (!list.has(key)) list.set(key, { key, name: item.name, sums: new Map(), from: [] });
      const entry = list.get(key);
      if (!entry.from.includes(recipe.title)) entry.from.push(recipe.title);
      if (item.amount === null) continue;
      const [unit, times] = SCALES[item.unit] ?? [item.unit, 1];
      entry.sums.set(unit, (entry.sums.get(unit) ?? 0) + item.amount * times);
    }
  }
  return [...list.values()].map(({ sums, ...entry }) => ({
    ...entry,
    amounts: [...sums].map(([unit, amount]) => largerUnit(unit, amount)),
  }));
}

function largerUnit(unit, amount) {
  for (const [large, [small, times]] of Object.entries(SCALES)) {
    if (small === unit && amount >= times) return { amount: amount / times, unit: large };
  }
  return { amount, unit };
}

const PLURAL = { tin: 'tins', pack: 'packs', sachet: 'sachets', pot: 'pots', block: 'blocks', bag: 'bags', jar: 'jars', bunch: 'bunches', cup: 'cups',
  handful: 'handfuls', pinch: 'pinches', slice: 'slices', rasher: 'rashers' };

/** An amount as written on the list: "1.5 kg", "2 tins", "½". */
export function formatAmount({ amount, unit }) {
  if (amount === null) return '';
  const whole = Math.floor(amount + 0.005);
  const part = Object.entries(FRACTIONS).find(([, f]) => Math.abs(amount - whole - f) < 0.01);
  const metric = ['g', 'kg', 'ml', 'l'].includes(unit);
  const number = part && !metric ? `${whole || ''}${part[0]}` : String(Number(amount.toFixed(amount < 10 ? 2 : 0)));
  return [number, amount > 1 && PLURAL[unit] ? PLURAL[unit] : unit].filter(Boolean).join(' ');
}
