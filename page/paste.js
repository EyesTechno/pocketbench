// The button that puts what is in the clipboard in a field. It reads the clipboard only when someone presses it.
import { button, canHover, iconButton, mac, t } from "./base.js";

// The text or the picture of the clipboard, or null if it has something else. The browser can refuse, or ask first.
async function read({ text, image }) {
  if (!image) return (await navigator.clipboard.readText()) || null;
  const items = await navigator.clipboard.read(), find = (test) => { for (const item of items) { const type = item.types.find(test); if (type) return item.getType(type); } };
  // Some programs copy a picture of the text along with it.
  const words = text && (await (await find((type) => type === "text/plain"))?.text());
  if (words) return words;
  const picture = await (find((type) => type === "image/png") || find((type) => type.startsWith("image/")));
  if (!picture) return null;
  const list = new DataTransfer();
  list.items.add(new File([picture], `image.${picture.type.slice(6).replace(/\+.*/, "")}`, { type: picture.type }));
  return list.files;
}

// `changed` runs the tool, `say` announces, and `files` takes a picture where the field itself cannot.
export function pasteButtons(input, { label, text = true, image = false, changed, say, files }) {
  const key = input.type === "file" ? "files" : "value";
  let before;
  const put = (now, source) => { input[key] = now; input.source = source; };
  const undo = iconButton("undo", `${t("undo")}: ${label}`, async () => { undo.hidden = true; paste.focus(); put(...before); await changed(); say(t("undone")); }, { hidden: true });
  const paste = button(t("putIn"), async () => {
    let found, refused = false;
    try { found = await read({ text, image }); } catch { refused = true; }
    // Someone can go to another tool while the browser asks.
    if (!input.isConnected) return;
    if (refused) {
      input.focus();
      if (key === "value") input.select();
      return say(canHover.matches ? t("putKeys").replace("%", mac ? "⌘ V" : "Ctrl V") : t(key === "files" ? "putChoose" : "putTouch"), true);
    }
    if (!found) return say(t(text ? (image ? "putNothing" : "putNoText") : "putNoImage"), true);
    if (typeof found !== "string" && files) { files(found); return say(t("putDone")); }
    before = [input[key], input.source];
    undo.hidden = !input[key].length;
    put(found);
    await changed();
    say(t("putDone"));
  }, { ariaLabel: `${t("putIn")}: ${label}`, className: "put" });
  // Going back would lose what came after.
  input.addEventListener("input", () => { undo.hidden = true; });
  input.replaced = () => { undo.hidden = true; };
  return [undo, paste];
}
