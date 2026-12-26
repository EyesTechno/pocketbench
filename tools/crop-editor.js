// The image with the part to keep marked on it, and the controls to change it.
import { CHANGES, FIRST_VIEW, largestBox, moveBox, placeBox, sizeBox, sizeIn, wholeBox } from "./crop-box.js";
import { followPointer } from "./crop-marks.js";
import { createStage } from "./crop-stage.js";
import { element } from "./element.js";
import { same } from "./texts.js";

const LONG_STEP = 20; // With Shift, an arrow key moves one part of these.
const ARROWS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

const ICONS = {
  turnLeft: "M3.5 8.5a4.5 4.5 0 1 0 1.6-3.4M4.7 2v3.3H8",
  turnRight: "M12.5 8.5a4.5 4.5 0 1 1-1.6-3.4M11.3 2v3.3H8",
  flipAcross: "M8 2v12M6 4.5v7H2zM10 4.5v7h4z",
  flipDown: "M2 8h12M4.5 6h7V2zM4.5 10h7v4z",
};

const TEXTS = {
  ratio: { en: "Proportions", es: "Proporciones" },
  turnLeft: { en: "Turn to the left", es: "Girar a la izquierda" },
  turnRight: { en: "Turn to the right", es: "Girar a la derecha" },
  flipAcross: { en: "Flip left and right", es: "Voltear en horizontal" },
  flipDown: { en: "Flip top and bottom", es: "Voltear en vertical" },
  reset: { en: "Start again", es: "Empezar de nuevo" },
  numbers: { en: "Part to keep, in pixels", es: "Parte que se guarda, en píxeles" },
  x: { en: "Left", es: "Izquierda" },
  y: { en: "Top", es: "Arriba" },
  width: { en: "Width", es: "Ancho" },
  height: { en: "Height", es: "Alto" },
};

const FREE = "free";
const ORIGINAL = "original";
const RATIOS = ["1:1", "5:4", "4:3", "3:2", "16:9", "4:5", "3:4", "2:3", "9:16"];
const RATIO_NAMES = {
  [FREE]: { en: "Free", es: "Libres" },
  [ORIGINAL]: { en: "Those of the image", es: "Las de la imagen" },
  ...Object.fromEntries(RATIOS.map((ratio) => [ratio, same(ratio)])),
};

// "16:9" on its side is "9:16". The other two names stay the same.
const turnRatio = (name) => name.split(":").reverse().join(":");

function ratioOf(name, size) {
  if (name === FREE) return undefined;
  if (name === ORIGINAL) return size.width / size.height;
  const [across, down] = name.split(":");
  return across / down;
}

// What someone has chosen: how the image is seen, the part to keep and its proportions.
export const firstCrop = (size) => ({ view: FIRST_VIEW, box: wholeBox(size), ratioName: FREE });

function iconButton(name, lang, onclick) {
  const label = TEXTS[name][lang];
  const drawing = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  drawing.setAttribute("viewBox", "0 0 16 16");
  drawing.setAttribute("aria-hidden", "true");
  path.setAttribute("d", ICONS[name]);
  drawing.append(path);
  return element("button", { type: "button", className: "icon", title: label, ariaLabel: label, onclick }, drawing);
}

// A field with its label inside, so that it needs no id.
const labelled = (name, lang, input) => element("label", {}, element("span", {}, TEXTS[name][lang]), input);

// The four exact numbers. `apply` gets a name, a number and the box from before someone started to write, so that the
// "1" of "1200" does not leave anything behind.
function numberFields(lang, read, apply) {
  const inputs = {};
  const show = (except) => {
    const { box } = read();
    for (const [name, input] of Object.entries(inputs)) if (input !== except) input.value = box[name];
  };
  for (const name of ["x", "y", "width", "height"]) {
    const input = element("input", { type: "number", min: name === "x" || name === "y" ? 0 : 1, step: 1 });
    let before = read().box;
    const start = () => {
      before = read().box;
    };
    input.onfocus = start;
    input.oninput = () => {
      if (input.value !== "") apply(name, Number(input.value), before, input);
    };
    input.onchange = () => {
      show();
      start();
    };
    inputs[name] = input;
  }
  const fields = Object.entries(inputs).map(([name, input]) => labelled(name, lang, input));
  const group = element("div", { className: "numbers", role: "group", ariaLabel: TEXTS.numbers[lang] }, ...fields);
  return { group, show };
}

