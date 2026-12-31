// Recipe amounts are per serving. Keep one unit per ingredient so repeated meals add up.
export const tools = [
  "Microwave",
  "Rice cooker",
  "Induction cooktop",
  "Ninja Crispi",
  "Electric hotpot",
];
export const slots = ["Breakfast", "Lunch", "Dinner"];
export const units = {
  rice: "cup",
  pasta: "ounce",
  "shredded cheese": "ounce",
  "frozen meatballs": "ounce",
  "fully cooked chicken": "ounce",
  "chicken thighs": "ounce",
  "sirloin steak": "ounce",
  "fully cooked BBQ ribs": "ounce",
  "frozen fries": "ounce",
  "frozen chicken nuggets": "ounce",
  "frozen broccoli": "cup",
  "frozen fried rice": "cup",
  "frozen hash browns": "ounce",
  "frozen dumplings": "each",
  "frozen berries": "cup",
  "ready rice": "cup",
  "soy sauce": "teaspoon",
  "garlic powder": "teaspoon",
  "BBQ sauce": "tablespoon",
  "black beans": "cup",
  "frozen pizza rolls": "each",
  "frozen ravioli": "ounce",
  "instant noodles": "each",
  "frozen mac and cheese": "ounce",
  "frozen corn": "cup",
  salsa: "tablespoon",
  butter: "tablespoon",
  "frozen chicken strips": "ounce",
  "black-eyed peas": "cup",
  "rolled oats": "cup",
  "millet flour": "cup",
  cornmeal: "cup",
  spinach: "cup",
  "tomato sauce": "cup",
  milk: "cup",
  "mixed vegetables": "cup",
  "coconut milk": "cup",
  peanuts: "cup",
  gari: "cup",
  "instant rice": "cup",
  "peanut butter": "tablespoon",
  "tomato paste": "tablespoon",
  "palm oil": "tablespoon",
  oil: "teaspoon",
  ginger: "teaspoon",
  "curry powder": "teaspoon",
  cinnamon: "teaspoon",
  shito: "teaspoon",
  bread: "slice",
  tuna: "ounce",
  sardines: "ounce",
  chickpeas: "cup",
  "sorghum leaves": "each",
};
const dish = (id, title, period, device, minutes, ingredients, method, ghana = true) => ({
  id,
  title,
  period,
  device,
  minutes,
  ingredients,
  method,
  ghana,
});
// Weeknight additions share the same pantry, serving sizes and grocery units.
const easy = (id, title, period, device, minutes, ingredients, method, budget = true) => ({
  ...dish(id, title, period, device, minutes, ingredients, method, false),
  budget,
});
export const recipes = [
  dish(
    "tom-brown",
    "Millet & ginger porridge",
    "AM",
    4,
    12,
    { "millet flour": 0.25, ginger: 0.5, milk: 0.5 },
    "Mix the flour with a splash of cool water. Whisk it into a cup of simmering water with ginger. Stir until cooked and smooth, then add milk."
  ),
  dish(
    "rice-water",
    "Ghanaian rice water",
    "AM",
    1,
    35,
    { rice: 0.25, milk: 0.5, cinnamon: 0.25 },
    "Rinse rice. Use the porridge setting with water to the porridge mark. Stir the soft rice with milk and a pinch of cinnamon."
  ),
  dish(
    "bread",
    "Egg & pepper bread",
    "AM",
    2,
    10,
    { bread: 2, eggs: 2, tomatoes: 0.5, onions: 0.25, oil: 1 },
    "Soften chopped onion and tomato in oil. Add beaten eggs and fold until set. Tuck into warm bread."
  ),
  dish(
    "kelewele",
    "Quick kelewele & nuts",
    "AM",
    3,
    18,
    { plantains: 1, ginger: 0.5, oil: 1, "chili pepper": 0.25, peanuts: 0.25 },
    "Cube ripe plantain. Toss with oil, ginger and minced chili. Air fry in a single layer until golden, checking and tossing halfway. Scatter peanuts on top."
  ),
  dish(
    "hausa",
    "Spiced corn porridge",
    "AM",
    4,
    14,
    { cornmeal: 0.25, ginger: 0.25, milk: 0.5 },
    "Stir fine cornmeal into a cup of cold water. Add ginger and simmer, stirring until smooth and tender. Finish with milk."
  ),
  dish(
    "sweet",
    "Sweet potato & avocado",
    "AM",
    0,
    10,
    { "sweet potatoes": 1, avocado: 0.5 },
    "Pierce the potato and microwave on a plate, turning halfway until tender. Split and top with mashed avocado."
  ),
  dish(
    "oats",
    "Banana peanut oats",
    "AM",
    0,
    5,
    { "rolled oats": 0.5, bananas: 1, "peanut butter": 1, milk: 0.5 },
    "Mix oats, milk and half a cup of water in a large bowl. Microwave in short bursts until soft, stirring often. Fold in banana and peanut butter.",
    false
  ),
  dish(
    "toast",
    "Avocado toast",
    "AM",
    3,
    6,
    { bread: 2, avocado: 0.5, tomatoes: 0.5 },
    "Toast the bread on Air Fry, checking often. Top with mashed avocado and sliced tomato.",
    false
  ),
  dish(
    "eggs",
    "Spinach scramble",
    "AM",
    2,
    8,
    { spinach: 1, eggs: 2, onions: 0.25, oil: 1 },
    "Soften onion, wilt the spinach, then stir through beaten eggs until set.",
    false
  ),
  dish(
    "apple",
    "Apple cinnamon oats",
    "AM",
    0,
    6,
    { "rolled oats": 0.5, apples: 1, cinnamon: 0.25 },
    "Dice the apple. Combine with oats, cinnamon and a cup of water in a large bowl. Microwave in short bursts, stirring until soft.",
    false
  ),
  dish(
    "waakye",
    "Quick waakye",
    "PM",
    1,
    32,
    { rice: 0.5, "black-eyed peas": 0.5, "sorghum leaves": 1, shito: 1 },
    "Rinse rice and a food-grade waakye leaf. Add both to the cooker with water to the rice line. Stir in drained cooked peas. Run a rice cycle, remove the leaf and serve with shito."
  ),
  dish(
    "jollof",
    "Rice cooker jollof",
    "PM",
    1,
    35,
    {
      rice: 0.5,
      "tomato sauce": 0.25,
      "tomato paste": 1,
      onions: 0.25,
      ginger: 0.5,
      "curry powder": 0.5,
      oil: 1,
    },
    "Rinse rice. Stir tomato sauce, paste, finely diced onion, oil, ginger and curry into the cooking water, counting the sauce toward the liquid for your cooker. Run a rice cycle, rest and fluff."
  ),
  dish(
    "red",
    "Red red & plantain",
    "PM",
    2,
    25,
    { "black-eyed peas": 0.75, plantains: 1, onions: 0.25, "tomato sauce": 0.5, "palm oil": 1 },
    "Pan-brown sliced ripe plantain in palm oil and set aside. Soften onion in the same pan, reduce the tomato sauce and simmer with cooked peas. Serve together."
  ),
  dish(
    "beans",
    "Ghanaian bean stew",
    "PM",
    4,
    16,
    { "black-eyed peas": 1, onions: 0.25, "tomato sauce": 0.5, "palm oil": 1, gari: 0.25 },
    "Simmer diced onion and tomato sauce with palm oil and a splash of water. Stir in cooked peas and mash a few to thicken. Finish with gari."
  ),
  dish(
    "tomato",
    "Tomato stew & yam",
    "PM",
    4,
    28,
    { yam: 0.5, "tomato paste": 1, "tomato sauce": 0.5, onions: 0.5, ginger: 0.5, oil: 1 },
    "Boil peeled yam chunks until tender and drain. Set yam aside. Simmer chopped onion, ginger, paste and sauce with oil until thick. Spoon over the yam."
  ),
  dish(
    "spinach",
    "Spinach stew & plantain",
    "PM",
    2,
    22,
    { spinach: 2, plantains: 1, eggs: 1, onions: 0.25, "tomato sauce": 0.25, "palm oil": 1 },
    "Boil peeled plantain pieces until soft. Drain and set aside. Soften the onion in palm oil, reduce the tomato sauce, then stir in chopped spinach and beaten egg. Cook until set."
  ),
  dish(
    "gari",
    "Gari foto",
    "PM",
    2,
    12,
    { gari: 0.5, eggs: 1, tomatoes: 1, onions: 0.25, oil: 1 },
    "Sprinkle water over gari to soften. Fry chopped onion and tomato, then scramble in the egg until set. Fold in gari and warm through."
  ),
  dish(
    "yam",
    "Crispi yam & shito",
    "PM",
    3,
    22,
    { yam: 0.5, oil: 1, shito: 1, avocado: 0.5 },
    "Peel yam and slice into thin wedges. Toss with oil and air fry in one layer, turning until crisp and tender throughout. Serve with avocado and shito."
  ),
  dish(
    "gob3",
    "Beans, gari & avocado",
    "PM",
    0,
    7,
    { "black-eyed peas": 1, gari: 0.25, "palm oil": 1, avocado: 0.5 },
    "Warm cooked peas and palm oil in a vented microwave-safe bowl, stirring halfway. Top with gari and avocado."
  ),
  dish(
    "angwamo",
    "Onion oil rice",
    "PM",
    1,
    30,
    { rice: 0.5, onions: 0.5, oil: 2, sardines: 3 },
    "Add rinsed rice, finely sliced onions, oil and water to the rice line. Cook on the regular cycle. Fluff and top with canned sardines."
  ),
  dish(
    "nkate",
    "Quick groundnut soup",
    "PM",
    4,
    22,
    { "peanut butter": 2, "tomato sauce": 0.5, ginger: 0.5, onions: 0.25, "sweet potatoes": 1 },
    "Whisk peanut butter with warm water. Simmer with tomato sauce, chopped onion, ginger and diced sweet potato in two cups of water until cooked through."
  ),
  dish(
    "rice",
    "Tuna & shito rice",
    "PM",
    0,
    8,
    { "instant rice": 0.5, tuna: 3, shito: 1, "mixed vegetables": 0.5 },
    "Prepare instant rice in a bowl according to the packet. Microwave vegetables until cooked. Stir in drained canned tuna and shito."
  ),
  dish(
    "fried",
    "Vegetable fried rice",
    "PM",
    2,
    18,
    { "instant rice": 0.5, "mixed vegetables": 1, eggs: 1, oil: 1 },
    "Prepare rice as directed and set aside. Stir-fry vegetables, scramble in the egg until set, then toss through the rice.",
    false
  ),
  dish(
    "chick",
    "Crispy chickpea bowl",
    "PM",
    3,
    16,
    { chickpeas: 1, oil: 1, "curry powder": 0.5, tomatoes: 1 },
    "Dry drained cooked chickpeas, coat with oil and curry, and air fry until crisp, shaking often. Toss with diced tomatoes.",
    false
  ),
  dish(
    "coco",
    "Coconut vegetable rice",
    "PM",
    1,
    28,
    { rice: 0.5, "coconut milk": 0.25, "mixed vegetables": 0.5 },
    "Add rinsed rice, coconut milk and water to the rice line. Top with vegetables and run the regular rice cycle.",
    false
  ),
  dish(
    "spud",
    "Bean jacket potato",
    "PM",
    0,
    12,
    { "sweet potatoes": 1, "black-eyed peas": 0.5, "tomato sauce": 0.25 },
    "Pierce the potato and microwave on a plate until tender. Heat the cooked peas and sauce separately and spoon on top.",
    false
  ),
  dish(
    "soup",
    "Spinach chickpea pot",
    "PM",
    4,
    15,
    { chickpeas: 1, spinach: 1, "tomato sauce": 0.5, ginger: 0.5 },
    "Simmer drained cooked chickpeas with tomato sauce, ginger and half a cup of water. Stir in spinach to wilt.",
    false
  ),
  easy(
    "waffles",
    "Frozen waffles & banana",
    "AM",
    3,
    7,
    { "frozen waffles": 2, bananas: 1 },
    "Air fry the waffles in a single layer following the package directions. Top with sliced banana."
  ),
  easy(
    "hash",
    "Crispy hash brown bowl",
    "AM",
    3,
    15,
    { "frozen hash browns": 5, salsa: 2, "shredded cheese": 1 },
    "Air fry the hash browns according to the bag. Top the hot potatoes with cheese and salsa."
  ),
  easy(
    "burrito",
    "Egg & cheese breakfast wrap",
    "AM",
    2,
    9,
    { eggs: 2, tortillas: 1, "shredded cheese": 1, oil: 1 },
    "Scramble the eggs in a lightly oiled pan until set. Add the cheese, roll in a tortilla and brown seam side down."
  ),
  easy(
    "berry",
    "Frozen berry oats",
    "AM",
    0,
    6,
    { "rolled oats": 0.5, "frozen berries": 0.5, milk: 0.5 },
    "Cook berries following the package. Combine with oats, milk and a splash of water in a large bowl. Microwave in short bursts until the oats are soft."
  ),
  easy(
    "french",
    "Cinnamon French toast",
    "AM",
    2,
    12,
    { bread: 2, eggs: 1, milk: 0.25, cinnamon: 0.25, butter: 0.5 },
    "Beat the egg with milk and cinnamon. Dip the bread and pan-fry in butter until both sides are golden and the egg is cooked through."
  ),
  easy(
    "sandwich",
    "Peanut butter banana sandwich",
    "AM",
    2,
    5,
    { bread: 2, bananas: 1, "peanut butter": 1 },
    "Toast the bread in a dry skillet and sandwich sliced banana with peanut butter."
  ),
  easy(
    "egg-mug",
    "Cheesy egg mug",
    "AM",
    0,
    5,
    { eggs: 2, milk: 0.25, "shredded cheese": 1 },
    "Beat eggs and milk in a large microwave-safe mug. Microwave in 20-second bursts, stirring each time, until set throughout. Finish with cheese."
  ),
  easy(
    "oat-cooker",
    "Apple cinnamon rice cooker oats",
    "AM",
    1,
    20,
    { "rolled oats": 0.5, apples: 1, cinnamon: 0.25 },
    "Use the porridge setting with the water amount recommended for oats. Add diced apple and cinnamon, then stir before serving."
  ),
  easy(
    "egg-noodles",
    "Breakfast egg noodles",
    "AM",
    4,
    10,
    { "instant noodles": 1, eggs: 1, spinach: 0.5 },
    "Boil noodles with spinach. Stream in beaten egg while stirring, then simmer until the egg is fully set."
  ),
  easy(
    "freezer-rice",
    "Frozen fried rice bowl",
    "PM",
    0,
    7,
    { "frozen fried rice": 1.5, "frozen broccoli": 0.5 },
    "Microwave the fried rice and broccoli separately as directed on their bags. Stir together and check for cold spots."
  ),
  easy(
    "chicken-fried",
    "Chicken fried rice",
    "PM",
    2,
    15,
    {
      "ready rice": 1,
      "fully cooked chicken": 3,
      eggs: 1,
      "mixed vegetables": 0.5,
      "soy sauce": 1,
      oil: 1,
    },
    "Stir-fry the vegetables in oil. Push aside and scramble the egg until set. Toss with cooked rice, diced chicken and soy sauce until hot throughout."
  ),
  easy(
    "steak-fried",
    "Steak fried rice",
    "PM",
    2,
    22,
    { "sirloin steak": 4, "ready rice": 1, "mixed vegetables": 0.5, "soy sauce": 1, oil: 1 },
    "Sear steak in oil to 145°F and rest for 3 minutes before slicing. Stir-fry vegetables and cooked rice in the pan. Fold in soy sauce and steak.",
    false
  ),
  easy(
    "egg-fried",
    "Garlic egg fried rice",
    "PM",
    2,
    10,
    { "ready rice": 1, eggs: 2, "soy sauce": 1, "garlic powder": 0.25, oil: 1 },
    "Scramble eggs in oil until set. Stir in cooked rice, soy sauce and garlic powder. Toss until steaming and lightly crisp."
  ),
  easy(
    "ribs",
    "BBQ ribs & fries",
    "PM",
    3,
    25,
    { "fully cooked BBQ ribs": 8, "frozen fries": 5 },
    "Use fully cooked ribs labeled for air frying. Heat the fries and ribs in separate batches per their packages. Check the ribs are hot through the thickest part.",
    false
  ),
  easy(
    "rib-bowl",
    "BBQ rib rice bowl",
    "PM",
    0,
    10,
    { "fully cooked BBQ ribs": 6, "ready rice": 1, "frozen corn": 0.5 },
    "Microwave fully cooked ribs, rice and corn separately according to their packages. Pull the meat off the bones and spoon it over the rice and corn.",
    false
  ),
  easy(
    "steak",
    "Garlic butter steak & broccoli",
    "PM",
    2,
    22,
    { "sirloin steak": 6, butter: 1, "garlic powder": 0.5, "frozen broccoli": 1, oil: 1 },
    "Cook broccoli as directed and set aside. Sear steak in oil, basting with garlic butter near the end. Check for 145°F and rest 3 minutes before slicing.",
    false
  ),
  easy(
    "steak-wrap",
    "Steak & onion wraps",
    "PM",
    2,
    20,
    { "sirloin steak": 4, onions: 0.5, tortillas: 2, oil: 1, "shredded cheese": 1 },
    "Soften sliced onions and set aside. Sear steak in oil to 145°F. Rest 3 minutes, slice thinly and roll with cheese and onions in warm tortillas.",
    false
  ),
  easy(
    "bbq-chicken",
    "Crispi BBQ chicken thighs",
    "PM",
    3,
    27,
    { "chicken thighs": 6, "BBQ sauce": 2, "garlic powder": 0.5 },
    "Season boneless thighs with garlic. Air fry in a single layer, turning halfway. Brush with BBQ sauce near the end and check the thickest part reaches 165°F."
  ),
  easy(
    "strips",
    "Chicken tenders & fries",
    "PM",
    3,
    20,
    { "frozen chicken strips": 5, "frozen fries": 4 },
    "Use air-fryer-ready strips and fries. Cook in batches per each package. Check the centers of the strips reach 165°F."
  ),
  easy(
    "nuggets",
    "Crispy nugget wraps",
    "PM",
    3,
    15,
    { "frozen chicken nuggets": 4, tortillas: 2, "BBQ sauce": 1 },
    "Air fry nuggets as directed until they reach 165°F. Cut in half and tuck into tortillas with BBQ sauce."
  ),
  easy(
    "chicken-rice",
    "One-pot chicken & rice",
    "PM",
    1,
    28,
    { rice: 0.5, "fully cooked chicken": 3, "mixed vegetables": 0.5, "garlic powder": 0.25 },
    "Add rinsed rice and water to the rice line. Top with vegetables, diced cooked chicken and garlic powder. Run a rice cycle and check the chicken reaches 165°F before fluffing."
  ),
  easy(
    "chicken-quesadilla",
    "Chicken quesadilla",
    "PM",
    2,
    12,
    { tortillas: 2, "fully cooked chicken": 3, "shredded cheese": 1.5, salsa: 1 },
    "Warm shredded chicken until steaming. Layer with cheese between tortillas, toast both sides in a skillet, then cut into wedges and serve with salsa."
  ),
  easy(
    "pasta",
    "Tomato spaghetti",
    "PM",
    4,
    15,
    { pasta: 3, "tomato sauce": 0.5, "garlic powder": 0.25 },
    "Boil spaghetti until tender. Drain all but a splash of cooking water, stir in tomato sauce and garlic and simmer for two minutes."
  ),
  easy(
    "meatball-pasta",
    "Spaghetti & frozen meatballs",
    "PM",
    4,
    25,
    { pasta: 3, "frozen meatballs": 4, "tomato sauce": 0.75 },
    "Boil and drain the pasta. Use fully cooked frozen meatballs and simmer them in the sauce according to the package until hot throughout. Toss with pasta."
  ),
  easy(
    "chicken-pasta",
    "Creamy chicken pasta",
    "PM",
    2,
    20,
    { pasta: 3, "fully cooked chicken": 3, milk: 0.25, "shredded cheese": 1, spinach: 1 },
    "Boil and drain pasta. Heat chicken, milk and spinach gently in the same pot. When the chicken is hot throughout, stir in the cheese off the heat and toss with pasta."
  ),
  easy(
    "buttered",
    "Garlic butter noodles",
    "PM",
    4,
    14,
    { pasta: 3, butter: 1, "garlic powder": 0.5, spinach: 1 },
    "Boil the pasta. Stir in spinach for the last minute. Drain, saving a spoon of cooking water, then toss with butter and garlic."
  ),
  easy(
    "ravioli",
    "Frozen ravioli marinara",
    "PM",
    4,
    12,
    { "frozen ravioli": 6, "tomato sauce": 0.5 },
    "Boil frozen ravioli according to the bag, then drain. Warm the sauce in the same pot and gently fold the ravioli back in."
  ),
  easy(
    "mac",
    "Frozen mac & broccoli",
    "PM",
    0,
    9,
    { "frozen mac and cheese": 8, "frozen broccoli": 0.5 },
    "Microwave each item according to its package, including standing time. Stir the broccoli into the mac and cheese."
  ),
  easy(
    "pizza",
    "Pizza rolls & corn",
    "PM",
    3,
    14,
    { "frozen pizza rolls": 8, "frozen corn": 0.5 },
    "Use air-fryer-ready pizza rolls and corn. Air fry the corn in an approved solid tray and the rolls separately per package directions. Let the filling cool before eating."
  ),
  easy(
    "dumplings",
    "Dumpling noodle soup",
    "PM",
    4,
    14,
    { "frozen dumplings": 5, "instant noodles": 1, spinach: 1 },
    "Boil dumplings according to package directions. Add noodles for their cooking time, then wilt spinach into the broth."
  ),
  easy(
    "bean-rice",
    "Black bean burrito bowl",
    "PM",
    0,
    8,
    { "ready rice": 1, "black beans": 0.5, "frozen corn": 0.5, salsa: 2 },
    "Cook the corn as directed. Heat cooked rice and drained canned beans in a vented bowl. Mix with corn and spoon salsa over the top."
  ),
  easy(
    "tuna-pasta",
    "Tuna tomato pasta",
    "PM",
    4,
    15,
    { pasta: 3, tuna: 3, "tomato sauce": 0.5 },
    "Boil the pasta and drain. Simmer tomato sauce with drained canned tuna. Stir the pasta back in to coat."
  ),
  easy(
    "peanut-ramen",
    "Peanut butter ramen",
    "PM",
    4,
    9,
    { "instant noodles": 1, "peanut butter": 1, "soy sauce": 1, "mixed vegetables": 0.5 },
    "Cook the vegetables and noodles. Reserve a little broth before draining. Stir peanut butter and soy sauce into the broth and toss with noodles."
  ),
];

