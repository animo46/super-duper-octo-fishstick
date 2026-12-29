import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { aisle } from '../js/shared/aisles.js';
import { parseIngredient, ingredientKey, shoppingList, formatAmount } from '../js/shared/ingredients.js';
import { categoriesIn, categoriesOf } from '../js/shared/categories.js';
import { ordered, search, suggestions, using } from '../js/shared/find-recipes.js';
import { backupText, favouritesFromBackup, merged, recipesFromBackup } from '../js/shared/backup.js';
import { boxes, cardRows, joinRows, mendAmount, mendName, rowLines } from '../js/shared/card-lines.js';
import { batches, stillToBuy } from '../js/shared/shop-text.js';
import { recipeFromText } from '../js/shared/recipe-text.js';

test('reads written ingredients', () => {
  const cases = {
    '2 tbsp olive oil': ['olive oil', 2, 'tbsp', ''],
    '400g new potatoes, halved': ['new potatoes', 400, 'g', 'halved'],
    '1½ tsp smoked paprika': ['smoked paprika', 1.5, 'tsp', ''],
    '½ lemon': ['lemon', 0.5, '', ''],
    '1 1/2 cups rice': ['rice', 1.5, 'cup', ''],
    '1/2 red onion': ['red onion', 0.5, '', ''],
    '2-3 garlic cloves': ['garlic cloves', 3, '', ''],
    '2 x 400g tins chopped tomatoes': ['chopped tomatoes', 2, 'tin', '400g each'],
    '150g natural yoghurt (optional)': ['natural yoghurt', 150, 'g', 'optional'],
    'a pinch of salt': ['salt', 1, 'pinch', ''],
    'handful of coriander': ['coriander', 1, 'handful', ''],
    'salt and pepper': ['salt and pepper', null, '', ''],
    '1 bunch of mint': ['mint', 1, 'bunch', ''],
    '• 1.5 kg beef brisket': ['beef brisket', 1.5, 'kg', ''],
    '2 unit(s) Garlic Clove': ['Garlic Clove', 2, '', ''], // how HelloFresh writes them
    '1 sachet(s) Mixed Herbs': ['Mixed Herbs', 1, 'sachet', ''],
    '15 milliliter(s) Cider Vinegar': ['Cider Vinegar', 15, 'ml', ''],
    'Natural yoghurt (80g)': ['Natural yoghurt', 80, 'g', ''], // how Gousto writes them
    'Tomato x2': ['Tomato', 2, '', ''],
    '1 80g natural yoghurt': ['natural yoghurt', 80, 'g', ''],
    '1 tbsp Olive Oil for the Dressing': ['Olive Oil', 1, 'tbsp', 'for the Dressing'],
    '3 large eggs': ['large eggs', 3, '', ''],
  };
  for (const [text, [name, amount, unit, note]] of Object.entries(cases)) {
    assert.deepEqual(parseIngredient(text), { name, amount, unit, note }, text);
  }
});

test('knows one thing from its plural', () => {
  for (const [a, b] of [['Red onions', 'red onion'], ['Tomatoes', 'tomato'], ['Bay leaves', 'bay leaf'], ['Radishes', 'radish'], ['Cherries', 'cherry']]) {
    assert.equal(ingredientKey(a), ingredientKey(b));
  }
  for (const name of ['couscous', 'hummus', 'asparagus', 'watercress']) assert.equal(ingredientKey(name), name);
  assert.notEqual(ingredientKey('red onion'), ingredientKey('spring onion'));
});

const recipe = (title, serves, ...items) => ({ title, serves, parts: [{ name: '', items: items.map(parseIngredient) }] });
const entry = (list, name) => list.find(e => e.key === ingredientKey(name));
const written = e => e.amounts.map(formatAmount);

test('adds the week up', () => {
  const list = shoppingList([
    { recipe: recipe('Tikka', 2, '1 red onion', '400g potatoes', '1 tbsp oil', 'salt'), people: 2 },
    { recipe: recipe('Chilli', 4, '4 red onions', '700g potatoes', '2 tsp oil', 'salt'), people: 2 },
  ]);
  assert.equal(list.length, 4);
  assert.deepEqual(written(entry(list, 'red onion')), ['3']);
  assert.deepEqual(entry(list, 'red onion').from, ['Tikka', 'Chilli']);
  assert.deepEqual(written(entry(list, 'potatoes')), ['750 g']);
  assert.deepEqual(written(entry(list, 'oil')), ['1⅓ tbsp']);
  assert.deepEqual(entry(list, 'salt').amounts, []);
});

