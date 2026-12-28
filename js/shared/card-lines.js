// Turns the words found in a photo of a recipe card, each with its place, into lines of text that recipe-text.js can
// read. A card's list is a table: names on the left, then a column of amounts for each number of people. The first
// column, for two people, is the one used. photo.js reads each name and amount again on its own, which gets far more of
// them right than the first look at the whole photo, so this says where they are.

import { isAmount } from './ingredients.js';

const middle = list => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)] ?? 0;

/** How far the text slopes, as the rise for each step along: the slope at which the words fall into the neatest rows. */
function slopeOf(words, height) {
  let best = { slope: 0, score: -1 };
  for (let slope = -0.12; slope <= 0.12; slope += 0.004) {
    const rows = new Map();
    for (const { x, y } of words) {
      const place = (y - slope * x) / (height / 2);
      const row = Math.floor(place);
      // Shared between the two nearest rows, so that a word on the edge of one doesn't jump
      rows.set(row, (rows.get(row) ?? 0) + 1 - (place - row));
      rows.set(row + 1, (rows.get(row + 1) ?? 0) + place - row);
    }
    const score = [...rows.values()].reduce((sum, n) => sum + n * n, 0) - Math.abs(slope) * 0.01;
    if (score > best.score) best = { slope, score };
  }
  return best.slope;
}

function groups(list, value, gap) {
  const out = [];
  for (const item of [...list].sort((a, b) => value(a) - value(b))) {
    const last = out.at(-1);
    if (last && value(item) - value(last.at(-1)) <= gap) last.push(item); else out.push([item]);
  }
  return out;
}

const NUMBER = /^[^\p{L}\p{N}½¼¾⅓⅔%]*(\d|[½¼¾⅓⅔%])/u;
const ALLERGENS = /^(\d{1,2}\)[\s,]*)+$/;

const HALF = String.raw`(?:%2?|¥|[YV][a24%]?|Yz|Vz)`; // how ½ comes out
const SINGLE = 'sachet|pack|pot|bunch|block|bag|tin';

const AFTER = /nutrition|typical values|\bincluded\b|store in the/i; // what comes under the list

