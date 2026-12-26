import { readFile } from "node:fs/promises";
import { test, expect } from "@playwright/test";

const PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
// What the browser gives when someone drops or pastes a file.
const files = (page, name) => page.evaluateHandle(([data, name]) => { const d = new DataTransfer(); d.items.add(new File([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))], name, { type: "image/png" })); return d; }, [PNG, name]);

test("takes a file dropped or pasted anywhere on the page", async ({ page }) => {
  await page.goto("/#imageBase64");
  await page.locator("h1").dispatchEvent("drop", { dataTransfer: await files(page, "dropped.png") });
  await expect(page.locator("pre").first()).toHaveText(`data:image/png;base64,${PNG}`);
  await expect(page.getByRole("img", { name: "dropped.png" })).toBeVisible();
  await expect(page.locator("pre").nth(2)).toHaveText(`<img src="data:image/png;base64,${PNG}" width="1" height="1" alt="">`);
  await page.evaluate((clipboardData) => document.body.dispatchEvent(Object.assign(new Event("paste", { bubbles: true, cancelable: true }), { clipboardData })), await files(page, "pasted.png"));
  await expect(page.getByRole("img", { name: "pasted.png" })).toBeVisible();
  // A tool without a file field ignores it.
  await page.goto("/#dataUrl");
  await page.locator("h1").dispatchEvent("drop", { dataTransfer: await files(page, "a.png") });
  await expect(page.locator("pre")).toHaveCount(0);
});

test("says which tools can open a file", async ({ page }) => {
  await page.goto("/");
  await page.locator("h1").dispatchEvent("drop", { dataTransfer: await files(page, "a.png") });
  await page.getByRole("group", { name: "Open it with" }).getByRole("button", { name: "Image to Base64" }).click();
  await expect(page.getByRole("img", { name: "a.png" })).toBeVisible();
});

test("turns Base64 back into the same file", async ({ page }) => {
  await page.goto("/#dataUrl");
  await page.locator("#field-text").fill(PNG);
  await expect(page.getByRole("img", { name: "The image" })).toBeVisible();
  const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download: Image" }).click()]);
  expect(file.suggestedFilename()).toBe("file.png");
  expect((await readFile(await file.path())).toString("base64")).toBe(PNG);
});

test("copies an image as an image", async ({ page, context, browserName }) => {
  test.skip(browserName !== "chromium", "Only Chromium lets a test read the clipboard");
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/#dataUrl");
  await page.locator("#field-text").fill(PNG);
  await page.getByRole("button", { name: "Copy: Image" }).click();
  await expect(page.getByRole("status")).toHaveText("Copied");
  expect(await page.evaluate(async () => (await navigator.clipboard.read())[0].types)).toEqual(["image/png"]);
});

test("nothing inside an SVG runs", async ({ page }) => {
  const asked = [];
  page.on("request", (r) => r.url().includes("evil") && asked.push(r.url()));
  await page.goto("/#dataUrl");
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9" onload="document.title=1"><script>parent.document.title="evil"</script><image href="http://localhost/evil.png" width="9" height="9"/><rect width="9" height="9"/></svg>';
  await page.locator("#field-text").fill(`data:image/svg+xml;base64,${btoa(svg)}`);
  await expect(page.getByRole("img", { name: "The image" })).toBeVisible();
  await expect.poll(() => page.getByRole("img").evaluate((i) => i.complete && i.naturalWidth)).toBe(9);
  await expect(page).toHaveTitle("Base64 to image or file | Pocketbench");
  expect(asked).toEqual([]);
});

// Draws an image in the page and gives its file.
const drawn = (page, type, width, height, code = "") => page.evaluate(async ([type, width, height, code]) => {
  const canvas = Object.assign(document.createElement("canvas"), { width, height }), c = canvas.getContext("2d");
  c.fillStyle = "#c03010"; c.fillRect(0, 0, width / 2, height);
  new Function("c", "width", "height", code)(c, width, height);
  const blob = await new Promise((done) => canvas.toBlob(done, type, 0.95));
  return Array.from(new Uint8Array(await blob.arrayBuffer()));
}, [type, width, height, code]).then((bytes) => Buffer.from(bytes));
const save = async (page, name) => { const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: `Download: ${name}`, exact: true }).click()]); return readFile(await file.path()); };

