// What the browser remembers between visits. What someone writes in a tool is never saved.
import * as tools from "../tools/index.js";

const MOST_RECENT = 8;

export function load(key) {
  try {
    return localStorage.getItem(`pocketbench-${key}`);
  } catch {
    return null;
  }
}

export function save(key, value) {
  try {
    localStorage.setItem(`pocketbench-${key}`, value);
  } catch {
    // Storage is blocked or full.
  }
}

// An object with what was saved, or an empty one.
export function loadObject(key) {
  try {
    return Object(JSON.parse(load(key)));
  } catch {
    return {};
  }
}

// The names of tools. With blocked storage they last until the page closes.
const unsaved = {};

function loadTools(key) {
  const saved = loadObject(key);
  if (!Array.isArray(saved)) return unsaved[key] || [];
  return saved.filter((id) => Object.hasOwn(tools, id));
}

function saveTools(key, ids) {
  unsaved[key] = ids;
  save(key, JSON.stringify(ids));
}

export const favourites = () => loadTools("favourites");
export function setFavourite(id, isFavourite) {
  const others = favourites().filter((other) => other !== id);
  saveTools("favourites", isFavourite ? [...others, id] : others);
}

export const recent = () => loadTools("recent");
export function visited(id) {
  const others = recent().filter((other) => other !== id);
  saveTools("recent", [id, ...others].slice(0, MOST_RECENT));
}
export const forgetRecent = () => saveTools("recent", []);

// The size of the panels, and which ones are open.
const layout = loadObject("layout");
export const size = (key) => layout[key];
export function setSize(key, value) {
  layout[key] = value;
  save("layout", JSON.stringify(layout));
}
