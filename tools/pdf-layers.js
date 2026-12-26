// The layers of the documents. Without this list, the hidden ones would show.
import { findRoot } from "./pdf-open.js";
import { isName, Ref } from "./pdf-values.js";

// `parts` has { file, copy } for each document.
export function joinLayers(parts) {
  const all = parts.map(({ file, copy }) => ({ file, copy, layers: file.dict(findRoot(file).get("OCProperties")) }));
  const withLayers = all.filter(({ layers }) => layers);
  if (!withLayers.length) return undefined;
  if (parts.length === 1) return withLayers[0].copy(withLayers[0].layers);

  const groups = [];
  const hidden = [];
  const order = [];
  for (const { file, copy, layers } of withLayers) {
    const own = file.list(layers.get("OCGs")) ?? [];
    const view = file.dict(layers.get("D")) ?? new Map();
    const idsIn = (name) =>
      new Set((file.list(view.get(name)) ?? []).filter((ref) => ref instanceof Ref).map(({ id }) => id));
    const [shown, off] = [idsIn("ON"), idsIn("OFF")];
    const startsHidden = isName(file.get(view.get("BaseState")), "OFF");
    const isHidden = ({ id }) => off.has(id) || (startsHidden && !shown.has(id));
    groups.push(...own.map(copy));
    hidden.push(...own.filter(isHidden).map(copy));
    order.push(...(file.list(view.get("Order")) ?? []).map(copy));
  }
  return new Map([
    ["OCGs", groups],
    [
      "D",
      new Map([
        ["Order", order],
        ["OFF", hidden],
      ]),
    ],
  ]);
}
