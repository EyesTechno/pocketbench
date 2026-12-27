import { expect, test } from "@playwright/test";
import { allowClipboard, expectAccessible, expectNoSideScroll, PNG } from "./helpers.js";

// Only Chromium lets a test read the real clipboard. This one holds what the test puts in it: a text, { image: true },
// or null
// if the browser refuses. `reads` counts how many times the page reads it.
const mockClipboard = (page, content) =>
  page.addInitScript(
    ([content, png]) => {
      window.reads = 0;
      window.clipboardContent = content;
      const read = () => {
        window.reads++;
        if (window.clipboardContent === null) throw new DOMException("No", "NotAllowedError");
        return window.clipboardContent;
      };
      const imageBlob = () => {
        const bytes = Uint8Array.from(atob(png), (letter) => letter.charCodeAt(0));
        return new Blob([bytes], { type: "image/png" });
      };
      navigator.clipboard.readText = async () => {
        const found = read();
        return typeof found === "string" ? found : "";
      };
      navigator.clipboard.read = async () => {
        const found = read();
        if (!found) return [];
        const blob = found.image ? imageBlob() : new Blob([found], { type: "text/plain" });
        return [{ types: [blob.type], getType: async () => blob }];
      };
    },
    [content, PNG],
  );
const setClipboard = (page, content) =>
  page.evaluate((content) => {
    window.clipboardContent = content;
  }, content);

const paste = (page) => page.getByRole("button", { name: /^Paste/ });
const undo = (page) => page.getByRole("button", { name: /^Undo/ });

test("pastes in one click, runs the tool and can be undone", async ({ page }) => {
  await mockClipboard(page, '{"a":1}');
  await page.goto("/#json");
  const text = page.locator("#field-text");
  const status = page.locator("#status");
  expect(await page.evaluate(() => window.reads)).toBe(0);
  await paste(page).click();
  await expect(text).toHaveValue('{"a":1}');
  await expect(page.locator("pre")).toHaveText('{\n  "a": 1\n}');
  await expect(status).toHaveText("Pasted");
  // There was nothing to lose.
  await expect(undo(page)).toBeHidden();
  await setClipboard(page, "[2]");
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
  await setClipboard(page, "{");
  await paste(page).click();
  await expect(status).toHaveClass("wrong");
  await expect(status).not.toHaveText("Pasted");
  expect(await page.evaluate(() => window.reads)).toBe(4);
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain("[2]");
});

test("has a button for each text, and none where typing is quicker", async ({ page }) => {
  await mockClipboard(page, "x");
  const expected = [
    ["diff", ["before", "after"]],
    ["regex", ["pattern", "text"]],
    ["contrast", ["text", "back"]],
    ["pkce", ["verifier"]],
    ["uuid", []],
    ["people", []],
  ];
  for (const [id, fields] of expected) {
    await page.goto(`/?${id}#${id}`);
    await expect(page.locator(".put")).toHaveCount(fields.length);
    for (const [i, field] of fields.entries()) {
      await setClipboard(page, `text${i}`);
      await page.locator(".put").nth(i).click();
      await expect(page.locator(`#field-${field}`)).toHaveValue(`text${i}`);
    }
  }
});

test("says how to paste when the browser refuses, and what is missing", async ({ page }) => {
  await mockClipboard(page, null);
  await page.goto("/#json");
  const status = page.locator("#status");
  const text = page.locator("#field-text");
  await text.fill("[1]");
  await paste(page).click();
  await expect(status).toHaveText(/did not let the page read the clipboard\. Press (⌘|Ctrl) V to paste\.$/);
  await expect(text).toBeFocused();
  await expect(text).toHaveValue("[1]");
  await setClipboard(page, "");
  await paste(page).click();
  await expect(status).toHaveText("There is no text in the clipboard.");
  await expect(text).toHaveValue("[1]");
  // A browser that cannot do it at all.
  await page.evaluate(() => {
    navigator.clipboard.readText = undefined;
  });
  await paste(page).click();
  await expect(status).toContainText("did not let the page read");
  await page.locator("#lang").selectOption("es");
  await page.getByRole("button", { name: /^Pegar/ }).click();
  await expect(status).toContainText("para pegar.");
  await page.goto("/?image#imageBase64");
  await setClipboard(page, "a text");
  await page.getByRole("button", { name: /^Pegar/ }).click();
  await expect(status).toHaveText("No hay ninguna imagen en el portapapeles.");
});

