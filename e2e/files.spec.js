import { expect, test } from "@playwright/test";
import { allowClipboard, download, PNG } from "./helpers.js";

// What the browser gives when someone drops or pastes a file.
const transferOf = (page, name) =>
  page.evaluateHandle(
    ([data, name]) => {
      const transfer = new DataTransfer();
      const bytes = Uint8Array.from(atob(data), (letter) => letter.charCodeAt(0));
      transfer.items.add(new File([bytes], name, { type: "image/png" }));
      return transfer;
    },
    [PNG, name],
  );

async function drop(page, name) {
  await page.locator("h1").dispatchEvent("drop", { dataTransfer: await transferOf(page, name) });
}

async function paste(page, name) {
  await page.evaluate(
    (clipboardData) => {
      const event = new Event("paste", { bubbles: true, cancelable: true });
      document.body.dispatchEvent(Object.assign(event, { clipboardData }));
    },
    await transferOf(page, name),
  );
}

// Draws an image in the page, with its left half in red and what `code` adds, and gives the bytes of its file.
async function drawn(page, type, width, height, code = "") {
  const bytes = await page.evaluate(
    async ([type, width, height, code]) => {
      const canvas = Object.assign(document.createElement("canvas"), { width, height });
      const context = canvas.getContext("2d");
      context.fillStyle = "#c03010";
      context.fillRect(0, 0, width / 2, height);
      new Function("context", "width", "height", code)(context, width, height);
      const blob = await new Promise((done) => canvas.toBlob(done, type, 0.95));
      return Array.from(new Uint8Array(await blob.arrayBuffer()));
    },
    [type, width, height, code],
  );
  return Buffer.from(bytes);
}

const png = (name, buffer) => ({ name, mimeType: "image/png", buffer });
const jpeg = (name, buffer) => ({ name, mimeType: "image/jpeg", buffer });
const svg = (name, text) => ({ name, mimeType: "image/svg+xml", buffer: Buffer.from(text) });

// The red, green, blue and alpha of some points of an image, given as [x, y].
const colorsAt = (page, { bytes, type, width, height, points }) =>
  page.evaluate(
    async ({ bytes, type, width, height, points }) => {
      const image = new Image();
      image.src = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type }));
      await image.decode();
      const context = Object.assign(document.createElement("canvas"), { width, height }).getContext("2d");
      context.drawImage(image, 0, 0, width, height);
      return points.map(([x, y]) => [...context.getImageData(x, y, 1, 1).data]);
    },
    { bytes: [...bytes], type, width, height, points },
  );

test("takes a file dropped or pasted anywhere on the page", async ({ page }) => {
  await page.goto("/#imageBase64");
  await drop(page, "dropped.png");
  await expect(page.locator("pre").first()).toHaveText(`data:image/png;base64,${PNG}`);
  await expect(page.getByRole("img", { name: "dropped.png" })).toBeVisible();
  const tag = `<img src="data:image/png;base64,${PNG}" width="1" height="1" alt="">`;
  await expect(page.locator("pre").nth(2)).toHaveText(tag);

  await paste(page, "pasted.png");
  await expect(page.getByRole("img", { name: "pasted.png" })).toBeVisible();
});

test("ignores a file in a tool without a field for it", async ({ page }) => {
  await page.goto("/#dataUrl");
  await expect(page.locator("h1")).toHaveText("Base64 to image or file");
  await drop(page, "a.png");
  await expect(page.locator("pre")).toHaveCount(0);
});

test("says which tools can open a file", async ({ page }) => {
  await page.goto("/");
  await drop(page, "a.png");
  await page.getByRole("group", { name: "Open it with" }).getByRole("button", { name: "Image to Base64" }).click();
  await expect(page.getByRole("img", { name: "a.png" })).toBeVisible();
});

test("turns Base64 back into the same file", async ({ page }) => {
  await page.goto("/#dataUrl");
  await page.locator("#field-text").fill(PNG);
  await expect(page.getByRole("img", { name: "The image" })).toBeVisible();
  const { name, bytes } = await download(page, "Image");
  expect(name).toBe("file.png");
  expect(bytes.toString("base64")).toBe(PNG);
});

test("copies an image as an image", async ({ page, context, browserName }) => {
  test.skip(browserName !== "chromium", "Only Chromium lets a test read the clipboard");
  await allowClipboard(context);
  await page.goto("/#dataUrl");
  await page.locator("#field-text").fill(PNG);
  await page.getByRole("button", { name: "Copy: Image" }).click();
  await expect(page.getByRole("status")).toHaveText("Copied");
  expect(await page.evaluate(async () => (await navigator.clipboard.read())[0].types)).toEqual(["image/png"]);
});

