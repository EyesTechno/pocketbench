// The color spaces of CSS that go through XYZ, the space of the CIE: lab(), lch() and those of color(). The matrices are
// those of CSS Color 4, https://www.w3.org/TR/css-color-4/#color-conversion-code
import { gamma, linear } from "./css-color.js";

const XYZ_TO_SRGB = [
  [12831 / 3959, -329 / 214, -1974 / 3959],
  [-851781 / 878810, 1648619 / 878810, 36519 / 878810],
  [705 / 12673, -2585 / 12673, 705 / 667],
];

const DISPLAY_P3_TO_XYZ = [
  [608311 / 1250200, 189793 / 714400, 198249 / 1000160],
  [35783 / 156275, 247089 / 357200, 198249 / 2500400],
  [0, 32229 / 714400, 5220557 / 5000800],
];

// Lab measures white in the light of the day at 5000 K (D50), and screens at 6500 K (D65).
const D50_TO_D65 = [
  [0.955473421488075, -0.02309845494876471, 0.06325924320057072],
  [-0.0283697093338637, 1.0099953980813041, 0.021041441191917323],
  [0.012314014864481998, -0.020507649298898964, 1.330365926242124],
];
const D50_WHITE = [0.3457 / 0.3585, 1, (1 - 0.3457 - 0.3585) / 0.3585];

// The numbers of the CIE for Lab, where dark colors follow a line and not a curve.
const DARK_SLOPE = 24389 / 27;
const DARK_LIMIT = 216 / 24389;

const multiply = (matrix, vector) => matrix.map((row) => row.reduce((sum, factor, i) => sum + factor * vector[i], 0));

export const linearToRgb = (light) => light.map(gamma);

const xyzToRgb = (xyz) => linearToRgb(multiply(XYZ_TO_SRGB, xyz));

export const displayP3ToRgb = (channels) => xyzToRgb(multiply(DISPLAY_P3_TO_XYZ, channels.map(linear)));

function labToLight(value) {
  const cube = value ** 3;
  return cube > DARK_LIMIT ? cube : (116 * value - 16) / DARK_SLOPE;
}

export function labToRgb(L, a, b) {
  const y = (L + 16) / 116;
  const light = [y + a / 500, y, y - b / 200].map(labToLight);
  const xyz = light.map((value, i) => value * D50_WHITE[i]);
  return xyzToRgb(multiply(D50_TO_D65, xyz));
}