/** Puts right what's often misread in an amount: "1%" for 1½, "03" for 0.3, "so" for 50. Null if it's no amount. */
export function mendAmount(text) {
  let amount = text.replace(/[|{}[\]_~*"“”‘’'`]/g, ' ').replace(/^[\s.:;,-]+|[\s.:;,-]+$/g, '').replace(/\s+/g, ' ');
  amount = amount.replace(new RegExp(`^(\\d*)\\s?${HALF}(?=\\s|$|[a-z]{3})`), '$1½')
    .replace(/^[aA]$/, '½')
    .replace(/^[lIt]1?(?=\s?(bunch|sachet|pack|pot|small|large|block|bag|tsp|tbsp|tin)s?\b)/, '1 ')
    .replace(new RegExp(`^(?:[2-9]|\\d{2,})(?=\\s?(${SINGLE})$)`), '½'); // "4 sachet": 4 would have been "sachets"
  if (/^[\dSsOoIlZz]{1,3}$/.test(amount)) amount = amount.replace(/s/gi, '5').replace(/o/gi, '0').replace(/[Il]/g, '1').replace(/z/gi, '2');
  amount = amount.replace(/^0(\d)$/, '0.$1');
  return isAmount(amount.replace(/\s*\b(small|medium|large)\b/i, '')) ? amount : null;
}

/** Tidies a name, and takes the unit out of it where it's written there: "Potatoes (g) 13)" is { name: 'Potatoes', unit: 'g' }. */
export function mendName(text) {
  let unit = '';
  const name = text.replace(/^.{0,4}\|/, '').replace(/[|:]/g, ' ').replace(/\s+/g, ' ')
    .replace(/^(?:[^\p{L}\p{N}(]+|[\p{L}\d] (?=\W|\p{Lu}))+/u, '') // the edge of the card or table, read as letters
    .replace(/\s[({\p{L}]{0,2}unit\W?[is]?\S*(?=\s|$)/u, ' (unit)')
    .replace(/\s*[({]\s*([\p{L}\d!¢]+)[^\p{L}]*(?:[s5]?[^\p{L}]*)$/u, (all, word) => {
      const found = [[/^[g38z9q¢][lz1]?$/i, 'g'], [/^m[li1!]$/i, 'ml'], [/^uni/i, 'unit'], [/^sach/i, 'sachet'], [/^rash/i, 'rasher'], [/^tsp/i, 'tsp'], [/^tbsp/i, 'tbsp'], [/^pack/i, 'pack'], [/^bunch/i, 'bunch']]
        .find(([looks]) => looks.test(word));
      if (!found) return all;
      unit = found[1];
      return '';
    })
    .replace(/(\s+\d{1,2}\s?[)}\]]?|\s\p{L}(?=\W*$)|[^\p{L}\p{N})½¼¾%])+$/gu, '').trim();
  return { name, unit };
}

/** Words, as { text, x0, y0, x1, y1, conf }, to rows, top to bottom, as { name, amount }. `amount` is null where none was
 *  found. A row of a table also has `ys`, the heights of its lines, and `table`, which boxes() needs. */
export function cardRows(found) {
  let words = found
    .filter(word => word.conf > 25 && /[\p{L}\p{N}½¼¾⅓⅔%¥]/u.test(word.text))
    .map(word => ({ ...word, x: (word.x0 + word.x1) / 2, y: (word.y0 + word.y1) / 2, height: word.y1 - word.y0 }));
  const height = middle(words.map(word => word.height));
  words = words.filter(word => word.height > height * 0.35 && word.height < height * 4);
  if (!words.length) return [];
  const slope = slopeOf(words, height);
  for (const word of words) word.y -= slope * word.x;

  // Rows, and in each the cells, which have a gap between them wider than a space
  const cells = groups(words, word => word.y, height * 0.35).flatMap(row => {
    const out = [];
    for (const word of row.sort((a, b) => a.x0 - b.x0)) {
      const last = out.at(-1);
      if (last && word.x0 - last.x1 < height * 0.9) {
        last.text += ` ${word.text}`;
        last.x1 = Math.max(last.x1, word.x1);
        last.ys.push(word.y);
      } else out.push({ text: word.text, x0: word.x0, x1: word.x1, ys: [word.y] });
    }
    return out;
  });
  for (const cell of cells) Object.assign(cell, { x: (cell.x0 + cell.x1) / 2, y: cell.ys.reduce((a, b) => a + b) / cell.ys.length });

  // The columns of amounts: places along the row where cells with numbers in line up
  const left = Math.min(...cells.map(cell => cell.x0));
  const numbers = cells.filter(cell => NUMBER.test(cell.text) && !ALLERGENS.test(cell.text) && cell.x0 > left + height * 4);
  const columns = groups(numbers, cell => cell.x, height * 1.2).filter(column => column.length >= Math.max(3, numbers.length * 0.12));
  if (!columns.length) return groups(cells, cell => cell.y, height * 0.35).map(row => row.sort((a, b) => a.x0 - b.x0).map(cell => cell.text).join(' ')).map(name => ({ name, amount: null }));

  const [first, second] = columns.map(column => middle(column.map(cell => cell.x)));
  const reach = second ? (second - first) / 2 : height * 6;
  const inFirst = cell => Math.abs(cell.x - first) < reach && cell.x0 > first - reach && (NUMBER.test(cell.text) || cell.x0 > first - height * 3);
  const amounts = [];
  for (const cell of cells.filter(inFirst).sort((a, b) => a.y - b.y)) {
    const last = amounts.at(-1);
    // "1 small" with "pack" under it
    if (last && !/\d/.test(cell.text) && !NUMBER.test(cell.text) && /\p{L}{3}/u.test(cell.text) && cell.y - last.bottom < height * 1.8) {
      last.text += ` ${cell.text}`;
      last.bottom = cell.y;
      last.y = (last.top + last.bottom) / 2;
    } else amounts.push({ text: cell.text, top: cell.y, bottom: cell.y, y: cell.y, names: [] });
  }
  const rows = [];
  const names = cells.filter(cell => !inFirst(cell) && cell.x < first - height && !ALLERGENS.test(cell.text));
  for (const cell of names) {
    const nearest = amounts.reduce((best, amount) => (Math.abs(amount.y - cell.y) < Math.abs((best?.y ?? Infinity) - cell.y) ? amount : best), null);
    // A name over two lines has its amount halfway down
    if (nearest && Math.abs(nearest.y - cell.y) < height * 1.05) nearest.names.push(cell);
    else rows.push({ y: cell.y, name: cell.text, amount: null, ys: [cell.y] });
  }
  for (const amount of amounts) {
    // Leaves out scraps of the rows above and below
    const longest = Math.max(...amount.names.map(cell => cell.text.length));
    const main = amount.names.find(cell => cell.text.length === longest);
    const kept = amount.names.filter(cell => Math.abs(cell.y - main.y) < height * 0.5 || cell.text.replace(/\P{L}/gu, '').length > 3);
    if (!kept.length) continue;
    const name = groups(kept, cell => cell.y, height * 0.35).flatMap(row => row.sort((a, b) => a.x0 - b.x0)).map(cell => cell.text).join(' ');
    rows.push({ y: amount.y, name, amount: amount.text, ys: kept.map(cell => cell.y) });
  }
  rows.sort((a, b) => a.y - b.y);
  // Two scraps of the same line
  for (let i = rows.length - 1; i > 0; i--) {
    const [above, row] = [rows[i - 1], rows[i]];
    if (row.y - above.y < height * 0.8 && (row.amount === null || above.amount === null)) rows.splice(row.amount === null && (above.amount !== null || row.name.length <= above.name.length) ? i : i - 1, 1);
  }

  // A gap the size of a row is a row that was missed. It has no name until it's read again
  const pitch = middle(rows.slice(1).map((row, i) => row.y - rows[i].y));
  for (let i = rows.length - 1; i > 0; i--) {
    const gap = (rows[i].y - rows[i - 1].y) / pitch;
    const y = (rows[i].y + rows[i - 1].y) / 2;
    if (gap > 1.75 && gap < 2.4) rows.splice(i, 0, { y, name: '', amount: null, ys: [y] });
  }

  // Only the list: from under its heading to the note or the nutrition table below it
  const headed = rows.findLastIndex(row => /^ingredi/i.test(row.name) && row.y < amounts[Math.min(3, amounts.length - 1)].y);
  const ended = rows.findIndex((row, i) => i > headed + 3 && AFTER.test(row.name));
  const table = { height, slope, left, wide: second ? reach * 0.95 : height * 4, column: columns[0].map(({ x, y }) => ({ x, y })) };
  return rows.slice(headed + 1, ended < 0 ? undefined : ended).map(row => ({ ...row, table }));
}

/** Where to read a row of a table again: its name, and its amount. `slope` is the slope of the text in them. */
export function boxes({ y, ys, amount, table: { height, slope, left, wide, column } }) {
  const near = [...column].sort((a, b) => Math.abs(a.y - y) - Math.abs(b.y - y)).slice(0, 3);
  const x = near.reduce((sum, cell) => sum + cell.x, 0) / near.length;
  const top = Math.min(...ys);
  const bottom = Math.max(...ys);
  const tilt = slope * (left + x - wide) / 2;
  const tall = height * (/\b(small|large|medium)\b/i.test(amount ?? '') ? 1.6 : 1);
  return {
    name: { x0: left - height * 0.5, x1: x - wide, y0: top + tilt - height * 0.95, y1: bottom + tilt + height * 0.95, slope, lines: bottom - top > height * 0.6 ? 2 : 1 },
    amount: { x0: x - wide, x1: x + wide, y0: y + slope * x - tall, y1: y + slope * x + tall, slope, lines: tall > height ? 2 : 1 },
  };
}

/** The rows that hold ingredients, once their names are read. Joins the rest of a name over two lines to its start, where neither line has an amount beside it. */
export function joinRows(rows) {
  const out = [];
  for (const row of rows) {
    if (AFTER.test(row.name)) break;
    if (!row.name || /^\P{L}*ingredients\P{L}*$/iu.test(row.name)) continue;
    const above = out.at(-1);
    if (above && row.amount === null && above.amount === null && row.y - above.y < row.table.height * 3 && (/^[({]/.test(row.name) || /\b(the|and|for|with|of)$/.test(above.name))) {
      Object.assign(above, { name: `${above.name} ${row.name}`, y: (above.y + row.y) / 2, ys: [...above.ys, ...row.ys] });
    } else out.push({ ...row });
  }
  return out;
}

const HEADER = /^\d\s?[pr]\b/i; // "Pantry  2P  3P  4P"

/** Rows as lines of text. A table's row may have `again`, a second reading of its amount. */
export const rowLines = rows => rows.map(({ name, amount, again, table }) => {
  if (!table) return name.replace(new RegExp(`^(\\d*)\\s?${HALF}(?=\\s)`), '$1½');
  const readings = [amount, again].filter(Boolean);
  const mended = readings.some(text => HEADER.test(text.trim())) ? null : readings.map(mendAmount).find(Boolean);
  const { name: clean, unit } = mendName(name);
  return [mended, mended && /^[\d.½]+$/.test(mended) ? unit : '', clean].filter(Boolean).join(' ');
}).filter(Boolean);
