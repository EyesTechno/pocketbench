// A field to choose a country by writing part of its name, its ISO code or its calling code.
// It follows the combobox pattern: https://www.w3.org/WAI/ARIA/apg/patterns/combobox/
import { countryName, searchCountries } from "../tools/countries.js";
import { el } from "./dom.js";
import { createFlag } from "./flags.js";
import { language, t } from "./language.js";
import { createOptions, STEPS } from "./options.js";
import { openUnder } from "./under.js";

function countText(count) {
  if (!count) return t("noCountry");
  return count === 1 ? t("oneCountry") : `${count} ${t("countries")}`;
}

const codeOf = ({ callingCodes }, country) => (callingCodes ? `+${callingCodes[country]}` : "");

function createInput(field, listId) {
  const input = el("input", {
    id: `field-${field.id}`,
    type: "text",
    autocomplete: "off",
    autocapitalize: "off",
    spellcheck: false,
    role: "combobox",
    ariaExpanded: "false",
    ariaAutoComplete: "list",
  });
  input.setAttribute("aria-controls", listId);
  return input;
}

// The countries that answer what someone writes in `input`. `pick` gets the one that they choose.
function createList(field, listId, { input, pick }) {
  const count = el("p", { className: "count", ariaLive: "polite" });
  const list = el("div", { id: listId, role: "listbox", ariaLabel: field.label[language()] });
  const element = el("div", { className: "countries", popover: "manual" }, count, list);
  const options = createOptions(input, field.id, (choose) => choose());
  // The focus stays in the field.
  element.onmousedown = (event) => event.preventDefault();

  function draw(country) {
    const option = options.create(countryName(country, language()), codeOf(field, country), () => pick(country));
    option.prepend(createFlag(country));
    return option;
  }

  // Without a text it has them all, and starts at the one that is chosen now.
  function search(text) {
    const found = searchCountries(field.countries, text, language(), field.callingCodes);
    options.clear();
    list.replaceChildren(...found.map(draw));
    count.textContent = countText(found.length);
    options.mark(text ? 0 : found.indexOf(input.country));
  }

  return { element, options, search };
}

// Returns whether the key was for the list.
function pressKey(key, { options, popup, openAll, leave }) {
  const steps = STEPS[key];
  if (!popup.isOpen()) {
    if (steps) openAll();
    return !!steps;
  }
  if (steps && !options.isEmpty()) options.move(steps);
  else if (key === "Enter") options.pressMarked();
  else if (key === "Escape") leave();
  return !!steps || key === "Enter" || key === "Escape";
}

// `onEdit` runs when someone chooses a country. The input has it in `country`, and `choose` changes it.
export function createCountryInput(field, first, onEdit) {
  const listId = `list-${field.id}`;
  const input = createInput(field, listId);
  const flag = el("span", { className: "flag" });
  const code = el("span", { className: "code" });
  const list = createList(field, listId, { input, pick });
  const box = el("div", { className: "country-box" }, flag, input, code, list.element);
  const popup = openUnder(list.element, box);
  const nameNow = () => countryName(input.country, language());

  function choose(country) {
    input.country = country;
    input.value = nameNow();
    flag.replaceChildren(createFlag(country));
    code.textContent = codeOf(field, country);
  }
  function open(text) {
    popup.open();
    input.ariaExpanded = "true";
    list.search(text);
  }
  function close() {
    popup.close();
    input.ariaExpanded = "false";
    input.removeAttribute("aria-activedescendant");
  }
  function pick(country) {
    choose(country);
    close();
    onEdit();
  }
  function openAll() {
    open("");
    input.select();
  }
  // What was written without choosing a country is left aside.
  function leave() {
    close();
    input.value = nameNow();
  }

  input.oninput = () => open(input.value);
  input.onblur = leave;
  input.onkeydown = (event) => {
    if (event.isComposing) return;
    // Who writes a name and goes on to the next field wants that country.
    if (event.key === "Tab" && popup.isOpen() && input.value !== nameNow()) list.options.pressMarked();
    if (pressKey(event.key, { options: list.options, popup, openAll, leave })) event.preventDefault();
  };
  box.onclick = (event) => {
    if (list.element.contains(event.target)) return;
    input.focus();
    if (!popup.isOpen()) openAll();
  };

  choose(first);
  return Object.assign(input, { box, choose });
}
