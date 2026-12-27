import { W, H, field, clamp, hash, rand } from "./geography.js";

// Render once at atlas resolution, independent of the simulation and viewport.
export function paint(canvas, g, config) {
  const S = 9,
    w = W * S,
    h = H * S;
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d"),
    img = ctx.createImageData(w, h),
    data = img.data;
  const { sample, v } = field(config),
    t = {},
    row = new Float32Array(w);
  const state = { rng: hash(config.seed) },
    r = () => rand(state);
  const sea = new Uint8Array(w * h);
  let left = 0;
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const x = i / S,
        y = j / S,
        k = j * w + i,
        o = k * 4;
      data[o + 3] = 255;
      sample(x, y, t);
      const { z, temp, wet, rough } = t,
        m = clamp(t.peak);
      const grain = r() - 0.5,
        crag = v(x * 2.7, y * 2.7) * 0.06 + grain * 0.023;
      const elevation =
        z * 0.56 +
        rough * 0.39 +
        Math.max(0, m - 0.19) * (0.57 + crag * 3) +
        crag;
      let light = clamp(
        (elevation - left) * 2 + (elevation - row[i]) * 2.8,
        -0.46,
        0.5,
      );
      row[i] = left = elevation;
      if (z <= 0) {
        sea[k] = 1;
        const depth = clamp(1 + z * 5.9),
          shelf = depth * depth,
          deep = clamp(1 + z * 1.45);
        const coast = z > -0.014 ? 1 : 0;
        const shimmer = rough * 12 + grain * 6 + v(x * 0.42, y * 0.42) * 3;
        const contour =
          Math.abs(z + 0.095) < 0.003 || Math.abs(z + 0.195) < 0.003 ? 7 : 0;
        data[o] = 12 + deep * 4 + shelf * 18 + shimmer + coast * 87 + contour;
        data[o + 1] =
          35 + deep * 27 + shelf * 63 + shimmer + coast * 56 + contour;
        data[o + 2] =
          54 + deep * 32 + shelf * 49 + shimmer + coast * 32 + contour;
        continue;
      }
      const sand = clamp((0.33 - wet) * 6) * clamp((temp - 0.28) * 5);
      const wood = clamp((wet - 0.37) * 4);
      const beach = clamp(1 - z * 27);
      const high = clamp((m - 0.2) * 2.6),
        snow = clamp((m - 0.69 - temp * 0.19 + crag) * 7 + (0.19 - temp) * 5);
      const sun =
        0.91 +
        light * 1.18 +
        (rough + grain * 0.22) * 0.54 +
        v(x * 0.45, y * 0.45) * 0.14;
      let red = 120 + 93 * sand - 62 * wood,
        green = 148 + 27 * sand - 51 * wood,
        blue = 87 + 25 * sand - 15 * wood;
      const rock = 112 + m * 42;
      red += (rock - red) * high;
      green += (rock - 3 - green) * high;
      blue += (rock - 15 - blue) * high;
      red += (228 - red) * snow;
      green += (237 - green) * snow;
      blue += (234 - blue) * snow;
      data[o] = (red + (222 - red) * beach) * sun;
      data[o + 1] = (green + (204 - green) * beach) * sun;
      data[o + 2] = (blue + (143 - blue) * beach) * sun;
    }
  ctx.putImageData(img, 0, 0);
  // Small groves, with separately lit crowns and shadows.
  for (let i = 0; i < 214000; i++) {
    const x = r() * w,
      y = r() * h;
    if (sea[Math.floor(y) * w + Math.floor(x)]) continue;
    sample(x / S, y / S, t);
    if (
      t.wet + v(x * 0.052, y * 0.052) * 0.31 < 0.4 + r() * 0.18 ||
      t.peak > 0.4 ||
      t.z < 0.04
    )
      continue;
    const size = 1.5 + r() * 4;
    ctx.fillStyle = "rgba(16,36,29,.44)";
    ctx.fillRect(x - size * 0.25, y, size * 0.99, size * 0.55);
    ctx.beginPath();
    ctx.moveTo(x - size * 0.48, y + 0.5);
    ctx.lineTo(x, y - size);
    ctx.lineTo(x + size * 0.5, y + 0.5);
    ctx.fillStyle = r() > 0.4 ? "#244e38" : "#345a32";
    ctx.fill();
    ctx.fillStyle = "rgba(157,187,84,.68)";
    ctx.fillRect(x - size * 0.29, y - size * 0.6, size * 0.28, size * 0.55);
  }
  // Engraved peaks along the ridges.
  const summits = [];
  for (let i = 0; i < 11000; i++) {
    const x = r() * w,
      y = r() * h;
    sample(x / S, y / S, t);
    if (t.z < 0.09 || t.peak < 0.28 || sea[Math.floor(y) * w + Math.floor(x)])
      continue;
    summits.push([x, y, (5 + t.peak * 20) * (0.67 + r() * 0.63), t.temp]);
  }
  const face = (points, color) => {
    ctx.beginPath();
    for (let i = 0; i < points.length; i += 2)
      ctx.lineTo(points[i], points[i + 1]);
    ctx.fillStyle = color;
    ctx.fill();
  };
  for (const [x, y, a, temp] of summits.sort((a, b) => a[1] - b[1])) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(a, a);
    const p = r() * 0.34 - 0.17;
    face(
      [-1, 0, -0.43, -0.56, -0.34, -0.57, p, -1, 0.8, -0.06, 1, 0.12, 0, -0.11],
      "rgba(48,49,43,.65)",
    );
    face(
      [
        p,
        -0.965,
        0.3,
        -0.67,
        0.41,
        -0.61,
        0.86,
        0.045,
        0.02,
        -0.12,
        -0.38,
        -0.02,
      ],
      "#343c3d",
    );
    face(
      [
        -0.94,
        0.02,
        -0.42,
        -0.535,
        -0.34,
        -0.53,
        p,
        -0.965,
        -0.06,
        -0.54,
        0.02,
        -0.45,
        -0.36,
        -0.04,
        -0.33,
        -0.31,
      ],
      a > 16 ? "#b5aa8b" : "#9b9173",
    );
    face(
      [p, -0.93, 0.02, -0.51, 0.18, -0.46, 0.46, -0.15, 0.2, -0.56],
      "#777564",
    );
    face(
      [p, -0.97, -0.29, -0.47, -0.37, -0.44, -0.67, -0.17, -0.32, -0.53],
      "#e3d4ae",
    );
    if (a > 15 || temp < 0.39) {
      face(
        [
          p,
          -1,
          p * 0.52 - 0.27,
          -0.63,
          -0.15,
          -0.69,
          -0.14,
          -0.55,
          0.02,
          -0.71,
          0.19,
          -0.61,
          0.14,
          -0.73,
          0.31,
          -0.64,
        ],
        "#f9f5dd",
      );
      face(
        [p, -1, 0.04, -0.71, 0.17, -0.63, 0.16, -0.72, 0.29, -0.66],
        "#b2bcbc",
      );
    }
    ctx.restore();
  }
  for (const t of g.land) {
    if (!t.river) continue;
    const x = ((t.i % W) + 0.5) * S,
      y = (Math.floor(t.i / W) + 0.5) * S,
      dx = ((t.drain % W) + 0.5) * S - x,
      dy = (Math.floor(t.drain / W) + 0.5) * S - y;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.bezierCurveTo(
      x + dx * 0.33 + 3 * (r() - 0.5),
      y + dy * 0.33 + 6 * (r() - 0.5),
      x + dx * 0.66 + 6 * (r() - 0.5),
      y + dy * 0.66 + 3 * (r() - 0.5),
      x + dx,
      y + dy,
    );
    ctx.lineCap = "round";
    ctx.lineWidth = Math.min(5, 0.42 + Math.sqrt(t.flow) * 0.24) + 1.3;
    ctx.strokeStyle = "#364f48";
    ctx.stroke();
    ctx.lineWidth -= 1.3;
    ctx.strokeStyle = "#60b8cb";
    ctx.stroke();
  }
  // Thin surf line.
  ctx.fillStyle = "rgba(211,238,205,.53)";
  for (let i = w; i < sea.length - w; i++)
    if (sea[i] && (!sea[i + 1] || !sea[i - 1] || !sea[i - w] || !sea[i + w]))
      ctx.fillRect(i % w, Math.floor(i / w), 1, 1);
  return canvas;
}
