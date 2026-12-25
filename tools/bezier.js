import { fail } from "./fail.js";

const NAMES = { linear: [0, 0, 1, 1], ease: [0.25, 0.1, 0.25, 1], "ease-in": [0.42, 0, 1, 1], "ease-out": [0, 0, 0.58, 1], "ease-in-out": [0.42, 0, 0.58, 1] };
const curve = (a, b, t) => 3 * a * t * (1 - t) ** 2 + 3 * b * t * t * (1 - t) + t ** 3;

// How far the animation is at a moment, both from 0 to 1.
function progress([x1, y1, x2, y2], x) {
  let low = 0, high = 1;
  for (let i = 0; i < 50; i++) { const t = (low + high) / 2; if (curve(x1, x2, t) < x) low = t; else high = t; }
  return curve(y1, y2, (low + high) / 2);
}

function draw(points, css) {
  const svg = (tag, props) => { const e = document.createElementNS("http://www.w3.org/2000/svg", tag); for (const [k, v] of Object.entries(props)) e.setAttribute(k, v); return e; };
  const [x1, y1, x2, y2] = points, top = Math.max(1, y1, y2), low = Math.min(0, y1, y2), h = top - low;
  const at = (x, y) => `${x * 100} ${(top - y) * 100}`;
  const chart = svg("svg", { viewBox: `-4 -4 108 ${h * 100 + 8}`, "aria-hidden": "true" });
  chart.append(
    svg("path", { class: "frame", d: `M${at(0, 0)}L${at(1, 0)}L${at(1, 1)}L${at(0, 1)}Z` }),
    svg("path", { class: "handle", d: `M${at(0, 0)}L${at(x1, y1)}M${at(1, 1)}L${at(x2, y2)}` }),
    svg("path", { class: "curve", d: `M${at(0, 0)}C${at(x1, y1)} ${at(x2, y2)} ${at(1, 1)}` }),
  );
  const box = document.createElement("div"), track = document.createElement("div"), ball = document.createElement("i");
  box.className = "bezier"; track.append(ball); box.append(chart, track);
  // Three times and then still, and without movement for people who ask their system for less of it.
  if (!matchMedia("(prefers-reduced-motion: reduce)").matches) ball.animate([{ left: "0%" }, { left: "100%" }], { duration: 1500, endDelay: 700, easing: css, iterations: 3, fill: "forwards" });
  return box;
}

export default {
  name: { en: "Easing curve", es: "Curva de animación" },
  about: { en: "See a CSS cubic-bezier() and how it moves", es: "Mira un cubic-bezier() de CSS y cómo se mueve" },
  category: "css",
  fields: [{ id: "text", type: "text", label: { en: "cubic-bezier or keyword", es: "cubic-bezier o palabra clave" }, example: "cubic-bezier(0.34, 1.56, 0.64, 1)" }],
  run({ text }) {
    const input = text.trim().toLowerCase().replace(/;$/, "");
    const points = Object.hasOwn(NAMES, input) ? NAMES[input] : (/^(?:cubic-bezier\(([^()]*)\)|([^()]*))$/.exec(input)?.slice(1).find((s) => s !== undefined) ?? "").trim().split(/\s*,\s*|\s+/).map((s) => (/^[+-]?(\d+\.?\d*|\.\d+)$/.test(s) ? Number(s) : NaN));
    if (points.length !== 4 || points.some((n) => !(Math.abs(n) <= 100))) throw fail("Type four numbers, such as 0.25, 0.1, 0.25, 1, or a keyword such as ease-in.", "Escribe cuatro números, como 0.25, 0.1, 0.25, 1, o una palabra clave como ease-in.");
    if ([points[0], points[2]].some((x) => x < 0 || x > 1)) throw fail("The first and third numbers have to be between 0 and 1.", "El primer número y el tercero tienen que estar entre 0 y 1.");
    const css = `cubic-bezier(${points.join(", ")})`;
    return [
      { label: { en: "CSS", es: "CSS" }, value: css, preview: () => draw(points, css) },
      { label: { en: "Progress over time", es: "Avance en el tiempo" }, value: Array.from({ length: 11 }, (_, i) => `${`${i * 10}%`.padStart(4)}  ${(progress(points, i / 10) * 100).toFixed(1)}%`).join("\n") },
    ];
  },
};
