// Which kinds of dish a recipe is. Guessed from its name until someone chooses on the Edit screen.

// Checked from the top, so "Tex-Mex loaded wedges" is Mexican and "Mac and cheese with cauliflower" is pasta
const KINDS = [
  ['Curries', 'curry|curries|dal|dhal|daal|saag|bhaji|bhuna|korma|masala|tikka|balti|jalfrezi|biryani|katsu'],
  ['Mexican', 'tacos?|tostadas?|quesadillas?|enchiladas?|empanadas?|burritos?|fajitas?|nachos?|chilli|chili|tex-mex|mexican'],
  ['Pasta and gnocchi', 'pasta|gnocchi|spaghetti|linguine|tagliatelle|fettuccine|penne|rigatoni|farfalle|fusilli|orzo|ravioli|tortellini|tortelloni|macaroni|mac|lasagne|carbonara|bolognese'],
  ['Salads', 'salads?|slaw'],
  ['Burgers and potatoes', 'burgers?|fries|chips|wedges|loaded|jacket|hash'],
  ['Bakes and pies', 'pies?|hotpot|bake|traybake|gratin|crumble|cauliflower cheese|quiche|tart|casserole|toad'],
  ['Soups and stews', 'soup|stew|broth|ramen|laksa|tagine|goulash|ragu|ragù'],
  ['Rice and noodles', 'rice|risotto|noodles?|pad thai|stir[- ]fry|paella|bowl|couscous'],
  ['Brunch', 'brunch|breakfast|pancakes?|omelette|frittata|shakshuka'],
  ['Children’s food', 'kids?|children|childrens|toddlers?'],
].map(([name, words]) => [name, new RegExp(`(^|[^\\p{L}])(${words})([^\\p{L}]|$)`, 'iu')]);

export const CATEGORIES = KINDS.map(([name]) => name);

/** The kind of dish its name suggests, as a list with one category or none. */
export function guessed(title) {
  const [dish] = title.split(/\s+with\s+/i); // "Cauliflower Cheese with Salad" isn't a salad
  const kind = KINDS.find(([, words]) => words.test(dish)) ?? KINDS.find(([, words]) => words.test(title));
  return kind ? [kind[0]] : [];
}

/** A recipe's categories: the ones chosen for it, or a guess. */
export const categoriesOf = recipe => recipe.categories ?? guessed(recipe.title);

/** Every category that has a recipe: the app's own in their usual order, then any others by name. */
export function categoriesIn(recipes) {
  const used = new Set(recipes.flatMap(categoriesOf));
  const own = [...used].filter(name => !CATEGORIES.includes(name)).sort((a, b) => a.localeCompare(b, 'en-GB', { sensitivity: 'base' }));
  return [...CATEGORIES.filter(name => used.has(name)), ...own];
}
