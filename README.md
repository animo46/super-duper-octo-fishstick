# Recipes

A phone-first library of recipes: add them from paper cards or websites, pick the week's meals, and get one shopping
list. Plain HTML, CSS and ES modules, with no build step, no packages to install and no server. Everything is saved in the
browser, on that device only.

- Run it with `npm run serve` (http://localhost:8000).
- Check it with `npm run check-recipes`.
- When you add or change a file, update `SHELL` in `sw.js` (for new files) and bump `VERSION`.

| File | What it does |
| --- | --- |
| `js/app.js` | The screens |
| `js/shared/recipe-text.js` | Reads a recipe out of scanned or pasted text |
| `js/shared/photo.js` | Reads the text in a photo of a card, on the phone, with Tesseract (`vendor/tesseract`) |
| `js/shared/card-lines.js` | Puts the words found in a photo back into rows of ingredients and amounts |
| `js/shared/crop-box.js` | The box to drag around the ingredients in a photo |
| `js/shared/ingredients.js` | Reads a written ingredient ("2 tbsp olive oil") and adds up the shopping list |
| `js/shared/categories.js` | Which kind of dish a recipe is, guessed from its name until one is chosen |
| `js/shared/find-recipes.js` | Search, its suggestions, and sorting |
| `js/shared/shop-text.js` | The unticked shopping list as text to paste into Sainsbury’s |
| `js/shared/aisles.js` | Puts the list in shop order |
| `js/shared/backup.js` | Exports all the recipes as one file, and imports them |
| `js/shared/settings.js` | The settings, and `apply-settings.js` puts them on the page before it's drawn |
| `js/shared/store.js` | Saves everything in the browser |

Photos are read on the phone and never sent anywhere. The reader is about 5 MB, fetched the first time it's used.

A website can't fetch another site's page, so a link alone can't bring a recipe in: the text is pasted.

## A recipe

```js
{
  id: '…', changed: 1798470000000, // when it was last saved
  title: 'Chicken tikka traybake',
  source: { name: 'HelloFresh', url: null },
  serves: 2,
  parts: [{ name: 'Mint yoghurt sauce', items: [{ name: 'natural yoghurt', amount: 150, unit: 'g', note: '' }] }],
  categories: ['Bakes and pies'], // only once someone has chosen them; until then they're guessed from the title
  method: ['Heat the oven…'], // stored, but not shown in the app
}
```

`amount` is null where the recipe gives none ("salt"). `parts` has one entry with an empty name where a recipe isn't split.
