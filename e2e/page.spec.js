import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { test, expect } from "@playwright/test";
import { AxeBuilder } from "@axe-core/playwright";
import * as tools from "../tools/index.js";

const finder = (page) => page.getByRole("combobox", { name: "Find a tool" });
const isWide = (page) => page.viewportSize().width >= 900;

test("finds a tool and uses it", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Find a tool" }).click();
  await finder(page).fill("json");
  await page.getByRole("option", { name: /^JSON formatter/ }).click();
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
  await expect(finder(page)).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.locator("#field-text")).toBeFocused();
  await page.getByRole("heading", { level: 1 }).click();
  await page.keyboard.press("/");
  await expect(finder(page)).toBeFocused();
  await expect(finder(page)).toHaveValue("");
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.keyboard.type("zzzz");
  await expect(page.getByText("No tool matches.")).toBeVisible();
  await finder(page).fill("json");
  await expect(page.locator("#found [aria-selected=true]")).toContainText("JSON");
  const second = await page.locator("#found [role=option]").nth(1).textContent();
  await page.keyboard.press("ArrowDown");
  await expect(page.locator("#found [aria-selected=true]")).toHaveText(second);
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("ArrowUp");
  await expect(page.locator("#found [aria-selected=true]")).toHaveText(await page.locator("#found [role=option]").last().textContent());
  // Escape closes it even with a text, and so does going back.
  await page.keyboard.press("Escape");
  await expect(page.locator("#finder")).toBeHidden();
  await page.goto("/#json");
  await page.keyboard.press("Control+k");
  await page.goBack();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Base64");
  await expect(page.locator("#finder")).toBeHidden();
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
    await page.goto(`/?${id}#${id}`); // Loads the page again, so that the file does not go to the tool before.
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
  await page.getByRole("main").getByRole("link", { name: /^Base64 Encode/ }).press("Enter");
  await expect(page.getByRole("heading", { level: 1, name: "Base64" })).toBeFocused();
  await page.goBack();
  await expect(page.getByRole("heading", { level: 1, name: "Pocketbench" })).toBeFocused();
  // Someone who chooses with the keyboard wants to write.
  await page.keyboard.press("/");
  await page.keyboard.type("base64");
  await page.keyboard.press("Enter");
  await expect(page.locator("#field-text")).toBeFocused();
});

for (const colorScheme of ["light", "dark"]) test(`has no accessibility problems on the list, ${colorScheme}`, async ({ page }) => {
  await page.emulateMedia({ colorScheme });
  await page.goto("/");
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});

test("offers every tool, by category", async ({ page }) => {
  const total = Object.keys(tools).length;
  await page.goto("/");
  await expect(page.getByText(`${total} tools.`)).toBeVisible();
  const all = page.getByRole("main").locator("details");
  await all.filter({ hasText: "Dates and time" }).locator("summary").click();
  await expect(page.getByRole("main").getByRole("link", { name: "Week number" }).or(all.getByRole("link", { name: "Cron expression" })).first()).toBeVisible();
  await expect(all.locator("a")).toHaveCount(total);
  await page.keyboard.press("/");
  await expect(page.locator("#found [role=option] strong")).toHaveCount(total + 2); // And two actions.
});

test("keeps favourites at the top", async ({ page }) => {
  await page.goto("/#json");
  const star = page.getByRole("button", { name: "Favourite", exact: true });
  await star.click();
  await expect(star).toHaveAttribute("aria-pressed", "true");
  await page.goto("/");
  await page.reload();
  const list = page.getByRole("main").getByRole("list").first();
  await expect(page.getByRole("heading", { level: 2 }).first()).toHaveText("Favourites");
  await expect(list.getByRole("link")).toHaveText([/^JSON formatter/]);
  await list.getByRole("link").click();
  await star.click();
  await page.goBack();
  await expect(page.getByRole("heading", { name: "Favourites" })).toHaveCount(0);
});

