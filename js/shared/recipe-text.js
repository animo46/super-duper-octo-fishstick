// Reads a recipe out of text scanned from a card with a phone's camera, or copied from a website. The text comes in all
// sorts of orders, so this makes a good first draft and the Check it screen lets people put it right.

import { AMOUNT_ONLY, CUPBOARD_PART, isAmount, parseIngredient } from './ingredients.js';

const START = /^ingredients\b/i;
const METHOD = /^(method|instructions|directions|preparation|steps|cooking (instructions|steps)|how to (make|cook)( it)?|before you (start|begin)|let.s (get cooking|start))\b.{0,20}$/i;
const END = /^(nutrition\w*|nutritional information|typical values|allergens?|utensils|cooking tools|reviews|comments|you might also like)\b.{0,30}$/i;
const CUPBOARD = /^(not included in your delivery|basics|pantry( items| basics)?|from your (cupboard|pantry)|store ?cupboard( items)?|you.ll also need)\b[^,]{0,15}$/i;
// Allergens, and the headings of a card's columns ("2P 3P 4P")
const NOISE = /^((contains|may (contain|be present))\b.*|serving amount|serves \d+.*|quantity|[(),•*·]+|(\d ?p(eople|erson)?\W*)+|custom recipe)$/i;

const tidy = line => line.replace(/[*†‡]+|\s+\d{1,2}\)(?=\s|$)/g, ' ').replace(/^[•·▢□☐-]\s*/, '').replace(/\s+/g, ' ').trim();

const heading = line => {
  if (CUPBOARD.test(line)) return CUPBOARD_PART;
  if (/^\d/.test(line)) return null;
  const name = line.match(/^(?:for the |to make the )(.+?):?$/i)?.[1] ?? line.match(/^(.{2,40}):$/)?.[1];
  return name ? name[0].toUpperCase() + name.slice(1) : null;
};

/** The ingredients in some lines. Amounts can be on the same line as the name, on the line before it, or in a column of
 *  their own after all the names. */
function readItems(lines) {
  const items = []; // written ingredients, or names alone, with `bare` true, that may still get an amount
  let waiting = '';
  let started = false;
  let namesFirst = false;
  lines.forEach((line, i) => {
    if (isAmount(line)) {
      if (!started) started = true;
      if (namesFirst) {
        const next = items.find(item => item.bare);
        if (next) Object.assign(next, { text: `${line} ${next.text}`, bare: false });
      } else {
        waiting = line; // of several in a row (2, 3 and 4 people, then 450 g), the last is the ingredient's
      }
      return;
    }
    // A row of a card: "Potatoes 450g 700g 900g". The first column is for two people
    const [, name, amounts] = line.match(new RegExp(`^(\\D.*?)\\s+((?:${AMOUNT_ONLY})(?:\\s+(?:${AMOUNT_ONLY}))*)$`, 'i')) ?? [];
    const first = amounts?.match(new RegExp(`^(?:${AMOUNT_ONLY})(?=\\s|$)`, 'i'))?.[0];
    if (first && (first !== amounts || /[a-z]/i.test(first))) {
      items.push({ text: `${first} ${name}` });
    } else if (waiting) {
      items.push({ text: `${waiting} ${line}` });
      waiting = '';
    } else {
      if (!started && isAmountLater(lines, i)) namesFirst = true;
      items.push({ text: line, bare: parseIngredient(line).amount === null });
    }
    started = true;
  });
  return items.map(({ text }) => parseIngredient(text)).filter(item => item.name);
}

// Names come first where the text opens with one and amounts stand alone further down
const isAmountLater = (lines, i) => parseIngredient(lines[i]).amount === null && lines.slice(i + 1).some(isAmount);

/** Text as { title, parts, method }. */
export function recipeFromText(text) {
  const lines = String(text).replace(/\((?:\s*contains|\s*may)[^)]*\)/gi, ' ').replace(/\n\s*\(\s*\n[^)]*\)/g, '\n')
    .split(/\n/).map(tidy).filter(line => line && !NOISE.test(line));

  let title = '';
  let from = lines.findIndex(line => START.test(line));
  if (from >= 0) {
    if (from > 0 && from <= 6) title = lines[0];
    // "Ingredients: 2 eggs" on one line
    const rest = lines[from].replace(START, '').replace(/^[\s:]+/, '');
    if (/^\d/.test(rest) && !/^\d+\s*(p|people|serves|servings)\b/i.test(rest)) lines[from] = rest; else from += 1;
  } else {
    from = 0;
    if (lines.length > 2 && !heading(lines[0]) && !isAmount(lines[0]) && !isAmount(lines[1]) && !/\d/.test(lines[0])) title = lines[from++];
  }

  const parts = [{ name: '', lines: [] }];
  const method = [];
  let reading = 'items';
  for (const line of lines.slice(from)) {
    if (END.test(line)) reading = 'nothing';
    else if (METHOD.test(line)) reading = 'method';
    else if (reading === 'method') method.push(line);
    else if (reading === 'items') {
      const name = heading(line);
      if (name) parts.push({ name, lines: [] });
      else parts.at(-1).lines.push(line);
    }
  }
  return {
    title,
    parts: parts.map(part => ({ name: part.name, items: readItems(part.lines) })).filter(part => part.items.length),
    method: method.filter(line => !/^\d+$/.test(line)).slice(0, 60), // a copied page can run on past its recipe
  };
}
