import { W, H, N, hash, rand, clamp, cell } from "./geography.js";

export const demo = {
  name: "Eldoria",
  seed: "Eldoria",
  water: 0,
  heat: 0,
  count: 6,
  pop: 1100,
};
export const colors = [
  "#f3bd52",
  "#8f91ff",
  "#ff7660",
  "#47d6bf",
  "#9eda66",
  "#ed8fd7",
  "#6cbfff",
  "#fb9943",
  "#82ecd8",
  "#c89aff",
  "#f7798f",
  "#ede07d",
];
const names = [
  "Aurélia",
  "Valdora",
  "Karesh",
  "Thalassa",
  "Eldwyn",
  "Mirath",
  "Ondara",
  "Zareth",
  "Nerion",
  "Lysara",
  "Iskar",
  "Orven",
];
const syllables =
  "Ar Bel Cor Dal El Far Gal Hel Ith Jor Kar Lor Mer Nar Or Pyr Quel Rav Sar Tyr Ur Val Wol Xan Yar Zen".split(
    " ",
  );
const suffix = "ia on os an ir en ara yn um is eth ora".split(" ");
const pick = (s, a) => a[Math.floor(rand(s) * a.length)];
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const sum = (a, k) => a.reduce((n, c) => n + c[k], 0);
const key = (a, b) => (a < b ? a + "-" + b : b + "-" + a);
export const level = (p) =>
  p.towns >= 6 && p.pop >= 40000
    ? "empire"
    : p.towns >= 3
      ? "kingdom"
      : p.pop > 3000
        ? "state"
        : "tribe";