test("keeps what was typed in each tool, and only in memory", async ({ page }) => {
  await page.goto("/#json");
  await page.locator("#field-text").fill('["private"]');
  await page.locator("#field-indent").selectOption("0");
  await page.goto("/#uuid");
  // Changing the tool closes the search, so it has to be on screen before the search opens.
  await expect(page.locator("h1")).toHaveText("UUID generator");
  // The previous tool is the first one in the search.
  await page.keyboard.press("Control+k");
  await expect(page.locator("#found [aria-selected=true]")).toContainText("JSON formatter");
  await page.keyboard.press("Enter");
  await expect(page.locator("#field-text")).toHaveValue('["private"]');
  await expect(page.locator("pre")).toHaveText('["private"]');
  expect(await page.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }, location.href, history.state]))).not.toContain("private");
  await page.getByRole("button", { name: "Clear", exact: true }).click();
  await expect(page.locator("#field-text")).toHaveValue("");
  await page.locator("#field-text").fill("[2]");
  await page.reload();
  await expect(page.locator("#field-text")).toHaveValue("");
});

test("sends a result to another tool, and gives back what was there", async ({ page }) => {
  await page.goto("/#base64");
  await page.locator("#field-text").fill("mine");
  await page.goto("/#json");
  await page.locator("#field-text").fill("[1]");
  await page.getByRole("button", { name: "Send to another tool: Result" }).click();
  const search = page.getByRole("combobox", { name: "Send this result to" });
  // A result with several lines does not fit in a field of one, and a file is not a text.
  await search.fill("color converter");
  await expect(page.getByText("No tool matches.")).toBeVisible();
  await search.fill("file hash");
  await expect(page.getByRole("option", { name: /^File hash/ })).toHaveCount(0);
  await search.fill("base64");
  await page.getByRole("option", { name: /^Base64 ?Encode/ }).click();
  await expect(page.locator("#field-text")).toHaveValue("[\n  1\n]");
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.locator("#field-text")).toHaveValue("mine");
  await expect(page.getByRole("button", { name: "Undo" })).toHaveCount(0);
});

test("says which tools can open a text", async ({ page }) => {
  await page.goto("/");
  const field = page.getByLabel("Paste a text or drop a file to see which tools can open it");
  await field.fill("SGVsbG8sIHdvcmxkIQ==");
  await page.getByRole("group", { name: "Open it with" }).getByRole("button", { name: "Base64" }).click();
  await expect(page.locator("#field-mode")).toHaveValue("decode");
  await expect(page.locator("pre")).toHaveText("Hello, world!");
});

test("resizes the panels with the keyboard and the pointer, and remembers it", async ({ page }) => {
  test.skip(!isWide(page), "The panels are one under the other");
  const bar = page.getByRole("separator", { name: "Resize the panels" }), form = page.locator("form");
  for (const [id, side] of [["json", "width"], ["diff", "height"]]) {
    await page.goto(`/#${id}`);
    const start = (await form.boundingBox())[side];
    await bar.press("ArrowRight");
    await expect(bar).toHaveAttribute("aria-valuenow", "52");
    expect((await form.boundingBox())[side]).toBeGreaterThan(start);
    const { x, y, width, height } = await bar.boundingBox(), at = [x + width / 2, y + height / 2];
    await page.mouse.move(...at); await page.mouse.down();
    await page.mouse.move(at[0] - 100, at[1] - 60); await page.mouse.up();
    const small = (await form.boundingBox())[side];
    expect(small).toBeLessThan(start);
    await page.reload();
    expect((await form.boundingBox())[side]).toBeCloseTo(small, 0);
    await bar.press("Home");
    await expect(bar).toHaveAttribute("aria-valuenow", "20");
    await bar.dblclick();
    await expect(bar).toHaveAttribute("aria-valuenow", "50");
  }
});

test("hides the list and the help, and remembers it", async ({ page }) => {
  test.skip(!isWide(page), "There is no list at the side");
  await page.goto("/#json");
  const side = page.getByRole("navigation", { name: "Tools" }), json = side.getByRole("list").getByRole("link", { name: "JSON formatter" });
  await expect(json).toHaveAttribute("aria-current", "page");
  await page.keyboard.press("Control+b");
  await expect(json).toHaveCount(0);
  await expect(side.getByRole("button", { name: "Show the list of tools" })).toHaveAttribute("aria-expanded", "false");
  await page.reload();
  await expect(json).toHaveCount(0);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.getByRole("button", { name: "Show the list of tools" }).click();
  await expect(json).toBeVisible();
  const help = page.getByRole("complementary", { name: "Help" });
  if (await help.isHidden()) await page.getByRole("button", { name: "Show the help" }).click();
  await expect(help).toBeVisible();
  await page.getByRole("button", { name: "Hide the help" }).click();
  await expect(help).toBeHidden();
  await page.goto("/#uuid");
  await expect(help).toBeHidden();
});

