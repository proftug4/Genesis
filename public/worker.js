import { geography } from "./geography.js";
import { paint } from "./terrain.js";
import { create, advance, territories, intervene } from "./simulation.js";
let s, g;
onmessage = ({ data: m }) => {
  let error;
  if (m.config) {
    g = geography(m.config);
    s = m.state || create(m.config, g);
    if (m.years) advance(s, g, m.years);
    else territories(s, g);
    if (typeof OffscreenCanvas !== "undefined") {
      const image = paint(
        new OffscreenCanvas(1, 1),
        g,
        m.config,
      ).transferToImageBitmap();
      postMessage({ image }, [image]);
    } else postMessage({ fallback: true });
  } else if (m.years) advance(s, g, m.years);
  else error = intervene(s, g, m.action, m.x, m.y);
  postMessage({ s, owner: g.owner, error });
};
