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
};
export const blankWeek = {
  plan: Array(21).fill(""),
  locked: [],
  checked: [],
  extra: [],
  portions: 1,
  round: 0,
};
export function choices(p, slot) {
  return recipes.filter(
    (r) =>
      r.period === (slot % 3 ? "PM" : "AM") &&
      p.devices.includes(r.device) &&
      (!p.ghana || r.ghana) &&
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
            Number(r.ghana) * 1.35 +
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
