import { expect, test } from "@playwright/test";
import { colorsAt, download, drawn, expectAccessible, expectNoSideScroll } from "./helpers.js";

const RED = [192, 48, 16, 255];
const BLUE = [0, 0, 255, 255];
const GREEN = [0, 170, 0, 255];
const WHITE = [255, 255, 255, 255];
const CLEAR = [0, 0, 0, 0];

// The top left quarter is red, the bottom left one blue, the top right one green and the last one transparent.
const QUARTERS =
  'context.fillStyle = "#0000ff"; context.fillRect(0, height / 2, width / 2, height / 2);' +
  'context.fillStyle = "#00aa00"; context.fillRect(width / 2, 0, width / 2, height / 2);';

const side = (page, name) => page.getByRole("spinbutton", { name, exact: true });

async function expectPart(page, [left, top, width, height]) {
  await expect(side(page, "Left")).toHaveValue(String(left));
  await expect(side(page, "Top")).toHaveValue(String(top));
  await expect(side(page, "Width")).toHaveValue(String(width));
  await expect(side(page, "Height")).toHaveValue(String(height));
  await expect(page.locator("pre")).toContainText(`${width} × ${height} px`);
}

test.beforeEach(async ({ page }) => {
  await page.goto("/#crop");
  const buffer = await drawn(page, "image/png", 200, 100, QUARTERS);
  await page.locator("#field-file").setInputFiles({ name: "four.png", mimeType: "image/png", buffer });
  await expectPart(page, [0, 0, 200, 100]);
});

// Drags from one point of the image to another, in pixels of the image.
async function drag(page, from, to) {
  await page.locator(".stage").scrollIntoViewIfNeeded();
  // The image is small enough to be shown with its own size. Some browsers only move the mouse by whole pixels.
  const { x, y } = await page.locator(".stage").boundingBox();
  const at = ([across, down]) => [Math.ceil(x - 0.5) + across, Math.ceil(y - 0.5) + down];
  await page.mouse.move(...at(from));
  await page.mouse.down();
  await page.mouse.move(...at(to), { steps: 5 });
  await page.mouse.up();
}

test("marks, moves and resizes a part with the mouse, and saves exactly that", async ({ page }) => {
  await drag(page, [60, 30], [140, 70]);
  await expectPart(page, [60, 30, 80, 40]);
  await drag(page, [100, 50], [110, 60]);
  await expectPart(page, [70, 40, 80, 40]);
  await drag(page, [150, 80], [160, 90]);
  await expectPart(page, [70, 40, 90, 50]);
  // A click changes nothing.
  await drag(page, [10, 10], [10, 10]);
  await expectPart(page, [70, 40, 90, 50]);

  const { name, bytes } = await download(page, "Cropped image");
  expect(name).toBe("four-crop.png");
  expect([bytes.readUInt32BE(16), bytes.readUInt32BE(20)]).toEqual([90, 50]);
  const image = { bytes, type: "image/png", width: 90, height: 50 };
  const points = [
    [29, 9],
    [30, 9],
    [29, 10],
    [30, 10],
  ];
  expect(await colorsAt(page, { ...image, points })).toEqual([RED, GREEN, BLUE, CLEAR]);
});

test("moves and resizes the part with the keyboard and with exact numbers", async ({ page }) => {
  await side(page, "Width").fill("120");
  await side(page, "Height").fill("60");
  await page.getByRole("button", { name: "Part to keep" }).focus();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Shift+ArrowDown");
  await expectPart(page, [1, 10, 120, 60]);
  await page.getByRole("button", { name: "Size of the part" }).focus();
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("Shift+ArrowUp");
  await expectPart(page, [1, 10, 119, 50]);

  // Each key of a number counts from what was there before it, so its first digits do not cut anything.
  await side(page, "Left").focus();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.type("150");
  await page.keyboard.press("Enter");
  await expectPart(page, [150, 10, 50, 50]);
  await side(page, "Left").fill("5000");
  await side(page, "Left").fill("20");
  await expectPart(page, [20, 10, 50, 50]);
});

