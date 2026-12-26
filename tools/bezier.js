import { element } from "./element.js";
import { fail } from "./fail.js";
import { cssValue } from "./texts.js";

const NAMES = {
  linear: [0, 0, 1, 1],
  ease: [0.25, 0.1, 0.25, 1],
  "ease-in": [0.42, 0, 1, 1],
  "ease-out": [0, 0, 0.58, 1],
  "ease-in-out": [0.42, 0, 0.58, 1],
};

const SVG = "http://www.w3.org/2000/svg";
const NUMBER = /^[+-]?(\d+\.?\d*|\.\d+)$/;
const ROUNDS = 50; // To find a moment of the curve with all the digits of a number.

const curve = (a, b, t) => 3 * a * t * (1 - t) ** 2 + 3 * b * t * t * (1 - t) + t ** 3;

// How far the animation is at a moment, both from 0 to 1.
function progress([x1, y1, x2, y2], moment) {
  let low = 0;
  let high = 1;
  for (let i = 0; i < ROUNDS; i++) {
    const middle = (low + high) / 2;
    if (curve(x1, x2, middle) < moment) low = middle;
    else high = middle;
  }
  return curve(y1, y2, (low + high) / 2);
}

// The curve inside "transition: opacity 200ms ease-in;", or the text as it is.
function findCurve(text) {
  const value = cssValue(text).toLowerCase();
  const [curve] = /cubic-bezier\([^()]*\)/.exec(value) ?? [];
  const keyword = value.split(/[\s,]+/).find((word) => Object.hasOwn(NAMES, word));
  return curve ?? keyword ?? value;
}

// "cubic-bezier(0.4, 0, 1, 1)", "0.4 0 1 1" or a keyword. What is not a number becomes NaN.
function readPoints(input) {
  if (Object.hasOwn(NAMES, input)) return NAMES[input];
  const [, inside, bare] = /^(?:cubic-bezier\(([^()]*)\)|([^()]*))$/.exec(input) || [];
  const numbers = (inside ?? bare ?? "").trim().split(/\s*,\s*|\s+/);
  return numbers.map((text) => (NUMBER.test(text) ? Number(text) : NaN));
}

function svgElement(tag, attributes) {
  const made = document.createElementNS(SVG, tag);
  for (const [name, value] of Object.entries(attributes)) made.setAttribute(name, value);
  return made;
}

function drawChart([x1, y1, x2, y2]) {
  const top = Math.max(1, y1, y2);
  const height = top - Math.min(0, y1, y2);
  const at = (x, y) => `${x * 100} ${(top - y) * 100}`;
  const chart = svgElement("svg", { viewBox: `-4 -4 108 ${height * 100 + 8}`, "aria-hidden": "true" });
  chart.append(
    svgElement("path", { class: "frame", d: `M${at(0, 0)}L${at(1, 0)}L${at(1, 1)}L${at(0, 1)}Z` }),
    svgElement("path", { class: "handle", d: `M${at(0, 0)}L${at(x1, y1)}M${at(1, 1)}L${at(x2, y2)}` }),
    svgElement("path", { class: "curve", d: `M${at(0, 0)}C${at(x1, y1)} ${at(x2, y2)} ${at(1, 1)}` }),
  );
  return chart;
}

function drawBall(easing) {
  const ball = element("i");
  // Three times and then still, and without movement for people who ask their system for less of it.
  if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
    const timing = { duration: 1500, endDelay: 700, easing, iterations: 3, fill: "forwards" };
    ball.animate([{ left: "0%" }, { left: "100%" }], timing);
  }
  return ball;
}

function draw(points, easing) {
  const track = element("div", {}, drawBall(easing));
  return element("div", { className: "bezier" }, drawChart(points), track);
}

export default {
  name: { en: "Easing curve", es: "Curva de animación" },
  about: {
    en: "See a CSS cubic-bezier() and how it moves",
    es: "Mira un cubic-bezier() de CSS y cómo se mueve",
  },
  category: "css",
  fields: [
    {
      id: "text",
      type: "text",
      label: { en: "cubic-bezier or keyword", es: "cubic-bezier o palabra clave" },
      example: "cubic-bezier(0.34, 1.56, 0.64, 1)",
    },
  ],

  run({ text }) {
    const points = readPoints(findCurve(text));
    if (points.length !== 4 || points.some((n) => !(Math.abs(n) <= 100))) {
      throw fail(
        "Type four numbers, such as 0.25, 0.1, 0.25, 1, or a keyword such as ease-in.",
        "Escribe cuatro números, como 0.25, 0.1, 0.25, 1, o una palabra clave como ease-in.",
      );
    }
    if ([points[0], points[2]].some((x) => x < 0 || x > 1)) {
      throw fail(
        "The first and third numbers have to be between 0 and 1.",
        "El primer número y el tercero tienen que estar entre 0 y 1.",
      );
    }
    const css = `cubic-bezier(${points.join(", ")})`;
    const rows = Array.from({ length: 11 }, (_, i) => {
      const time = `${i * 10}%`.padStart(4);
      return `${time}  ${(progress(points, i / 10) * 100).toFixed(1)}%`;
    });
    return [
      { label: { en: "CSS", es: "CSS" }, value: css, preview: () => draw(points, css) },
      { label: { en: "Progress over time", es: "Avance en el tiempo" }, value: rows.join("\n") },
    ];
  },
};
