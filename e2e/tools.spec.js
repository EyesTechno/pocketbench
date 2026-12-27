// What single tools need from the page, and that all of them work.
import { createHash, generateKeyPairSync } from "node:crypto";
import { expect, test } from "@playwright/test";
import * as tools from "../tools/index.js";
import { download, example, expectAccessible, expectNoSideScroll } from "./helpers.js";
import { threePages } from "../test/pdf-samples.js";

const textFile = (text) => ({ name: "a.txt", mimeType: "text/plain", buffer: Buffer.from(text) });
const digest = (algorithm, text) => createHash(algorithm).update(text).digest("hex");

test("downloads a result", async ({ page }) => {
  await page.goto("/#json");
  await page.getByLabel("JSON", { exact: true }).fill('["ñ 🎉"]');
  const { name, bytes } = await download(page, "Result");
  expect(name).toBe("data.json");
  expect(bytes.toString()).toBe('[\n  "ñ 🎉"\n]');
});

test("opens a text file, chosen or dropped", async ({ page }) => {
  await page.goto("/#json");
  const field = page.getByLabel("JSON", { exact: true });
  const open = async (buffer) => {
    const [picker] = await Promise.all([
      page.waitForEvent("filechooser"),
      page.getByRole("button", { name: "Open a file: JSON" }).click(),
    ]);
    await picker.setFiles({ name: "a.json", mimeType: "application/json", buffer });
  };
  await open(Buffer.from('["ñ"]'));
  await expect(page.locator("pre")).toHaveText('[\n  "ñ"\n]');
  await open(Buffer.from([0x89, 0x50, 0xff, 0]));
  await expect(page.getByRole("status")).toHaveText("That file is not text.");
  await open(Buffer.alloc(20_000_001, 32));
  await expect(page.getByRole("status")).toContainText("too large");
  await expect(field).toHaveValue('["ñ"]');
  const dataTransfer = await page.evaluateHandle(() => {
    const transfer = new DataTransfer();
    transfer.items.add(new File(["[2]"], "b.json"));
    return transfer;
  });
  await field.dispatchEvent("drop", { dataTransfer });
  await expect(field).toHaveValue("[2]");
});

