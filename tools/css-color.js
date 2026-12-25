import { fail } from "./fail.js";

const clamp = (n, max = 1) => Math.min(max, Math.max(0, n));
const linear = (c) => (Math.abs(c) <= 0.04045 ? c / 12.92 : Math.sign(c) * ((Math.abs(c) + 0.055) / 1.055) ** 2.4);
const gamma = (c) => (Math.abs(c) <= 0.0031308 ? c * 12.92 : Math.sign(c) * (1.055 * Math.abs(c) ** (1 / 2.4) - 0.055));

export function hslToRgb(h, s, l) {
  const f = (n) => { const k = (n + h / 30) % 12; return l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1)); };
  return [f(0), f(8), f(4)];
}
export function rgbToHsl([r, g, b]) {
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min, l = (max + min) / 2;
  if (d < 1e-9) return [0, 0, l];
  const h = max === r ? (g - b) / d + 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [(h * 60) % 360, d / (1 - Math.abs(2 * l - 1)), l];
}
// Björn Ottosson's Oklab, the space behind CSS oklch().
export function oklchToRgb(L, C, h) {
  const a = C * Math.cos((h * Math.PI) / 180), b = C * Math.sin((h * Math.PI) / 180);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s].map(gamma);
}
export function rgbToOklch(rgb) {
  const [r, g, b] = rgb.map(linear);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s, C = Math.hypot(A, B);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, C < 1e-4 ? 0 : C, C < 1e-4 ? 0 : ((Math.atan2(B, A) * 180) / Math.PI + 360) % 360];
}
// WCAG 2 relative luminance.
export const luminance = (rgb) => { const [r, g, b] = rgb.map(linear); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };

// Reads hex, rgb(), hsl() and oklch(), in their old and new forms. Channels go from 0 to 1; oklch() can go beyond, when sRGB cannot show the color.
export function parseColor(text) {
  const bad = () => fail(`"${text.trim().slice(0, 40)}" is not a color such as #ff9d73, rgb(255 157 115), hsl(18 100% 73%) or oklch(0.78 0.13 45).`, `«${text.trim().slice(0, 40)}» no es un color como #ff9d73, rgb(255 157 115), hsl(18 100% 73%) u oklch(0.78 0.13 45).`);
  const input = text.trim().toLowerCase();
  const hex = /^#?([\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/.exec(input)?.[1];
  if (hex) {
    const n = (hex.length < 6 ? hex.replace(/./g, "$&$&") : hex).match(/../g).map((h) => parseInt(h, 16) / 255);
    return { rgb: n.slice(0, 3), alpha: n[3] ?? 1 };
  }
  const m = /^(rgb|hsl|oklch)a?\(([^()]*)\)$/.exec(input);
  if (!m) throw bad();
  const old = m[2].includes(",");
  const [main, slash, more] = old ? [m[2]] : m[2].split("/");
  const parts = main.trim().split(old ? /\s*,\s*/ : /\s+/);
  if (more !== undefined || (slash !== undefined && parts.length !== 3) || (old && m[1] === "oklch")) throw bad();
  if (slash !== undefined) parts.push(slash.trim());
  if (parts.length < 3 || parts.length > 4) throw bad();
  const num = (s, whole) => {
    if (s === "none" && !old) return 0;
    const n = /^([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)(%?)$/.exec(s);
    if (!n) throw bad();
    return n[2] ? (Number(n[1]) / 100) * whole : Number(n[1]);
  };
  const angle = (s) => {
    const n = /^(.*?\d\.?)(deg|grad|rad|turn)?$/.exec(s), unit = { deg: 1, grad: 0.9, rad: 180 / Math.PI, turn: 360 }[n?.[2] || "deg"];
    if (s.includes("%")) throw bad();
    return (((num(n ? n[1] : s, 0) * unit) % 360) + 360) % 360;
  };
  const alpha = parts[3] === undefined ? 1 : clamp(num(parts[3], 1));
  if (m[1] === "rgb") return { rgb: parts.slice(0, 3).map((p) => clamp(num(p, 255), 255) / 255), alpha };
  if (m[1] === "hsl") return { rgb: hslToRgb(angle(parts[0]), clamp(num(parts[1], 100), 100) / 100, clamp(num(parts[2], 100), 100) / 100), alpha };
  return { rgb: oklchToRgb(clamp(num(parts[0], 1)), Math.max(0, num(parts[1], 0.4)), angle(parts[2])), alpha };
}

const byte = (c) => Math.round(clamp(c) * 255);
const short = (n, digits) => String(Number(n.toFixed(digits)));
const slash = (alpha) => (alpha < 1 ? ` / ${short(alpha, 3)}` : "");
export const toHex = (rgb, alpha = 1) => `#${[...rgb, ...(byte(alpha) < 255 ? [alpha] : [])].map((c) => byte(c).toString(16).padStart(2, "0")).join("")}`;
export const toRgb = (rgb, alpha = 1) => `rgb(${rgb.map(byte).join(" ")}${slash(alpha)})`;
export const toHsl = (rgb, alpha = 1) => { const [h, s, l] = rgbToHsl(rgb.map((c) => clamp(c))); return `hsl(${short(h, 1)} ${short(s * 100, 1)}% ${short(l * 100, 1)}%${slash(alpha)})`; };
export const toOklch = (rgb, alpha = 1) => { const [L, C, h] = rgbToOklch(rgb); return `oklch(${short(L, 5)} ${short(C, 5)} ${short(h, 3)}${slash(alpha)})`; };
