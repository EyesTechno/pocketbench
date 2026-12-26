import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
// Only Chromium lets a test read the real clipboard. Here it holds what the test puts in `clip`: a text, { image } or nothing if the browser refuses.
const clipboard = (page, clip) => page.addInitScript(([clip, png]) => {
  window.reads = 0; window.clip = clip;
  const given = () => { window.reads++; if (window.clip === null) throw new DOMException("No", "NotAllowedError"); return window.clip; };
  navigator.clipboard.readText = async () => { const c = given(); return typeof c === "string" ? c : ""; };
  navigator.clipboard.read = async () => {
    const c = given(), blob = c.image ? new Blob([Uint8Array.from(atob(png), (x) => x.charCodeAt(0))], { type: "image/png" }) : new Blob([c], { type: "text/plain" });
    return c ? [{ types: [blob.type], getType: async () => blob }] : [];
  };
}, [clip, PNG]);
const paste = (page) => page.getByRole("button", { name: /^Paste/ });
const undo = (page) => page.getByRole("button", { name: /^Undo/ });

test("pastes in one click, runs the tool and can be undone", async ({ page }) => {
  await clipboard(page, '{"a":1}');
  await page.goto("/#json");
  const text = page.locator("#field-text"), status = page.locator("#status");
  expect(await page.evaluate(() => window.reads)).toBe(0);
  await paste(page).click();
  await expect(text).toHaveValue('{"a":1}');
  await expect(page.locator("pre")).toHaveText('{\n  "a": 1\n}');
  await expect(status).toHaveText("Pasted");
  // There was nothing to lose.
  await expect(undo(page)).toBeHidden();
  await page.evaluate(() => { window.clip = "[2]"; });
  await paste(page).press("Enter");
  await expect(text).toHaveValue("[2]");
  await expect(paste(page)).toBeFocused();
  await undo(page).click();
  await expect(text).toHaveValue('{"a":1}');
  await expect(page.locator("pre")).toHaveText('{\n  "a": 1\n}');
  await expect(status).toHaveText("Undone");
  await expect(paste(page)).toBeFocused();
  await expect(undo(page)).toBeHidden();
  // Typing after it would be lost, so there is no undo any more.
  await paste(page).click();
  await expect(undo(page)).toBeVisible();
  await text.press("End");
  await text.pressSequentially(" ");
  await expect(undo(page)).toBeHidden();
  // The error of the tool is what matters.
  await page.evaluate(() => { window.clip = "{"; });
  await paste(page).click();
  await expect(status).toHaveClass("wrong");
  await expect(status).not.toHaveText("Pasted");
  expect(await page.evaluate(() => [window.reads, location.hash, JSON.stringify(localStorage).includes("[2]")])).toEqual([4, "#json", false]);
});

test("has a button for each text, and none where typing is quicker", async ({ page }) => {
  await clipboard(page, "x");
  for (const [id, fields] of [["diff", ["before", "after"]], ["regex", ["pattern", "text"]], ["contrast", ["text", "back"]], ["pkce", ["verifier"]], ["uuid", []], ["people", []]]) {
    await page.goto(`/?${id}#${id}`);
    await expect(page.locator(".put")).toHaveCount(fields.length);
    for (const [i, field] of fields.entries()) {
      await page.evaluate((text) => { window.clip = text; }, `text${i}`);
      await page.locator(".put").nth(i).click();
      await expect(page.locator(`#field-${field}`)).toHaveValue(`text${i}`);
    }
  }
});

test("says how to paste when the browser refuses, and what is missing", async ({ page }) => {
  await clipboard(page, null);
  await page.goto("/#json");
  const status = page.locator("#status"), text = page.locator("#field-text");
  await text.fill("[1]");
  await paste(page).click();
  await expect(status).toHaveText(/did not let the page read the clipboard\. Press (⌘|Ctrl) V to paste\.$/);
  await expect(text).toBeFocused();
  await expect(text).toHaveValue("[1]");
  await page.evaluate(() => { window.clip = ""; });
  await paste(page).click();
  await expect(status).toHaveText("There is no text in the clipboard.");
  await expect(text).toHaveValue("[1]");
  // A browser that cannot do it at all.
  await page.evaluate(() => { navigator.clipboard.readText = undefined; });
  await paste(page).click();
  await expect(status).toContainText("did not let the page read");
  await page.locator("#lang").selectOption("es");
  await page.getByRole("button", { name: /^Pegar/ }).click();
  await expect(status).toContainText("para pegar.");
  await page.goto("/?image#imageBase64");
  await page.evaluate(() => { window.clip = "a text"; });
  await page.getByRole("button", { name: /^Pegar/ }).click();
  await expect(status).toHaveText("No hay ninguna imagen en el portapapeles.");
});