export const foods = [...new Set(recipes.flatMap((r) => Object.keys(r.ingredients)))].sort();
export const byId = new Map(recipes.map((r) => [r.id, r]));
export const defaults = {
  pantry: [],
  devices: [0, 1, 2, 3, 4],
  avoid: [],
  favorite: [],
  weeks: {},
  strict: false,
  ghana: false,
  style: "mixed",
};
export const blankWeek = {
  plan: Array(21).fill(""),
  locked: [],
  checked: [],
  extra: [],
  portions: 1,
  round: 0,
};
export const styles = {
  mixed: "Mixed favorites",
  budget: "Quick & budget-friendly",
  quick: "15 minutes or less",
  freezer: "Freezer meals",
  variety: "Beyond Ghanaian",
  ghana: "Ghanaian only",
};
export const menuStyle = (p) => (p.ghana ? "ghana" : p.style || "mixed");
function fitsStyle(r, style) {
  if (style === "ghana") return r.ghana;
  if (style === "variety") return !r.ghana;
  if (style === "quick") return r.minutes <= 15;
  if (style === "freezer") return Object.keys(r.ingredients).some((n) => n.startsWith("frozen "));
  if (style === "budget")
    return (
      r.minutes <= 15 &&
      (r.budget ||
        ["eggs", "oats", "fried", "apple", "gari", "gob3", "rice", "bread"].includes(r.id))
    );
  return true;
}
export function choices(p, slot) {
  return recipes.filter(
    (r) =>
      r.period === (slot % 3 ? "PM" : "AM") &&
      p.devices.includes(r.device) &&
      fitsStyle(r, menuStyle(p)) &&
      Object.keys(r.ingredients).every(
        (n) => !p.avoid.includes(n) && (!p.strict || p.pantry.includes(n))
      )
  );
}
export function generate(p, w) {
  const plan = w.plan.map((id, i) =>
    w.locked.includes(i) && choices(p, i).some((r) => r.id === id) ? id : ""
  );
  const uses = new Map();
  function count(id) {
    uses.set(id, (uses.get(id) || 0) + 1);
  }
  plan.filter(Boolean).forEach(count);
  for (let i = 0; i < 21; i++) {
    if (plan[i]) continue;
    const possible = choices(p, i);
    // Rotate the mix across days and meals. A strong pantry match can still win.
    const preferGhana = (i + Math.floor(i / 3) + w.round) % 5 < 3;
    const mixed = menuStyle(p) === "mixed";
    const ranked = possible
      .map((r, k) => {
        const names = Object.keys(r.ingredients);
        const match = names.filter((n) => p.pantry.includes(n)).length / names.length;
        const sameDay = plan.slice(i - (i % 3), i - (i % 3) + 3).includes(r.id);
        const noise = ((k * 71 + (w.round + 1) * 43 + i * 29) % 103) / 103;
        return {
          id: r.id,
          score:
            match * 5 +
            Number(mixed && r.ghana === preferGhana) * 1.35 +
            Number(p.favorite.includes(r.id)) * 2 -
            3 * (uses.get(r.id) || 0) -
            10 * Number(sameDay) +
            noise,
        };
      })
      .sort((a, b) => b.score - a.score);
    if (ranked[0]) {
      plan[i] = ranked[0].id;
      count(plan[i]);
    }
  }
  return plan;
}
export function shopping(p, w) {
  const amounts = new Map();
  for (const id of w.plan) {
    const r = byId.get(id);
    if (r)
      for (const [name, qty] of Object.entries(r.ingredients)) {
        if (!p.pantry.includes(name))
          amounts.set(name, (amounts.get(name) || 0) + qty * w.portions);
      }
  }
  const manual = w.extra.filter(
    (x) => !amounts.has(x.name) || (units[x.name] || "each") !== x.unit
  );
  for (const x of w.extra) {
    if (!manual.includes(x)) amounts.set(x.name, amounts.get(x.name) + x.quantity);
  }
  return [...amounts]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([name, quantity]) => ({ name, quantity, unit: units[name] || "each" }))
    .concat(manual);
}
export const amount = ({ quantity, unit }) =>
  quantity + (unit === "each" ? "" : " " + unit + (quantity > 1 ? "s" : ""));