test('keeps amounts apart that cannot be added', () => {
  const list = shoppingList([{ recipe: recipe('A', 2, '2 onions', '100g onions', '900g flour', '600g flour'), people: 2 }]);
  assert.deepEqual(written(entry(list, 'onion')), ['2', '100 g']);
  assert.deepEqual(written(entry(list, 'flour')), ['1.5 kg']);
});

test('a recipe that does not say how many it serves is used as written', () => {
  const list = shoppingList([{ recipe: recipe('A', null, '2 eggs'), people: 4 }]);
  assert.deepEqual(written(entry(list, 'eggs')), ['2']);
});

const read = text => {
  const { title, parts, method } = recipeFromText(text);
  return { title, method, parts: parts.map(({ name, items }) => [name, ...items.map(i => [formatAmount(i), i.name].filter(Boolean).join(' '))]) };
};

test('reads text with the parts of the dish', () => {
  assert.deepEqual(read(`Chicken tikka traybake
Serves 4
Ingredients
320g chicken thighs
2 tbsp tikka paste
For the mint yoghurt sauce:
• 150g natural yoghurt
• Salt
Method
1
Heat the oven.
Nutrition per serving
500 kcal`), {
    title: 'Chicken tikka traybake',
    parts: [['', '320 g chicken thighs', '2 tbsp tikka paste'], ['Mint yoghurt sauce', '150 g natural yoghurt', 'Salt']],
    method: ['Heat the oven.'],
  });
});

test('reads the text of a HelloFresh page, with amounts on the line before', () => {
  assert.deepEqual(read(`Ingredients
serving amount
2
3
4
450 grams
Potatoes
2 unit(s)
Burger Buns
(
Contains:
Wheat
May be present:
Egg, Milk
)
15 milliliter(s)
Cider Vinegar
Not included in your delivery
¼ tsp
Salt for the Breadcrumbs
Nutrition Values
per serving`).parts, [
    ['', '450 g Potatoes', '2 Burger Buns', '15 ml Cider Vinegar'],
    ['From your cupboard', '¼ tsp Salt'],
  ]);
});

test('reads the rows of a card, taking the column for two people', () => {
  assert.deepEqual(read(`Ingredients
2P 3P 4P
Potatoes** 450g 700g 900g
Red Onion** 1 1 2
Tikka Paste 1 sachet 1 sachet 2 sachets
Chicken Stock Paste 10) 10g 15g 20g`).parts, [['', '450 g Potatoes', '1 Red Onion', '1 sachet Tikka Paste', '10 g Chicken Stock Paste']]);
});

test('reads a card whose amounts are in a column after the names', () => {
  assert.deepEqual(read(`Ingredients
Potatoes
Red Onion
Tikka Paste
450g
1
1 sachet`).parts, [['', '450 g Potatoes', '1 Red Onion', '1 sachet Tikka Paste']]);
});

test('reads a plain list, with or without a title', () => {
  assert.deepEqual(read('2 eggs\n100g flour').parts, [['', '2 eggs', '100 g flour']]);
  assert.deepEqual(read('Pancakes\n2 eggs\n100g flour\nSalt'), { title: 'Pancakes', parts: [['', '2 eggs', '100 g flour', 'Salt']], method: [] });
  assert.deepEqual(read(''), { title: '', parts: [], method: [] });
});

test('knows the aisle', () => {
  for (const [name, place] of [['Red onions', 1], ['Green beans', 1], ['Chicken thighs', 2], ['Chicken stock paste', 5], ['Natural yoghurt', 3],
    ['Burger buns', 4], ['Tomato', 1], ['Tomato paste', 5], ['Kidney beans', 5], ['Butternut squash', 1], ['Eggs', 3], ['Aubergine', 1]]) {
    assert.equal(aisle(name), place, name);
  }
});

test('every file of the app is kept for offline use', () => {
  const root = new URL('../', import.meta.url);
  const shell = [...readFileSync(new URL('sw.js', root), 'utf8').matchAll(/^  '(.+)',$/gm)].map(([, file]) => file);
  for (const file of shell) assert.ok(existsSync(new URL(file, root)), `${file} is missing`);
  for (const folder of ['js', 'css', 'fonts', 'images']) {
    for (const file of readdirSync(new URL(folder, root), { recursive: true })) {
      if (/\.\w+$/.test(file)) assert.ok(shell.includes(`${folder}/${file}`), `${folder}/${file} is not in SHELL`);
    }
  }
});

