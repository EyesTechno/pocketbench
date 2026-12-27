// The bar between the panels of a tool. The pointer or the arrows move it, and a double click puts it back.
import { el } from "./dom.js";
import { t } from "./language.js";
import { setSize, size } from "./remembered.js";

// The share of the first panel, in percent.
const LEAST = 20;
const MOST = 80;
const START = { form: 36, compare: 50 };
const KEYS = { ArrowLeft: -2, ArrowUp: -2, ArrowRight: 2, ArrowDown: 2, Home: -100, End: 100 };

const createBar = () =>
  el("div", {
    className: "bar",
    role: "separator",
    tabIndex: 0,
    ariaLabel: t("resize"),
    ariaValueMin: String(LEAST),
    ariaValueMax: String(MOST),
    title: t("resize"),
  });

export function splitter(work, shape) {
  const start = START[shape] || 50;
  const key = `split-${shape}`;
  const bar = createBar();
  // The style sheet says when the panels are one above the other.
  const isStacked = () => shape === "compare" || getComputedStyle(work).getPropertyValue("--stacked") === "1";

  function move(to) {
    const share = Math.round(Math.min(MOST, Math.max(LEAST, Number(to) || start)));
    work.style.setProperty("--share", share);
    bar.ariaValueNow = String(share);
    return share;
  }
  const moveAndSave = (to) => setSize(key, move(to));

  move(size(key));
  bar.setAttribute("aria-orientation", isStacked() ? "horizontal" : "vertical");

  bar.onpointerdown = (event) => {
    event.preventDefault();
    bar.setPointerCapture(event.pointerId);
    bar.focus();
  };
  bar.onpointermove = (event) => {
    if (!bar.hasPointerCapture(event.pointerId)) return;
    const { left, top, width, height } = work.getBoundingClientRect();
    const share = isStacked() ? (event.clientY - top) / height : (event.clientX - left) / width;
    moveAndSave(100 * share);
  };
  bar.ondblclick = () => moveAndSave(start);
  bar.onkeydown = (event) => {
    const step = KEYS[event.key];
    if (!step) return;
    event.preventDefault();
    moveAndSave(Math.max(LEAST, Number(bar.ariaValueNow) + step));
  };
  return bar;
}
