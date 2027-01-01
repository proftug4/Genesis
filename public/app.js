import { Atlas, crest, icon as I, palettes } from "./map.js";
import { demo, level, flowFields } from "./simulation.js";
import { cell, geography, W } from "./geography.js";
import { paint } from "./terrain.js";
import { dict, term, event } from "./text.js";
import { read, write, decode, save, slots } from "./storage.js";
const $ = (q) => document.querySelector(q),
  dialog = $("dialog");
const E = (s) =>
  String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
let lang = Number(read("language") === "1"),
  s,
  g,
  worker,
  busy = false,
  running = true,
  speed = 1,
  creator = false,
  action = "people",
  timer,
  toastTimer;
let collapsed = new Set(),
  menu = "",
  filter = "",
  offset = 0,
  previous = "",
  queue = [];
const T = (k) => dict[k][lang],
  number = (n) =>
    Math.round(n)
      .toLocaleString(lang ? "en-GB" : "pt-PT")
      .replace(/(?<=\d)\s(?=\d)/g, "\u202f");
const year = (y) => T("year") + " " + number(y);
const B = (id, html, cls = "", label = "") =>
  `<button type="button" data-id="${id}" class="${cls}" ${label ? 'aria-label="' + label + '" title="' + label + '"' : ""}>${html}</button>`;
const btn = (id, icon, key = id, cls = "") =>
  B(id, I(icon, 19), "square " + cls, T(key));
const line = (key, value) =>
  `<div class="line"><span>${T(key)}</span><strong>${value}</strong></div>`;