test("does not move the list of tools when a tool opens", async ({ page }) => {
  test.skip(!isWide(page), "There is no list at the side");
  // Low enough to scroll.
  await page.setViewportSize({ width: 1280, height: 620 });
  await page.goto("/#json");
  const side = page.getByRole("navigation", { name: "Tools" }), group = (name) => side.getByRole("button", { name });
  const recent = group(/^Recent/);
  await expect(recent).toHaveAttribute("aria-expanded", "false");
  await group(/^Text/).click();
  const link = side.locator('#side-text a[href="#regex"]'), tree = side.locator(".tree");
  // The same with Recent closed and open, from the list, from the search and from a link in the page.
  for (const open of [false, true]) {
    if (open) { await recent.press("Enter"); await expect(recent).toHaveAttribute("aria-expanded", "true"); }
    await tree.evaluate((e) => { e.scrollTop = 60; });
    const place = await link.boundingBox(), scroll = await tree.evaluate((e) => e.scrollTop);
    expect(scroll).toBeGreaterThan(0);
    const same = async (what) => { expect(await link.boundingBox(), what).toEqual(place); expect(await tree.evaluate((e) => e.scrollTop), what).toBe(scroll); };
    for (const id of ["diff", "count", "regex"]) { await side.locator(`#side-text a[href="#${id}"]`).evaluate((a) => a.click()); await expect(page).toHaveURL(new RegExp(`#${id}$`)); await same(id); }
    for (const id of ["color", "certificate", "sshKey", "imageConvert", "csp", "uuid", "jwt", "json"]) {
      await page.goto(`/#${id}`);
      const example = page.getByRole("button", { name: "Use an example" });
      if (await example.count()) await example.click();
      await same(id);
    }
    await page.goto("/#");
    await same("the start page");
  }
  await expect(side.locator("#side-recent li")).toHaveCount(5);
  // A recent tool stays in its row, wherever it is opened from.
  const rows = side.locator("#side-recent a");
  // Finds and measures the rows in one step: the page can draw them again between two.
  const state = () => page.evaluate(() => [...document.querySelectorAll("#side-recent a")].map((a) => [a.hash, a.getBoundingClientRect().top]));
  const isOpen = (hash) => expect(page.locator(`#side-recent a[href="${hash}"]`)).toHaveAttribute("aria-current", "page");
  const before = await state();
  const ways = [[2, () => rows.nth(2).click()], [1, () => rows.nth(1).click()], [4, () => page.goto(`/${before[4][0]}`)]];
  for (const [row, open] of ways) {
    await open();
    await isOpen(before[row][0]);
    expect(await state()).toEqual(before);
  }
  // A new one takes the row of the one used longest ago, and the others stay.
  await page.goto("/#slug");
  await isOpen("#slug");
  const after = await state();
  expect(after.filter(([hash], i) => hash !== before[i][0]).map(([hash]) => hash)).toEqual(["#slug"]);
  expect(after.map(([, top]) => top)).toEqual(before.map(([, top]) => top));
  await page.reload();
  await expect(recent).toHaveAttribute("aria-expanded", "true");
  await side.getByRole("button", { name: "Clear the recent tools" }).click();
  await expect(side.locator("#side-recent li")).toHaveCount(0);
  await expect(recent).toBeFocused();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});

test("keeps the recent tools of the start page in their places", async ({ page }) => {
  test.skip(isWide(page), "They are in the list at the side");
  for (const id of ["json", "jwt", "uuid", "diff"]) { await page.goto(`/#${id}`); await expect(page).toHaveTitle(/ \| /); }
  await page.goto("/#");
  await expect(page).toHaveTitle("Pocketbench");
  const cards = page.getByRole("main").locator(".narrow a"), state = () => cards.evaluateAll((all) => all.map((a) => [a.hash, a.offsetLeft, a.offsetTop]));
  await expect(cards).toHaveCount(4);
  const before = await state();
  for (const i of [2, 1]) { await cards.nth(i).click(); await expect(page).toHaveTitle(/ \| /); await page.goBack(); await expect(page).toHaveTitle("Pocketbench"); await expect(cards).toHaveCount(4); expect(await state()).toEqual(before); }
});