test("keeps the proportions, and turns them with the image", async ({ page }) => {
  const ratio = page.getByRole("combobox", { name: "Proportions" });
  await ratio.selectOption("4:3");
  await expectPart(page, [34, 0, 133, 100]);
  await side(page, "Width").fill("80");
  await expectPart(page, [34, 0, 80, 60]);
  await page.getByRole("button", { name: "Turn to the right" }).click();
  await expect(ratio).toHaveValue("3:4");
  await expectPart(page, [40, 34, 60, 80]);
  await page.getByRole("button", { name: "Start again" }).click();
  await expectPart(page, [0, 0, 200, 100]);
});

test("turns and flips, and keeps the work when the format or the language changes", async ({ page }) => {
  await page.getByRole("button", { name: "Turn to the right" }).click();
  await page.getByRole("button", { name: "Flip left and right" }).click();
  await expectPart(page, [0, 0, 100, 200]);
  await side(page, "Height").fill("150");
  await page.locator("#field-format").selectOption("jpeg");
  await expectPart(page, [0, 0, 100, 150]);
  await page.locator("#lang").selectOption("es");
  await expect(page.getByRole("spinbutton", { name: "Alto" })).toHaveValue("150");
  await page.locator("#lang").selectOption("en");
  const { name, bytes } = await download(page, "Cropped image");
  expect(name).toBe("four-crop.jpg");
  const image = { bytes, type: "image/jpeg", width: 100, height: 150 };
  const colors = await colorsAt(page, {
    ...image,
    points: [
      [20, 20],
      [80, 20],
      [20, 130],
      [80, 130],
    ],
  });
  // JPEG changes the colors a little.
  [RED, BLUE, GREEN, WHITE].forEach((expected, i) => {
    const distance = Math.max(...expected.map((part, j) => Math.abs(part - colors[i][j])));
    expect(distance, `${colors[i]} for ${expected}`).toBeLessThan(6);
  });
});

test("another image starts from the beginning", async ({ page }) => {
  await side(page, "Width").fill("50");
  const buffer = await drawn(page, "image/png", 30, 40);
  await page.locator("#field-file").setInputFiles({ name: "small.png", mimeType: "image/png", buffer });
  await expectPart(page, [0, 0, 30, 40]);
});

test("follows a finger without scrolling the page", async ({ page, context, browserName }) => {
  test.skip(browserName !== "chromium", "Only Chromium lets a test move a finger");
  await page.locator(".stage").scrollIntoViewIfNeeded();
  const { x, y, width } = await page.locator(".stage").boundingBox();
  const scale = width / 200;
  const client = await context.newCDPSession(page);
  const touch = (type, across, down) => {
    const touchPoints = type === "touchEnd" ? [] : [{ x: x + across * scale, y: y + down * scale }];
    return client.send("Input.dispatchTouchEvent", { type, touchPoints });
  };
  const scrolled = () => page.evaluate(() => [scrollY, document.querySelector("#view").scrollTop]);
  const before = await scrolled();
  await touch("touchStart", 100, 50);
  for (const down of [60, 70, 80]) await touch("touchMove", 40, down);
  await touch("touchEnd");
  await expectPart(page, [40, 50, 60, 30]);
  // A finger takes an edge from further away than the mouse, and the edge does not jump to it.
  await touch("touchStart", 104, 84);
  await touch("touchMove", 120, 90);
  await touch("touchMove", 124, 94);
  await touch("touchEnd");
  await expectPart(page, [40, 50, 80, 40]);
  expect(await scrolled()).toEqual(before);
});

for (const colorScheme of ["light", "dark"]) {
  test(`the editor is accessible and fits, ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await drag(page, [60, 30], [140, 70]);
    await expectAccessible(page);
    await expectNoSideScroll(page);
  });
}
