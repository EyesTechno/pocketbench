// The list of options under a field where someone writes. The focus stays in the field, and the arrows only move the
// mark.
import { el } from "./dom.js";
import { prepare } from "./load.js";

const PAGE = 8; // Options that Page Up and Page Down go through.
export const STEPS = { ArrowDown: 1, ArrowUp: -1, PageDown: PAGE, PageUp: -PAGE };

// `name` starts the id of each option, and `choose` gets the function of the one that someone presses.
export function createOptions(input, name, choose) {
  let options = [];
  let marked = 0;

  function mark(index) {
    options[marked]?.setAttribute("aria-selected", "false");
    marked = index;
    const option = options[marked];
    if (!option) return input.removeAttribute("aria-activedescendant");
    option.setAttribute("aria-selected", "true");
    input.setAttribute("aria-activedescendant", option.id);
    option.scrollIntoView({ block: "nearest" });
    if (option.dataset.tool) prepare(option.dataset.tool);
  }

  return {
    create(label, note, run) {
      const texts = [el("strong", { textContent: label }), el("span", { textContent: note })];
      const id = `${name}-option-${options.length}`;
      const option = el("div", { role: "option", id, ariaSelected: "false", onclick: () => choose(run) }, ...texts);
      options.push(option);
      return option;
    },
    clear() {
      options = [];
    },
    mark,
    // One by one it goes round the list. By pages it stops at the ends.
    move(steps) {
      const { length } = options;
      const to = marked + steps;
      if (Math.abs(steps) === 1) mark((to + length) % length);
      else mark(Math.min(length - 1, Math.max(0, to)));
    },
    pressMarked: () => options[marked]?.click(),
    isEmpty: () => !options.length,
  };
}
