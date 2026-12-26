// The language of the page and its texts.
import * as tools from "../tools/index.js";
import { load, save } from "./remembered.js";
import TEXT from "./text.js";

const preferred = [load("lang"), ...navigator.languages.map((tag) => tag.slice(0, 2))];
let current = preferred.find((code) => code in TEXT) || "en";

export const language = () => current;
export function setLanguage(code) {
  current = code;
  save("lang", code);
}

export const t = (key) => TEXT[current][key];
export const inBoth = (key) => ({ en: TEXT.en[key], es: TEXT.es[key] });
export const name = (id) => tools[id].name[current];

function regionOf(tag) {
  try {
    return new Intl.Locale(tag).maximize().region;
  } catch {
    // Some systems give a language that is not one, such as "C".
    return undefined;
  }
}

// The country of the first language of the browser that has one of these.
export function nearestCountry({ countries, value }) {
  return navigator.languages.map(regionOf).find((region) => countries.includes(region)) ?? value;
}
