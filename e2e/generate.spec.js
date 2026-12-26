// The tools that make something random: a button makes another one and copies it.
import { expect, test } from "@playwright/test";
import { allowClipboard, expectAccessible, expectNoSideScroll } from "./helpers.js";

// A real Chrome allows it after a click. The one of the tests has to be told.
const allowCopying = (page, browserName) => browserName === "chromium" && allowClipboard(page.context());

const generateButton = (page) => page.getByRole("button", { name: "Generate and copy" });

// The real clipboard, read by pasting it into a field: not every browser lets a page read it.
async function pasted(page) {
  await page.evaluate(() => {
    const area = document.createElement("textarea");
    area.id = "paste";
    document.body.append(area);
    area.focus();
  });
  await page.keyboard.press("ControlOrMeta+v");
  const text = await page.locator("#paste").inputValue();
  await page.evaluate(() => document.getElementById("paste").remove());
  return text;
}

// Writes down what the page tries to copy, and whether it was during a click or a key.
const watchCopies = (page, { refuse = false } = {}) =>
  page.addInitScript((refuse) => {
    window.copies = [];
    for (const method of ["writeText", "write"]) {
      const copy = navigator.clipboard[method].bind(navigator.clipboard);
      navigator.clipboard[method] = (data) => {
        window.copies.push({ method, isAsked: navigator.userActivation?.isActive ?? true });
        return refuse ? Promise.reject(new DOMException("No", "NotAllowedError")) : copy(data);
      };
    }
  }, refuse);
const newCopies = (page) => page.evaluate(() => window.copies.splice(0));

test("generates and copies with one click or key", async ({ page, browserName }) => {
  await allowCopying(page, browserName);
  await watchCopies(page);
  const messages = [
    ["uuid", "New result copied"],
    ["password", "New result copied: Password"],
    ["randomBytes", "New result copied: Hexadecimal"],
    ["pkce", "New result copied: Code verifier"],
    ["lorem", "New result copied"],
  ];
  for (const [id, message] of messages) {
    await page.goto(`/#${id}`);
    const pre = page.locator("pre").first();
    const button = generateButton(page);
    await expect(pre).not.toBeEmpty();
    // Opening and changing options do not touch the clipboard.
    if (id === "uuid") await page.locator("#field-version").selectOption("7");
    expect(await newCopies(page)).toEqual([]);
    const click = () => button.click();
    for (const act of [click, () => button.press("Enter"), () => button.press("Space")]) {
      const before = await pre.textContent();
      await act();
      await expect(pre).not.toHaveText(before);
      await expect(page.getByRole("status")).toHaveText(message);
      // Safari does not focus a button when it is clicked.
      if (act !== click) await expect(button).toBeFocused();
      expect(await newCopies(page)).toEqual([{ method: id === "pkce" ? "write" : "writeText", isAsked: true }]);
      expect(await pasted(page)).toBe(await pre.textContent());
      await button.focus();
    }
  }
});

test("generates and copies with Enter in a field", async ({ page, browserName }) => {
  await allowCopying(page, browserName);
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
  const [file] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: /^Descargar/ }).click(),
  ]);
  expect(file.suggestedFilename()).toBe("people.csv");
});

test("copies the format chosen, and not a verifier that was typed", async ({ page, browserName }) => {
  await allowCopying(page, browserName);
  await page.goto("/#randomBytes");
  await page.getByLabel("Format to copy").selectOption("url");
  await generateButton(page).click();
  await expect(page.getByRole("status")).toHaveText("New result copied: Base64, safe for URLs");
  expect(await pasted(page)).toMatch(/^[\w-]{43}$/);
  await page.goto("/#pkce");
  await page.locator("#field-verifier").fill("a".repeat(43));
  await expect(page.locator("pre").first()).toHaveText("a".repeat(43));
  await generateButton(page).click();
  await expect(page.locator("pre").first()).not.toHaveText("a".repeat(43));
  await expect(page.locator("#field-verifier")).toHaveValue("");
});

test("shows and selects the new result when the browser refuses to copy", async ({ page }) => {
  await watchCopies(page, { refuse: true });
  await page.goto("/#uuid");
  const pre = page.locator("pre");
  const before = await pre.textContent();
  await generateButton(page).click();
  await expect(page.getByRole("status")).toContainText("The text is selected");
  await expect(pre).not.toHaveText(before);
  expect(await page.evaluate(() => getSelection().toString())).toBe(await pre.textContent());
  await page.locator("#field-count").fill("0");
  await generateButton(page).click();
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
  await expectAccessible(page);
  await expectNoSideScroll(page);
  // Options that no longer exist are ignored.
  await page.evaluate(() => localStorage.setItem("pocketbench-options", '{"uuid":{"version":"9","count":5}}'));
  await page.goto("/#uuid");
  await expect(page.locator("#field-version")).toHaveValue("4");
  await expect(page.locator("#field-count")).toHaveValue("1");
});
