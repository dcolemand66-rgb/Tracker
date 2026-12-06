// Ingredient tracker: decides whether a recipe ingredient is covered by
// something you already have (Inventory, or a ready garden item).
//
// It is deliberately forgiving about wording but careful about things that
// only look alike:
//   have     "1 yellow onion, diced" -> Onion        (just extra words)
//            "green onions"          -> Scallions    (same thing, other name)
//            "heavy cream"           -> Whipping Cream
//   similar  "chicken thighs"        -> Chicken Breast (same family, not the
//            "red onion"             -> Yellow Onion    same thing - confirm)
//   missing  "baking soda"           -> Baking Powder  (look alike, aren't)
//            "soy sauce"             -> Teriyaki Sauce
// "Similar" never counts as "have" until you confirm it, and a confirmed or
// rejected match is remembered.

const UNITS = new Set([
  'tsp', 'tbsp', 'tablespoon', 'teaspoon', 'cup', 'oz', 'ounce', 'lb', 'pound', 'gram', 'kg',
  'ml', 'liter', 'litre', 'clove', 'can', 'pinch', 'dash', 'slice', 'stick', 'bunch', 'head',
  'piece', 'package', 'pkg', 'jar', 'bottle', 'bag', 'box', 'sprig', 'handful', 'quart', 'qt',
  'pint', 'pt', 'gallon', 'gal', 'fl', 'inch', 'cm', 'tin', 'carton',
]);

// Words that don't change what the ingredient actually is.
const NOISE = new Set([
  'a', 'an', 'the', 'of', 'or', 'and', 'plus', 'to', 'for', 'into', 'in', 'at', 'with', 'without',
  'about', 'more', 'taste', 'needed', 'optional', 'divided', 'room', 'temperature', 'cut', 'cube',
  'fresh', 'freshly', 'large', 'small', 'medium', 'big', 'extra', 'virgin', 'ripe', 'raw',
  'organic', 'boneless', 'skinless', 'lean', 'plain', 'natural', 'pure', 'good', 'quality',
  'whole', 'thick', 'thin', 'fine', 'finely', 'coarse', 'coarsely', 'roughly', 'thinly', 'packed',
  'heaping', 'level', 'generous', 'chopped', 'diced', 'minced', 'sliced', 'grated', 'shredded',
  'crushed', 'peeled', 'cubed', 'halved', 'quartered', 'melted', 'softened', 'beaten', 'rinsed',
  'drained', 'trimmed', 'cooked', 'uncooked', 'washed', 'toasted', 'sifted', 'mashed', 'pitted',
  'seeded', 'deseeded', 'ground', 'low', 'fat', 'reduced', 'free', 'sodium', 'unsalted', 'salted',
  'sweetened', 'unsweetened', 'frozen', 'canned', 'dried', 'dry', 'kosher',
]);

// Plain shared words that must not make two things "similar" on their own
// ("soy sauce" and "teriyaki sauce" are both sauces, but not alike).
const GENERIC = new Set([
  'sauce', 'oil', 'powder', 'paste', 'juice', 'seed', 'broth', 'stock', 'flour', 'extract',
  'vinegar', 'mix', 'spice', 'blend', 'dressing', 'syrup', 'wine', 'bean', 'noodle', 'rice',
  'pepper', 'nut', 'cheese', 'milk', 'cream', 'butter', 'sugar',
]);

