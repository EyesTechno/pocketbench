import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { test, expect } from "@playwright/test";
import { AxeBuilder } from "@axe-core/playwright";
import * as tools from "../tools/index.js";

test("finds a tool and uses it", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("searchbox").fill("json");
  await page.getByRole("link", { name: "JSON formatter" }).click();
  await page.getByLabel("JSON", { exact: true }).fill("[1]");
  await expect(page.locator("pre")).toHaveText("[\n  1\n]");
  await page.getByLabel("JSON", { exact: true }).fill("[1");
  await expect(page.getByRole("status")).toContainText("Not valid JSON");
  await expect(page.locator("pre")).toHaveCount(0);
});

test("remembers the language", async ({ page }) => {
  await page.goto("/#json");
  await page.getByLabel("Language").selectOption("es");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Formatear JSON");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("lang", "es");
});

test("keeps what was typed when the language changes", async ({ page }) => {
  await page.goto("/#base64");
  await page.getByLabel("Text", { exact: true }).fill("a?>");
  await page.getByLabel("Safe for URLs").check();
  await page.getByLabel("Language").selectOption("es");
  await expect(page.getByLabel("Texto", { exact: true })).toHaveValue("a?>");
  await expect(page.getByLabel("Apto para URL")).toBeChecked();
  await expect(page.locator("pre")).toHaveText("YT8-");
});

test("goes to the search with the keyboard", async ({ page }) => {
  await page.goto("/#base64");
  const text = page.getByLabel("Text", { exact: true });
  await text.pressSequentially("a/b");
  await expect(text).toHaveValue("a/b");
  await page.keyboard.press("Control+k");
  await expect(page.getByRole("searchbox")).toBeFocused();
  await page.goBack();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Base64");
  await page.keyboard.press("/");
  await expect(page.getByRole("searchbox")).toBeFocused();
  await expect(page.getByRole("searchbox")).toHaveValue("");
});

test("downloads a result", async ({ page }) => {
  await page.goto("/#json");
  await page.getByLabel("JSON", { exact: true }).fill('["ñ 🎉"]');
  const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download: Result" }).click()]);
  expect(file.suggestedFilename()).toBe("data.json");
  expect(await readFile(await file.path(), "utf8")).toBe('[\n  "ñ 🎉"\n]');
});

test("opens a text file, chosen or dropped", async ({ page }) => {
  await page.goto("/#json");
  const field = page.getByLabel("JSON", { exact: true });
  const open = async (buffer) => { const [picker] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Open a file: JSON" }).click()]); await picker.setFiles({ name: "a.json", mimeType: "application/json", buffer }); };
  await open(Buffer.from('["ñ"]'));
  await expect(page.locator("pre")).toHaveText('[\n  "ñ"\n]');
  await open(Buffer.from([0x89, 0x50, 0xff, 0]));
  await expect(page.getByRole("status")).toHaveText("That file is not text.");
  await open(Buffer.alloc(20_000_001, 32));
  await expect(page.getByRole("status")).toContainText("too large");
  await expect(field).toHaveValue('["ñ"]');
  const data = await page.evaluateHandle(() => { const d = new DataTransfer(); d.items.add(new File(["[2]"], "b.json")); return d; });
  await field.dispatchEvent("drop", { dataTransfer: data });
  await expect(field).toHaveValue("[2]");
});

test("keeps the invisible mark at the start of a file where each byte counts", async ({ page }) => {
  const open = (text) => page.locator("input[type=file]").setInputFiles({ name: "a.txt", mimeType: "text/plain", buffer: Buffer.from(text) });
  await page.goto("/#unicode");
  await open("\ufeffa");
  await expect(page.locator("pre").first()).toContainText("U+FEFF");
  await page.goto("/#hash");
  await open("\ufeffa");
  await expect(page.locator("pre").first()).toHaveText("1951c7860e968e742658b3af34e60741eb4aaf2a8d2ecc3993727016b12e81e8");
  await page.goto("/#json");
  await open("\ufeff[1]");
  await expect(page.locator("pre")).toHaveText("[\n  1\n]");
});

test("uses the real line breaks of a file where each byte counts", async ({ page }) => {
  const out = page.locator("pre").first(), text = page.locator("#field-text");
  for (const [id, real, typed] of [
    ["base64", "YQ0KYg==", "YQpi"], ["hex", "61 0d 0a 62", "61 0a 62"], ["checksum", createHash("md5").update("a\r\nb").digest("hex"), createHash("md5").update("a\nb").digest("hex")],
    ["hash", createHash("sha256").update("a\r\nb").digest("hex"), createHash("sha256").update("a\nb").digest("hex")],
  ]) {
    await page.goto(`/#${id}`);
    await page.locator("input[type=file]").setInputFiles({ name: "a.txt", mimeType: "text/plain", buffer: Buffer.from("a\r\nb") });
    await expect(out).toHaveText(real);
    await page.locator("#lang").selectOption("es");
    await expect(page.locator("html")).toHaveAttribute("lang", "es");
    await expect(out).toHaveText(real);
    await text.fill("x");
    await expect(out).not.toHaveText(real);
    await text.fill("a\nb");
    await expect(out).toHaveText(typed);
    await page.locator("#lang").selectOption("en");
  }
});

test("moves the focus to the new page", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: /^Base64 Encode/ }).press("Enter");
  await expect(page.getByRole("heading", { level: 1, name: "Base64" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByLabel("Text", { exact: true }).or(page.getByRole("button", { name: "Open a file: Text" })).and(page.locator(":focus"))).toBeVisible();
  await page.goBack();
  await expect(page.getByRole("heading", { level: 1, name: "Pocketbench" })).toBeFocused();
  await page.getByRole("searchbox").fill("json");
  await expect(page.getByRole("status")).toContainText("tool");
  await page.getByRole("searchbox").fill("zzzz");
  await expect(page.getByRole("status")).toHaveText("No tool matches.");
});

