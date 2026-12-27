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

class CountryInput {
  #field;
  #onEdit;
  #flag = el("span", { className: "flag" });
  #code = el("span", { className: "code" });
  #list;
  #popup;

  constructor(field, onEdit) {
    const listId = `list-${field.id}`;
    this.#field = field;
    this.#onEdit = onEdit;
    this.input = createInput(field, listId);
    this.#list = createList(field, listId, { input: this.input, pick: (country) => this.#pick(country) });
    this.box = el("div", { className: "country-box" }, this.#flag, this.input, this.#code, this.#list.element);
    this.#popup = openUnder(this.#list.element, this.box);
    this.input.oninput = () => this.#open(this.input.value);
    this.input.onblur = () => this.#leave();
    this.input.onkeydown = (event) => this.#onKey(event);
    this.box.onclick = (event) => this.#onClick(event);
  }

  choose(country) {
    this.input.country = country;
    this.input.value = this.#name;
    this.#flag.replaceChildren(createFlag(country));
    this.#code.textContent = codeOf(this.#field, country);
  }

  get #name() {
    return countryName(this.input.country, language());
  }

  #open(text) {
    this.#popup.open();
    this.input.ariaExpanded = "true";
    this.#list.search(text);
  }

  #openAll() {
    this.#open("");
    this.input.select();
  }

  #close() {
    this.#popup.close();
    this.input.ariaExpanded = "false";
    this.input.removeAttribute("aria-activedescendant");
  }

  // What was written without choosing a country is left aside.
  #leave() {
    this.#close();
    this.input.value = this.#name;
  }

  #pick(country) {
    this.choose(country);
    this.#close();
    this.#onEdit();
  }

  #onClick(event) {
    if (this.#list.element.contains(event.target)) return;
    this.input.focus();
    if (!this.#popup.isOpen()) this.#openAll();
  }

  #onKey(event) {
    if (event.isComposing) return;
    const isWritten = this.#popup.isOpen() && this.input.value !== this.#name;
    // Who writes a name and goes on to the next field wants that country.
    if (event.key === "Tab" && isWritten) this.#list.options.pressMarked();
    if (this.#press(event.key)) event.preventDefault();
  }

  // Returns whether the key was for the list.
  #press(key) {
    const { options } = this.#list;
    const steps = STEPS[key];
    if (!this.#popup.isOpen()) {
      if (steps) this.#openAll();
      return !!steps;
    }
    if (steps && !options.isEmpty()) options.move(steps);
    else if (key === "Enter") options.pressMarked();
    else if (key === "Escape") this.#leave();
    return !!steps || key === "Enter" || key === "Escape";
  }
}

// `onEdit` runs when someone chooses a country. The input has it in `country`, and `choose` changes it.
export function createCountryInput(field, first, onEdit) {
  const country = new CountryInput(field, onEdit);
  country.choose(first);
  return Object.assign(country.input, { box: country.box, choose: (code) => country.choose(code) });
}