test("nothing inside an SVG runs", async ({ page }) => {
  const asked = [];
  page.on("request", (request) => request.url().includes("evil") && asked.push(request.url()));
  await page.goto("/#dataUrl");
  const hostile = [
    '<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9" onload="document.title=1">',
    '<script>parent.document.title="evil"</script>',
    '<image href="http://localhost/evil.png" width="9" height="9"/>',
    '<rect width="9" height="9"/></svg>',
  ].join("");
  await page.locator("#field-text").fill(`data:image/svg+xml;base64,${btoa(hostile)}`);
  await expect(page.getByRole("img", { name: "The image" })).toBeVisible();
  await expect.poll(() => page.getByRole("img").evaluate((image) => image.complete && image.naturalWidth)).toBe(9);
  await expect(page).toHaveTitle("Base64 to image or file | Pocketbench");
  expect(asked).toEqual([]);
});

test("converts, resizes and compresses several images at once", async ({ page }) => {
  await page.goto("/#imageConvert");
  await expect(page.getByLabel("Quality")).toBeVisible();
  const green =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 5"><rect width="10" height="5" fill="#0a0"/></svg>';
  await page
    .locator("#field-files")
    .setInputFiles([
      png("one.png", await drawn(page, "image/png", 400, 300)),
      svg("two.svg", green),
      png("bad.png", Buffer.from("no")),
    ]);
  await page.locator("#field-format").selectOption("jpeg");
  await page.locator("#field-width").fill("200");
  await expect(page.locator("pre").first()).toContainText("cannot open bad.png");
  await expect(page.locator("pre").nth(1)).toContainText("400 × 300 → 200 × 150 px");
  await expect(page.locator("pre").nth(2)).toContainText("10 × 5 → 200 × 100 px");

  // The JPEG has no transparency: that part becomes white.
  const { bytes } = await download(page, "one.jpg");
  expect(bytes.subarray(0, 3)).toEqual(Buffer.from([255, 216, 255]));
  const image = { bytes, type: "image/jpeg", width: 200, height: 150 };
  expect(await colorsAt(page, { ...image, points: [[190, 75]] })).toEqual([[255, 255, 255, 255]]);

  const zip = await download(page, "All the images, in a ZIP");
  expect(zip.bytes.subarray(0, 4).toString()).toBe("PK\x03\x04");

  await page.locator("#field-format").selectOption("png8");
  await expect(page.getByLabel("Quality")).toBeHidden();
  const small = await download(page, "two.png");
  expect(small.bytes[25]).toBe(3); // With a palette.
});

test("writes WebP, or says that the browser cannot", async ({ page }) => {
  await page.goto("/#imageConvert");
  await page.locator("#field-files").setInputFiles(png("one.png", await drawn(page, "image/png", 40, 30)));
  await expect(page.locator("pre").first()).not.toBeEmpty();
  // Safari cannot write it, but WebKit on Linux can.
  const canWrite = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    return new Promise((done) => canvas.toBlob((blob) => done(blob.type === "image/webp"), "image/webp"));
  });
  // The bytes come from the preview: Firefox does not tell a test about the download of a WebP.
  await page.evaluate(() => {
    const create = URL.createObjectURL;
    window.shown = [];
    URL.createObjectURL = (blob) => {
      window.shown.push(blob);
      return create(blob);
    };
  });
  await page.locator("#field-format").selectOption("webp");
  if (!canWrite) return expect(page.getByRole("status")).toContainText("cannot write WebP");

  await expect(page.getByRole("img", { name: "one.webp" })).toBeVisible();
  const mark = await page.evaluate(async () => {
    const webp = window.shown.find((blob) => blob.type === "image/webp");
    return (await webp.text()).slice(8, 12);
  });
  expect(mark).toBe("WEBP");
});

// What a phone writes before the picture itself: Exif with the turn (6: on its side) and the name of the camera.
function phoneData() {
  const tags = [
    [0, 2], // Two of them:
    [0x01, 0x10, 0, 2, 0, 0, 0, 8, 0, 0, 0, 38], // the camera, a text of 8 bytes that is at 38,
    [0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, 6, 0, 0], // and the turn.
    [0, 0, 0, 0],
  ].flat();
  const exif = Buffer.concat([
    Buffer.from([0xff, 0xe1, 0, 0]),
    Buffer.from("Exif\0\0MM\0*\0\0\0\x08", "latin1"),
    Buffer.from(tags),
    Buffer.from("Phone 3\0"),
  ]);
  exif.writeUInt16BE(exif.length - 2, 2);
  return exif;
}

test("removes the camera data of a photo and keeps it upright", async ({ page }) => {
  await page.goto("/#photoData");
  const picture = await drawn(page, "image/jpeg", 40, 20);
  const photo = Buffer.concat([picture.subarray(0, 2), phoneData(), picture.subarray(2)]);
  await page.locator("#field-files").setInputFiles(jpeg("a.jpg", photo));
  await expect(page.locator("pre")).toContainText("Camera: Phone 3");
  const shown = page.getByRole("img", { name: "a.jpg" });
  await expect.poll(() => shown.evaluate((image) => [image.naturalWidth, image.naturalHeight])).toEqual([20, 40]);
  const { bytes } = await download(page, "a.jpg");
  expect(bytes.includes("Phone")).toBe(false);
  expect(bytes.length).toBeLessThan(photo.length);
});