for (const colorScheme of ["light", "dark"]) test(`has no accessibility problems on the list, ${colorScheme}`, async ({ page }) => {
  await page.emulateMedia({ colorScheme });
  await page.goto("/");
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});

test("groups the tools by category until you search", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 2, name: "Dates and time" })).toBeVisible();
  await expect(page.getByRole("listitem")).toHaveCount(Object.keys(tools).length);
  await page.getByRole("searchbox").fill("json");
  await expect(page.getByRole("heading", { level: 2 })).toHaveCount(0);
});

test("keeps favourites at the top", async ({ page }) => {
  await page.goto("/#json");
  const star = page.getByRole("button", { name: "Favourite" });
  await star.click();
  await expect(star).toHaveAttribute("aria-pressed", "true");
  await page.goto("/");
  await page.reload();
  await expect(page.getByRole("heading", { level: 2 }).first()).toHaveText("Favourites");
  await expect(page.getByRole("list").first().getByRole("link")).toHaveText([/^JSON formatter/]);
  await page.getByRole("list").first().getByRole("link").click();
  await star.click();
  await page.goBack();
  await expect(page.getByRole("heading", { name: "Favourites" })).toHaveCount(0);
});

// A real Chrome allows it after a click. The one of the tests has to be told.
const allowCopying = (page, browserName) => browserName === "chromium" && page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
// The real clipboard, read by pasting it into a field: not every browser lets a page read it.
async function pasted(page) {
  await page.evaluate(() => { const t = document.createElement("textarea"); t.id = "paste"; document.body.append(t); t.focus(); });
  await page.keyboard.press("ControlOrMeta+v");
  const text = await page.locator("#paste").inputValue();
  await page.evaluate(() => document.getElementById("paste").remove());
  return text;
}
// Counts what the page tries to copy.
const spy = (page, refuse = false) => page.addInitScript((no) => {
  window.copies = [];
  for (const name of ["writeText", "write"]) {
    const real = navigator.clipboard[name].bind(navigator.clipboard);
    navigator.clipboard[name] = (data) => { window.copies.push([name, navigator.userActivation?.isActive ?? true]); return no ? Promise.reject(new DOMException("No", "NotAllowedError")) : real(data); };
  }
}, refuse);

test("generates and copies with one click or key", async ({ page, browserName }) => {
  await allowCopying(page, browserName);
  await spy(page);
  for (const [id, message] of [["uuid", "New result copied"], ["password", "New result copied: Password"], ["randomBytes", "New result copied: Hexadecimal"], ["pkce", "New result copied: Code verifier"], ["lorem", "New result copied"]]) {
    await page.goto(`/#${id}`);
    const pre = page.locator("pre").first(), button = page.getByRole("button", { name: "Generate and copy" });
    await expect(pre).not.toBeEmpty();
    // Opening and changing options do not touch the clipboard.
    if (id === "uuid") await page.locator("#field-version").selectOption("7");
    expect(await page.evaluate(() => window.copies.splice(0))).toEqual([]);
    const click = () => button.click();
    for (const act of [click, () => button.press("Enter"), () => button.press("Space")]) {
      const before = await pre.textContent();
      await act();
      await expect(pre).not.toHaveText(before);
      await expect(page.getByRole("status")).toHaveText(message);
      // Safari does not focus a button when it is clicked.
      if (act !== click) await expect(button).toBeFocused();
      expect(await page.evaluate(() => window.copies.splice(0))).toEqual([[id === "pkce" ? "write" : "writeText", true]]);
      expect(await pasted(page)).toBe(await pre.textContent());
      await button.focus();
    }
  }
  // Enter in a field.
  await page.goto("/#uuid");
  await page.locator("#field-count").fill("3");
  await page.locator("#field-count").press("Enter");
  await expect(page.getByRole("status")).toHaveText("New result copied");
  expect((await pasted(page)).split("\n")).toHaveLength(3);
});

