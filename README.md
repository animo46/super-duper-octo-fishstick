# Recipes

A phone-first library of recipes: add them from paper cards or websites, pick the week's meals, and get one shopping
list. Plain HTML, CSS and ES modules, with no build step and no dependencies.

- `js/shared/ingredients.js` reads a written ingredient ("2 tbsp olive oil") and adds up a shopping list.
- `js/shared/recipe-page.js` reads the recipe out of a website's HTML.
- `npm run check-recipes` checks both.

## A recipe

```js
{
  title: 'Chicken tikka traybake',
  source: { name: 'HelloFresh', url: null },
  serves: 2,
  parts: [{ name: 'Mint yoghurt sauce', items: [{ name: 'natural yoghurt', amount: 150, unit: 'g', note: '' }] }],
  method: ['Heat the oven…'], // stored, but not shown in the app
}
```

`amount` is null where the recipe gives none ("salt"). `parts` has one entry with an empty name where a recipe isn't split.
