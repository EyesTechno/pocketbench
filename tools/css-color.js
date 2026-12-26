import { toHex as bytesToHex } from "./bytes.js";
import names from "./color-names.js";
import { fail } from "./fail.js";
import { cssValue } from "./texts.js";

// Colors as [red, green, blue], where 0 to 1 is what sRGB can show, and other color spaces as their own three numbers.
export const clamp = (number, max = 1) => Math.min(max, Math.max(0, number));

// Between the numbers of a color and the light that they give. Also below 0, for the colors that sRGB cannot show.
function linear(channel) {
  const size = Math.abs(channel);
  return size <= 0.04045 ? channel / 12.92 : Math.sign(channel) * ((size + 0.055) / 1.055) ** 2.4;
}

function gamma(light) {
  const size = Math.abs(light);
  return size <= 0.0031308 ? light * 12.92 : Math.sign(light) * (1.055 * size ** (1 / 2.4) - 0.055);
}

export function hslToRgb(hue, saturation, lightness) {
  const strength = saturation * Math.min(lightness, 1 - lightness);
  const channel = (offset) => {
    const place = (offset + hue / 30) % 12;
    return lightness - strength * Math.max(-1, Math.min(place - 3, 9 - place, 1));
  };
  return [channel(0), channel(8), channel(4)];
}

function hueOf([r, g, b], max, range) {
  if (max === r) return (g - b) / range + 6;
  if (max === g) return (b - r) / range + 2;
  return (r - g) / range + 4;
}

export function rgbToHsl(rgb) {
  const max = Math.max(...rgb);
  const min = Math.min(...rgb);
  const range = max - min;
  const lightness = (max + min) / 2;
  if (range < 1e-9) return [0, 0, lightness];
  const hue = (hueOf(rgb, max, range) * 60) % 360;
  return [hue, range / (1 - Math.abs(2 * lightness - 1)), lightness];
}

// Björn Ottosson's Oklab, the space behind CSS oklch(). The names of the variables are those of his article.
export function oklchToRgb(L, C, hue) {
  const a = C * Math.cos((hue * Math.PI) / 180);
  const b = C * Math.sin((hue * Math.PI) / 180);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ].map(gamma);
}

export function rgbToOklch(rgb) {
  const [r, g, b] = rgb.map(linear);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const okB = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const C = Math.hypot(a, okB);
  // A gray has no hue.
  if (C < 1e-4) return [L, 0, 0];
  return [L, C, ((Math.atan2(okB, a) * 180) / Math.PI + 360) % 360];
}

// WCAG 2 relative luminance.
export function luminance(rgb) {
  const [r, g, b] = rgb.map(linear);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

const HEX = /^#?([\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/;
const FUNCTION = /^(rgb|hsl|oklch)a?\(([^()]*)\)$/;
const NUMBER = /^([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)(%?)$/; // "12", "-.5", "1e3" or "40%"
const ANGLE = /^(.*?\d\.?)(deg|grad|rad|turn)?$/;
const DEGREES = { deg: 1, grad: 0.9, rad: 180 / Math.PI, turn: 360 };

function parseHex(digits) {
  const pairs = digits.length < 6 ? digits.replace(/./g, "$&$&") : digits;
  const channels = pairs.match(/../g).map((pair) => parseInt(pair, 16) / 255);
  return { rgb: channels.slice(0, 3), alpha: channels[3] ?? 1 };
}

// The three or four values of "255 157 115 / 50%" or, with commas, "255, 157, 115, 0.5". Undefined if they are
// not right.
function splitValues(inside, hasCommas) {
  const [main, last, ...rest] = hasCommas ? [inside] : inside.split("/");
  const values = main.trim().split(hasCommas ? /\s*,\s*/ : /\s+/);
  if (rest.length || (last !== undefined && values.length !== 3)) return;
  if (last !== undefined) values.push(last.trim());
  if (values.length === 3 || values.length === 4) return values;
}

// Reads hex, rgb(), hsl() and oklch(), in their old and new forms. Channels go from 0 to 1; oklch() can go beyond, when
// sRGB cannot show the color.
export function parseColor(text) {
  const shown = text.trim().slice(0, 40);
  const bad = () =>
    fail(
      `"${shown}" is not a color such as #ff9d73, rgb(255 157 115), hsl(18 100% 73%) or oklch(0.78 0.13 45).`,
      `«${shown}» no es un color como #ff9d73, rgb(255 157 115), hsl(18 100% 73%) u oklch(0.78 0.13 45).`,
    );
  const input = cssValue(text).toLowerCase();
  const digits = names.get(input) ?? HEX.exec(input)?.[1];
  if (digits) return parseHex(digits);

  const [, space, inside = ""] = FUNCTION.exec(input) || [];
  const hasCommas = inside.includes(",");
  const values = space && splitValues(inside, hasCommas);
  if (!values || (hasCommas && space === "oklch")) throw bad();

  // `whole` is what 100% means.
  const number = (value, whole) => {
    if (value === "none" && !hasCommas) return 0;
    const [, amount, percent] = NUMBER.exec(value) || [];
    if (!amount) throw bad();
    return percent ? (Number(amount) / 100) * whole : Number(amount);
  };
  const angle = (value) => {
    if (value.includes("%")) throw bad();
    const [, amount = value, unit = "deg"] = ANGLE.exec(value) || [];
    return (((number(amount, 0) * DEGREES[unit]) % 360) + 360) % 360;
  };

  const [first, second, third, fourth] = values;
  const alpha = fourth === undefined ? 1 : clamp(number(fourth, 1));
  if (space === "rgb") {
    return { rgb: [first, second, third].map((value) => clamp(number(value, 255), 255) / 255), alpha };
  }
  if (space === "hsl") {
    const [saturation, lightness] = [second, third].map((value) => clamp(number(value, 100), 100) / 100);
    return { rgb: hslToRgb(angle(first), saturation, lightness), alpha };
  }
  return { rgb: oklchToRgb(clamp(number(first, 1)), Math.max(0, number(second, 0.4)), angle(third)), alpha };
}

const byte = (channel) => Math.round(clamp(channel) * 255);
const short = (number, digits) => String(Number(number.toFixed(digits)));
const alphaPart = (alpha) => (alpha < 1 ? ` / ${short(alpha, 3)}` : "");

export function toHex(rgb, alpha = 1) {
  const channels = byte(alpha) < 255 ? [...rgb, alpha] : rgb;
  return `#${bytesToHex(channels.map(byte))}`;
}

export const toRgb = (rgb, alpha = 1) => `rgb(${rgb.map(byte).join(" ")}${alphaPart(alpha)})`;

export function toHsl(rgb, alpha = 1) {
  const [hue, saturation, lightness] = rgbToHsl(rgb.map((channel) => clamp(channel)));
  return `hsl(${short(hue, 1)} ${short(saturation * 100, 1)}% ${short(lightness * 100, 1)}%${alphaPart(alpha)})`;
}

export function toOklch(rgb, alpha = 1) {
  const [lightness, chroma, hue] = rgbToOklch(rgb);
  return `oklch(${short(lightness, 5)} ${short(chroma, 5)} ${short(hue, 3)}${alphaPart(alpha)})`;
}