test("copies test data one per line, in the language of the page", async ({ page, browserName }) => {
  await allowCopying(page, browserName);
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 2 }).first()).toHaveText("Generators and test data");
  await page.getByLabel("Language").selectOption("es");
  await page.getByRole("searchbox").fill("nombres");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Generar nombres");
  await page.getByRole("button", { name: "Generar y copiar" }).click();
  await expect(page.getByRole("status")).toHaveText("Nuevo resultado copiado");
  const names = (await pasted(page)).split("\n");
  expect(names).toHaveLength(10);
  for (const name of names) expect(name.split(" ")).toHaveLength(3);
  await page.goto("/#people");
  await page.locator("#field-format").selectOption("csv");
  await page.locator("#field-count").fill("1000");
  await page.getByRole("button", { name: "Generar y copiar" }).click();
  await expect(page.getByRole("status")).toHaveText("Nuevo resultado copiado");
  expect((await pasted(page)).trim().split("\n")).toHaveLength(1001);
  const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: /^Descargar/ }).click()]);
  expect(file.suggestedFilename()).toBe("people.csv");
});

test("copies the format chosen, and not a verifier that was typed", async ({ page, browserName }) => {
  await allowCopying(page, browserName);
  await page.goto("/#randomBytes");
  await page.getByLabel("Format to copy").selectOption("url");
  await page.getByRole("button", { name: "Generate and copy" }).click();
  await expect(page.getByRole("status")).toHaveText("New result copied: Base64, safe for URLs");
  expect(await pasted(page)).toMatch(/^[\w-]{43}$/);
  await page.goto("/#pkce");
  await page.locator("#field-verifier").fill("a".repeat(43));
  await expect(page.locator("pre").first()).toHaveText("a".repeat(43));
  await page.getByRole("button", { name: "Generate and copy" }).click();
  await expect(page.locator("pre").first()).not.toHaveText("a".repeat(43));
  await expect(page.locator("#field-verifier")).toHaveValue("");
});

test("shows and selects the new result when the browser refuses to copy", async ({ page }) => {
  await spy(page, true);
  await page.goto("/#uuid");
  const pre = page.locator("pre"), before = await pre.textContent();
  await page.getByRole("button", { name: "Generate and copy" }).click();
  await expect(page.getByRole("status")).toContainText("The text is selected");
  await expect(pre).not.toHaveText(before);
  expect(await page.evaluate(() => getSelection().toString())).toBe(await pre.textContent());
  await page.locator("#field-count").fill("0");
  await page.getByRole("button", { name: "Generate and copy" }).click();
  await expect(page.getByRole("status")).toHaveText("Choose from 1 to 1000.");
});

test("uses a favourite generator from the list, with its last options", async ({ page, browserName }) => {
  await allowCopying(page, browserName);
  await page.goto("/#uuid");
  await page.locator("#field-version").selectOption("7");
  await page.locator("#field-count").fill("2");
  await page.getByRole("button", { name: "Favourite" }).click();
  await page.goto("/#pkce");
  await page.locator("#field-verifier").fill("b".repeat(43));
  await expect(page.locator("pre").first()).toHaveText("b".repeat(43));
  expect(await page.evaluate(() => JSON.stringify({ ...localStorage }))).not.toContain("bbb");
  await page.goto("/");
  await page.reload();
  const card = page.getByRole("list").first().getByRole("listitem");
  await card.getByRole("button", { name: "Generate and copy: UUID generator" }).click();
  await expect(card.getByRole("status")).toHaveText("New result copied");
  const text = await card.locator("pre").textContent();
  expect(text).toMatch(/^[\da-f-]{14}7[\da-f-]{21}\n[\da-f-]{14}7[\da-f-]{21}$/);
  expect(await pasted(page)).toBe(text);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  // Options that no longer exist are ignored.
  await page.evaluate(() => localStorage.setItem("pocketbench-options", '{"uuid":{"version":"9","count":5}}'));
  await page.goto("/#uuid");
  await expect(page.locator("#field-version")).toHaveValue("4");
  await expect(page.locator("#field-count")).toHaveValue("1");
});

