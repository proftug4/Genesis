import { W, H, N, cell, geography } from "./geography.js";
import { colors, territories, flowFields } from "./simulation.js";

const integer = (x, min = 0, max = Number.MAX_SAFE_INTEGER) =>
  Number.isSafeInteger(x) && x >= min && x <= max;
const string = (x) => typeof x === "string" && x.length <= 64;
const object = (x) => x !== null && typeof x === "object" && Object.getPrototypeOf(x) === Object.prototype;
const fields = (o, required, optional = []) => {
  check(object(o));
  check(required.every((k) => Object.hasOwn(o, k)));
  check(Object.keys(o).every((k) => required.includes(k) || optional.includes(k)));
};
const words = (s) => s.split(" ");
const finite = (x, min = 0, max = 1e12) => Number.isFinite(x) && x >= min && x <= max;
const total = (a, k) => a.reduce((n, r) => n + r[k], 0);
function check(ok, reason = "schema") {
  if (!ok) { const e = Error("Invalid world: " + reason); e.code = reason; throw e; }
}
const eventTypes = words("found city trade ally rival war peace conquer tech faith culture flood quake plague hunger drought rain resources split end abandon");

function validateFlow(flow, s, direct) {
  if (flow === null) return null;
  fields(flow, words("year rows"));
  check(integer(flow.year,0,s.year) && Array.isArray(flow.rows) && flow.rows.length <= 240, "ledger");
  const rows = new Map();
  for (const r of flow.rows) {
    fields(r, ["id", "name", "before", "after", ...flowFields]);
    check(integer(r.id, 0, s.serial - 1) && !rows.has(r.id) && string(r.name));
    const city = s.cities.find(c => c.id === r.id);
    // Stable IDs and names also bind retained historical snapshots to live cities.
    if (city) check(r.name === city.name && city.born <= flow.year, "ledger");
    for (const k of ["before", "after", ...flowFields])
      check(integer(r[k], k === "migration" ? -1e9 : 0, 1e9));
    check(r.after === r.before + r.births - r.deaths + r.migration - r.war - r.flood - r.quake - r.abandon + r.external, "ledger");
    if (direct) {
      check(r.after >= 1 && ["births", "deaths", "migration", "war", "flood", "abandon"].every((k) => r[k] === 0), "ledger");
      check(r.external === (r.before === 0 ? s.config.pop : 0), "ledger");
    } else {
      check(r.external === 0, "ledger");
      if (r.before === 0)
        check(r.after === 1150 && r.migration === 1150 && ["births","deaths","war","flood","quake","abandon"].every(k=>r[k]===0), "ledger");
    }
    rows.set(r.id, r);
  }
  check(total(flow.rows, "migration") === 0, "ledger");
  // Direct interventions always sample immediately; if retained, that
  // same-year historical sample is an independent stock checkpoint.
  const sample = direct && s.stats.find(x => x.year === flow.year);
  if (sample) check(total(flow.rows, "after") === sample.pop, "ledger");
  return rows;
}
export function decode(json) {
  check(typeof json === "string" && json.length < 2000000);
  const s = JSON.parse(json);
  fields(s, words("version config year rng next serial civs cities log stats relations effects"), ["demography"]);
  const q = s.config;
  check(s.version === 1 && integer(s.year, 0, 1e9) &&
    integer(s.rng, 0, 4294967295) && integer(s.next, 0, 1e9) && integer(s.serial, 0, 1e9));
  fields(q, words("name seed heat water pop count"));
  check(string(q.name) && string(q.seed) && integer(q.heat, -1, 1) &&
    integer(q.water, -1, 1) && integer(q.pop, 100, 5000) && integer(q.count, 1, 10));
  for (const [k, n] of Object.entries({cities:120, civs:12, effects:100, log:1500, stats:800}))
    check(Array.isArray(s[k]) && s[k].length <= n);
  const g = geography(q), ids = new Set(), palette = new Set(), towns = new Set(), cells = new Set();
  function location(c) {
    check(typeof c.x === "number" && typeof c.y === "number" && integer(c.x - .5, 0, W - 1) && integer(c.y - .5, 0, H - 1) && g.tiles[cell(c.x, c.y)].z > 0, "reference");
  }
  for (const p of s.civs) {
    fields(p, words("id name born color tech knowledge culture faith art temper area pop towns output goods capital"));
    check(string(p.name) && colors.includes(p.color) && !palette.has(p.color) && integer(p.id, 0, s.next - 1) && !ids.has(p.id) &&
      integer(p.born, 0, s.year) && integer(p.tech, 0, 10) && integer(p.culture, 0, 5) && integer(p.faith, 0, 5) &&
      finite(p.knowledge) && finite(p.art, 0, 210) && finite(p.temper, 0, 1) &&
      integer(p.area, 0, N) && integer(p.pop) && integer(p.output) && integer(p.goods) && integer(p.towns, 1, 120) && integer(p.capital, 0, s.serial - 1));
    ids.add(p.id); palette.add(p.color);
  }
  let previous = -1;
  for (const e of s.log) {
    fields(e, words("year type a b extra"));
    check(integer(e.year, previous, s.year) && string(e.a) && string(e.b) && eventTypes.includes(e.type) &&
      integer(e.extra, e.type === "tech" ? 1 : 0, e.type === "tech" ? 10 : ["culture", "faith"].includes(e.type) ? 5 : 0));
    previous = e.year;
  }
  for (const c of s.cities) {
    fields(c, words("name id owner x y born pop food goods unrest plague wealth output births deaths migration"), ["dry", "famine", "urban"]);
    check(string(c.name) && integer(c.id, 0, s.serial - 1) && !towns.has(c.id) && ids.has(c.owner) &&
      integer(c.pop, 1, 1e7) && integer(c.born, 0, s.year) && integer(c.migration, -1e9, 1e9) &&
      integer(c.plague, 0, 5) && ["food","goods","output","births","deaths"].every((k) => integer(c[k])) &&
      finite(c.wealth) && finite(c.unrest));
    for (const k of ["dry", "famine", "urban"]) if (Object.hasOwn(c,k)) check(typeof c[k] === "boolean");
    // Legacy engine permits repeated direct quakes (+0.2 unrest each).
    // Only use the retained log for a bound when it covers the whole year.
    if (s.log.length < 1401 || s.log[0]?.year < s.year) {
      const quakes = s.log.filter((e) => e.year === s.year && e.type === "quake" && e.a === c.name).length;
      check(c.unrest <= 1 + .2 * quakes + 1e-9);
    }
    towns.add(c.id);
    location(c);
    const i = cell(c.x, c.y);
    check(!cells.has(i), "reference"); cells.add(i);
  }
  for (const p of s.civs) {
    const a = s.cities.filter((c) => c.owner === p.id);
    check(a.length === p.towns && ["pop","goods","output"].every((k) => p[k] === total(a,k)) &&
      a.reduce((best,c) => !best || c.pop > best.pop ? c : best, null)?.id === p.capital, "aggregate");
  }
  const copy = { ...s, civs: s.civs.map((p) => ({...p})) };
  territories(copy,g);
  for (const [i,p] of s.civs.entries()) check(p.area === copy.civs[i].area, "aggregate");
  check(object(s.relations) && Object.keys(s.relations).length <= 66);
  for (const [k, r] of Object.entries(s.relations)) {
    fields(r, words("a b status score since"));
    check(ids.has(r.a) && ids.has(r.b) && r.a !== r.b &&
      k === [r.a,r.b].sort((a,b) => a-b).join("-") && finite(r.score,-55,55) &&
      integer(r.since, Math.max(s.civs.find(p=>p.id===r.a).born,s.civs.find(p=>p.id===r.b).born), s.year) &&
      words("neutral war ally trade rival peace").includes(r.status));
  }
  for (const e of s.effects) {
    fields(e, words("type x y until"));
    location(e);
    check(words("rain drought resources").includes(e.type) && integer(e.until,s.year+1,s.year+(e.type==="drought"?9:35)));
  }
  check(s.stats.length > 0);
  previous = -1;
  for (const x of s.stats) {
    fields(x, words("year pop output area"));
    check(integer(x.year,previous+1,s.year) && integer(x.pop,0,120*1e7) && integer(x.output) && integer(x.area,0,N), "chronology");
    previous=x.year;
  }
  const last=s.stats.at(-1);
  check(s.stats[0].year === 0 && s.year - last.year <= 4, "chronology");
  if(last.year===s.year) check(["pop","output","area"].every(k=>last[k]===total(s.civs,k)), "aggregate");
  if (Object.hasOwn(s,"demography")) {
    fields(s.demography, words("annual direct"));
    const annualRows=validateFlow(s.demography.annual,s,false), directRows=validateFlow(s.demography.direct,s,true);
    const annual=s.demography.annual?.year===s.year ? annualRows : null;
    const direct=s.demography.direct?.year===s.year ? directRows : null;
    if (annual) {
      const prior = s.stats.find(x => x.year === s.year - 1);
      if (prior) check(total(s.demography.annual.rows, "before") === prior.pop, "ledger");
    }
    if (annual && direct) {
      for (const [id,r] of direct) check(r.before === (annual.get(id)?.after ?? 0), "ledger");
      for (const [id,r] of annual) if(r.after) check(direct.has(id), "ledger");
    }
    const current=direct || annual;
    if (current) {
      for (const c of s.cities) check(current.get(c.id)?.after===c.pop && current.get(c.id)?.name===c.name, "ledger");
      for (const [id,r] of current) if(r.after) check(towns.has(id), "ledger");
    }
    if (annual) for(const c of s.cities) {
      const r=annual.get(c.id);
      check(["births","deaths","migration"].every(k=>c[k]===(r?.[k]??0)), "ledger");
    }
  }
  return s;
}
export function read(k) {
  try {
    return localStorage.getItem("genesis." + k);
  } catch {
    return null;
  }
}
export function write(k, v) {
  try {
    localStorage.setItem("genesis." + k, v);
    return true;
  } catch {
    return false;
  }
}
export function save(s) {
  const archive = slots();
  if (archive === null) return false;
  const list = archive.filter(
    (i) => i.year !== s.year || i.seed !== s.config.seed,
  );
  const id =
    Array.from({ length: 8 }, (_, i) => i).find(
      (i) => !list.some((e) => e.id === i),
    ) ?? list.pop().id;
  list.unshift({ id, name: s.config.name, seed: s.config.seed, year: s.year });
  return (
    write("save" + id, JSON.stringify(s)) &&
    write("slots", JSON.stringify(list))
  );
}
export function slots() {
  try {
    const raw = read("slots");
    const archive = raw === null ? [] : JSON.parse(raw);
    check(Array.isArray(archive) && archive.length <= 8);
    const ids = new Set();
    for (const row of archive) {
      fields(row, words("id name seed year"));
      check(integer(row.id,0,7) && !ids.has(row.id) && string(row.name) && string(row.seed) && integer(row.year));
      ids.add(row.id);
    }
    return archive;
  } catch {
    // Do not resolve corruption by losing the index or overwriting its saves.
    return null;
  }
}