test("pastes an image in a tool for images and on the start page", async ({ page }) => {
  await clipboard(page, { image: true });
  await page.goto("/#imageBase64");
  await paste(page).click();
  await expect(page.locator("pre").first()).toHaveText(`data:image/png;base64,${PNG}`);
  await expect(page.locator("#status")).toHaveText("Pasted");
  await page.locator("#field-file").setInputFiles({ name: "b.svg", mimeType: "image/svg+xml", buffer: Buffer.from("<svg/>") });
  await expect(page.locator("pre").first()).toContainText("svg+xml");
  await paste(page).click();
  await expect(page.locator("pre").first()).toHaveText(`data:image/png;base64,${PNG}`);
  await undo(page).click();
  await expect(page.locator("pre").first()).toContainText("svg+xml");
  await page.goto("/?multiple#imageConvert");
  await paste(page).click();
  await expect(page.getByRole("img", { name: /^image\./ })).toBeVisible();
  await page.goto("/?home");
  await paste(page).click();
  const open = page.getByRole("group", { name: "Open it with" });
  await expect(open.getByRole("button", { name: "Image to Base64" })).toBeVisible();
  await page.evaluate(() => { window.clip = '{"a":1}'; });
  await paste(page).click();
  await open.getByRole("button", { name: "JSON formatter" }).click();
  await expect(page.locator("#field-text")).toHaveValue('{"a":1}');
});

test("pastes a very long text", async ({ page }) => {
  await clipboard(page, "");
  // Chromium needs a long time for a field with many lines, also when someone pastes with the keyboard.
  await page.goto("/#count");
  await page.evaluate(() => { window.clip = `${"word ".repeat(2000)}\n`.repeat(200); });
  await paste(page).click();
  await expect(page.locator("#status")).toHaveText("Pasted", { timeout: 20000 });
  expect(await page.locator("#field-text").evaluate((e) => e.value.length)).toBe(2000200);
});

test("reads the real clipboard, and generating alone leaves it as it was", async ({ page, context, browserName }) => {
  test.skip(browserName !== "chromium", "Only Chromium lets a test read the clipboard");
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/#json");
  await page.evaluate(() => navigator.clipboard.writeText("a\r\nb"));
  await paste(page).click();
  await expect(page.locator("#field-text")).toHaveValue("a\nb");
  for (const id of ["uuid", "pkce", "password"]) {
    await page.goto(`/?${id}#${id}`);
    const pre = page.locator("pre").first(), before = await pre.textContent();
    await page.getByRole("button", { name: "Generate", exact: true }).click();
    await expect(pre).not.toHaveText(before);
    await expect(page.locator("#status")).toHaveText("New result");
    expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(/^a\r?\nb$/);
  }
});

test("generates without asking for the clipboard, also when a verifier was typed", async ({ page }) => {
  await page.addInitScript(() => { window.copies = 0; for (const name of ["write", "writeText"]) navigator.clipboard[name] = async () => { window.copies++; }; });
  await page.goto("/#pkce");
  const verifier = page.locator("#field-verifier"), pre = page.locator("pre").first(), make = page.getByRole("button", { name: "Generate", exact: true });
  await verifier.fill("a".repeat(43));
  await expect(pre).toHaveText("a".repeat(43));
  await make.click();
  await expect(verifier).toHaveValue("");
  await expect(pre).not.toHaveText("a".repeat(43));
  await expect(page.locator("#status")).toHaveText("New result");
  expect(await page.evaluate(() => window.copies)).toBe(0);
  // Enter in a field still copies.
  await verifier.press("Enter");
  await expect(page.locator("#status")).toHaveText(/^New result copied/);
  expect(await page.evaluate(() => window.copies)).toBe(1);
});

test("the buttons fit on a small screen, with both languages", async ({ page }) => {
  await clipboard(page, "x");
  await page.setViewportSize({ width: 360, height: 740 });
  for (const lang of ["en", "es"]) for (const id of ["json", "diff", "hmac", "imageConvert", "pkce", "people", ""]) {
    await page.goto(`/?${lang}${id}#${id}`);
    await page.locator("#lang").selectOption(lang);
    for (const button of await page.locator(".put").all()) await button.click();
    const places = () => page.locator(".strip .put, .paste .put").evaluateAll((all) => all.map((b) => [b.offsetLeft, b.getBoundingClientRect().top - b.closest(".field, .paste").getBoundingClientRect().top])), before = await places();
    for (const button of await page.locator(".put").all()) await button.click();
    expect(await places(), id).toEqual(before);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${id} ${lang}`).toBeLessThanOrEqual(0);
    for (const button of await page.locator(".put, .actions button").all()) if (await button.isVisible()) expect((await button.boundingBox()).height, id).toBeGreaterThanOrEqual(40);
    expect((await new AxeBuilder({ page }).analyze()).violations, id).toEqual([]);
  }
});