test('exports and imports every detail', () => {
  const full = {
    id: 'a-1', changed: 5, title: 'Tikka', source: { name: 'HelloFresh', url: 'https://example.com/' }, serves: 2,
    parts: [{ name: 'Sauce', items: [parseIngredient('150g natural yoghurt, chilled'), parseIngredient('salt')] }], method: ['Heat the oven.'],
  };
  assert.deepEqual(recipesFromBackup(backupText([full])), [full]);
});

test('refuses what is not a backup, and drops broken recipes', () => {
  for (const bad of ['', 'hello', '[]', 'null', '{"recipes":[]}']) assert.equal(recipesFromBackup(bad), null);
  assert.deepEqual(recipesFromBackup(backupText([null, { id: 'a' }, { id: 'b', title: 'x', parts: 'y' }])), []);
});

test('an import adds, keeps the newer copy and removes nothing', () => {
  const at = (id, changed) => ({ id, changed });
  const { recipes, added, updated } = merged([at('a', 5), at('b', 5), at('c', 5)], [at('a', 9), at('b', 2), at('d', 1)]);
  assert.deepEqual(recipes, [at('a', 9), at('b', 5), at('c', 5), at('d', 1)]);
  assert.deepEqual([added, updated], [1, 1]);
});

test('keeps categories and favourites through an export', () => {
  const recipe = { id: 'a', changed: 1, title: 'Pie', source: { name: 'Other', url: null }, serves: 2, parts: [{ name: '', items: [parseIngredient('salt')] }], categories: ['Sunday'], method: [] };
  const file = backupText([recipe], ['a']);
  assert.deepEqual(recipesFromBackup(file), [recipe]);
  assert.deepEqual(favouritesFromBackup(file), ['a']);
  assert.deepEqual(favouritesFromBackup('{"format":"recipes-backup","version":1,"recipes":[]}'), []);
  assert.deepEqual(favouritesFromBackup('nonsense'), []);
  // A corrected copy from elsewhere doesn't undo the categories chosen here
  const { categories, ...plain } = recipe;
  assert.deepEqual(merged([recipe], [{ ...plain, changed: 2 }]).recipes[0].categories, categories);
});

test('guesses the kind of dish from its name', () => {
  for (const [title, kind] of [['Cauliflower Cheese with Salad', 'Bakes and pies'], ['Pav Bhaji with Chilli Brioche', 'Curries'], ['Roasted Cauliflower with Lentil Dal', 'Curries'],
    ['Three-Bean Chilli', 'Mexican'], ['Macaroni Cheese', 'Pasta and gnocchi'], ['Peanut Tofu Pad Thai', 'Rice and noodles'], ['Kids’ Fish Finger Wraps', 'Children’s food'], ['Seared Steak', undefined]]) {
    assert.equal(categoriesOf({ title })[0], kind, title);
  }
  assert.deepEqual(categoriesOf({ title: 'Lentil Dal', categories: [] }), []); // unticked by hand
  assert.deepEqual(categoriesIn([{ title: 'Penne' }, { title: 'x', categories: ['Sunday'] }, { title: 'Dal' }]), ['Curries', 'Pasta and gnocchi', 'Sunday']);
});

const book = [['Pea Risotto', 'peas', 'crème fraîche'], ['Pad Thai', 'roasted peanuts', 'sweet potatoes', '2 eggs'], ['Veggie Pie', 'peas']]
  .map(([title, ...items]) => ({ id: title, title, source: { name: 'Gousto' }, parts: [{ name: '', items: items.map(parseIngredient) }, { name: 'From your cupboard', items: [parseIngredient('salt')] }] }));
const titles = recipes => recipes.map(({ title }) => title);

test('finds recipes from the start of any word', () => {
  assert.deepEqual(titles(search(book, 'pea')), ['Pea Risotto', 'Pad Thai', 'Veggie Pie']);
  assert.deepEqual(titles(search(book, 'egg')), ['Pad Thai']); // not "veggie"
  for (const typed of ['creme fr', 'CRÈME', 'peas risotto']) assert.deepEqual(titles(search(book, typed)), ['Pea Risotto'], typed);
  for (const typed of ['potato', 'potatoe', 'potatoes', 'gousto thai']) assert.deepEqual(titles(search(book, typed)), ['Pad Thai'], typed);
  assert.equal(search(book, '').length, 3);
  assert.deepEqual(titles(using(book, 'Peas')), ['Pea Risotto', 'Veggie Pie']);
});