export function record(s, type, a = "", b = "", extra = 0) {
  s.log.push({ year: s.year, type, a, b, extra });
  if (s.log.length > 1500) s.log.splice(0, 100);
}
function polity(s, origin) {
  const id = s.next++;
  let name = names[id];
  if (!name) {
    const i = id - names.length;
    name =
      syllables[i % 26] +
      [
        "antia",
        "aia",
        "enia",
        "yria",
        "ovia",
        "alis",
        "oria",
        "eon",
        "ea",
        "una",
        "isia",
        "avia",
      ][Math.floor(i / 26) % 12];
    if (i >= 312) name += " " + (1 + Math.floor(i / 312));
  }
  const p = {
    id,
    name,
    born: s.year,
    color:
      colors.find((c) => !s.civs.some((p) => p.color === c)) || colors[id % 12],
    tech: origin?.tech || 0,
    knowledge: 0,
    culture: origin?.culture ?? Math.floor(rand(s) * 6),
    faith: origin?.faith ?? Math.floor(rand(s) * 6),
    art: 0,
    temper: rand(s),
    area: 0,
  };
  s.civs.push(p);
  return p;
}
export const flowFields = ["births", "deaths", "migration", "war", "flood", "quake", "abandon", "external"];
function flowRow(c, before = c.pop) {
  return { id: c.id, name: c.name, before, after: before,
    ...Object.fromEntries(flowFields.map((k) => [k, 0])) };
}
function startFlow(s) {
  return new Map(s.cities.map((c) => [c.id, flowRow(c)]));
}
function finishFlow(s, rows) {
  for (const c of s.cities) rows.get(c.id).after = c.pop;
  return { year: s.year, rows: [...rows.values()] };
}
function settle(s, p, x, y, pop) {
  let name = pick(s, syllables) + pick(s, suffix);
  if (s.cities.some((c) => c.name === name)) name += " " + s.serial;
  const c = {
    name,
    id: s.serial++,
    owner: p.id,
    x,
    y,
    born: s.year,
    pop,
    food: pop,
    goods: 0,
    unrest: 0,
    plague: 0,
    wealth: 0,
    output: 0,
    births: 0,
    deaths: 0,
    migration: 0,
  };
  s.cities.push(c);
  record(s, "found", p.name, c.name);
  return c;
}
function site(s, g, origin) {
  let best,
    score = -Infinity;
  for (let i = 0; i < 120; i++) {
    let t;
    if (origin) {
      const x = Math.floor(origin.x + rand(s) * 34 - 17),
        y = Math.floor(origin.y + rand(s) * 34 - 17);
      if (x < 1 || y < 1 || x >= W || y >= H) continue;
      t = g.tiles[cell(x, y)];
    } else t = pick(s, g.land);
    if (t.z <= 0 || t.peak > 0.6) continue;
    const a = { x: (t.i % W) + 0.5, y: Math.floor(t.i / W) + 0.5 };
    const d = origin ? dist(origin, a) : 0;
    if (d > 17 || s.cities.some((c) => dist(c, a) < (origin ? 8 : 21)))
      continue;
    const quality =
      t.fertility + (t.river ? 0.13 : 0) + rand(s) * 0.25 - d * 0.018;
    if (quality > score) {
      score = quality;
      best = a;
    }
  }
  return best;
}
export function create(config, g) {
  const s = {
    version: 1,
    config,
    year: 0,
    rng: hash(config.seed),
    next: 0,
    serial: 0,
    civs: [],
    cities: [],
    log: [],
    stats: [],
    relations: {},
    effects: [],
    demography: { annual: null, direct: null },
  };
  const targets = [
    [79, 40],
    [137, 33],
    [162, 68],
    [66, 95],
    [114, 79],
    [148, 112],
  ];
  for (let i = 0; i < config.count; i++) {
    let a;
    if (config.seed === "Eldoria" && targets[i]) {
      const [x, y] = targets[i];
      const t = g.land.reduce(
        (best, t) => {
          const rank =
            t.fertility -
            Math.hypot((t.i % W) - x, Math.floor(t.i / W) - y) * 0.085;
          return rank > best.rank ? { rank, i: t.i } : best;
        },
        { rank: -Infinity },
      );
      a = { x: (t.i % W) + 0.5, y: Math.floor(t.i / W) + 0.5 };
    } else a = site(s, g);
    if (a) settle(s, polity(s), a.x, a.y, config.pop);
  }
  const initial = new Map(s.cities.map((c) => [c.id, { ...flowRow(c, 0), external: c.pop }]));
  s.demography.direct = finishFlow(s, initial);
  summarize(s);
  territories(s, g);
  sample(s);
  return s;
}
function summarize(s) {
  for (const p of s.civs) {
    const towns = s.cities.filter((c) => c.owner === p.id);
    p.pop = sum(towns, "pop");
    p.towns = towns.length;
    p.output = sum(towns, "output");
    p.goods = sum(towns, "goods");
    p.capital =
      towns.reduce((a, c) => (!a || c.pop > a.pop ? c : a), null)?.id ?? -1;
    if (!towns.length) record(s, "end", p.name);
  }
  s.civs = s.civs.filter((p) => p.towns);
  for (const [k, r] of Object.entries(s.relations))
    if (!s.civs.some((p) => p.id === r.a) || !s.civs.some((p) => p.id === r.b))
      delete s.relations[k];
}
export function territories(s, g) {
  const owner = new Int32Array(N).fill(-1),
    strength = new Float32Array(N);
  const powers = new Map(s.civs.map((p) => [p.id, p]));
  for (const p of s.civs) p.area = 0;
  for (const c of s.cities) {
    const radius = 6 + Math.min(12, Math.sqrt(c.pop) * 0.109);
    for (
      let y = Math.max(0, Math.floor(c.y - radius));
      y <= Math.min(H - 1, c.y + radius);
      y++
    )
      for (
        let x = Math.max(0, Math.floor(c.x - radius));
        x <= Math.min(W - 1, c.x + radius);
        x++
      ) {
        const i = y * W + x,
          t = g.tiles[i];
        if (t.z <= 0) continue;
        const f =
          1 -
          Math.hypot(x + 0.5 - c.x, y + 0.5 - c.y) / radius -
          0.15 * Math.max(t.peak, 0) +
          t.rough * 0.85;
        if (f > strength[i]) {
          strength[i] = f;
          owner[i] = c.owner;
        }
      }
  }
  for (const i of owner) if (i >= 0) powers.get(i).area++;
  g.owner = owner;
  return owner;
}
function sample(s) {
  const x = {
    year: s.year,
    pop: sum(s.civs, "pop"),
    output: sum(s.civs, "output"),
    area: sum(s.civs, "area"),
  };
  if (s.stats.at(-1)?.year === s.year) s.stats.pop();
  s.stats.push(x);
  if (s.stats.length > 800)
    s.stats = s.stats.filter((_, i) => i % 2 === 0 || i > 400);
}
export function intervene(s, g, type, x, y) {
  x = Math.floor(x) + 0.5;
  y = Math.floor(y) + 0.5;
  if (x < 0 || y < 0 || x >= W || y >= H || g.tiles[cell(x, y)].z <= 0)
    return "land";
  const near = s.cities.filter((c) => dist(c, { x, y }) <= 15);
  // Direct interventions are cumulative within the current year, never
  // conflated with the preceding annual demographic calculation.
  const rows = s.demography?.direct?.year === s.year
    ? new Map(s.demography.direct.rows.map((r) => [r.id, r]))
    : startFlow(s);
  if (type === "people") {
    if (s.cities.length >= 120 || s.civs.length >= 12) return "limit";
    if (near.some((c) => dist(c, { x, y }) < 5)) return "space";
    const c = settle(s, polity(s), x, y, s.config.pop);
    rows.set(c.id, { ...flowRow(c, 0), external: c.pop });
  } else if (type === "plague" || type === "quake") {
    if (!near.length) return "empty";
    for (const c of near) {
      if (type === "plague") c.plague = 5;
      else {
        const pop = Math.ceil(c.pop * 0.64);
        rows.get(c.id).quake += c.pop - pop;
        c.pop = pop;
        c.food = 0;
        c.unrest += 0.2;
      }
      record(s, type, c.name);
    }
  } else {
    if (s.effects.length >= 100) return "limit";
    s.effects.push({
      type,
      x,
      y,
      until: s.year + (type === "drought" ? 9 : 35),
    });
    record(s, type, near[0]?.name || s.config.name);
  }
  s.demography ??= { annual: null, direct: null };
  s.demography.direct = finishFlow(s, rows);
  summarize(s);
  territories(s, g);
  sample(s);
}
function climate(s, c) {
  let rain =
    0.97 +
    0.21 * Math.sin(s.year * 0.117 + c.x * 0.11) +
    0.19 * Math.cos(s.year * 0.071 + c.y * 0.143);
  let bonus = 0;
  for (const e of s.effects)
    if (dist(c, e) < 16) {
      if (e.type === "drought") rain *= 0.32;
      if (e.type === "rain") rain += 0.55;
      if (e.type === "resources") bonus += 1;
    }
  return { rain, bonus };
}
function produce(s, g, c, p, row) {
  const t = g.tiles[cell(c.x, c.y)],
    { rain, bonus } = climate(s, c);
  c.migration = 0;
  if (rain < 0.62 && !c.dry) record(s, "drought", c.name);
  c.dry = rain < 0.62;
  const cap =
    (3100 + 11400 * t.fertility) * (1 + p.tech * 0.075) * (1 + bonus * 0.4);
  const efficiency =
    1.57 + 0.033 * p.tech + (t.resource === "grain" ? 0.11 : 0);
  c.output = Math.round(
    Math.min(c.pop, cap * 0.68 + c.pop * 0.12) * efficiency * rain,
  );
  c.food = Math.min(c.pop * 3, Math.floor(c.food * 0.89) + c.output);
  c.goods = Math.round(
    c.goods * 0.83 +
      c.pop *
        (0.09 +
          (t.resource === "ore" || t.resource === "wood" ? 0.12 : 0) +
          bonus * 0.26 +
          p.tech * 0.016),
  );
  if (t.river && rain > 1.22 && rand(s) < 0.032) {
    c.food = Math.floor(c.food * 0.28);
    const pop = Math.ceil(c.pop * 0.91);
    row.flood += c.pop - pop;
    c.pop = pop;
    record(s, "flood", c.name);
  }
  if (t.peak > 0.15 && rand(s) < 0.0012) {
    const pop = Math.ceil(c.pop * 0.69);
    row.quake += c.pop - pop;
    c.pop = pop;
    c.food = 0;
    record(s, "quake", c.name);
  }
  if (
    !c.plague &&
    rand(s) <
      ((0.003 * c.pop) / 7500) *
        (1 + Math.min(1, c.wealth)) *
        (1 - p.tech * 0.075)
  ) {
    c.plague = 3;
    record(s, "plague", c.name);
  }
  c.wealth = 0;
}
function trade(a, b) {
  if (a.food * b.pop < b.food * a.pop) [a, b] = [b, a];
  const cargo = Math.floor(
    Math.min(a.food - a.pop * 1.35, b.pop * 1.4 - b.food, b.goods * 2),
  );
  if (cargo > 0) {
    a.food -= cargo;
    b.food += cargo;
    a.goods += Math.floor(cargo / 2);
    b.goods -= Math.floor(cargo / 2);
  }
  a.wealth += 0.16;
  b.wealth += 0.16;
}