test("has the same list on a phone", async ({ page }) => {
  test.skip(isWide(page), "The list is at the side");
  await page.goto("/#json");
  const open = page.getByRole("banner").getByRole("button", { name: "Tools" }), list = page.getByRole("dialog", { name: "Tools" });
  await open.click();
  const recent = list.getByRole("button", { name: /^Recent/ }), entry = list.locator('#list-security a[href="#jwt"]');
  await expect(recent).toHaveAttribute("aria-expanded", "false");
  await list.getByRole("button", { name: /^Security/ }).click();
  const place = await entry.evaluate((e) => [e.offsetTop, e.offsetHeight]);
  expect(place[1]).toBeGreaterThanOrEqual(44);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await entry.click();
  await expect(list).toBeHidden();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("JWT decoder");
  await open.click();
  expect(await entry.evaluate((e) => [e.offsetTop, e.offsetHeight])).toEqual(place);
  await list.getByRole("button", { name: "Close" }).click();
  await expect(open).toBeFocused();
});

test("shows the text and its result at once, without scrolling the page", async ({ page }) => {
  const long = JSON.stringify(Array.from({ length: 200 }, (_, i) => i));
  await page.goto("/#json");
  await page.locator("#field-text").fill(long);
  await expect(page.locator("#field-text")).toBeInViewport({ ratio: 0.9 });
  await expect(page.getByRole("button", { name: "Copy: Result" })).toBeInViewport({ ratio: 1 });
  if (isWide(page)) expect(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight)).toBeLessThanOrEqual(0);
});

test("lists the examples of the help", async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 800 });
  await page.goto("/#cron");
  await page.getByRole("complementary").getByRole("button", { name: "Every 15 minutes" }).click();
  await expect(page.locator("#field-text")).toHaveValue("*/15 * * * *");
  await expect(page.locator("pre").first()).not.toBeEmpty();
});

test("fits a window at 200% zoom and a very wide one", async ({ page }) => {
  // Zoom leaves the page half of its width and height.
  for (const [width, height] of [[640, 360], [960, 400], [1000, 700], [2560, 1300]]) {
    await page.setViewportSize({ width, height });
    for (const id of ["", "json", "diff", "password"]) {
      await page.goto(`/#${id}`);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${id} at ${width}`).toBeLessThanOrEqual(0);
      const last = page.locator(id ? "form .foot" : "main details").last();
      await last.scrollIntoViewIfNeeded();
      await expect(last).toBeInViewport();
    }
  }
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
  await page.getByLabel("Language").selectOption("es");
  await page.keyboard.press("Control+k");
  await page.getByRole("combobox", { name: "Buscar herramienta" }).fill("nombres");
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
  await page.getByRole("button", { name: "Favourite", exact: true }).click();
  await page.goto("/#pkce");
  await page.locator("#field-verifier").fill("b".repeat(43));
  await expect(page.locator("pre").first()).toHaveText("b".repeat(43));
  expect(await page.evaluate(() => JSON.stringify({ ...localStorage }))).not.toContain("bbb");
  await page.goto("/");
  await page.reload();
  const card = page.getByRole("main").getByRole("list").first().getByRole("listitem");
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
  if (await page.getByRole("complementary").isHidden()) await page.getByRole("button", { name: "Show the help" }).click();
  await page.getByRole("navigation", { name: "Related tools" }).getByRole("link", { name: "Contrast checker" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Contrast checker");
  await expect(page.getByRole("navigation", { name: "Related tools" }).getByRole("link")).toHaveText(["Color converter", "Colors of an image", "Color scale"]);
});

test("opens the first result with Enter", async ({ page }) => {
  await page.goto("/");
  await page.keyboard.press("/");
  await finder(page).fill("guid");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("UUID");
});

// A QR code, because one of the tools looks for it.
const [{ blob: code }] = await tools.qr.run({ type: "text", text: "Hello", level: "medium" });

// A tool that shows another page has no result here. documents.spec.js tests it.
const toolsWithResult = Object.entries(tools).filter(([, tool]) => !tool.page);
for (const [id, tool] of toolsWithResult) test(`${id} works and fits the screen`, async ({ page }) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await page.goto(`/#${id}`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(tool.name.en);
  if (tool.fields.some((f) => "example" in f)) await page.getByRole("button", { name: "Use an example" }).click();
  for (const f of tool.fields) if (f.type === "file") await page.locator(`#field-${f.id}`).setInputFiles({ name: "a.png", mimeType: "image/png", buffer: Buffer.from(await code.arrayBuffer()) });
  await expect(page.locator("pre").first()).not.toBeEmpty();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  expect(errors).toEqual([]);
});