test('suggests categories, ingredients and recipes', () => {
  assert.deepEqual(suggestions(book, 'pea').map(({ kind, name, count }) => [kind, name, count]), [['ingredient', 'peas', 2], ['ingredient', 'roasted peanuts', 1], ['recipe', 'Pea Risotto', undefined]]);
  assert.deepEqual(suggestions(book, 'pie').map(({ kind }) => kind), ['category', 'recipe']);
  for (const typed of ['', ' ', 'salt', 'xyz']) assert.deepEqual(suggestions(book, typed), [], typed); // nobody looks for salt
});

test('sorts the recipes', () => {
  assert.deepEqual(titles(ordered(book, 'name')), ['Pad Thai', 'Pea Risotto', 'Veggie Pie']);
  assert.deepEqual(titles(ordered(book, 'newest')), ['Veggie Pie', 'Pad Thai', 'Pea Risotto']);
  assert.deepEqual(titles(ordered(book, 'favourites', ['Veggie Pie'])), ['Veggie Pie', 'Pad Thai', 'Pea Risotto']);
  assert.deepEqual(titles(ordered(book, 'fewest')), ['Veggie Pie', 'Pea Risotto', 'Pad Thai']);
});

test('copies what is still to buy, a name to a line', () => {
  const list = [{ key: 'cherry tomato', name: 'cherry tomatoes' }, { key: 'salt', name: 'Salt' }, { key: 'feta', name: 'Feta' }];
  assert.deepEqual(stillToBuy(list, ['kitchen roll', 'Feta ', 'bin bags'], ['salt', 'extra:bin bags']), ['Cherry tomatoes', 'Feta', 'Kitchen roll']);
  assert.deepEqual(stillToBuy([], [], []), []);
  const many = Array.from({ length: 61 }, (_, i) => `Thing ${i}`);
  assert.deepEqual(batches(many).map(text => text.split('\n').length), [60, 1]);
  assert.deepEqual(batches([]), []);
});

test('puts right what a photo of a card misreads', () => {
  for (const [read, meant] of [['450', '450'], ['1% tsp', '1½ tsp'], ['1%2tsp', '1½tsp'], ['Va', '½'], ['03', '0.3'], ['so', '50'], ['l1sachet', '1 sachet'],
    ['4 sachet', '½ sachet'], ['4 sachets', '4 sachets'], ['4', '4'], ['24', '24'], ['1 small pack', '1 small pack'], ['oof Dish', null], ['=', null]]) {
    assert.equal(mendAmount(read), meant, read);
  }
  for (const [read, name, unit] of [['Potatoes** (g)', 'Potatoes', 'g'], ['‘Mature Cheddar Cheese (3) 7)"', 'Mature Cheddar Cheese', 'g'], ['Balsamic Glaze (mi) 14)', 'Balsamic Glaze', 'ml'],
    ['Baby Gem Lettuce (unitis))""', 'Baby Gem Lettuce', 'unit'], ['| : Double Cream 7)', 'Double Cream', ''], ['Salt for the Breadcrumbs*(tsp)', 'Salt for the Breadcrumbs', 'tsp']]) {
    assert.deepEqual(mendName(read), { name, unit }, read);
  }
});

test('reads the first column of a card photographed at a slant', () => {
  const words = [];
  const put = (text, x, y) => words.push({ text, conf: 90, x0: x, x1: x + text.length * 14, y0: y + x * 0.05, y1: y + x * 0.05 + 28 });
  put('Ingredients', 0, 0); put('2P', 500, 0); put('3P', 650, 0); put('4P', 800, 0);
  [['Potatoes', '450', '700', '900'], ['Garlic', '', '3', '4'], ['Mince', '240', '360', '480'], ['Cheese', '30', '40', '60'], ['Lettuce', '10', '20', '20']]
    .forEach(([name, ...amounts], i) => { put(name, 0, 60 * (i + 1)); amounts.forEach((amount, n) => amount && put(amount, 500 + 150 * n, 60 * (i + 1))); });
  put('*Not', 0, 360); put('Included', 70, 360);

  const rows = joinRows(cardRows(words));
  assert.deepEqual(rowLines(rows), ['450 Potatoes', 'Garlic', '240 Mince', '30 Cheese', '10 Lettuce']);
  // The missing amount is looked for in its own place
  const { amount } = boxes(rows[1]);
  assert.ok(amount.x0 < 500 && amount.x1 > 540 && amount.x1 < 650 && amount.y0 < 146 && amount.y1 > 172, JSON.stringify(amount));
});

test('keeps the size of a pack as a note', () => {
  assert.deepEqual(parseIngredient('1 small pack baking potato'), { name: 'baking potato', amount: 1, unit: 'pack', note: 'small' });
  assert.deepEqual(parseIngredient('2 large eggs'), { name: 'large eggs', amount: 2, unit: '', note: '' });
});