// The keys move an element that has the focus. `move` gets how much, in pixels of the image.
function followKeys(target, read, move) {
  target.onkeydown = (event) => {
    const arrow = ARROWS[event.key];
    if (!arrow || event.ctrlKey || event.metaKey || event.altKey) return;
    event.preventDefault();
    const { width, height } = read().size;
    const step = event.shiftKey ? Math.max(1, Math.round(Math.max(width, height) / LONG_STEP)) : 1;
    move(arrow[0] * step, arrow[1] * step);
  };
}

// The controls over the image: the proportions, the turns and the way back.
function createControls(lang, { onRatio, onView, onReset }) {
  const options = Object.entries(RATIO_NAMES).map(([value, text]) =>
    element("option", { value, textContent: text[lang] }),
  );
  const ratio = element("select", {}, ...options);
  ratio.onchange = () => onRatio(ratio.value);
  const buttons = Object.keys(CHANGES).map((name) => iconButton(name, lang, () => onView(name)));
  const reset = element("button", { type: "button", textContent: TEXTS.reset[lang], onclick: onReset });
  const group = element("div", { className: "controls" }, labelled("ratio", lang, ratio), ...buttons, reset);
  const show = (ratioName) => {
    ratio.value = ratioName;
  };
  return { group, show };
}

// The crop after turning or flipping what is seen.
function changeView({ view, box, ratioName }, name, size) {
  const { view: change, box: follow } = CHANGES[name];
  const changed = change(view);
  const isOnItsSide = changed.turns % 2 !== view.turns % 2;
  return { view: changed, box: follow(box, size), ratioName: isOnItsSide ? turnRatio(ratioName) : ratioName };
}

// The crop with other proportions. Free ones leave the part as it is.
function changeRatio({ box }, ratioName, size) {
  const ratio = ratioOf(ratioName, size);
  return { ratioName, box: ratio ? largestBox(ratio, box, size) : box };
}

// The box after pressing an arrow key in its corner. The other corner stays where it is while there is room.
function growBox({ box, size, ratio }, across, down) {
  const sides = across
    ? { width: Math.min(box.width + across, size.width - box.x) }
    : { height: Math.min(box.height + down, size.height - box.y) };
  return sizeBox(box, sides, size, ratio);
}

// `picture` is a canvas with the image, which can be smaller than its real `size`. `onChange` gets each new crop.
export function cropEditor({ picture, size: realSize, crop, lang, onChange }) {
  let now = crop;
  const read = () => {
    const size = sizeIn(now.view, realSize);
    return { box: now.box, size, ratio: ratioOf(now.ratioName, size) };
  };

  // `source` is the field that someone is writing in, which keeps what they write.
  function draw(source) {
    const { box, size } = read();
    stage.drawFrame(box, size);
    numbers.show(source);
    controls.show(now.ratioName);
  }
  function update(changes, source) {
    now = { ...now, ...changes };
    if (changes.view) stage.drawImage(now.view);
    draw(source);
    onChange(now);
  }

  const stage = createStage(picture, lang);
  const controls = createControls(lang, {
    onRatio: (name) => update(changeRatio(now, name, read().size)),
    onView: (name) => update(changeView(now, name, read().size)),
    onReset: () => update(firstCrop(realSize)),
  });
  const numbers = numberFields(lang, read, (name, value, before, input) => {
    const { size, ratio } = read();
    const isPlace = name === "x" || name === "y";
    const box = (isPlace ? placeBox : sizeBox)(before, { [name]: value }, size, ratio);
    update({ box }, input);
  });

  followPointer(stage.element, stage.frame, read, (box) => update({ box }));
  followKeys(stage.frame, read, (across, down) => update({ box: moveBox(now.box, across, down, read().size) }));
  followKeys(stage.corner, read, (across, down) => update({ box: growBox(read(), across, down) }));

  stage.drawImage(now.view);
  draw();
  return element("div", { className: "crop" }, controls.group, stage.element, numbers.group);
}