const atlas = new Atlas($("#atlas"), (x, y, id, owner) => {
  if (menu) {
    menu = "";
    hud();
    return;
  }
  if (creator) {
    send({ action, x, y });
    return;
  }
  if (id != null) open("city", id);
  else if (owner >= 0) open("civ", owner);
  else if (g.tiles[cell(x, y)].z > 0) open("tile", cell(x, y));
});
function notify(key) {
  clearTimeout(toastTimer);
  (dialog.open ? dialog : document.body).append($("#toast"));
  $("#toast").textContent = T(key);
  $("#toast").classList.add("visible");
  toastTimer = setTimeout(() => $("#toast").classList.remove("visible"), 2700);
}
let protectedSession = false;
function persist() {
  if (!protectedSession && s && !write("session", JSON.stringify(s))) notify("storage");
}
function launch(config, state, years = 0) {
  clearTimeout(timer);
  worker?.terminate();
  if (s) previous = JSON.stringify(s);
  s = null;
  queue = [];
  menu = "";
  creator = false;
  speed = 1;
  running = !state;
  dialog.close();
  $("#hud").innerHTML = "";
  $("#loading").hidden = false;
  worker = new Worker("./worker.js", { type: "module" });
  worker.onerror = () => {
    busy = false;
    running = false;
    $("#loading").textContent = T("error");
  };
  worker.onmessage = ({ data }) => {
    if (data.image || data.fallback) {
      g = geography(config);
      if (data.fallback) {
        atlas.image = paint(document.createElement("canvas"), g, config);
      } else {
        atlas.image?.close?.();
        atlas.image = data.image;
      }
      return;
    }
    const first = !s;
    s = data.s;
    busy = false;
    if (first) {
      atlas.s = s;
      atlas.k = 1;
      atlas.homeView = true;
      $("#loading").hidden = true;
      header();
      if (protectedSession) open("worlds");
    }
    atlas.update(s, data.owner, g);
    hud(!first);
    if (data.error) notify(data.error);
    else if (creator && lastAction) notify("applied");
    if (first || s.year % 5 === 0 || lastAction) persist();
    if (queue.length) send(queue.shift());
    else clock();
  };
  send({ config, state, years }, true);
}
let lastAction = false;
function send(msg, initial = false) {
  if (!initial && busy) {
    queue.push(msg);
    return;
  }
  clearTimeout(timer);
  lastAction = !!msg.action;
  busy = true;
  worker.postMessage(msg);
}
function clock() {
  clearTimeout(timer);
  if (!busy && s && running && !dialog.open && !document.hidden)
    timer = setTimeout(
      () => send({ years: speed === 50 ? 5 : 1 }),
      speed === 50 ? 200 : 2000 / speed,
    );
}
document.addEventListener("visibilitychange", () => {
  if (document.hidden) persist();
  clock();
});
window.addEventListener("pagehide", persist);
function header() {
  document.documentElement.lang = lang ? "en" : "pt-PT";
  const nav = [
    ["map", "map"],
    ["civs", "crown"],
    ["timeline", "scroll-text"],
    ["charts", "chart-no-axes-combined"],
  ];
  $("header").innerHTML =
    `<div class="brand"><img src="./logo.svg" alt="">Genesis</div>${B("worlds", "<span>" + E(s.config.name) + "</span>" + I("chevron-down", 15), "world", T("worlds"))}
 <nav>${nav.map(([k, i]) => B(k, I(i) + "<span>" + T(k) + "</span>", k === "map" ? "active" : "", T(k))).join("")}</nav>
 <div class="tools">${btn("save", "save")}${btn("settings", "settings")}${B("new", I("plus") + "<span>" + T("new") + "</span>", "primary", T("new"))}${btn("menu", "menu")}</div>`;
}
function events(list) {
  return list
    .map((e) => {
      const [i, c, txt] = event(e, lang);
      return `<div class="event ${c}"><i>${I(i, 16)}</i><div><time>${year(e.year)}</time><div>${E(txt)}</div></div></div>`;
    })
    .join("");
}
const actions = {
  people: "users-round",
  resources: "gem",
  rain: "cloud-rain",
  drought: "sun",
  plague: "skull",
  quake: "mountain",
};
const layers = {
  borders: "flag",
  terrain: "mountain",
  population: "users",
  resources: "gem",
  fertility: "sprout",
};
function choices(list, key, prefix) {
  return Object.entries(list)
    .map(([k, i]) =>
      B(
        prefix + "-" + k,
        I(i) + T(k) + (key === k ? I("check", 16) : ""),
        key === k ? "chosen" : "",
      ),
    )
    .join("");
}
function panel(k, i, child) {
  return `<section class="glass ${k} ${collapsed.has(k) ? "fold" : ""}">${B(k, I(i, 19) + T(k) + I(collapsed.has(k) ? "chevron-down" : "chevron-up", 16), "sectionHead")}${collapsed.has(k) ? "" : child}</section>`;
}
function hud(tick = false) {
  const pop = s.civs.reduce((n, p) => n + p.pop, 0);
  const wars = Object.values(s.relations).filter(
    (r) => r.status === "war",
  ).length;
  const stats = [
    ["pop", "users-round", "mint", pop],
    ["civs", "crown", "gold", s.civs.length],
    ["cities", "castle", "blue", s.cities.length],
    ["wars", "swords", "red", wars],
  ];
  const statsPanel = panel(
    "summary",
    "globe",
    '<div class="metrics">' +
      stats
        .map(([k, i, c, v]) =>
          B(
            k === "pop" ? "charts" : k === "wars" ? "warsView" : "civs",
            I(i, 17) + T(k) + "<strong>" + number(v) + "</strong>",
            c,
          ),
        )
        .join("") +
      "</div>",
  );
  const feed = panel(
    "title",
    "scroll-text",
    '<div class="feed">' +
      events(s.log.slice(-4).reverse()) +
      "</div>" +
      B("timeline", T("see") + I("arrow-right", 15), "link"),
  );
  const palette = palettes[atlas.layer];
  const mode = creator ? "creator" : "observer";
  if (tick && $(".date")) {
    $(".date").textContent = year(s.year);
    document
      .querySelectorAll(".metrics strong")
      .forEach((el, i) => (el.textContent = number(stats[i][3])));
    if ($(".feed")) $(".feed").innerHTML = events(s.log.slice(-4).reverse());
    $(".mobileStats").innerHTML =
      I("users-round", 15) + number(pop) + I("crown", 15) + s.civs.length;
    return;
  }
  $("#hud").innerHTML = `<aside class="left">${statsPanel}
 <div class="stack">${B("layers", I("layers", 19) + T("layers") + I(menu === "layers" ? "chevron-up" : "chevron-down", 14), "glass trigger")}
 ${
   menu === "layers"
     ? '<div class="glass options">' +
       choices(layers, atlas.layer, "layer") +
       "</div>"
     : palette
       ? '<div class="glass legend"><b>' +
         T(atlas.layer) +
         "</b>" +
         Object.entries(palette)
           .map(
             ([k, v]) =>
               '<span><i style="background:' + v + '"></i>' + T(k) + "</span>",
           )
           .join("") +
         "</div>"
       : ""
 }</div></aside>
 ${feed}
 <div class="bottomLeft">
 ${menu === "mode" ? '<div class="glass options">' + choices({ observer: "eye", creator: "wand-sparkles" }, mode, "mode") + "</div>" : ""}
 ${menu === "action" ? '<div class="glass options">' + choices(actions, action, "action") + "</div>" : ""}
 ${creator ? B("action", I(actions[action]) + T(action) + I("chevron-up", 14), "glass trigger tool") : ""}
 ${B("mode", I(creator ? "wand-sparkles" : "eye", 19) + T(mode) + I("chevron-up", 14), "glass trigger")}
 </div>
 ${creator ? '<div class="target glass">' + T("target") + " · " + T(action) + "</div>" : ""}
 <div class="clock glass">
 ${B("toggle", I(running ? "pause" : "play", 20), "round", T(running ? "pause" : "play"))}
 <div class="date">${year(s.year)}</div><div class="speeds">${[1, 2, 5, 10, 50].map((v) => B("speed-" + v, v + "×", speed === v ? "selected" : "", T("speed") + " " + v + "×")).join("")}</div></div>
 <div class="compass"><span>N</span><svg viewBox="0 0 100 100"><g fill="none" stroke="currentColor"><circle cx="50" cy="50" r="33"/><circle cx="50" cy="50" r="29" stroke-dasharray="1 4"/>${[45, 135, 225, 315, 0, 90, 180, 270].map((a, i) => `<g transform="rotate(${a} 50 50)"><path d="M50 50 L44 44 L50 ${i < 4 ? 20 : 2} L56 44 Z" fill="#132637"/><path d="M50 50 L44 44 L50 ${i < 4 ? 20 : 2}Z" fill="currentColor"/></g>`).join("")}<circle cx="50" cy="50" r="4" fill="#203445"/></g></svg></div>
 <div class="zoom glass">${btn("more", "plus")}${btn("less", "minus")}${btn("reset", "focus")}</div>
 <div class="mobileStats glass">${I("users-round", 15)}${number(pop)}${I("crown", 15)}${s.civs.length}</div>`;
  $("#atlas").classList.toggle("creating", creator);
}
function configLines(q) {
  return (
    line("seed", E(q.seed)) +
    line("water", T(["low", "medium", "high"][q.water + 1])) +
    line("heat", T(["cold", "mild", "hot"][q.heat + 1])) +
    line("count", q.count) +
    line("peopleStart", number(q.pop))
  );
}
function newForm() {
  const value = Math.floor(Math.random() * 900000) + 100000;
  const input = (key, v, type = "text", extra = "") =>
    `<label>${T(key)}<input name="${key}" type="${type}" required maxlength="32" value="${v}" ${extra}></label>`;
  const select = (key, list) =>
    `<label>${T(key)}<select name="${key}">${list.map((k, i) => '<option value="' + (i - 1) + '" ' + (i === 1 ? "selected" : "") + ">" + T(k) + "</option>").join("")}</select></label>`;
  return `<form id="create"><div class="two">${input("name", "Nova Terra")}${input("seed", value)}${select("heat", ["cold", "mild", "hot"])}${select("water", ["low", "medium", "high"])}${input("count", 6, "number", 'min="1" max="10"')}${input("pop", 1100, "number", 'min="100" max="5000"')}</div>
 <p>${T("explain")}</p><div class="row">${B("demo", I("play") + T("demo"), "outline")}<button class="primary" type="submit">${I("sparkles")}${T("generate")}</button></div></form>`;
}
function civRow(p) {
  return B(
    "civ-" + p.id,
    crest(p) +
      "<div>" +
      E(p.name) +
      "<small>" +
      T(level(p)) +
      " · " +
      number(p.pop) +
      "</small></div>" +
      I("chevron-right"),
    "list",
  );
}
function townRow(c) {
  return B(
    "city-" + c.id,
    I(c.urban ? "castle" : "house") +
      E(c.name) +
      "<small>" +
      number(c.pop) +
      "</small>" +
      I("chevron-right"),
    "list",
  );
}
function info(i) {
  const t = g.tiles[i],
    effects = s.effects.filter(
      (e) =>
        Math.hypot(e.x - (i % W) - 0.5, e.y - Math.floor(i / W) - 0.5) < 16,
    );
  return (
    line("terrain", T(t.biome) + (t.river ? " · " + T("river") : "")) +
    line("fertility", number(t.fertility * 100) + "%") +
    line("resources", T(t.resource)) +
    effects
      .map((e) => line("active", T(e.type) + " " + T("until") + " " + e.until))
      .join("")
  );
}
function detail(p) {
  const towns = s.cities.filter((c) => c.owner === p.id),
    capital = towns.find((c) => c.id === p.capital);
  const allies = Object.values(s.relations).filter((r) =>
    [r.a, r.b].includes(p.id),
  );
  return (
    '<div class="identity">' +
    crest(p) +
    T(level(p)) +
    " · " +
    year(p.born) +
    "</div>" +
    line("capital", E(capital.name)) +
    line("pop", number(p.pop)) +
    line("area", number(p.area) + " " + T("cells")) +
    line("output", number(p.output)) +
    line("goods", number(p.goods)) +
    line("science", term("tech", p.tech, lang)) +
    line("culture", term("culture", p.culture, lang)) +
    line("faith", term("faith", p.faith, lang)) +
    B("locate-" + capital.id, I("focus") + T("locate"), "outline wide") +
    (allies.length
      ? "<h3>" +
        T("relations") +
        "</h3>" +
        allies
          .map((r) =>
            line(
              r.status,
              E(s.civs.find((q) => q.id === (r.a === p.id ? r.b : r.a)).name),
            ),
          )
          .join("")
      : "") +
    "<h3>" +
    T("cities") +
    "</h3>" +
    towns.map(townRow).join("")
  );
}
function balance(flow, id) {
  if (!flow) return "";
  const rows = id == null ? flow.rows : flow.rows.filter((r) => r.id === id);
  if (!rows.length && id != null) return "";
  return ["before", ...flowFields, "after"].map((k) =>
    line(k === "war" ? "warLoss" : k === "flood" ? "floodLoss" : k === "quake" ? "quakeLoss" : k === "abandon" ? "abandonLoss" : k,
      number(rows.reduce((n,r) => n + r[k], 0)))).join("");
}
function demographic(id) {
  const annual = s.demography?.annual?.year === s.year ? s.demography.annual : null,
    direct = s.demography?.direct?.year === s.year ? s.demography.direct : null;
  return "<h3>" + T("annualBalance") + "</h3>" +
    (annual ? balance(annual,id) || "<p>" + T("notApplicable") + "</p>" : "<p>" + T("unknownBalance") + "</p>") +
    (direct ? "<h3>" + T("directBalance") + "</h3>" + (balance(direct,id) || "<p>" + T("notApplicable") + "</p>") : "");
}
function city(c) {
  return (
    civRow(s.civs.find((p) => p.id === c.owner)) +
    line(c.urban ? "city" : "village", year(c.born)) +
    ["pop", "food", "output", "goods"]
      .map((k) => line(k, number(c[k])))
      .join("") +
    demographic(c.id) +
    line("unrest", number(c.unrest * 100) + "%") +
    info(cell(c.x, c.y)) +
    B("locate-" + c.id, I("focus") + T("locate"), "outline wide")
  );
}
function chart(k, color) {
  const arr = s.stats.slice();
  if (arr.at(-1).year !== s.year)
    arr.push({ year: s.year, [k]: s.civs.reduce((n, p) => n + p[k], 0) });
  const max = Math.max(1, ...arr.map((a) => a[k]));
  const points = arr.map((a) => [
    (400 * a.year) / Math.max(1, s.year),
    92 - (a[k] / max) * 88,
  ]);
  const path = "M" + points.map(([x, y]) => x + "," + y).join(" L");
  return `<article style="--chart:${color}"><div class="line">${T(k)}<b>${number(arr.at(-1)[k])}</b></div>
 <svg viewBox="0 0 400 94"><path d="M0 4H400M0 48H400M0 92H400" stroke="#ffffff22" stroke-dasharray="3 3"/><path d="${path}V92H0Z" fill="var(--chart)" opacity=".12"/><path d="${path}" fill="none" stroke="var(--chart)" stroke-width="2"/></svg>
 <small>0 <span>${T("max")} · ${number(max)}</span> ${year(s.year)}</small></article>`;
}
function timeline() {
  const list = s.log
    .filter((e) =>
      (year(e.year) + " " + event(e, lang)[2])
        .toLowerCase()
        .includes(filter.toLowerCase()),
    )
    .reverse();
  $("#results").innerHTML =
    (events(list.slice(offset, offset + 25)) || "<p>" + T("none") + "</p>") +
    '<div class="row">' +
    (offset ? btn("prev", "chevron-left") : "") +
    (offset + 25 < list.length ? btn("next", "chevron-right") : "") +
    "</div>";
}
function open(k, id) {
  menu = "";
  clearTimeout(timer);
  hud();
  let label = T("world"),
    body = "",
    back = "";
  if (dict[k]) label = T(k);
  switch (k) {
    case "menu":
      body = ["worlds", "save", "settings", "new", "summary", "help"]
        .map((i) => B(i, T(i) + I("chevron-right"), "list"))
        .join("");
      break;
    case "summary":
      body =
        configLines(s.config) +
        line("cities", s.cities.length) +
        line(
          "wars",
          Object.values(s.relations).filter((r) => r.status === "war").length,
        ) +
        B("charts", T("charts") + I("arrow-right"), "list");
      break;
    case "worlds": {
      const archive = slots();
      body =
        (protectedSession ? "<p role=\"alert\">" + T("protectedSession") + "</p>" + B("recover", T("recoverSession"), "wide outline") : "") +
        "<h3>" +
        E(s.config.name) +
        " · " +
        year(s.year) +
        "</h3>" +
        configLines(s.config) +
        B("repeat", I("rotate-ccw") + T("repeat"), "wide outline") +
        '<div class="row">' +
        B("export", I("download") + T("export"), "outline") +
        B("import", I("upload") + T("import"), "outline") +
        "</div><h3>" +
        T("archive") +
        "</h3>" +
        (previous
          ? B("last", I("history") + T("last") + I("chevron-right"), "list")
          : "") +
        (archive === null ? "<p role=\"alert\">" + T("invalidArchive") + "</p>" : archive
          .map((e) =>
            B(
              "load-" + e.id,
              E(e.name) + " · " + year(e.year) + I("chevron-right"),
              "list",
            ),
          )
          .join("") || "<p>" + T("noSaves") + "</p>") +
        "<p>" +
        T("notes") +
        "</p>" +
        (archive === null ? "" : B("save", I("save") + T("save"), "primary wide"));
      break;
    }
    case "new":
      body = newForm();
      break;
    case "settings":
      body =
        "<h3>" +
        T("language") +
        '</h3><div class="row">' +
        B("lang-0", "Português (PT)", lang ? "outline" : "primary") +
        B("lang-1", "English", lang ? "primary" : "outline") +
        "</div>" +
        B("help", I("book-open") + T("help") + I("chevron-right"), "list") +
        B(
          "worlds",
          I("folder-open") + T("worlds") + I("chevron-right"),
          "list",
        ) +
        B("demo", I("play") + T("demo") + I("chevron-right"), "list");
      break;
    case "help":
      body = ["guide", "guide2", "guide3", "guide4"]
        .map((k) => "<p>" + T(k) + "</p>")
        .join("");
      back = "settings";
      break;
    case "civs":
      body =
        [...s.civs]
          .sort((a, b) => b.pop - a.pop)
          .map(civRow)
          .join("") || T("none");
      break;
    case "civ": {
      const p = s.civs.find((p) => p.id === id);
      label = E(p.name);
      body = detail(p);
      back = "civs";
      break;
    }
    case "tile":
      label = T("unclaimed");
      body = info(id);
      break;
    case "city": {
      const c = s.cities.find((c) => c.id === id);
      label = E(c.name);
      body = city(c);
      back = "civ-" + c.owner;
      break;
    }
    case "timeline":
      filter = "";
      offset = 0;
      body =
        '<label class="search">' +
        I("search") +
        '<input type="search" id="search" placeholder="' +
        T("search") +
        '"></label><div id="results"></div>';
      break;
    case "charts":
      body =
        chart("pop", "#64d7bd") +
        chart("output", "#e7bf79") +
        chart("area", "#85b7f0") + demographic();
      break;
  }
  document.body.append($("#toast"));
  dialog.innerHTML = `<div class="dialogHead">${back ? btn(back, "arrow-left", "back") : ""}<h2>${label}</h2>${btn("close", "x")}</div><div class="content">${body}</div>`;
  if (!dialog.open) dialog.showModal();
  if (k === "timeline") {
    timeline();
    $("#search").oninput = (e) => {
      filter = e.target.value;
      offset = 0;
      timeline();
    };
  }
}
dialog.onclose = () => {
  document.body.append($("#toast"));
  clock();
};
dialog.onclick = (e) => {
  if (e.target === dialog && e.clientX !== 0) {
    const r = dialog.getBoundingClientRect();
    if (
      e.clientX < r.left ||
      e.clientX > r.right ||
      e.clientY < r.top ||
      e.clientY > r.bottom
    )
      dialog.close();
  }
};
dialog.onsubmit = (e) => {
  e.preventDefault();
  const q = Object.fromEntries(new FormData(e.target));
  for (const k of ["pop", "count", "water", "heat"]) q[k] = Number(q[k]);
  q.seed = q.seed.trim() || "Genesis";
  q.name = q.name.trim() || "Genesis";
  protectedSession = false;
  launch(q);
};
function load(json) {
  try {
    const data = decode(json);
    protectedSession = false;
    launch(data.config, data);
  } catch (e) {
    const reason = { schema: "invalidSchema", reference: "invalidReference", aggregate: "invalidAggregate", chronology: "invalidChronology", ledger: "invalidLedger" }[e.code];
    notify(reason || "invalid");
  }
}
$("#file").onchange = async (e) => {
  const f = e.target.files[0];
  e.target.value = "";
  if (!f || f.size > 2000000) {
    notify("invalid");
    return;
  }
  load(await f.text());
};
document.addEventListener("click", (e) => {
  const el = e.target.closest("button[data-id]");
  if (!el || !s) return;
  const [k, v] = el.dataset.id.split("-"),
    id = Number(v);
  switch (k) {
    case "map":
    case "close":
      dialog.close();
      menu = "";
      break;
    case "summary":
    case "title":
      if (dialog.open) {
        open(k);
        return;
      }
      if (collapsed.has(k)) collapsed.delete(k);
      else collapsed.add(k);
      break;
    case "toggle":
      running = !running;
      clock();
      break;
    case "speed":
      speed = id;
      running = true;
      clock();
      break;
    case "layers":
    case "mode":
    case "action":
      if (v) {
        if (k === "mode") {
          creator = v === "creator";
          menu = creator ? "action" : "";
        } else {
          action = v;
          menu = "";
        }
      } else menu = menu === k ? "" : k;
      break;
    case "layer":
      atlas.layer = v;
      menu = "";
      atlas.update(s, atlas.owner, g);
      break;
    case "more":
      atlas.zoom(1.32);
      break;
    case "less":
      atlas.zoom(0.76);
      break;
    case "reset":
      atlas.home();
      break;
    case "locate":
      atlas.focus(s.cities.find((c) => c.id === id));
      dialog.close();
      break;
    case "lang":
      lang = id;
      write("language", String(lang));
      header();
      open("settings");
      break;
    case "demo":
      protectedSession = false;
      launch(demo, null, 232);
      return;
    case "repeat":
      protectedSession = false;
      launch(s.config);
      return;
    case "warsView":
      open("timeline");
      filter = T("war");
      $("#search").value = filter;
      timeline();
      break;
    case "prev":
    case "next":
      offset += k === "prev" ? -25 : 25;
      timeline();
      $(".content").scrollTop = 0;
      break;
    case "save":
      notify(save(s) ? "saved" : "storage");
      if (dialog.open) dialog.close();
      break;
    case "last":
      load(previous);
      return;
    case "load":
      load(read("save" + id));
      return;
    case "recover":
    case "export": {
      const link = document.createElement("a");
      link.href = URL.createObjectURL(
        new Blob([k === "recover" ? stored : JSON.stringify(s)], { type: "application/json" }),
      );
      link.download = k === "recover" ? "Genesis-session-recovery.json" : "Genesis-" + s.year + ".json";
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 5000);
      break;
    }
    case "import":
      $("#file").click();
      break;
    default:
      open(k, id);
      return;
  }
  hud();
});
document.addEventListener("keydown", (e) => {
  if (dialog.open || !s) return;
  if (e.key === "Escape") {
    menu = "";
    creator = false;
    hud();
  }
  if (e.code === "Space" && e.target === document.body) {
    e.preventDefault();
    running = !running;
    clock();
    hud();
  }
  if (e.key === "+" || e.key === "-") atlas.zoom(e.key === "+" ? 1.25 : 0.8);
});
let restored;
const stored = read("session");
try {
  restored = stored ? decode(stored) : null;
} catch {
  protectedSession = true;
}
if (restored) launch(restored.config, restored);
else launch(demo, null, 232);
if ("serviceWorker" in navigator)
  navigator.serviceWorker.register("./sw.js").catch(() => {});