test("keeps the invisible mark at the start of a file where each byte counts", async ({ page }) => {
  // Only the end of the address changes, so the field of the tool before stays until the new one is drawn.
  async function openIn(id, text) {
    await page.goto(`/#${id}`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(tools[id].name.en);
    await page.locator("input[type=file]").setInputFiles(textFile(text));
  }
  await openIn("unicode", "\ufeffa");
  await expect(page.locator("pre").first()).toContainText("U+FEFF");
  await openIn("hash", "\ufeffa");
  await expect(page.locator("pre").first()).toHaveText(digest("sha256", "\ufeffa"));
  await openIn("json", "\ufeff[1]");
  await expect(page.locator("pre")).toHaveText("[\n  1\n]");
});

test("uses the real line breaks of a file where each byte counts", async ({ page }) => {
  const out = page.locator("pre").first();
  const text = page.locator("#field-text");
  const results = [
    ["base64", "YQ0KYg==", "YQpi"],
    ["hex", "61 0d 0a 62", "61 0a 62"],
    ["checksum", digest("md5", "a\r\nb"), digest("md5", "a\nb")],
    ["hash", digest("sha256", "a\r\nb"), digest("sha256", "a\nb")],
  ];
  for (const [id, real, typed] of results) {
    await page.goto(`/?${id}#${id}`); // Loads the page again, so that the file does not go to the tool before.
    await page.locator("input[type=file]").setInputFiles(textFile("a\r\nb"));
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

test("names the download after the format chosen", async ({ page }) => {
  await page.goto("/#csv");
  await example(page).click();
  const formats = [
    ["json", "a\n1", "data.json"],
    ["csv", '[{"a":1}]', "data.csv"],
  ];
  for (const [mode, text, name] of formats) {
    await page.locator("#field-mode").selectOption(mode);
    await page.locator("#field-text").fill(text);
    expect((await download(page, "Result")).name).toBe(name);
  }
});

test("answers with percentages while the numbers are typed", async ({ page }) => {
  await page.goto("/#percentages");
  const first = page.getByRole("textbox", { name: "Percentage" });
  await expect(first).toHaveAttribute("inputmode", "decimal");
  await first.fill("12,5");
  await expect(page.getByRole("status")).toBeEmpty();
  await page.getByRole("textbox", { name: "Amount" }).fill("1.234,56 €");
  await expect(page.getByRole("group", { name: "12,5% of 1234,56" })).toHaveText("154,32");
  await expect(page.getByRole("group", { name: "What percentage" })).toHaveText("≈ 1,01%");
});

test("colors the added and removed lines of a diff", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/#diff");
  await example(page).click();
  await expect(page.locator("pre del")).toHaveText(["-bread\n"]);
  await expect(page.locator("pre ins")).toHaveText(["+rye bread\n", "+coffee\n"]);
  expect(await page.locator("pre").textContent()).toMatch(/^--- before\n\+\+\+ after\n@@/);
  await expectAccessible(page);
});

test("hashes a binary file as it is, and keeps it when the language changes", async ({ page }) => {
  await page.goto("/#fileHash");
  await expect(page.getByRole("status")).toBeEmpty();
  const buffer = Buffer.from([0, 255, 13, 10]);
  await page.locator("#field-file").setInputFiles({ name: "a.bin", mimeType: "application/octet-stream", buffer });
  await expect(page.locator("pre").first()).toHaveText(digest("sha256", buffer));
  await page.getByLabel("Language").selectOption("es");
  await expect(page.locator("pre").first()).toHaveText(digest("sha256", buffer));
  await page.locator("#field-algorithm").selectOption("MD5"); // In a worker.
  await expect(page.locator("pre").first()).toHaveText(digest("md5", buffer));
});

test("reads the older formats of keys, which no browser knows", async ({ page }) => {
  await page.goto("/#jwk");
  for (const [kind, options, type] of [
    ["rsa", { modulusLength: 2048 }, "pkcs1"],
    ["ec", { namedCurve: "P-256" }, "sec1"],
    ["ec", { namedCurve: "P-521" }, "sec1"],
  ]) {
    const { publicKey, privateKey } = generateKeyPairSync(kind, options);
    await page.locator("#field-text").fill(privateKey.export({ type, format: "pem" }));
    const { x, n } = publicKey.export({ format: "jwk" });
    await expect(page.locator("pre").first()).toContainText(x ?? n);
    await expect(page.locator("pre").nth(1)).toContainText(privateKey.export({ format: "jwk" }).d);
  }
});

test("keeps a two-step code up to date without moving the focus", async ({ page }) => {
  // The clock stands still, and only moves when the test says so.
  await page.clock.install({ time: 0 });
  await page.clock.pauseAt(1_000);
  await page.goto("/#totp");
  await page.locator("#field-text").fill("GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ");
  const [code, left, next] = [0, 1, 2].map((n) => page.locator("pre").nth(n));
  await expect(code).toHaveText("755224"); // The first codes in RFC 4226.
  await expect(next).toHaveText("287082");
  const copy = page.getByRole("button", { name: "Copy: Code", exact: true });
  await copy.focus();
  await expect(left).toHaveText("29");
  await page.clock.fastForward(5_000);
  await expect(left).toHaveText("24");
  await page.clock.fastForward(26_000);
  await expect(code).toHaveText("287082");
  await expect(copy).toBeFocused();
  await expect(page.getByRole("status")).toBeEmpty();
  // A fixed moment stays still.
  await page.locator("#field-time").fill("59");
  await expect(left).toHaveText("1");
  await page.clock.fastForward(5_000);
  await expect(left).toHaveText("1");
});

// A QR code, because one of the tools looks for it.
const [{ blob }] = await tools.qr.run({ type: "text", text: "Hello", level: "medium" });
const code = { name: "a.png", mimeType: "image/png", buffer: Buffer.from(await blob.arrayBuffer()) };

const pdf = { name: "a.pdf", mimeType: "application/pdf", buffer: Buffer.from(threePages("one")) };

// A tool that shows another page has no result here. documents.spec.js tests it.
const toolsWithResult = Object.entries(tools).filter(([, tool]) => !tool.page);
for (const [id, tool] of toolsWithResult) {
  test(`${id} works and fits the screen`, async ({ page }) => {
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => message.type() === "error" && errors.push(message.text()));
    await page.goto(`/#${id}`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(tool.name.en);
    if (tool.fields.some((field) => "example" in field)) await example(page).click();
    for (const { id: field, accept } of tool.fields.filter(({ type }) => type === "file")) {
      await page.locator(`#field-${field}`).setInputFiles(accept?.includes("pdf") ? pdf : code);
    }
    await expect(page.locator("pre").first()).not.toBeEmpty();
    await expectNoSideScroll(page);
    await expectAccessible(page);
    expect(errors).toEqual([]);
  });
}

test("answers for now and today without a date", async ({ page }) => {
  await page.goto("/#timestamp");
  const seconds = page.locator("main pre").nth(1);
  const now = Math.floor(Date.now() / 1000);
  await expect.poll(async () => Number(await seconds.textContent())).toBeGreaterThan(now);
  await page.locator("#field-text").fill("1700000000");
  await expect(seconds).toHaveText("1700000000");
  await page.goto("/#week");
  await expect(page.locator("main pre").first()).toHaveText(/^\d{4}-W\d\d$/);
});
