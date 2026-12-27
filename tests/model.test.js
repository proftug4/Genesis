import test from "node:test";
import assert from "node:assert/strict";
import { geography, cell, W, N } from "../public/geography.js";
import { advance, create, demo, intervene } from "../public/simulation.js";
import { decode } from "../public/storage.js";
import { event } from "../public/text.js";
function world(options = {}) {
  const q = { ...demo, ...options },
    g = geography(q);
  return { g, s: create(q, g) };
}
function audit(s, g) {
  const ids = new Set(s.civs.map((p) => p.id));
  assert.equal(ids.size, s.civs.length);
  assert.ok(s.civs.length <= 12 && s.cities.length <= 120);
  assert.ok(s.stats.length <= 800 && s.log.length <= 1500);
  for (const c of s.cities) {
    assert.ok(ids.has(c.owner));
    assert.ok(g.tiles[cell(c.x, c.y)].z > 0);
    assert.equal(g.owner[cell(c.x, c.y)], c.owner);
    for (const k of ["food", "goods", "pop", "births", "deaths", "output"])
      assert.ok(Number.isSafeInteger(c[k]) && c[k] >= 0, k);
  }
  const area = new Map();
  for (let i = 0; i < N; i++)
    if (g.owner[i] >= 0) {
      assert.ok(g.tiles[i].z > 0 && ids.has(g.owner[i]));
      area.set(g.owner[i], (area.get(g.owner[i]) || 0) + 1);
    }
  for (const p of s.civs) {
    assert.equal(area.get(p.id), p.area);
    const cities = s.cities.filter((c) => c.owner === p.id);
    assert.ok(cities.some((c) => c.id === p.capital));
    for (const k of ["pop", "goods", "output"])
      assert.equal(
        p[k],
        cities.reduce((n, c) => n + c[k], 0),
      );
  }
  for (const r of Object.values(s.relations))
    assert.ok(ids.has(r.a) && ids.has(r.b));
}
test("Repeatability is independent of time batching", () => {
  const a = world(),
    b = world();
  advance(a.s, a.g, 320);
  for (let i = 0; i < 320; i++) advance(b.s, b.g);
  assert.deepEqual(a.s, b.s);
  assert.deepEqual(a.g.owner, b.g.owner);
});
test("Distinct seeds change land, settlement patterns and history", () => {
  const a = world({ seed: "123" }),
    b = world({ seed: "124" });
  assert.notDeepEqual(
    a.g.land.map((t) => t.i),
    b.g.land.map((t) => t.i),
  );
  advance(a.s, a.g, 350);
  advance(b.s, b.g, 350);
  assert.notDeepEqual(a.s.stats, b.s.stats);
  assert.notDeepEqual(a.s.log, b.s.log);
});
test("Biomes, drainage, climate and sea level", () => {
  const { g } = world();
  assert.equal(new Set(g.land.map((t) => t.biome)).size, 5);
  assert.ok(g.land.some((t) => t.river));
  for (const t of g.land) {
    assert.ok(t.fertility >= 0 && t.fertility <= 1);
    let i = t.i,
      n = 0;
    while (g.tiles[i].z > 0) {
      i = g.tiles[i].drain;
      assert.ok(n++ < N);
    }
  }
  assert.ok(world({ water: 1 }).g.land.length < g.land.length);
  assert.ok(world({ heat: -1 }).g.tiles[W * 70].temp < g.tiles[W * 70].temp);
});
test("Full save round trip including active effects, history, RNG and future", () => {
  const { s, g } = world();
  advance(s, g, 450);
  const c = s.cities[0];
  intervene(s, g, "rain", c.x, c.y);
  const restored = decode(JSON.stringify(s));
  assert.deepEqual(restored, s);
  advance(s, g, 200);
  advance(restored, geography(restored.config), 200);
  assert.deepEqual(restored, s);
  assert.throws(() => decode('{"version":1}'));
  const copy = structuredClone(s);
  copy.cities[0].owner = -1;
  assert.throws(() => decode(JSON.stringify(copy)));
});
test("Harvest responds to interventions, catastrophes reduce population, new societies can appear", () => {
  const a = world(),
    b = world(),
    c = a.s.cities[0];
  assert.equal(intervene(a.s, a.g, "people", 0, 0), "land");
  assert.equal(intervene(a.s, a.g, "people", c.x, c.y), "space");
  intervene(a.s, a.g, "drought", c.x, c.y);
  intervene(b.s, b.g, "resources", c.x, c.y);
  advance(a.s, a.g, 5);
  advance(b.s, b.g, 5);
  assert.ok(c.output < b.s.cities[0].output && c.goods < b.s.cities[0].goods);
  const before = c.pop;
  intervene(a.s, a.g, "quake", c.x, c.y);
  assert.ok(c.pop < before);
  intervene(a.s, a.g, "plague", c.x, c.y);
  assert.ok(c.plague > 0);
  const i = a.g.land[0].i;
  assert.equal(
    intervene(a.s, a.g, "people", i % W, Math.floor(i / W)),
    undefined,
  );
  advance(a.s, a.g, 40);
  assert.equal(a.s.effects.length, 0);
  audit(a.s, a.g);
});
test("Collapse and abandonment persist even with no remaining population", () => {
  const { s, g } = world({ count: 1, pop: 100 }),
    c = s.cities[0];
  intervene(s, g, "quake", c.x, c.y);
  advance(s, g, 200);
  assert.equal(s.civs.length, 0);
  assert.ok(s.log.some((e) => e.type === "abandon"));
  assert.deepEqual(s, decode(JSON.stringify(s)));
});
for (const [seed, years] of [
  ["Eldoria", 10000],
  ["Atlântico", 3000],
  ["Orbis", 3000],
]) {
  test(
    seed +
      " · " +
      years +
      " years of ecological, economic and political invariants",
    () => {
      const { s, g } = world({ seed });
      const types = new Set();
      for (let i = 0; i < years; i += 100) {
        advance(s, g, 100);
        audit(s, g);
        for (const e of s.log) types.add(e.type);
      }
      assert.ok(s.cities.length > 0);
      assert.ok(s.stats.at(-1).pop > s.stats[0].pop);
      assert.ok(s.stats.at(-1).area > s.stats[0].area);
      for (const e of s.log)
        for (const lang of [0, 1]) assert.ok(event(e, lang)[2]);
      assert.deepEqual(s, decode(JSON.stringify(s)));
      for (const type of [
        "trade",
        "ally",
        "city",
        "tech",
        "hunger",
        "war",
        "split",
        "plague",
      ])
        assert.ok(types.has(type), type);
      console.log(
        seed,
        years,
        s.stats.at(-1),
        s.civs.length,
        s.cities.length,
        types.size,
      );
    },
  );
}