test("makes the icons of a site", async ({ page }) => {
  await page.goto("/#favicon");
  const logo =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 10"><rect width="20" height="10" fill="#0000ff"/></svg>';
  await page.locator("#field-file").setInputFiles(svg("logo.svg", logo));
  await page.locator("#field-name").fill('My "site"');
  await expect(page.locator("pre").first()).toContainText("favicon.svg");
  await expect(page.locator("pre").last()).toContainText('<link rel="icon" href="/favicon.svg" type="image/svg+xml">');

  // The .ico opens as an image, with the drawing in the middle.
  const { bytes } = await download(page, "favicon.ico alone");
  const icon = { bytes, type: "image/x-icon", width: 16, height: 16 };
  const middle = [8, 8];
  const top = [8, 1];
  const colors = await colorsAt(page, { ...icon, points: [middle, top] });
  expect(colors.map(([, , , alpha]) => alpha)).toEqual([255, 0]);

  const zip = await download(page, "All the icons, in a ZIP");
  expect(zip.bytes.toString()).toContain('"name": "My \\"site\\""');
});

test("picks the color of a point with the mouse and the keyboard", async ({ page }) => {
  await page.goto("/#imageColors");
  const blueHalf = 'context.fillStyle = "#0000ff"; context.fillRect(width / 2, 0, width / 2, height)';
  await page.locator("#field-file").setInputFiles(png("a.png", await drawn(page, "image/png", 100, 50, blueHalf)));
  const color = page.locator("pre").first();
  const stage = page.getByRole("application");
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
  await page.evaluate(() => {
    navigator.clipboard.writeText = async (text) => {
      window.copied = text;
    };
  });
  await page.getByRole("button", { name: "Copy: Color of the point you choose" }).click();
  await expect.poll(() => page.evaluate(() => window.copied)).toContain("#c03010");
});

test("puts images in a PDF by the numbers in their names", async ({ page }) => {
  await page.goto("/#imagesPdf");
  await page
    .locator("#field-files")
    .setInputFiles([
      jpeg("scan 10.jpg", await drawn(page, "image/jpeg", 20, 30)),
      png("scan 9.png", await drawn(page, "image/png", 30, 20)),
    ]);
  await expect(page.locator("pre")).toContainText("1. scan 9.png\n2. scan 10.jpg");
  const pdf = (await download(page, "PDF")).bytes.toString("latin1");
  expect(pdf.startsWith("%PDF-1.4")).toBe(true);
  // The first page lies on its side, and the second one stands.
  const widths = Array.from(pdf.matchAll(/MediaBox \[0 0 (\S+)/g), ([, width]) => width);
  expect(widths).toEqual(["841.89", "595.28"]);
  expect(pdf.indexOf("FlateDecode")).toBeLessThan(pdf.indexOf("DCTDecode"));
});

// A photo with the image small and turned in it.
async function photoOf(page, bytes) {
  const photo = await page.evaluate(
    async (data) => {
      const image = await createImageBitmap(new Blob([new Uint8Array(data)]));
      const canvas = Object.assign(document.createElement("canvas"), { width: 1200, height: 900 });
      const context = canvas.getContext("2d");
      context.fillStyle = "#777";
      context.fillRect(0, 0, 1200, 900);
      context.translate(700, 450);
      context.rotate(0.3);
      context.drawImage(image, -150, -150, 300, 300);
      const blob = await new Promise((done) => canvas.toBlob(done, "image/jpeg", 0.8));
      return Array.from(new Uint8Array(await blob.arrayBuffer()));
    },
    [...bytes],
  );
  return Buffer.from(photo);
}

test("makes a QR code and reads it from a photo", async ({ page }) => {
  await page.goto("/#qr");
  await expect(page.locator("#field-network")).toBeHidden();
  await page.locator("#field-type").selectOption("wifi");
  await expect(page.locator("#field-text")).toBeHidden();
  await page.locator("#field-network").fill("Casa ñ");
  await page.locator("#field-key").fill("12;34");
  await expect(page.locator("pre").last()).toHaveText("WIFI:T:WPA;S:Casa ñ;P:12\\;34;;");
  const { bytes } = await download(page, "PNG");

  await page.goto("/#qrRead");
  const file = page.locator("#field-file");
  await file.setInputFiles(jpeg("photo.jpg", await photoOf(page, bytes)));
  await expect(page.locator("pre")).toHaveText(["WIFI:T:WPA;S:Casa ñ;P:12\\;34;;", "Casa ñ", "12;34", "WPA"]);
  await file.setInputFiles(png("a.png", await drawn(page, "image/png", 300, 300)));
  await expect(page.getByRole("status")).toContainText("No QR code found");
});
