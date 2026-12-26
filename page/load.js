// The code of the tools. Each one loads when someone opens it, or a moment before.
import catalog from "./catalog.js";
import { inBoth } from "./language.js";

const ready = new Map();

// A tool that has already loaded, as { tool, help }.
export const loaded = (id) => ready.get(id);

async function download(id) {
  try {
    return await Promise.all([catalog[id].load(), import("../tools/help.js")]);
  } catch (cause) {
    throw Object.assign(new Error(`${id} did not load`, { cause }), { text: inBoth("notLoaded") });
  }
}

export async function load(id) {
  if (!ready.has(id)) {
    const [{ default: tool }, { default: help }] = await download(id);
    ready.set(id, { tool, help: help[id] || {} });
  }
  return ready.get(id);
}

// For a tool that someone points at, so that it is here when they open it. If it does not load, opening it says so.
export const prepare = (id) => load(id).catch(() => {});
