import { W, H, N, clamp, cell } from "./geography.js";
import { icons } from "./icons.js";
export const icon = (name, size = 18) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name]}</svg>`;
export function crest(p) {
  const emblems = [
    "sun",
    "moon",
    "flame",
    "anchor",
    "tree-pine",
    "bird",
    "gem",
    "sword",
    "ship",
    "mountain",
    "flower-2",
    "star",
  ];
  return `<svg class="crest" viewBox="0 0 40 46" style="color:${p.color}" aria-hidden="true"><path d="M2 6 Q12 6 20 1 Q28 6 38 6 L37 24 Q36 35 20 44 Q4 35 3 24Z" fill="#111926" stroke="#111926" stroke-width="3"/><path d="M2 6 Q12 6 20 1 Q28 6 38 6 L37 24 Q36 35 20 44 Q4 35 3 24Z" fill="currentColor" stroke="#ffe5b2" stroke-width="1.5"/><path d="M5 9 Q14 8 20 4 Q26 8 35 9 L34 24 Q33 33 20 40 Q7 33 6 24Z" fill="#0a1420" fill-opacity=".65" stroke="#152133"/><g transform="translate(8 9)" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round">${icons[emblems[p.id % 12]]}</g></svg>`;
}
const resources = {
  wood: "#36ba86",
  stone: "#c8c2cf",
  ore: "#fc8958",
  grain: "#ffcf5c",
  fish: "#53d4f6",
};
export const palettes = {
  resources,
  population: { low: "#fff29f", medium: "#fe9e3e", high: "#e83251" },
  fertility: { low: "#b56437", medium: "#f4d26e", high: "#3ab975" },
};
const hit = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
export class Atlas {
  constructor(el, select) {
    this.el = el;
    this.canvas = el.querySelector("canvas");
    this.ctx = this.canvas.getContext("2d");
    this.labels = el.querySelector("#labels");
    this.layer = "borders";
    this.select = select;
    this.homeView = true;
    this.k = 1;
    this.x = 119;
    this.y = 72;
    this.resize = new ResizeObserver(() => this.draw());
    this.resize.observe(el);
    const points = new Map();
    let start, drag;
    el.onpointerdown = (e) => {
      if (e.button) return;
      el.style.cursor = "";
      el.setPointerCapture(e.pointerId);
      start = { x: e.clientX, y: e.clientY };
      points.set(e.pointerId, start);
      drag = points.size > 1;
    };
    el.onpointermove = (e) => {
      if (!points.has(e.pointerId)) {
        const rect = el.getBoundingClientRect();
        const hover = this.marks?.find(
          (m) =>
            Math.abs(m.x - e.clientX + rect.left) < m.w &&
            Math.abs(m.y - e.clientY + rect.top) < m.h,
        );
        el.style.cursor = el.classList.contains("creating")
          ? "crosshair"
          : hover
            ? "pointer"
            : "";
        return;
      }
      const pt = { x: e.clientX, y: e.clientY },
        prev = points.get(e.pointerId);
      if (hit(pt, start) > 4) drag = true;
      points.set(e.pointerId, pt);
      if (points.size === 2) {
        const second = [...points.values()].find((v) => v !== pt);
        const m = mid(pt, second),
          rect = el.getBoundingClientRect();
        this.zoom(
          hit(pt, second) / Math.max(1, hit(prev, second)),
          m.x - rect.left,
          m.y - rect.top,
        );
      } else if (drag) {
        this.homeView = false;
        this.x -= (pt.x - prev.x) / this.scale;
        this.y -= (pt.y - prev.y) / this.scale;
        this.draw();
      }
    };
    el.onpointercancel = (e) => points.delete(e.pointerId);
    el.onpointerup = (e) => {
      if (!points.delete(e.pointerId) || drag || !this.s) return;
      const rect = el.getBoundingClientRect(),
        px = e.clientX - rect.left,
        py = e.clientY - rect.top;
      const mark = this.marks.find(
        (m) => Math.abs(m.x - px) < m.w && Math.abs(m.y - py) < m.h,
      );
      const x = this.x + (px - this.w / 2) / this.scale,
        y = this.y + (py - this.h / 2) / this.scale;
      if (x >= 0 && x < W && y >= 0 && y < H)
        this.select(x, y, mark?.id, this.owner[cell(x, y)]);
    };
    el.addEventListener(
      "wheel",
      (e) => {
        e.preventDefault();
        const rect = el.getBoundingClientRect();
        this.zoom(
          Math.exp(-clamp(e.deltaY, -160, 160) * 0.002),
          e.clientX - rect.left,
          e.clientY - rect.top,
        );
      },
      { passive: false },
    );
  }
  zoom(mult, px = this.w / 2, py = this.h / 2) {
    if (!this.scale) return;
    this.homeView = false;
    const old = this.k;
    this.k = clamp(old * mult, 0.61, 6);
    this.x += ((px - this.w / 2) * (1 - old / this.k)) / this.scale;
    this.y += ((py - this.h / 2) * (1 - old / this.k)) / this.scale;
    this.draw();
  }
  home() {
    this.homeView = true;
    this.k = 1;
    this.draw();
  }
  focus(c) {
    this.homeView = false;
    this.k = 2.5;
    this.x = c.x;
    this.y = c.y;
    this.draw();
  }
  update(s, owner, g) {
    this.s = s;
    this.owner = owner;
    this.g = g;
    this.overlay = document.createElement("canvas");
    const o = this.overlay;
    o.width = W;
    o.height = H;
    const ctx = o.getContext("2d"),
      colors = new Map(s.civs.map((p) => [p.id, p.color]));
    this.edges = new Map();
    const value = new Float32Array(N);
    if (this.layer === "population")
      for (const c of s.cities)
        for (let i = -12; i <= 12; i++)
          for (let j = -12; j <= 12; j++) {
            const k = cell(c.x + i, c.y + j);
            value[k] += Math.max(0, 1 - Math.hypot(i, j) / 12) * c.pop;
          }
    if (this.layer !== "terrain")
      for (const t of g.land) {
        const i = t.i,
          x = i % W,
          y = Math.floor(i / W),
          a = owner[i];
        let color;
        if (this.layer === "borders") {
          if (a < 0) continue;
          color = colors.get(a);
          // March the four cell centres, smoothing corners across diagonal neighbours.

          const edge = (x1, y1, x2, y2) => {
            if (!this.edges.has(a)) this.edges.set(a, new Path2D());
            const path = this.edges.get(a);
            path.moveTo(x + x1, y + y1);
            path.lineTo(x + x2, y + y2);
          };
          for (const [dx, dy] of [
            [1, 0],
            [0, 1],
            [-1, 0],
            [0, -1],
          ]) {
            const j = i + dx + dy * W;
            if (owner[j] === a || g.tiles[j].z <= 0) continue;
            const tip = (side) => {
              const across = side * (-dy + dx * W);
              if (owner[i + across] !== a)
                return [
                  0.5 + dx * 0.25 - side * dy * 0.25,
                  0.5 + dy * 0.25 + side * dx * 0.25,
                ];
              if (owner[j + across] === a)
                return [
                  0.5 + dx * 0.75 - side * dy * 0.25,
                  0.5 + dy * 0.75 + side * dx * 0.25,
                ];
              return [
                0.5 + dx * 0.5 - side * dy * 0.5,
                0.5 + dy * 0.5 + side * dx * 0.5,
              ];
            };
            edge(...tip(-1), ...tip(1));
          }
        } else if (this.layer === "resources") color = resources[t.resource];
        else if (this.layer === "population") {
          const n = value[i];
          color =
            n > 12500
              ? "#e83251"
              : n > 4500
                ? "#fe9e3e"
                : n > 100
                  ? "#fff29f"
                  : "#102332";
        } else
          color =
            t.fertility > 0.68
              ? "#3ab975"
              : t.fertility > 0.4
                ? "#f4d26e"
                : "#b56437";
        ctx.fillStyle = color;
        ctx.fillRect(x, y, 1, 1);
      }
    this.draw();
  }
  draw() {
    const { ctx, el, image, s } = this;
    if (!image || !s || !this.overlay) return;
    const w = (this.w = el.clientWidth),
      h = (this.h = el.clientHeight),
      D = Math.min(2, devicePixelRatio);
    if (this.homeView) {
      const demo = s.config.seed === "Eldoria";
      this.x = demo ? (w < 760 ? 113 : 119) : 128;
      this.y = demo ? 78 : 72;
    }
    const scale = (this.scale =
      (w < 760
        ? Math.min(w / 128, h / 142)
        : Math.min(h / 121, Math.max(w / 232, Math.min(w / 188, h / 145)))) *
      this.k);
    this.x = clamp(this.x, 0, W);
    this.y = clamp(this.y, 0, H);
    const l = w / 2 - this.x * scale,
      t = h / 2 - this.y * scale;
    const c = this.canvas;
    if (c.width !== Math.round(w * D) || c.height !== Math.round(h * D)) {
      c.width = Math.round(w * D);
      c.height = Math.round(h * D);
    }
    ctx.setTransform(D, 0, 0, D, 0, 0);
    ctx.fillStyle = "#0c2336";
    ctx.fillRect(0, 0, w, h);
    ctx.translate(l, t);
    ctx.scale(scale, scale);
    ctx.drawImage(image, 0, 0, W, H);
    ctx.globalAlpha = this.layer === "borders" ? 0.34 : 0.7;
    ctx.drawImage(this.overlay, 0, 0, W, H);
    ctx.globalAlpha = 1;
    ctx.lineCap = "round";
    for (const [id, path] of this.edges) {
      const color = s.civs.find((p) => p.id === id).color;
      ctx.strokeStyle = "#0b122799";
      ctx.lineWidth = 4 / scale;
      ctx.stroke(path);
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.15 / scale;
      ctx.stroke(path);
    }
    for (const e of s.effects) {
      ctx.beginPath();
      ctx.arc(e.x, e.y, 16, 0, Math.PI * 2);
      ctx.strokeStyle =
        e.type === "rain"
          ? "#7acaff"
          : e.type === "drought"
            ? "#ff8552"
            : "#fce57b";
      ctx.lineWidth = 2 / scale;
      ctx.fillStyle = ctx.strokeStyle + "38";
      ctx.fill();
      ctx.stroke();
    }
    ctx.setTransform(D, 0, 0, D, 0, 0);
    const marks = (this.marks = []);
    let html = "";
    const mobile = w < 760 || h < 510,
      small = mobile || this.k < 0.87;
    const positions = [];
    for (const p of [...s.civs].sort((a, b) => b.pop - a.pop)) {
      const c = s.cities.find((c) => c.id === p.capital),
        x = l + c.x * scale,
        y = t + c.y * scale;
      if (x < -120 || x > w + 120 || y < -80 || y > h + 80) continue;
      const overlap = positions.some(
        (m) =>
          Math.abs(m.y - y) < (small ? 48 : 71) &&
          Math.abs(m.x - x) < (small ? 84 : 122),
      );
      if (overlap) continue;
      positions.push({ x, y });
      marks.push({ id: c.id, x, y, w: 21, h: 24 });
      marks.push({
        id: c.id,
        x,
        y: y + (small ? 23 : 32),
        w: p.name.length * (small ? 4 : 6),
        h: 10,
      });
      html += `<div class="flag ${small ? "small" : ""}" style="left:${x}px;top:${y}px">${crest(p)}<span>${p.name.replaceAll("&", "&amp;").replaceAll("<", "&lt;")}</span></div>`;
    }
    for (const c of s.cities) {
      if (marks.some((m) => m.id === c.id)) continue;
      const x = l + c.x * scale,
        y = t + c.y * scale,
        p = s.civs.find((p) => p.id === c.owner);
      if (
        positions.some(
          (m) =>
            (Math.abs(m.x - x) < 17 && Math.abs(m.y - y) < 19) ||
            (Math.abs(m.x - x) < 51 &&
              Math.abs(m.y + (small ? 23 : 32) - y) < 12),
        )
      )
        continue;
      marks.push({ id: c.id, x, y, w: 12, h: 12 });
      ctx.beginPath();
      ctx.arc(x, y, c.urban ? 5 : 3.6, 0, Math.PI * 2);
      ctx.lineWidth = 3;
      ctx.strokeStyle = "#12202b";
      ctx.stroke();
      ctx.fillStyle = p.color;
      ctx.fill();
      ctx.strokeStyle = "#ffeacb";
      ctx.lineWidth = 1;
      ctx.stroke();
      if (this.k >= 1.65) {
        ctx.textAlign = "center";
        ctx.font = "600 12px Inter, sans-serif";
        ctx.lineWidth = 3;
        ctx.strokeStyle = "#0e1927";
        ctx.strokeText(c.name, x, y + 19);
        ctx.fillStyle = "white";
        ctx.fillText(c.name, x, y + 19);
      }
    }
    this.labels.innerHTML = html;
  }
}