function diplomaticLinks(s, domesticTrade) {
  const links = new Map();
  for (let i = 0; i < s.cities.length; i++) {
    const a = s.cities[i];
    for (let j = 0; j < i; j++) {
      const b = s.cities[j],
        d = Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2);
      if (a.owner === b.owner) {
        if (domesticTrade && d < 26) trade(a, b);
        continue;
      }
      const k = key(a.owner, b.owner);
      if (!links.has(k) || d < links.get(k).d) links.set(k, { a, b, d });
    }
  }
  return links;
}
function diplomacy(s, rows) {
  let links = diplomaticLinks(s, true);
  const processed = new Set();
  while (links.size) {
    const [linkKey, { a, b, d }] = links.entries().next().value;
    links.delete(linkKey);
    const k = key(a.owner, b.owner);
    if (processed.has(k)) continue;
    const A = s.civs.find((p) => p.id === a.owner),
      B = s.civs.find((p) => p.id === b.owner);
    let r = s.relations[k];
    if (!r && d > 36 + (A.tech + B.tech) * 2) continue;
    // Ineligible contacts may become reachable after a later conquest.
    processed.add(k);
    r ??= s.relations[k] = {
      a: A.id,
      b: B.id,
      status: "neutral",
      score: 0,
      since: s.year,
    };
    const age = s.year - r.since;
    function change(status) {
      r.status = status;
      r.since = s.year;
      record(s, status, A.name, B.name);
    }
    if (r.status === "war") {
      for (const c of [a, b]) {
        const pop = Math.ceil(c.pop * 0.955);
        rows.get(c.id).war += c.pop - pop;
        c.pop = pop;
        c.food = Math.floor(c.food * 0.75);
        c.unrest += 0.027;
      }
      if (age > 3 && rand(s) < 0.21) {
        const force = (p, c) =>
          Math.sqrt(p.pop * c.pop) *
          (1 + p.tech * 0.06) *
          (rand(s) + 0.55) *
          (1 +
            Object.values(s.relations).filter(
              (l) => l.status === "ally" && (l.a === p.id || l.b === p.id),
            ).length *
              0.14);
        const ratio = force(A, a) / force(B, b);
        if ((ratio > 1.45 || ratio < 0.69) && d < 26) {
          const [city, victor] = ratio > 1 ? [b, A] : [a, B];
          city.owner = victor.id;
          city.unrest = 0.53;
          record(s, "conquer", victor.name, city.name);
          // Rebuild remaining closest pairs from current ownership. Domestic
          // trade and previously resolved political pairs are not repeated.
          links = diplomaticLinks(s, false);
        }
        r.score = 0;
        change("peace");
        continue;
      }
      continue;
    }
    if (d < 44 && r.status !== "rival") trade(a, b);
    const pressure =
      (d < 21 ? 1.28 : 0) + (a.food < a.pop || b.food < b.pop ? 1.4 : 0);
    const common =
      (A.culture === B.culture ? 0.38 : 0) + (A.faith === B.faith ? 0.42 : 0);
    r.score = clamp(
      r.score +
        1.48 +
        common -
        pressure -
        (A.temper + B.temper) * 0.76 +
        rand(s) * 2 -
        1,
      -55,
      55,
    );
    if (r.status === "peace" && age < 40) continue;
    if (r.score < -25 && d < 25 && r.status !== "rival") change("rival");
    else if (r.status === "rival" && age > 6 && r.score < -34 && rand(s) < 0.12)
      change("war");
    else if (r.score > 30 && r.status !== "ally") change("ally");
    else if (r.score > 9 && !["ally", "trade"].includes(r.status))
      change("trade");
  }
}
function population(s, c, p, row) {
  const hunger = clamp(1 - c.food / c.pop);
  c.food = Math.max(0, c.food - c.pop);
  if (hunger > 0.24 && !c.famine) record(s, "hunger", c.name);
  c.famine = hunger > 0.24;
  c.births = Math.round(
    c.pop *
      (0.038 + rand(s) * 0.011 + 0.003 * Math.min(1, c.wealth)) *
      (1 - hunger),
  );
  c.deaths = Math.min(
    c.pop,
    Math.round(
      c.pop *
        (0.021 +
          rand(s) * 0.009 +
          hunger * 0.29 +
          (c.plague ? 0.115 : 0) -
          p.tech * 0.0005),
    ),
  );
  if (c.plague) c.plague--;
  row.births = c.births;
  row.deaths = c.deaths;
  c.pop += c.births - c.deaths;
  if (c.pop >= 3000 && !c.urban) {
    c.urban = true;
    record(s, "city", c.name, p.name);
  }
  if (c.pop < 2300) c.urban = false;
  c.unrest = clamp(
    c.unrest * 0.96 +
      hunger * 0.2 +
      Math.max(0, p.towns - 3) * 0.0018 +
      (c.plague ? 0.025 : 0) -
      0.002,
  );
}
function develop(s, g, p, rows) {
  const towns = s.cities.filter((c) => c.owner === p.id);
  if (!towns.length) return;
  p.knowledge +=
    Math.sqrt(sum(towns, "pop")) * 0.012 + sum(towns, "wealth") * 0.25;
  if (p.tech < 10 && p.knowledge > 70 + p.tech * 75) {
    p.tech++;
    p.knowledge = 0;
    record(s, "tech", p.name, "", p.tech);
  }
  p.art += Math.sqrt(sum(towns, "pop")) * 0.005 + sum(towns, "wealth") * 0.15;
  if (p.art > 210) {
    p.art = 0;
    if (rand(s) < 0.5) {
      p.faith = (p.faith + 1 + Math.floor(rand(s) * 5)) % 6;
      record(s, "faith", p.name, "", p.faith);
    } else {
      p.culture = (p.culture + 1 + Math.floor(rand(s) * 5)) % 6;
      record(s, "culture", p.name, "", p.culture);
    }
  }
  for (const c of towns) {
    if (
      c.unrest > 0.67 &&
      towns.length > 1 &&
      s.year - p.born > 35 &&
      c.id !== p.capital &&
      s.civs.length < 12 &&
      rand(s) < 0.2
    ) {
      const child = polity(s, p);
      child.culture = (p.culture + 1) % 6;
      c.owner = child.id;
      c.unrest = 0;
      // A distant province can secede together, retaining its neighbouring villages.
      const core = towns.find((t) => t.id === p.capital);
      if (core)
        for (const b of towns)
          if (b !== core && dist(c, b) < 21 && dist(core, b) > dist(c, b)) {
            b.owner = child.id;
            b.unrest = 0.12;
          }
      s.relations[key(p.id, child.id)] = {
        a: p.id,
        b: child.id,
        status: "peace",
        score: 4,
        since: s.year,
      };
      record(s, "split", child.name, p.name);
      break;
    }
    if (c.famine || c.plague) {
      const dest = towns.find(
        (b) => b !== c && b.food > b.pop && dist(c, b) < 38,
      );
      if (dest) {
        const n = Math.floor(c.pop * 0.08);
        c.pop -= n;
        dest.pop += n;
        c.migration -= n;
        dest.migration += n;
        rows.get(c.id).migration -= n;
        rows.get(dest.id).migration += n;
      }
    }
    if (
      s.cities.length < 120 &&
      c.pop > 4900 &&
      c.food > c.pop * 0.55 &&
      c.goods > 700 &&
      rand(s) < 0.022 / (1 + towns.length * 0.22)
    ) {
      const pos = site(s, g, c);
      if (pos) {
        c.pop -= 1150;
        c.migration -= 1150;
        c.food -= 1150;
        c.goods -= 700;
        const child = settle(s, p, pos.x, pos.y, 1150);
        child.migration = 1150;
        rows.get(c.id).migration -= 1150;
        rows.set(child.id, { ...flowRow(child, 0), migration: 1150 });
        break;
      }
    }
  }
}
export function advance(s, g, n = 1) {
  for (let i = 0; i < n; i++) {
    s.year++;
    const rows = startFlow(s);
    s.demography ??= { annual: null, direct: null };
    s.demography.direct = null;
    s.effects = s.effects.filter((e) => e.until > s.year);
    for (const c of s.cities)
      produce(
        s,
        g,
        c,
        s.civs.find((p) => p.id === c.owner),
        rows.get(c.id),
      );
    diplomacy(s, rows);
    for (const c of s.cities)
      population(
        s,
        c,
        s.civs.find((p) => p.id === c.owner),
        rows.get(c.id),
      );
    for (const p of [...s.civs]) develop(s, g, p, rows);
    s.cities = s.cities.filter((c) => {
      if (c.pop >= 100) return true;
      rows.get(c.id).abandon += c.pop;
      rows.get(c.id).after = 0;
      record(s, "abandon", c.name);
      return false;
    });
    s.demography.annual = finishFlow(s, rows);
    summarize(s);
    if (s.year % 5 === 0) {
      territories(s, g);
      sample(s);
    }
  }
  if (s.year % 5 !== 0) territories(s, g);
}
