// The button that puts what is in the clipboard in a field. It reads the clipboard only when someone presses it.
import { button, canHover, iconButton, isMac } from "./dom.js";
import { t } from "./language.js";

const PASTE_KEYS = isMac ? "⌘ V" : "Ctrl V";

// The first content of the clipboard with a type that passes the test.
function find(items, test) {
  for (const item of items) {
    const type = item.types.find(test);
    if (type) return item.getType(type);
  }
}

// A list with one file, as a field of files needs it.
function fileList(picture) {
  const extension = picture.type.slice("image/".length).replace(/\+.*/, "");
  const list = new DataTransfer();
  list.items.add(new File([picture], `image.${extension}`, { type: picture.type }));
  return list.files;
}

// What goes in a field that also takes a text with its format, copied from a page or a document. A text that is already
// HTML goes as it is: an editor also gives its colors.
const chooseRich = (plain, html) => (html && !/<[a-z!/]/i.test(plain) ? html : plain);

async function readRich() {
  const items = await navigator.clipboard.read();
  const [plain, html] = await Promise.all(
    ["text/plain", "text/html"].map(async (type) => (await find(items, (other) => other === type))?.text()),
  );
  return chooseRich(plain ?? "", html) || null;
}

// The text or the picture of the clipboard, or null if it has something else. The browser can refuse, or ask first.
async function read({ text, image, rich }) {
  if (rich) return readRich();
  if (!image) return (await navigator.clipboard.readText()) || null;
  const items = await navigator.clipboard.read();
  // Some programs copy a picture of the text along with it.
  const words = text && (await (await find(items, (type) => type === "text/plain"))?.text());
  if (words) return words;
  const png = find(items, (type) => type === "image/png");
  const picture = await (png || find(items, (type) => type.startsWith("image/")));
  return picture ? fileList(picture) : null;
}

// What to do when the browser does not let the page read the clipboard.
function otherWay(isFileField) {
  if (canHover.matches) return t("putKeys").replace("%", PASTE_KEYS);
  return t(isFileField ? "putChoose" : "putTouch");
}

function nothingFound({ text, image }) {
  if (!text) return t("putNoImage");
  return t(image ? "putNothing" : "putNoText");
}

class PasteButtons {
  #input;
  #wanted; // What it looks for in the clipboard.
  #changed;
  #say;
  #files;
  #isFileField;
  #content; // The property of the input that has what is in it.
  #before; // What the last paste replaced, as [content, source].
  #paste;
  #undo;

  constructor(input, { label, text = true, image = false, rich = false, changed, say, files }) {
    this.#input = input;
    this.#wanted = { text, image, rich };
    this.#changed = changed;
    this.#say = say;
    this.#files = files;
    this.#isFileField = input.type === "file";
    this.#content = this.#isFileField ? "files" : "value";
    const ariaLabel = `${t("putIn")}: ${label}`;
    this.#paste = button(t("putIn"), () => this.#putFound(), { ariaLabel, className: "put" });
    this.#undo = iconButton("undo", `${t("undo")}: ${label}`, () => this.#goBack(), { hidden: true });
    // Going back would lose what came after.
    const hideUndo = () => this.#hideUndo();
    input.addEventListener("input", hideUndo);
    input.replaced = hideUndo;
  }

  get elements() {
    return [this.#undo, this.#paste];
  }

  async #putFound() {
    let found;
    let isRefused = false;
    try {
      found = await read(this.#wanted);
    } catch {
      isRefused = true;
    }
    // Someone can go to another tool while the browser asks.
    if (!this.#input.isConnected) return;
    if (isRefused) return this.#refuse();
    if (!found) return this.#say(nothingFound(this.#wanted), true);
    if (typeof found !== "string" && this.#files) this.#files(found);
    else await this.#replace(found);
    this.#say(t("putDone"));
  }

  async #replace(found) {
    const now = this.#input[this.#content];
    this.#before = [now, this.#input.source];
    this.#undo.hidden = !now.length;
    this.#put(found);
    await this.#changed();
  }

  async #goBack() {
    this.#hideUndo();
    this.#paste.focus();
    this.#put(...this.#before);
    await this.#changed();
    this.#say(t("undone"));
  }

  #put(value, source) {
    this.#input[this.#content] = value;
    this.#input.source = source;
  }

  #hideUndo() {
    this.#undo.hidden = true;
  }

  #refuse() {
    this.#input.focus();
    if (!this.#isFileField) this.#input.select();
    this.#say(otherWay(this.#isFileField), true);
  }
}

// `rich` takes HTML if there is any, `changed` runs the tool, `say` announces, and `files` takes a picture where the
// field itself cannot.
export const pasteButtons = (input, options) => new PasteButtons(input, options).elements;

// Does with the keys the same as the button. The browser writes the text, so that its own undo still works.
export function pasteRich(event) {
  const plain = event.clipboardData.getData("text/plain");
  const found = chooseRich(plain, event.clipboardData.getData("text/html"));
  if (found === plain) return;
  event.preventDefault();
  document.execCommand("insertText", false, found);
}
