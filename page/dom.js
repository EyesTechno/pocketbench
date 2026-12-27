// Makes the elements of the page.

export const isMac = /Mac|iPhone|iPad/.test(navigator.platform);
export const canHover = matchMedia("(any-hover: hover)");

export const $ = (id) => document.getElementById(id);

export function el(tag, props = {}, ...children) {
  const element = Object.assign(document.createElement(tag), props);
  element.append(...children);
  return element;
}

// For children that are only there sometimes: `...showIf(isOpen, list)`.
export const showIf = (condition, ...children) => (condition ? children : []);

// Fills the main part. A page that is open inside it only hides, because taking it out would close it.
export function paint(...children) {
  const view = $("view");
  for (const child of [...view.children]) {
    if (child.id === "guest") child.hidden = true;
    else child.remove();
  }
  view.prepend(...children);
}

export const button = (text, onclick, props = {}) =>
  el("button", { type: "button", textContent: text, onclick, ...props });

const SVG = "http://www.w3.org/2000/svg";
const ICONS = {
  side: "M2.5 3.5h11v9h-11zM6.5 3.5v9",
  find: "M7 11.5a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9zM10.5 10.5l3.5 3.5",
  close: "M4 4l8 8M12 4l-8 8",
  star: "M8 2l1.8 3.9 4.2.5-3.1 2.9.8 4.2L8 11.4l-3.7 2.1.8-4.2L2 6.4l4.2-.5z",
  send: "M2.5 8h10M8.5 4l4 4-4 4",
  save: "M8 2.5v8M4.5 7L8 10.5 11.5 7M3 13.5h10",
  undo: "M6 3L2.5 6.5 6 10M3 6.5h6.5a3.5 3.5 0 0 1 0 7H6",
  help: "M2.5 3.5h11v9h-11zM9.5 3.5v9",
  dark: "M13 9.5A5.5 5.5 0 0 1 6.5 3a5.5 5.5 0 1 0 6.5 6.5z",
  light:
    "M8 5.2a2.8 2.8 0 1 0 0 5.6 2.8 2.8 0 0 0 0-5.6z" +
    "M8 1.5v1.3M8 13.2v1.3M1.5 8h1.3M13.2 8h1.3" +
    "M3.4 3.4l.9.9M11.7 11.7l.9.9M12.6 3.4l-.9.9M4.3 11.7l-.9.9",
};

function draw(shape, side) {
  const svg = document.createElementNS(SVG, "svg");
  const path = document.createElementNS(SVG, "path");
  svg.setAttribute("viewBox", `0 0 ${side} ${side}`);
  svg.setAttribute("aria-hidden", "true");
  path.setAttribute("d", shape);
  svg.append(path);
  return svg;
}

export const icon = (id) => draw(ICONS[id], 16);

// The drawing of icon.svg without its background, to go on the colors of the page.
export function logo() {
  const svg = draw("M6 11h20v5H6zM9 16h4v9H9zM19 16h4v9h-4z", 32);
  svg.classList.add("logo");
  return svg;
}

export function iconButton(id, label, onclick, props = {}) {
  const element = button("", onclick, { className: "icon", ariaLabel: label, title: label, ...props });
  element.append(icon(id));
  return element;
}
