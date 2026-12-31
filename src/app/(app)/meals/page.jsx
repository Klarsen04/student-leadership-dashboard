"use client";

import { useState, useRef } from "react";
import {
  ArrowLeftRight,
  ChevronLeft,
  ChevronRight,
  Heart,
  Pin,
  Plus,
  ShoppingBasket,
  Sparkles,
  X,
  Clipboard,
  Clock,
  Utensils,
} from "lucide-react";
import { useSyncedSetting } from "@/lib/synced-setting";
import { add, fmt, weeks, initial, current } from "@/lib/year/planner";
import {
  defaults,
  styles,
  menuStyle,
  blankWeek,
  byId,
  tools,
  slots,
  choices,
  foods,
  generate,
  shopping,
  units,
  amount,
} from "@/lib/meals";
import "./meals.css";

const kitchen = { key: "meal-planner-v1", fallback: defaults };
const toggle = (a, x) => (a.includes(x) ? a.filter((t) => t !== x) : [...a, x]);
const keyOf = (x) => [x.name, x.quantity, x.unit].join("|");
const short = (d) => fmt(d, { weekday: "short", day: "numeric", month: "short" });
const label = (n) => (n === "black-eyed peas" ? "black-eyed peas (cooked)" : n);
function Plate() {
  return (
    <svg className="plate" viewBox="0 0 260 190" aria-hidden="true">
      <g transform="rotate(-16 130 95)">
        <rect x="37" y="30" rx="8" width="180" height="140" fill="#d7c4ef" />
        {Array.from({ length: 12 }, (_, i) => (
          <path key={i} d={"M" + (44 + i * 15) + " 30v140"} stroke="#f6edff" strokeWidth="7" />
        ))}
        {Array.from({ length: 9 }, (_, i) => (
          <path
            key={i}
            d={"M37 " + (40 + i * 15) + "h180"}
            stroke="#fff"
            strokeWidth="7"
            opacity=".52"
          />
        ))}
      </g>
      <circle cx="134" cy="100" r="86" fill="#654b8126" />
      <circle cx="130" cy="94" r="86" fill="#fffef8" stroke="#825f9e" strokeWidth="2" />
      <circle cx="130" cy="94" r="75" fill="#fbefd8" stroke="#decca6" />
      <path d="M67 110Q51 69 92 37Q132 8 171 44Q185 82 153 99Q102 125 67 110" fill="#e47b3e" />
      {Array.from({ length: 52 }, (_, i) => (
        <ellipse
          key={i}
          cx={116 + Math.sin(i * 3.2) * Math.sqrt(i) * 6.6}
          cy={70 + Math.cos(i * 3.2) * Math.sqrt(i) * 5}
          rx="4"
          ry="1.8"
          transform={
            "rotate(" +
            i * 30 +
            " " +
            (116 + Math.sin(i * 3.2) * Math.sqrt(i) * 6.6) +
            " " +
            (70 + Math.cos(i * 3.2) * Math.sqrt(i) * 5) +
            ")"
          }
          fill={["#ffcd7e", "#ae4428", "#fdad52"][i % 3]}
        />
      ))}
      {[0, 1, 2, 3, 4].map((i) => (
        <g key={i} transform={"rotate(" + (-28 + i * 24) + " 130 94)"}>
          <ellipse
            cx="185"
            cy="94"
            rx="13"
            ry="17"
            fill="#f7ba50"
            stroke="#b76726"
            strokeWidth="2"
          />
          <path
            d="M182 85q9 8 2 17"
            stroke="#ca752e"
            fill="none"
            strokeWidth="4"
            strokeLinecap="round"
          />
        </g>
      ))}
      {Array.from({ length: 12 }, (_, i) => (
        <ellipse
          key={i}
          transform={"rotate(" + i * 30 + " 105 129)"}
          cx="119"
          cy="128"
          rx="15"
          ry="8"
          fill={["#477451", "#65935c", "#8aaa5e"][i % 3]}
        />
      ))}
      <path
        d="M105 111Q104 94 124 95Q151 88 150 112Q142 139 119 131Q96 136 105 111"
        fill="#fffef4"
      />
      <circle cx="128" cy="113" r="11" fill="#f6b02b" />
    </svg>
  );
}

