// The same continuous height field feeds both settlement cells and the finer relief map.
export const W = 256,
  H = 144,
  N = W * H;
export const clamp = (a, l = 0, h = 1) => Math.max(l, Math.min(a, h));
export function hash(seed) {
  let n = 2166136261;
  for (const c of seed) n = Math.imul(n ^ c.charCodeAt(0), 16777619);
  return n >>> 0;
}
export function rand(s) {
  s.rng = (s.rng + 0x6d2b79f5) >>> 0;
  let t = Math.imul(s.rng ^ (s.rng >>> 15), 1 | s.rng);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
export function field({ seed, water, heat }) {
  const state = { rng: hash(seed) },
    r = () => rand(state);
  const noise = Float32Array.from({ length: 65536 }, () => r() - 0.5);
  function v(x, y) {
    const i = Math.floor(x),
      j = Math.floor(y),
      k = (j * 256 + i) & 65535;
    let a = x - i,
      b = y - j;
    a *= a * (3 - 2 * a);
    b *= b * (3 - 2 * b);
    return (
      (noise[k] * (1 - a) + noise[(k + 1) & 65535] * a) * (1 - b) +
      (noise[(k + 256) & 65535] * (1 - a) + noise[(k + 257) & 65535] * a) * b
    );
  }
  const atlas = seed === "Eldoria";
  const masses = atlas
    ? [
        [69, 43, 39, 29],
        [93, 60, 26, 29],
        [61, 93, 33, 32],
        [119, 85, 30, 21],
        [144, 36, 35, 26],
        [170, 60, 32, 25],
        [155, 110, 27, 23],
        [209, 94, 25, 24],
        [20, 61, 16, 19],
        [213, 26, 18, 15],
        [104, 12, 14, 12],
      ]
    : Array.from({ length: 15 }, (_, i) => [
        25 + (i % 5) * 50 + 24 * (r() - 0.5),
        24 + Math.floor(i / 5) * 48 + 23 * (r() - 0.5),
        13 + r() * 22,
        13 + r() * 17,
      ]);
  // Precompute a smooth envelope for the main continental plates.
  const base = new Float32Array(320 * 208);
  for (let y = -32; y < H + 32; y++)
    for (let x = -32; x < W + 32; x++) {
      let best = -5;
      for (const [a, b, c, d] of masses)
        best = Math.max(best, 1 - ((x - a) / c) ** 2 - ((y - b) / d) ** 2);
      base[(y + 32) * 320 + x + 32] = best;
    }
  function sample(x, y, t) {
    const a =
        x + 32 + v(x * 0.036, y * 0.036) * 18 + v(x * 0.113, y * 0.113) * 5,
      b = y + 32 + v(y * 0.044, x * 0.044 + 89) * 18 + v(y * 0.1, x * 0.1) * 5;
    const i = Math.floor(a),
      j = Math.floor(b),
      k = i + j * 320,
      u = a - i,
      w = b - j;
    const plate =
      ((1 - u) * base[k] + u * base[k + 1]) * (1 - w) +
      ((1 - u) * base[k + 320] + u * base[k + 321]) * w;
    const rough =
      v(x * 0.136, y * 0.136) * 0.31 +
      v(x * 0.32, y * 0.32) * 0.19 +
      v(x * 0.77, y * 0.77) * 0.11 +
      v(x * 1.83, y * 1.83) * 0.067 +
      v(x * 4, y * 4) * 0.04;
    const edge = Math.min(x, y, W - x, H - y);
    t.z =
      Math.min(1.35, plate) * 0.43 +
      v(x * 0.063, y * 0.063) * 0.54 +
      rough -
      0.08 -
      water * 0.11 -
      Math.max(0, (9 - edge) * 0.12);
    t.temp =
      1 -
      Math.abs(y / H - 0.5) * 1.52 +
      heat * 0.12 +
      v(x * 0.033, y * 0.033) * 0.25;
    t.wet =
      v(x * 0.045 + 60, y * 0.045) * 0.7 +
      v(x * 0.1, y * 0.1) * 0.25 +
      0.67 -
      0.34 * t.temp +
      rough * 0.4;
    const ridge = Math.abs(
      v(x * 0.082 + rough * 0.27, y * 0.082) * 1.3 + rough * 0.65,
    );
    t.peak =
      clamp(
        (t.z * 0.95 + v(x * 0.055, y * 0.055 + 42) * 0.62 + 0.055 - 0.34) * 3.5,
      ) *
      (1 - ridge * 1.6);
    t.rough = rough;
    return t;
  }
  return { sample, v };
}
export const cell = (x, y) => Math.floor(y) * W + Math.floor(x);
export function geography(config) {
  const { sample } = field(config);
  const tiles = Array.from({ length: N }, (_, i) =>
    sample((i % W) + 0.5, Math.floor(i / W) + 0.5, { i }),
  );
  // Flood from the sea in order of increasing spill elevation. Every river reaches a coast.
  const queue = [],
    visited = new Uint8Array(N);
  function push(i, h) {
    let j = queue.length;
    while (j > 0 && queue[(j - 1) >> 1].h > h) {
      queue[j] = queue[(j - 1) >> 1];
      j = (j - 1) >> 1;
    }
    queue[j] = { i, h };
  }
  function pop() {
    const a = queue[0],
      b = queue.pop();
    if (queue.length) {
      let j = 0;
      while (2 * j + 1 < queue.length) {
        let k = 2 * j + 1;
        if (queue[k + 1]?.h < queue[k].h) k++;
        if (queue[k].h >= b.h) break;
        queue[j] = queue[k];
        j = k;
      }
      queue[j] = b;
    }
    return a;
  }
  const land = tiles.filter((t) => t.z > 0);
  for (const t of land) {
    for (const d of [-1, 1, W, -W])
      if (tiles[t.i + d].z <= 0) {
        push(t.i, t.z);
        t.drain = t.i + d;
        visited[t.i] = 1;
        break;
      }
  }
  const order = [];
  while (queue.length) {
    const { i, h } = pop();
    order.push(i);
    for (const d of [1, -1, W, -W, W + 1, W - 1, 1 - W, -1 - W]) {
      const j = i + d,
        t = tiles[j];
      if (t.z > 0 && !visited[j]) {
        visited[j] = 1;
        t.drain = i;
        push(j, Math.max(h, t.z) + 0.001);
      }
    }
  }
  for (const i of order.reverse()) {
    const t = tiles[i],
      out = tiles[t.drain];
    t.flow = (t.flow || 0) + Math.max(0.05, t.wet);
    out.flow = (out.flow || 0) + t.flow;
    if (t.flow > 14) t.river = true;
  }
  for (const t of land) {
    t.biome =
      t.peak > 0.44
        ? "mountain"
        : t.temp < 0.32
          ? "tundra"
          : t.wet < 0.24
            ? "desert"
            : t.wet > 0.55
              ? "forest"
              : "plain";
    t.fertility = clamp(
      (t.wet + 0.22) * (1.17 - Math.abs(0.66 - t.temp)) +
        (t.river ? 0.34 : 0) -
        Math.max(0, t.peak) * 0.55,
      0.05,
      1,
    );
    t.resource =
      t.peak > 0.32
        ? "ore"
        : t.wet > 0.55
          ? "wood"
          : t.fertility > 0.6
            ? "grain"
            : t.river
              ? "fish"
              : "stone";
  }
  return { tiles, land };
}