test("converts, resizes and compresses several images at once", async ({ page }) => {
  await page.goto("/#imageConvert");
  const png = await drawn(page, "image/png", 400, 300);
  await expect(page.getByLabel("Quality")).toBeVisible();
  await page.locator("#field-files").setInputFiles([{ name: "one.png", mimeType: "image/png", buffer: png }, { name: "two.svg", mimeType: "image/svg+xml", buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 5"><rect width="10" height="5" fill="#0a0"/></svg>') }, { name: "bad.png", mimeType: "image/png", buffer: Buffer.from("no") }]);
  await page.locator("#field-format").selectOption("jpeg");
  await page.locator("#field-width").fill("200");
  await expect(page.locator("pre").nth(1)).toContainText("400 × 300 → 200 × 150 px");
  await expect(page.locator("pre").nth(2)).toContainText("10 × 5 → 200 × 100 px");
  await expect(page.locator("pre").first()).toContainText("cannot open bad.png");
  // The JPEG has no transparency: that part becomes white.
  const jpeg = await save(page, "one.jpg");
  expect(jpeg.subarray(0, 3)).toEqual(Buffer.from([255, 216, 255]));
  expect(await page.evaluate(async (data) => { const image = await createImageBitmap(new Blob([new Uint8Array(data)])), c = new OffscreenCanvas(200, 150).getContext("2d"); c.drawImage(image, 0, 0); return [...c.getImageData(190, 75, 1, 1).data]; }, [...jpeg])).toEqual([255, 255, 255, 255]);
  expect((await save(page, "All the images, in a ZIP")).subarray(0, 4).toString()).toBe("PK\x03\x04");
  await page.locator("#field-format").selectOption("png8");
  await expect(page.getByLabel("Quality")).toBeHidden();
  expect((await save(page, "two.png"))[25]).toBe(3); // With a palette.
  // Safari cannot write WebP, but WebKit on Linux can. The bytes come from the preview: Firefox does not tell a test about the download of a WebP.
  const able = await page.evaluate(() => new Promise((done) => document.createElement("canvas").toBlob((blob) => done(blob.type === "image/webp"), "image/webp")));
  await page.evaluate(() => { const make = URL.createObjectURL; URL.createObjectURL = (blob) => { (window.shown ||= []).push(blob); return make(blob); }; });
  await page.locator("#field-format").selectOption("webp");
  if (!able) return expect(page.getByRole("status")).toContainText("cannot write WebP");
  await expect(page.getByRole("img", { name: "one.webp" })).toBeVisible();
  expect(await page.evaluate(async () => (await window.shown.find((blob) => blob.type === "image/webp").text()).slice(8, 12))).toBe("WEBP");
});

test("removes the camera data of a photo and keeps it upright", async ({ page }) => {
  await page.goto("/#photoData");
  // What a phone writes: Exif with the turn (6: on its side) and a camera, before the picture itself.
  const exif = Buffer.from([255, 225, 0, 0, 69, 120, 105, 102, 0, 0, 77, 77, 0, 42, 0, 0, 0, 8, 0, 2, 1, 16, 0, 2, 0, 0, 0, 8, 0, 0, 0, 38, 1, 18, 0, 3, 0, 0, 0, 1, 0, 6, 0, 0, 0, 0, 0, 0, ...Buffer.from("Phone 3\0")]);
  exif.writeUInt16BE(exif.length - 2, 2);
  const jpeg = await drawn(page, "image/jpeg", 40, 20), photo = Buffer.concat([jpeg.subarray(0, 2), exif, jpeg.subarray(2)]);
  await page.locator("#field-files").setInputFiles({ name: "a.jpg", mimeType: "image/jpeg", buffer: photo });
  await expect(page.locator("pre")).toContainText("Camera: Phone 3");
  await expect.poll(() => page.getByRole("img", { name: "a.jpg" }).evaluate((i) => [i.naturalWidth, i.naturalHeight].join())).toBe("20,40");
  const clean = await save(page, "a.jpg");
  expect(clean.includes("Phone")).toBe(false);
  expect(clean.length).toBeLessThan(photo.length);
});

test("makes the icons of a site", async ({ page }) => {
  await page.goto("/#favicon");
  await page.locator("#field-file").setInputFiles({ name: "logo.svg", mimeType: "image/svg+xml", buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 10"><rect width="20" height="10" fill="#0000ff"/></svg>') });
  await page.locator("#field-name").fill('My "site"');
  await expect(page.locator("pre").first()).toContainText("favicon.svg");
  await expect(page.locator("pre").last()).toContainText('<link rel="icon" href="/favicon.svg" type="image/svg+xml">');
  // The .ico opens as an image, with the drawing in the middle.
  const ico = await save(page, "favicon.ico alone");
  expect(await page.evaluate(async (data) => {
    const image = new Image(); image.src = URL.createObjectURL(new Blob([new Uint8Array(data)], { type: "image/x-icon" })); await image.decode();
    const canvas = Object.assign(document.createElement("canvas"), { width: 16, height: 16 }), c = canvas.getContext("2d"); c.drawImage(image, 0, 0, 16, 16);
    return [[8, 8], [8, 1]].map(([x, y]) => c.getImageData(x, y, 1, 1).data[3]);
  }, [...ico])).toEqual([255, 0]);
  expect((await save(page, "All the icons, in a ZIP")).toString()).toContain('"name": "My \\"site\\""');
});

test("picks the color of a point with the mouse and the keyboard", async ({ page }) => {
  await page.goto("/#imageColors");
  await page.locator("#field-file").setInputFiles({ name: "a.png", mimeType: "image/png", buffer: await drawn(page, "image/png", 100, 50, 'c.fillStyle = "#0000ff"; c.fillRect(width / 2, 0, width / 2, height)') });
  const color = page.locator("pre").first(), stage = page.getByRole("application");
  await expect(color).toHaveText("#0000ff\nrgb(0 0 255)\nhsl(240 100% 50%)");
  await stage.click({ position: { x: 10, y: 10 } });
  await expect(color).toContainText("#c03010");
  for (let i = 0; i < 10; i++) await page.keyboard.press("Shift+ArrowRight");
  await expect(color).toContainText("#0000ff");
  await page.keyboard.press("Shift+ArrowLeft");
  await expect(page.locator("output")).toContainText("(");
  await expect(page.locator("pre").nth(1)).toHaveText(/^#(0000ff|c03010)  50%\n#(0000ff|c03010)  50%$/);
  // Copy takes the color that is on screen, not the first one.
  await stage.click({ position: { x: 10, y: 10 } });
  await page.evaluate(() => { navigator.clipboard.writeText = async (text) => { window.copied = text; }; });
  await page.getByRole("button", { name: "Copy: Color of the point you choose" }).click();
  await expect.poll(() => page.evaluate(() => window.copied)).toContain("#c03010");
});

test("puts images in a PDF by the numbers in their names", async ({ page }) => {
  await page.goto("/#imagesPdf");
  const png = await drawn(page, "image/png", 30, 20), jpeg = await drawn(page, "image/jpeg", 20, 30);
  await page.locator("#field-files").setInputFiles([{ name: "scan 10.jpg", mimeType: "image/jpeg", buffer: jpeg }, { name: "scan 9.png", mimeType: "image/png", buffer: png }]);
  await expect(page.locator("pre")).toContainText("1. scan 9.png\n2. scan 10.jpg");
  const pdf = (await save(page, "PDF")).toString("latin1");
  expect(pdf.startsWith("%PDF-1.4")).toBe(true);
  expect([...pdf.matchAll(/MediaBox \[0 0 (\S+)/g)].map((m) => m[1])).toEqual(["841.89", "595.28"]);
  expect(pdf.indexOf("FlateDecode")).toBeLessThan(pdf.indexOf("DCTDecode"));
});

test("makes a QR code and reads it from a photo", async ({ page }) => {
  await page.goto("/#qr");
  await expect(page.locator("#field-network")).toBeHidden();
  await page.locator("#field-type").selectOption("wifi");
  await expect(page.locator("#field-text")).toBeHidden();
  await page.locator("#field-network").fill("Casa ñ");
  await page.locator("#field-key").fill("12;34");
  await expect(page.locator("pre").last()).toHaveText("WIFI:T:WPA;S:Casa ñ;P:12\\;34;;");
  const code = await save(page, "PNG");
  await page.goto("/#qrRead");
  // Small and turned, in a larger photo.
  const photo = await page.evaluate(async (data) => {
    const image = await createImageBitmap(new Blob([new Uint8Array(data)])), canvas = Object.assign(document.createElement("canvas"), { width: 1200, height: 900 }), c = canvas.getContext("2d");
    c.fillStyle = "#777"; c.fillRect(0, 0, 1200, 900); c.translate(700, 450); c.rotate(0.3); c.drawImage(image, -150, -150, 300, 300);
    return Array.from(new Uint8Array(await (await new Promise((done) => canvas.toBlob(done, "image/jpeg", 0.8))).arrayBuffer()));
  }, [...code]);
  await page.locator("#field-file").setInputFiles({ name: "photo.jpg", mimeType: "image/jpeg", buffer: Buffer.from(photo) });
  await expect(page.locator("pre")).toHaveText(["WIFI:T:WPA;S:Casa ñ;P:12\\;34;;", "Casa ñ", "12;34", "WPA"]);
  await page.locator("#field-file").setInputFiles({ name: "a.png", mimeType: "image/png", buffer: await drawn(page, "image/png", 300, 300) });
  await expect(page.getByRole("status")).toContainText("No QR code found");
});
