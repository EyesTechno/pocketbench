// The light and dark colors. Without a choice they are those of the system.
import { save } from "./remembered.js";

const { dataset } = document.documentElement;
const system = matchMedia("(prefers-color-scheme: dark)");
const systemTheme = () => (system.matches ? "dark" : "light");

export const theme = () => dataset.theme || systemTheme();

// Going back to the colors of the system also follows it again when it changes.
export function switchTheme() {
  const other = theme() === "dark" ? "light" : "dark";
  dataset.theme = other === systemTheme() ? "" : other;
  save("theme", dataset.theme);
}

export const onSystemTheme = (listener) => system.addEventListener("change", listener);
