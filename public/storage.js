import { W, H, cell, geography } from "./geography.js";
import { event } from "./text.js";
import { colors } from "./simulation.js";

const integer = (x, min = 0, max = 1e9) =>
  Number.isInteger(x) && x >= min && x <= max;
const string = (x) => typeof x === "string" && x.length <= 64;
function check(ok) {
  if (!ok) throw Error("Invalid world");
}
function numeric(o, keys) {
  for (const key of keys.split(" "))
    check(Number.isFinite(o[key]) && o[key] >= 0 && o[key] < 1e12);
}
export function decode(json) {
  check(typeof json === "string" && json.length < 2000000);
  const s = JSON.parse(json),
    q = s.config;
  check(
    s.version === 1 &&
      integer(s.year) &&
      integer(s.rng, 0, 4294967295) &&
      integer(s.next) &&
      integer(s.serial),
  );
  check(
    string(q.name) &&
      string(q.seed) &&
      integer(q.heat, -1, 1) &&
      integer(q.water, -1, 1) &&
      integer(q.pop, 100, 5000) &&
      integer(q.count, 1, 10),
  );
  for (const [k, n] of Object.entries({
    cities: 120,
    civs: 12,
    effects: 100,
    log: 1500,
    stats: 800,
  }))
    check(Array.isArray(s[k]) && s[k].length <= n);
  const { tiles } = geography(q);
  const ids = new Set(),
    towns = new Set();
  function location(c) {
    check(
      integer(c.x - 0.5, 0, W - 1) &&
        integer(c.y - 0.5, 0, H - 1) &&
        tiles[cell(c.x, c.y)].z > 0,
    );
  }
  for (const p of s.civs) {
    check(
      string(p.name) &&
        colors.includes(p.color) &&
        integer(p.id, 0, s.next - 1) &&
        !ids.has(p.id) &&
        integer(p.tech, 0, 10) &&
        integer(p.culture, 0, 5) &&
        integer(p.faith, 0, 5),
    );
    numeric(p, "born knowledge art temper area pop output goods towns capital");
    ids.add(p.id);
  }
  for (const c of s.cities) {
    check(
      string(c.name) &&
        integer(c.id, 0, s.serial - 1) &&
        !towns.has(c.id) &&
        ids.has(c.owner) &&
        integer(c.pop, 1, 1e7) &&
        Number.isFinite(c.migration),
    );
    numeric(c, "born food goods unrest plague wealth output births deaths");
    towns.add(c.id);
    location(c);
  }
  for (const p of s.civs)
    check(s.cities.some((c) => c.owner === p.id && c.id === p.capital));
  check(
    s.relations &&
      Object.getPrototypeOf(s.relations) === Object.prototype &&
      Object.keys(s.relations).length <= 66,
  );
  for (const [k, r] of Object.entries(s.relations)) {
    check(
      ids.has(r.a) &&
        ids.has(r.b) &&
        r.a !== r.b &&
        k === [r.a, r.b].sort((a, b) => a - b).join("-") &&
        Number.isFinite(r.score) &&
        integer(r.since) &&
        ["neutral", "war", "ally", "trade", "rival", "peace"].includes(
          r.status,
        ),
    );
  }
  for (const e of s.effects) {
    location(e);
    check(
      integer(e.until) && ["rain", "drought", "resources"].includes(e.type),
    );
  }
  for (const e of s.log) {
    check(
      integer(e.year) &&
        string(e.a) &&
        string(e.b) &&
        integer(e.extra, 0, 10) &&
        typeof event(e, 0)[2] === "string",
    );
  }
  check(s.stats.length > 0);
  for (const x of s.stats) numeric(x, "year pop output area");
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
  const list = slots().filter(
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
  return JSON.parse(read("slots") || "[]");
}
