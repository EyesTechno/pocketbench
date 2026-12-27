// Reads a color as CSS writes it: hex, a name, or a function such as rgb() or lab(), in their old and new forms.
import names from "./color-names.js";
import { clamp, hslToRgb, hwbToRgb, oklabToRgb, polarToAxes } from "./css-color.js";
import { fail } from "./fail.js";
import { cssValue } from "./texts.js";
import { displayP3ToRgb, labToRgb, linearToRgb } from "./wide-color.js";

const HEX = /^#?([\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/;
const FUNCTION = /^([a-z]+)\(([^()]*)\)$/;
const PREDEFINED = /^\s*(srgb|srgb-linear|display-p3)\s+(.*)$/s; // What color() has before its numbers.
const NUMBER = /^([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)(%?)$/; // "12", "-.5", "1e3" or "40%"
const ANGLE = /^(.*?\d\.?)(deg|grad|rad|turn)?$/;
const DEGREES = { deg: 1, grad: 0.9, rad: 180 / Math.PI, turn: 360 };

// The value in CSS that 100% means in each space.
const RGB_WHOLE = 255;
const LAB_AXIS = 125;
const LCH_CHROMA = 150;
const OKLAB_AXIS = 0.4;

// Not a number if the text is not one. `whole` is what 100% means.
function readNumber(text, whole) {
  if (text === "none") return 0;
  const [, amount = NaN, percent] = NUMBER.exec(text) || [];
  return percent ? (Number(amount) / 100) * whole : Number(amount);
}

function readAngle(text) {
  if (text.includes("%")) return NaN;
  const [, amount = text, unit = "deg"] = ANGLE.exec(text) || [];
  return (((readNumber(amount) * DEGREES[unit]) % 360) + 360) % 360;
}

const readShare = (text) => clamp(readNumber(text, 100), 100) / 100;
const readChroma = (text, whole) => Math.max(0, readNumber(text, whole));
const readChannels = (texts) => texts.map((text) => readNumber(text, 1));

// Each one gets the three values of a function. Channels go from 0 to 1, or beyond when sRGB cannot show the color.
const readRgb = (texts) => texts.map((text) => clamp(readNumber(text, RGB_WHOLE), RGB_WHOLE) / RGB_WHOLE);
const readHsl = ([hue, saturation, lightness]) => hslToRgb(readAngle(hue), readShare(saturation), readShare(lightness));

const SPACES = {
  rgb: readRgb,
  rgba: readRgb,
  hsl: readHsl,
  hsla: readHsl,
  hwb: ([hue, white, black]) => hwbToRgb(readAngle(hue), readShare(white), readShare(black)),
  lab: ([L, a, b]) => labToRgb(clamp(readNumber(L, 100), 100), readNumber(a, LAB_AXIS), readNumber(b, LAB_AXIS)),
  lch: ([L, C, hue]) =>
    labToRgb(clamp(readNumber(L, 100), 100), ...polarToAxes(readChroma(C, LCH_CHROMA), readAngle(hue))),
  oklab: ([L, a, b]) => oklabToRgb(clamp(readNumber(L, 1)), readNumber(a, OKLAB_AXIS), readNumber(b, OKLAB_AXIS)),
  oklch: ([L, C, hue]) =>
    oklabToRgb(clamp(readNumber(L, 1)), ...polarToAxes(readChroma(C, OKLAB_AXIS), readAngle(hue))),
  srgb: readChannels,
  "srgb-linear": (texts) => linearToRgb(readChannels(texts)),
  "display-p3": (texts) => displayP3ToRgb(readChannels(texts)),
};

const WITH_COMMAS = ["rgb", "rgba", "hsl", "hsla"];

function parseHex(digits) {
  const pairs = digits.length < 6 ? digits.replace(/./g, "$&$&") : digits;
  const channels = pairs.match(/../g).map((pair) => parseInt(pair, 16) / 255);
  return { rgb: channels.slice(0, 3), alpha: channels[3] ?? 1 };
}

// The three or four values of "255 157 115 / 50%" or, with commas, "255, 157, 115, 0.5". Null if they are not right.
function splitValues(inside, hasCommas) {
  const [main, last, ...rest] = hasCommas ? [inside] : inside.split("/");
  const values = main.trim().split(hasCommas ? /\s*,\s*/ : /\s+/);
  if (rest.length || (last !== undefined && values.length !== 3)) return null;
  if (last !== undefined) values.push(last.trim());
  return values.length === 3 || values.length === 4 ? values : null;
}

// "color(display-p3 1 0 0)" has the name of its space inside.
function splitFunction(input) {
  const [, name, inside = ""] = FUNCTION.exec(input) || [];
  if (name !== "color") return [name, inside];
  const [, space, values = ""] = PREDEFINED.exec(inside) || [];
  return [space, values];
}

function parseFunction(input) {
  const [space, inside] = splitFunction(input);
  if (!Object.hasOwn(SPACES, space ?? "")) return null;
  const hasCommas = inside.includes(",");
  const values = splitValues(inside, hasCommas);
  if (!values) return null;
  if (hasCommas && (!WITH_COMMAS.includes(space) || values.includes("none"))) return null;
  const rgb = SPACES[space](values.slice(0, 3));
  const alpha = clamp(readNumber(values[3] ?? "1", 1));
  return [...rgb, alpha].every(Number.isFinite) ? { rgb, alpha } : null;
}

export function parseColor(text) {
  const input = cssValue(text).toLowerCase();
  const digits = names.get(input) ?? HEX.exec(input)?.[1];
  const color = digits ? parseHex(digits) : parseFunction(input);
  if (color) return color;
  const shown = text.trim().slice(0, 40);
  throw fail(
    `"${shown}" is not a color such as #ff9d73, rgb(255 157 115), hsl(18 100% 73%) or oklch(0.78 0.13 45).`,
    `«${shown}» no es un color como #ff9d73, rgb(255 157 115), hsl(18 100% 73%) u oklch(0.78 0.13 45).`,
  );
}