test("names the download after the format chosen", async ({ page }) => {
  await page.goto("/#csv");
  await page.getByRole("button", { name: "Use an example" }).click();
  for (const [mode, text, name] of [["json", "a\n1", "data.json"], ["csv", '[{"a":1}]', "data.csv"]]) {
    await page.locator("#field-mode").selectOption(mode);
    await page.locator("#field-text").fill(text);
    const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download: Result" }).click()]);
    expect(file.suggestedFilename()).toBe(name);
  }
});

test("colors the added and removed lines of a diff", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/#diff");
  await page.getByRole("button", { name: "Use an example" }).click();
  await expect(page.locator("pre del")).toHaveText(["-bread\n"]);
  await expect(page.locator("pre ins")).toHaveText(["+rye bread\n", "+coffee\n"]);
  expect(await page.locator("pre").textContent()).toMatch(/^--- before\n\+\+\+ after\n@@/);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});

test("hashes a binary file as it is, and keeps it when the language changes", async ({ page }) => {
  await page.goto("/#fileHash");
  await expect(page.getByRole("status")).toBeEmpty();
  await page.locator("#field-file").setInputFiles({ name: "a.bin", mimeType: "application/octet-stream", buffer: Buffer.from([0, 255, 13, 10]) });
  const sha = "e9489f37fb3051e9efa1dc916004d7274e7b63975e3209708947267f2393a9be";
  await expect(page.locator("pre").first()).toHaveText(sha);
  await page.getByLabel("Language").selectOption("es");
  await expect(page.locator("pre").first()).toHaveText(sha);
  await page.locator("#field-algorithm").selectOption("MD5"); // In a worker.
  await expect(page.locator("pre").first()).toHaveText("a0768490dadf888828db23dd7d19e193");
});

test("keeps a two-step code up to date without moving the focus", async ({ page }) => {
  await page.clock.install({ time: 1_000 });
  await page.goto("/#totp");
  await page.locator("#field-text").fill("GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ");
  const [code, left, next] = [0, 1, 2].map((n) => page.locator("pre").nth(n));
  await expect(code).toHaveText("755224"); // The first codes in RFC 4226.
  await expect(next).toHaveText("287082");
  const copy = page.getByRole("button", { name: "Copy: Code", exact: true });
  await copy.focus();
  await page.clock.runFor(5_000);
  await expect(left).toHaveText(/^2[2-4]$/);
  await page.clock.runFor(26_000);
  await expect(code).toHaveText("287082");
  await expect(copy).toBeFocused();
  await expect(page.getByRole("status")).toBeEmpty();
  // A fixed moment stays still.
  await page.locator("#field-time").fill("59");
  await expect(left).toHaveText("1");
  await page.clock.runFor(5_000);
  await expect(left).toHaveText("1");
});

test("links to related tools", async ({ page }) => {
  await page.goto("/#color");
  await page.getByRole("navigation", { name: "Related tools" }).getByRole("link", { name: "Contrast checker" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Contrast checker");
  await expect(page.getByRole("navigation").getByRole("link")).toHaveText(["Color converter", "Color scale"]);
});

test("opens the first result with Enter", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("searchbox").fill("guid");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("UUID");
});

test("jumps to a category", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("navigation", { name: "Categories" }).getByRole("button", { name: "CSS and color" }).click();
  const title = page.getByRole("heading", { level: 2, name: "CSS and color" });
  await expect(title).toBeInViewport();
  await expect(title).toBeFocused();
  await page.getByRole("searchbox").fill("json");
  await expect(page.getByRole("navigation")).toHaveCount(0);
});

for (const [id, tool] of Object.entries(tools)) test(`${id} works and fits the screen`, async ({ page }) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await page.goto(`/#${id}`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(tool.name.en);
  if (tool.fields.some((f) => "example" in f)) await page.getByRole("button", { name: "Use an example" }).click();
  for (const f of tool.fields) if (f.type === "file") await page.locator(`#field-${f.id}`).setInputFiles({ name: "a.png", mimeType: "image/png", buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64") });
  await expect(page.locator("pre").first()).not.toBeEmpty();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  expect(errors).toEqual([]);
});