// Different names for the exact same thing. Left side is what we collapse
// to; right side are the ways it gets written (singular, lowercase).
const SAME = {
  scallion: ['green onion', 'spring onion', 'scallion'],
  cilantro: ['cilantro', 'fresh coriander', 'coriander leaf'],
  bellpepper: ['bell pepper', 'capsicum', 'sweet pepper'],
  blackpepper: ['black pepper', 'peppercorn', 'cracked pepper'],
  heavycream: ['heavy cream', 'heavy whipping cream', 'whipping cream', 'double cream', 'whip cream'],
  powderedsugar: ['powdered sugar', 'confectioners sugar', 'icing sugar'],
  brownsugar: ['brown sugar', 'light brown sugar', 'dark brown sugar'],
  bakingsoda: ['baking soda', 'bicarbonate of soda', 'bicarb soda', 'bicarb'],
  bakingpowder: ['baking powder'],
  flour: ['all purpose flour', 'plain flour', 'ap flour', 'white flour'],
  groundbeef: ['ground beef', 'minced beef', 'hamburger meat', 'hamburger', 'beef mince'],
  groundturkey: ['ground turkey', 'minced turkey'],
  groundpork: ['ground pork', 'minced pork'],
  groundchicken: ['ground chicken', 'minced chicken'],
  chickpea: ['chickpea', 'garbanzo bean', 'garbanzo'],
  zucchini: ['zucchini', 'courgette'],
  eggplant: ['eggplant', 'aubergine'],
  arugula: ['arugula', 'rocket'],
  shrimp: ['shrimp', 'prawn'],
  cornstarch: ['corn starch', 'cornstarch', 'cornflour'],
  chickenbroth: ['chicken broth', 'chicken stock', 'chicken bouillon'],
  beefbroth: ['beef broth', 'beef stock', 'beef bouillon'],
  vegbroth: ['vegetable broth', 'vegetable stock', 'veggie broth', 'veggie stock'],
  vegoil: ['vegetable oil', 'canola oil', 'cooking oil', 'salad oil'],
  oliveoil: ['olive oil'],
  pepperflakes: ['red pepper flake', 'crushed red pepper', 'chili flake', 'chilli flake', 'pepper flake'],
  parmesan: ['parmesan', 'parmigiano reggiano', 'parmigiano', 'parmesan cheese'],
  breadcrumb: ['bread crumb', 'breadcrumb', 'panko'],
  halfandhalf: ['half and half'],
  sweetpotato: ['sweet potato'],
  russetpotato: ['russet potato', 'baking potato'],
  redpotato: ['red potato', 'new potato'],
};

// Things that are their own ingredient even though they contain a common
// word ("coconut milk" is not milk). Collapsed to one token.
const COMPOUNDS = [
  'coconut milk', 'almond milk', 'oat milk', 'soy milk', 'condensed milk', 'evaporated milk',
  'peanut butter', 'almond butter', 'apple butter', 'cocoa powder', 'garlic powder',
  'onion powder', 'chili powder', 'chilli powder', 'curry powder', 'cayenne pepper',
  'white pepper', 'apple cider vinegar', 'white vinegar', 'balsamic vinegar',
  'red wine vinegar', 'rice vinegar', 'white wine', 'red wine', 'cooking wine', 'tomato sauce',
  'tomato paste', 'soy sauce', 'fish sauce', 'oyster sauce', 'hot sauce', 'bbq sauce',
  'worcestershire sauce', 'ice cream', 'sour cream', 'cream cheese', 'cottage cheese',
  'goat cheese', 'corn syrup', 'maple syrup', 'vanilla extract', 'almond extract',
  'lemon juice', 'lime juice', 'orange juice', 'sesame oil', 'coconut oil', 'peanut oil',
  'avocado oil', 'brown rice', 'white rice', 'basmati rice', 'jasmine rice', 'wild rice',
  'rice noodle', 'egg noodle', 'sun dried tomato', 'black bean', 'kidney bean',
  'pinto bean', 'green bean', 'white bean', 'navy bean', 'pine nut', 'sesame seed', 'chia seed',
  'sunflower seed', 'chicken breast', 'chicken thigh', 'chicken wing', 'chicken drumstick',
  'pork chop', 'pork shoulder', 'pork loin', 'beef chuck', 'flank steak', 'tomato paste',
  'baking chocolate', 'chocolate chip', 'graham cracker', 'garlic salt',
  'hot dog', 'italian sausage', 'chili pepper', 'chilli pepper',
  'jalapeno', 'serrano',
];

