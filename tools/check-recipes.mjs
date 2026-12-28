import test from 'node:test';
import assert from 'node:assert/strict';
import { parseIngredient, ingredientKey, shoppingList, formatAmount } from '../js/shared/ingredients.js';
import { recipeFromPage } from '../js/shared/recipe-page.js';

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

const page = data => `<html><script type="application/ld+json">{broken</script><script type="application/ld+json">${JSON.stringify(data)}</script></html>`;

test('reads a recipe website', () => {
  const found = recipeFromPage(page({ '@graph': [{ '@type': 'WebPage' }, {
    '@type': ['Recipe', 'NewsArticle'], name: 'Mac &amp; cheese', recipeYield: ['4', '4 servings'],
    recipeIngredient: ['300g macaroni', '&frac12; tsp mustard'],
    recipeInstructions: [{ '@type': 'HowToSection', itemListElement: [{ '@type': 'HowToStep', text: '<p>Boil it.</p>' }] }, { text: 'Bake.' }],
  }] }), 'https://www.example.com/mac');
  assert.equal(found.title, 'Mac & cheese');
  assert.equal(found.serves, 4);
  assert.deepEqual(found.source, { name: 'example.com', url: 'https://www.example.com/mac' });
  assert.deepEqual(found.parts[0].items.map(i => [i.name, i.amount, i.unit]), [['macaroni', 300, 'g'], ['mustard', 0.5, 'tsp']]);
  assert.deepEqual(found.method, ['Boil it.', 'Bake.']);
});

test('says when a page has no recipe', () => {
  assert.equal(recipeFromPage('<p>Hello</p>', 'https://example.com'), null);
  assert.equal(recipeFromPage(page({ '@type': 'Article', name: 'x' }), 'https://example.com'), null);
});
