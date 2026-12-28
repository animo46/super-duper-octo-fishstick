// Puts the shopping list in the order of a walk round the shop.

// Checked from the top, so "chicken stock" and "tomato paste" are found before "chicken" and "tomato"
const AISLES = [
  [5, 'stock|paste|puree|purée|tinned|tin|dried|ground|powder|seeds?|sauce|vinegar|oil|flour|sugar|honey|jam|jelly|mustard|ketchup|mayonnaise|salt|seasoning|spice|coconut milk|chopped tomatoes|passata'],
  [6, 'frozen|ice cream'],
  [2, 'chicken|beef|pork|lamb|turkey|duck|bacon|ham|sausages?|chorizo|mince|steaks?|pancetta|salmon|cod|haddock|tuna|prawns?|fish|basa|whiting|tilapia|mackerel'],
  [3, 'milk|butter|cream|crème|yoghurt|yogurt|cheese|cheddar|mozzarella|parmesan|feta|halloumi|paneer|eggs?|tofu|hummus'],
  [4, 'bread|buns?|rolls?|naans?|wraps?|tortillas?|pittas?|baguettes?|ciabattas?|brioche'],
  [5, 'rice|pasta|spaghetti|macaroni|noodles?|orzo|couscous|quinoa|lentils?|chickpeas|beans|breadcrumbs|oats|stuffing|nuts|almonds|cashews|peanuts|paprika|cumin|turmeric|masala|oregano|pepper corns|cornflour'],
].map(([place, words]) => [place, new RegExp(`(^|\\W)(${words})(\\W|$)`, 'i')]);

const FRESH = /(^|\W)(green beans|fine beans|butternut|butterhead|spring onions?|bell peppers?|fresh)(\W|$)/i;

export const AISLE_NAMES = ['', 'Fruit and veg', 'Meat and fish', 'Chilled', 'Bakery', 'Cupboard', 'Frozen'];

/** Where in the shop, as a place in AISLE_NAMES. Anything not known goes with fruit and veg. */
export const aisle = name => (FRESH.test(name) ? 1 : AISLES.find(([, words]) => words.test(name))?.[0] ?? 1);

export const byAisle = (a, b) => aisle(a.name) - aisle(b.name) || a.name.localeCompare(b.name, 'en-GB', { sensitivity: 'base' });