// Relations used only to suggest "similar": a specific thing -> the broader
// family it belongs to.
const FAMILY = {
  chickenbreast: 'chicken', chickenthigh: 'chicken', chickenwing: 'chicken',
  chickendrumstick: 'chicken', groundchicken: 'chicken',
  groundbeef: 'beef', beefchuck: 'beef', flanksteak: 'beef',
  groundturkey: 'turkey', groundpork: 'pork', porkchop: 'pork', porkshoulder: 'pork',
  porkloin: 'pork',
  sweetpotato: 'potato', russetpotato: 'potato', redpotato: 'potato',
  scallion: 'onion',
  bellpepper: 'pepper',
  chilipepper: 'pepper', chillipepper: 'pepper', jalapeno: 'pepper', serrano: 'pepper',
  creamcheese: 'cheese', cottagecheese: 'cheese', goatcheese: 'cheese', parmesan: 'cheese',
  cheddar: 'cheese', mozzarella: 'cheese', feta: 'cheese', swiss: 'cheese', provolone: 'cheese',
  brownsugar: 'sugar', powderedsugar: 'sugar',
  coconutmilk: 'milk', almondmilk: 'milk', oatmilk: 'milk', soymilk: 'milk',
  heavycream: 'cream', sourcream: 'cream', halfandhalf: 'cream',
  oliveoil: 'oil', vegoil: 'oil', sesameoil: 'oil', coconutoil: 'oil', peanutoil: 'oil',
  avocadooil: 'oil',
  whitevinegar: 'vinegar', applecidervinegar: 'vinegar', balsamicvinegar: 'vinegar',
  redwinevinegar: 'vinegar', ricevinegar: 'vinegar',
  brownrice: 'rice', whiterice: 'rice', basmatirice: 'rice', jasminerice: 'rice',
  chickenbroth: 'broth', beefbroth: 'broth', vegbroth: 'broth',
  blackbean: 'bean', kidneybean: 'bean', pintobean: 'bean', greenbean: 'bean',
  whitebean: 'bean', navybean: 'bean', chickpea: 'bean',
  peanutbutter: 'nutbutter', almondbutter: 'nutbutter',
};

function singular(w) {
  if (w.length <= 3) return w;
  if (w === 'leaves') return 'leaf';
  if (w === 'loaves') return 'loaf';
  if (w === 'halves') return 'half';
  if (w === 'knives') return 'knife';
  if (w.endsWith('ies') && w.length > 4) return w.slice(0, -3) + 'y';
  if (/(oes|sses|ches|shes|xes)$/.test(w)) return w.slice(0, -2);
  if (w.endsWith('s') && !w.endsWith('ss') && !w.endsWith('us') && !w.endsWith('is')) return w.slice(0, -1);
  return w;
}

// Build the phrase table once: [regex, replacement], longest phrases first so
// "light brown sugar" wins over "brown sugar".
const PHRASES = (() => {
  const list = [];
  Object.keys(SAME).forEach((canon) => {
    SAME[canon].forEach((alias) => list.push([alias.split(' ').map(singular).join(' '), canon]));
  });
  COMPOUNDS.forEach((c) => {
    const sing = c.split(' ').map(singular);
    list.push([sing.join(' '), sing.join('')]);
  });
  list.sort((a, b) => b[0].length - a[0].length);
  return list.map(([phrase, canon]) => [new RegExp(' ' + phrase + ' ', 'g'), ' ' + canon + ' ']);
})();

const cache = new Map();