test("pastes an image in a tool for images and on the start page", async ({ page }) => {
  await mockClipboard(page, { image: true });
  await page.goto("/#imageBase64");
  await paste(page).click();
  await expect(page.locator("pre").first()).toHaveText(`data:image/png;base64,${PNG}`);
  await expect(page.locator("#status")).toHaveText("Pasted");
  const svg = { name: "b.svg", mimeType: "image/svg+xml", buffer: Buffer.from("<svg/>") };
  await page.locator("#field-file").setInputFiles(svg);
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
  await setClipboard(page, '{"a":1}');
  await paste(page).click();
  await open.getByRole("button", { name: "JSON formatter" }).click();
  await expect(page.locator("#field-text")).toHaveValue('{"a":1}');
});

test("pastes a very long text", async ({ page }) => {
  await mockClipboard(page, "");
  // Chromium needs a long time for a field with many lines, also when someone pastes with the keyboard.
  await page.goto("/#count");
  const text = `${"word ".repeat(2000)}\n`.repeat(200);
  await setClipboard(page, text);
  await paste(page).click();
  await expect(page.locator("#status")).toHaveText("Pasted", { timeout: 20000 });
  expect(await page.locator("#field-text").evaluate((area) => area.value.length)).toBe(text.length);
});

test("reads the real clipboard, and generating alone leaves it as it was", async ({ page, context, browserName }) => {
  test.skip(browserName !== "chromium", "Only Chromium lets a test read the clipboard");
  await allowClipboard(context);
  await page.goto("/#json");
  await page.evaluate(() => navigator.clipboard.writeText("a\r\nb"));
  await paste(page).click();
  await expect(page.locator("#field-text")).toHaveValue("a\nb");
  for (const id of ["uuid", "pkce", "password"]) {
    await page.goto(`/?${id}#${id}`);
    const pre = page.locator("pre").first();
    const before = await pre.textContent();
    await page.getByRole("button", { name: "Generate", exact: true }).click();
    await expect(pre).not.toHaveText(before);
    await expect(page.locator("#status")).toHaveText("New result");
    expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(/^a\r?\nb$/);
  }
});

test("generates without asking for the clipboard, also when a verifier was typed", async ({ page }) => {
  await page.addInitScript(() => {
    window.copies = 0;
    for (const name of ["write", "writeText"]) {
      navigator.clipboard[name] = async () => {
        window.copies++;
      };
    }
  });
  await page.goto("/#pkce");
  const verifier = page.locator("#field-verifier");
  const pre = page.locator("pre").first();
  const make = page.getByRole("button", { name: "Generate", exact: true });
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

// Where each paste button is inside its field.
const buttonPlaces = (page) =>
  page.locator(".strip .put, .paste .put").evaluateAll((buttons) =>
    buttons.map((button) => {
      const field = button.closest(".field, .paste");
      const top = button.getBoundingClientRect().top - field.getBoundingClientRect().top;
      return { left: button.offsetLeft, top };
    }),
  );

async function pasteInAll(page) {
  for (const button of await page.locator(".put").all()) await button.click();
}

const START = "";
for (const id of ["json", "diff", "hmac", "imageConvert", "pkce", "people", START]) {
  for (const language of ["en", "es"]) {
    test(`the buttons of ${id || "the start"} fit on a small screen and do not move, ${language}`, async ({ page }) => {
      await mockClipboard(page, "x");
      await page.setViewportSize({ width: 360, height: 740 });
      await page.goto(`/#${id}`);
      await page.locator("#lang").selectOption(language);
      await pasteInAll(page);
      const places = await buttonPlaces(page);
      // Now there is something to undo, and its button is there too.
      await pasteInAll(page);
      expect(await buttonPlaces(page)).toEqual(places);
      await expectNoSideScroll(page);
      for (const button of await page.locator(".put, .actions button").all()) {
        if (await button.isVisible()) expect((await button.boundingBox()).height).toBeGreaterThanOrEqual(40);
      }
      await expectAccessible(page);
    });
  }
}
