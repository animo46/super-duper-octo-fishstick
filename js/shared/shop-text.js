// The shopping list as plain text for a supermarket's site: one thing per line, names only, because a search for
// "250 g cherry tomatoes" finds less than one for "Cherry tomatoes".

/** Sainsbury's multi-product search takes this many lines at a time. */
export const MOST = 60;

/** What's still to buy: the list's and the extras' names that aren't ticked, once each, in the list's order. */
export function stillToBuy(list, extras, ticked) {
  const names = [
    ...list.filter(entry => !ticked.includes(entry.key)).map(entry => entry.name),
    ...extras.filter(text => !ticked.includes(`extra:${text}`)),
  ].map(name => name.trim().replace(/\s+/g, ' ')).filter(Boolean).map(name => name[0].toUpperCase() + name.slice(1));
  return [...new Map(names.map(name => [name.toLowerCase(), name])).values()];
}

/** The names in groups of MOST, each as text to paste. */
export const batches = names => Array.from({ length: Math.ceil(names.length / MOST) }, (_, i) => names.slice(i * MOST, (i + 1) * MOST).join('\n'));