// text -> { tokens: Set, fam: Set }
function parseName(text) {
  const key = String(text || '');
  const hit = cache.get(key);
  if (hit) return hit;

  let t = key.toLowerCase();
  t = t.replace(/\([^)]*\)/g, ' ');
  t = t.split(',')[0];
  t = t.split(/\bor\b/)[0];
  t = t.replace(/['’`]/g, '').replace(/&/g, ' and ').replace(/[-\/]/g, ' ');
  t = t.replace(/[^a-z\s]/g, ' ');
  const words = t.split(/\s+/).filter(Boolean).map(singular);

  let joined = ' ' + words.join(' ') + ' ';
  PHRASES.forEach(([re, rep]) => {
    joined = joined.replace(re, rep);
  });

  const all = joined.split(/\s+/).filter((w) => w.length > 1);
  let tokens = all.filter((w) => !UNITS.has(w) && !NOISE.has(w));
  // "ground cloves", "can" on its own etc: never end up with nothing.
  if (tokens.length === 0) tokens = all.filter((w) => !NOISE.has(w) || w === 'ground');
  if (tokens.length === 0) tokens = all;

  const set = new Set(tokens);
  // A lone "pepper" in a recipe or pantry means black pepper, not a vegetable.
  if (set.size === 1 && set.has('pepper')) {
    set.clear();
    set.add('blackpepper');
  }
  const fam = new Set();
  set.forEach((tok) => {
    if (FAMILY[tok]) fam.add(FAMILY[tok]);
  });
  const parsed = { tokens: set, fam };
  if (cache.size > 4000) cache.clear();
  cache.set(key, parsed);
  return parsed;
}

function isSubset(a, b) {
  for (const x of a) if (!b.has(x)) return false;
  return true;
}

// 3 = same thing, 2 = same thing with extra words, 1 = similar, 0 = unrelated
function relation(a, b) {
  if (a.tokens.size === 0 || b.tokens.size === 0) return 0;
  if (a.tokens.size === b.tokens.size && isSubset(a.tokens, b.tokens)) return 3;
  if (isSubset(a.tokens, b.tokens) || isSubset(b.tokens, a.tokens)) return 2;
  for (const t of a.tokens) {
    if (b.tokens.has(t) && !GENERIC.has(t)) return 1;
  }
  // A family word on one side that is literally a word on the other
  // ("chicken" vs chicken breast), or the same family on both sides.
  for (const f of a.fam) {
    if (b.tokens.has(f) || b.fam.has(f)) return 1;
  }
  for (const f of b.fam) {
    if (a.tokens.has(f)) return 1;
  }
  return 0;
}

// -> { status: 'have' | 'similar' | 'missing', item, via }
export function matchIngredient(ing, inventory, gardenItems) {
  const inv = inventory || [];

  // An explicit link you made always wins.
  if (ing.invItemId) {
    const linked = inv.find((i) => i.id === ing.invItemId);
    if (linked) return { status: 'have', item: linked, via: 'link' };
  }

  const rejected = new Set((ing.rejectedInv || []).map((s) => String(s).toLowerCase().trim()));
  const a = parseName(ing.text);

  let best = null;
  let bestScore = 0;
  inv.forEach((item) => {
    if (rejected.has(String(item.name || '').toLowerCase().trim())) return;
    const score = relation(a, parseName(item.name));
    if (score > bestScore) {
      best = item;
      bestScore = score;
    }
  });

  if (best && bestScore >= 2) return { status: 'have', item: best, via: 'match' };

  // Only ready or harvested garden items count as in hand.
  let gardenHit = null;
  let gardenScore = 0;
  (gardenItems || []).forEach((g) => {
    if (g.status !== 'ready' && g.status !== 'harvested') return;
    const score = relation(a, parseName(g.name));
    if (score > gardenScore) {
      gardenHit = g;
      gardenScore = score;
    }
  });
  if (gardenHit && gardenScore >= 2) return { status: 'have', item: gardenHit, via: 'garden' };

  if (best && bestScore === 1) return { status: 'similar', item: best, via: 'match' };
  return { status: 'missing', item: null, via: null };
}
