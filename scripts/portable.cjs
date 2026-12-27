const fs = require("fs"),
  esbuild = require("esbuild");
const load = (file) => fs.readFileSync("public/" + file, "utf8");
const data = (file, type) =>
  "data:" +
  type +
  ";base64," +
  fs.readFileSync("public/" + file).toString("base64");
const bundle = (contents) =>
  esbuild.buildSync({
    stdin: { contents, resolveDir: process.cwd() + "/public" },
    bundle: true,
    write: false,
    format: "iife",
    target: "es2022",
    minify: true,
  }).outputFiles[0].text;
const worker = bundle(load("worker.js"));
const app = bundle(
  load("app.js")
    .replaceAll("./logo.svg", data("logo.svg", "image/svg+xml"))
    .split('if ("serviceWorker" in navigator)')[0]
    .replace(
      'new Worker("./worker.js", { type: "module" })',
      () =>
        "new Worker(URL.createObjectURL(new Blob([" +
        JSON.stringify(worker) +
        '],{type:"text/javascript"})))',
    ),
);
let css = load("design.css");
for (const font of ["body.woff2", "title.woff2"])
  css = css.replace(
    "url(" + font + ")",
    "url(" + data(font, "font/woff2") + ")",
  );
const html = load("index.html")
  .replaceAll("./logo.svg", data("logo.svg", "image/svg+xml"))
  .replace(
    "default-src 'self';",
    "default-src 'none'; worker-src blob:; font-src data:; img-src data:; script-src 'unsafe-inline';",
  )
  .replace(
    '<link rel="stylesheet" href="./design.css" />',
    () => "<style>" + css + "</style>",
  )
  .replace('<script type="module" src="./app.js"></script>', "")
  .replace("</body>", () => "<script>" + app + "</script></body>")
  .replace(
    "</html>",
    () =>
      "<!--\n" +
      load("licenses.txt").replaceAll("-->", "-- >") +
      "\n-->\n</html>",
  );
fs.writeFileSync("Genesis.html", html);