export default function Meals() {
  const { value: p, setValue, hydrated, owner } = useSyncedSetting(kitchen);
  const [date, setDate] = useState(() => initial(current()));
  const [message, note] = useState("");
  const [query, setQuery] = useState("");
  const [pantrySearch, setPantrySearch] = useState("");
  const [active, setActive] = useState(null);
  const [shoppingNow, setShopping] = useState(false);
  const [link, setLink] = useState(null);
  const popup = useRef(null);
  const days = weeks(date, 1),
    start = days[0],
    w = p.weeks[start] || blankWeek;
  const groceries = shopping(p, w),
    remaining = groceries.filter((x) => !w.checked.includes(keyOf(x)));
  const lines = remaining.map((x) => x.name + " × " + amount(x)).join("\n");
  const filled = w.plan.filter(Boolean).length;
  const ineligible = w.plan.filter((id, i) => id && !choices(p, i).some((r) => r.id === id)).length;
  const selected = byId.get(w.plan[active]);
  const alternatives =
    active === null
      ? []
      : choices(p, active).filter(
          (r) =>
            r !== selected &&
            [r.title, tools[r.device], ...Object.keys(r.ingredients)]
              .join(" ")
              .toLowerCase()
              .includes(query.trim().toLowerCase())
        );
  const update = (change) => {
    setLink(null);
    note("");
    setValue({ ...p, ...change });
  };
  const patch = (change) => update({ weeks: { ...p.weeks, [start]: { ...w, ...change } } });
  function edit(i) {
    setQuery("");
    setActive(i);
    popup.current.showModal();
  }
  function replace(id) {
    patch({
      plan: w.plan.map((x, i) => (i === active ? id : x)),
      locked: w.locked.filter((i) => i !== active),
    });
    popup.current.close();
  }
  function plan() {
    const next = generate(p, w);
    if (!next.some(Boolean))
      return note("No matches yet. Choose another appliance or allow missing ingredients.");
    patch({
      plan: next,
      round: w.round + 1,
      locked: w.locked.filter((i) => next[i] === w.plan[i]),
    });
    note(
      next.includes("")
        ? "Some slots have no matches. Broaden your pantry or appliances."
        : "Your week is ready. Select any dish to see the recipe or swap it."
    );
  }
  async function send() {
    const snapshot = lines;
    setShopping(true);
    try {
      const res = await fetch("/api/groceries", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Leadora": "groceries" },
        body: JSON.stringify(remaining),
      });
      const result = await res.json();
      setLink({ ...result, snapshot, owner });
    } catch {
      setLink({ error: "Couldn’t connect. Copy your list or try again.", snapshot, owner });
    } finally {
      setShopping(false);
    }
  }
  if (!hydrated) return <p className="p-6">Opening your kitchen…</p>;
  return (
    <div className="kitchen">
      <header>
        <div>
          <div className="kicker">LEADORA &nbsp; / &nbsp; MY KITCHEN</div>
          <h1>What’s cooking?</h1>
          <p>Mix jollof nights with quick pasta, chicken fried rice and freezer favorites.</p>
          <div className="flexy">
            <a href="#pantry">My pantry · {p.pantry.length}</a>
            <a href="#groceries">
              <ShoppingBasket size={16} /> Groceries · {remaining.length}
            </a>
          </div>
        </div>
        <Plate />
      </header>
      <section>
        <div className="flexy spread">
          <div className="flexy">
            <button
              aria-label="Previous week"
              onClick={() => {
                setDate(add(date, -7));
                note("");
              }}
            >
              <ChevronLeft size={18} />
            </button>
            <h2>
              {fmt(start)}
              {start.slice(0, 4) !== days[6].slice(0, 4) ? ", " + start.slice(0, 4) : ""} –{" "}
              {fmt(days[6])}, {days[6].slice(0, 4)}
            </h2>
            <button
              aria-label="Next week"
              onClick={() => {
                setDate(add(date, 7));
                note("");
              }}
            >
              <ChevronRight size={18} />
            </button>
          </div>
          <div className="flexy">
            <input
              type="date"
              aria-label="Jump to week"
              value={date}
              onChange={(e) => {
                if (e.target.value) {
                  setDate(e.target.value);
                  note("");
                }
              }}
            />
            <select
              value={w.portions}
              aria-label="Servings per meal"
              onChange={(e) => patch({ portions: Number(e.target.value) })}
            >
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <option key={n} value={n}>
                  {n} serving{n > 1 ? "s" : ""}
                </option>
              ))}
            </select>
            <button className="plum" onClick={plan}>
              <Sparkles size={16} />
              {filled ? "Replan week" : "Plan my week"}
            </button>
          </div>
        </div>
        <div className="flexy" style={{ marginTop: 14 }}>
          <label htmlFor="menu-style" style={{ flex: "none" }}>
            Meal style
          </label>
          <select
            id="menu-style"
            value={menuStyle(p)}
            onChange={(e) => update({ style: e.target.value, ghana: e.target.value === "ghana" })}
          >
            {Object.entries(styles).map(([value, title]) => (
              <option key={value} value={value}>
                {title}
              </option>
            ))}
          </select>
          <small>Choose a style, then {filled ? "replan" : "plan"} or pick a meal to swap.</small>
        </div>
        <p role="status">
          {message ||
            (filled
              ? filled + " of 21 meals planned. Pin meals to keep them when you replan."
              : "Pick ingredients below or start with a suggested week.")}
        </p>
        {ineligible > 0 && (
          <p role="status">
            {ineligible} planned meal(s) no longer match your preferences. Replanning replaces them,
            including any pins.
          </p>
        )}
        <div className="menuGrid">
          {days.map((d, k) => (
            <div className="dayCol" key={d}>
              <h3>{short(d)}</h3>
              {slots.map((slot, n) => {
                const i = k * 3 + n,
                  r = byId.get(w.plan[i]),
                  locked = w.locked.includes(i);
                return (
                  <div key={slot} className={"dish d" + n}>
                    <button
                      className="slot"
                      onClick={() => edit(i)}
                      aria-label={short(d) + " " + slot + " " + (r?.title || "Add meal")}
                    >
                      <small>{slot}</small>
                      {r ? (
                        <>
                          <b>{r.title}</b>
                          <span>
                            <Clock size={12} />
                            {r.minutes} min
                          </span>
                        </>
                      ) : (
                        <span>
                          <Plus size={16} /> Add
                        </span>
                      )}
                    </button>
                    {r && (
                      <button
                        className="pin"
                        aria-label={"Pin " + slot + " " + short(d)}
                        aria-pressed={locked}
                        onClick={() => patch({ locked: toggle(w.locked, i) })}
                      >
                        <Pin size={14} fill={locked ? "currentColor" : "none"} />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </section>
      <div className="kitchenSplit">
        <section id="pantry">
          <h2>My pantry</h2>
          <p>Select what you have enough of for the week. Use cooked or canned beans and fish.</p>
          <input
            type="search"
            aria-label="Find pantry ingredients"
            placeholder="Find ingredients"
            style={{ width: "100%", marginBottom: 10 }}
            value={pantrySearch}
            onChange={(e) => setPantrySearch(e.target.value)}
          />
          <div className="flexy chips">
            {foods
              .filter((n) => n.includes(pantrySearch.trim().toLowerCase()))
              .map((n) => (
                <button
                  key={n}
                  aria-pressed={p.pantry.includes(n)}
                  onClick={() => update({ pantry: toggle(p.pantry, n) })}
                >
                  {label(n)}
                </button>
              ))}
          </div>
          <label>
            <input
              type="checkbox"
              checked={p.strict}
              onChange={() => update({ strict: !p.strict })}
            />{" "}
            Only use what I have
          </label>
          <h3>My appliances</h3>
          <div className="flexy chips">
            {tools.map((t, i) => (
              <button
                key={t}
                aria-pressed={p.devices.includes(i)}
                onClick={() => update({ devices: toggle(p.devices, i) })}
              >
                {t}
              </button>
            ))}
          </div>
          <details>
            <summary>Ingredients to avoid · {p.avoid.length}</summary>
            <p>
              Applies to new suggestions. Check labels for ingredients in sauces and other prepared
              foods.
            </p>
            <div className="flexy chips">
              {foods.map((n) => (
                <button
                  key={n}
                  aria-pressed={p.avoid.includes(n)}
                  onClick={() => update({ avoid: toggle(p.avoid, n) })}
                >
                  {n}
                </button>
              ))}
            </div>
          </details>
          <button
            className="plum"
            onClick={() => {
              plan();
              window.scrollTo({ top: 0 });
            }}
          >
            <Sparkles size={16} />
            Plan with my pantry
          </button>
        </section>
        <section id="groceries">
          <div className="flexy spread">
            <h2>Grocery list</h2>
            <b>{remaining.length} left</b>
          </div>
          <p>Combined for this week, excluding your pantry. Quantities are recipe amounts.</p>
          <form
            className="flexy"
            onSubmit={(e) => {
              e.preventDefault();
              const form = e.currentTarget;
              const name = form.elements.grocery.value.trim().toLowerCase();
              if (!name) return;
              if (groceries.some((x) => x.name === name)) {
                form.elements.grocery.setCustomValidity("Already on your list");
                return form.reportValidity();
              }
              patch({
                extra: [
                  ...w.extra,
                  { name, quantity: Number(form.elements.qty.value), unit: "each" },
                ],
              });
              form.reset();
            }}
          >
            <input
              required
              name="grocery"
              maxLength={80}
              onChange={(e) => e.target.setCustomValidity("")}
              aria-label="Grocery item"
              placeholder="Add a grocery item"
            />
            <input
              name="qty"
              required
              aria-label="Quantity"
              type="number"
              min="1"
              max="999"
              defaultValue="1"
            />
            <button aria-label="Add grocery item">
              <Plus size={17} />
            </button>
          </form>
          {groceries.map((x) => (
            <div className="grocery" key={keyOf(x)}>
              <label>
                <input
                  type="checkbox"
                  checked={w.checked.includes(keyOf(x))}
                  onChange={() => patch({ checked: toggle(w.checked, keyOf(x)) })}
                />
                <span>{label(x.name)}</span>
              </label>
              <b>{amount(x)}</b>
              {w.extra.some((y) => y.name === x.name && y.unit === x.unit) && (
                <button
                  aria-label={"Remove extra " + x.name}
                  onClick={() =>
                    patch({
                      extra: w.extra.filter((y) => y.name !== x.name || y.unit !== x.unit),
                      checked: w.checked.filter((k) => k !== keyOf(x)),
                    })
                  }
                >
                  <X size={15} />
                </button>
              )}
            </div>
          ))}
          {!groceries.length && <p>Plan a meal or add an item to get started.</p>}
          <div className="flexy">
            <button
              disabled={!remaining.length}
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(lines);
                  setLink({ snapshot: lines, owner, copied: true });
                } catch {
                  setLink({ manual: true, snapshot: lines, owner });
                }
              }}
            >
              <Clipboard size={16} />
              Copy list
            </button>
            <button className="plum" disabled={!remaining.length || shoppingNow} onClick={send}>
              {shoppingNow ? "Preparing…" : "Send to Instacart"}
            </button>
          </div>
          <p>Only unchecked items go to Instacart. Review the cart and pay there.</p>
          {link?.snapshot === lines && link.owner === owner && (
            <div role="status">
              {link.url ? (
                <a className="plum" target="_blank" rel="noopener noreferrer" href={link.url}>
                  Open my Instacart list ↗
                </a>
              ) : link.copied ? (
                "List copied."
              ) : (
                <>
                  <p>
                    {link.error ||
                      "Direct transfer needs an Instacart API key on the server. Copy this list and shop manually."}
                  </p>
                  <textarea
                    aria-label="Grocery list to copy"
                    readOnly
                    value={lines}
                    onFocus={(e) => e.target.select()}
                  />
                  <a href="https://www.instacart.com/" rel="noopener noreferrer" target="_blank">
                    Open Instacart ↗
                  </a>
                </>
              )}
            </div>
          )}
        </section>
      </div>
      <dialog ref={popup} aria-labelledby="mealTitle" onClose={() => setActive(null)}>
        {active !== null && (
          <>
            <div className="flexy spread">
              <b>
                {short(days[Math.floor(active / 3)])} · {slots[active % 3]}
              </b>
              <button aria-label="Close recipe" onClick={() => popup.current.close()}>
                <X size={18} />
              </button>
            </div>
            <h2 id="mealTitle">{selected?.title || "Choose a meal"}</h2>
            {selected && (
              <>
                <p>
                  <Utensils size={15} /> {tools[selected.device]} · {selected.minutes} min · Serves{" "}
                  {w.portions}
                </p>
                <ul>
                  {Object.entries(selected.ingredients).map(([name, qty]) => (
                    <li key={name}>
                      {amount({ quantity: qty * w.portions, unit: units[name] || "each" })}{" "}
                      {label(name)} {p.pantry.includes(name) ? "✓" : ""}
                    </li>
                  ))}
                </ul>
                <p>{selected.method}</p>
                {Object.keys(selected.ingredients).some(
                  (n) => n.startsWith("frozen ") || n.startsWith("fully cooked")
                ) && (
                  <p>
                    Follow the package directions for your appliance. Reheat leftovers to 165°F.
                  </p>
                )}
                <div className="flexy">
                  <button
                    aria-pressed={p.favorite.includes(selected.id)}
                    onClick={() => update({ favorite: toggle(p.favorite, selected.id) })}
                  >
                    <Heart size={16} />
                    Favorite
                  </button>
                  <button onClick={() => replace("")}>Remove meal</button>
                </div>
              </>
            )}
            <h3>
              <ArrowLeftRight size={17} /> {selected ? "Swap with" : "Available recipes"}
            </h3>
            <input
              aria-label="Search recipes"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search dishes, ingredients or appliances"
              style={{ width: "100%", marginBottom: 10 }}
            />
            {alternatives.map((r) => (
              <button className="pick" key={r.id} onClick={() => replace(r.id)}>
                {p.favorite.includes(r.id) ? "♥ " : ""}
                {r.title}
                <small>
                  {tools[r.device]} · {r.minutes}m
                </small>
              </button>
            ))}
            {!alternatives.length && (
              <p>No matches. Try another search, meal style or appliance.</p>
            )}
          </>
        )}
      </dialog>
    </div>
  );
}
