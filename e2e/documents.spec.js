import { expect, test } from "@playwright/test";
import { expectAccessible, finder, isWide } from "./helpers.js";

// The real page is in the repository of unbinary. This one has only what pocketbench needs from it.
const unbinary = (lang) => `<!DOCTYPE html>
<html lang="${lang}">
<meta charset="utf-8">
<title>unbinary</title>
<body>
<h1>unbinary ${lang}</h1>
<div id="files"><label>Old <input type="file" id="before"></label></div>
<div style="height: 1500px"></div>`;

async function serveUnbinary(page) {
  const site = { requests: [], isUp: true };
  await page.route("**/unbinary/**", (route) => {
    const { pathname, search, searchParams } = new URL(route.request().url());
    site.requests.push(pathname + search);
    if (!site.isUp) return route.abort();
    return route.fulfill({ contentType: "text/html", body: unbinary(searchParams.get("lang")) });
  });
  return site;
}

const frameOf = (page) => page.frameLocator("#guest");

test("opens the page that compares documents only when someone goes to it", async ({ page }) => {
  const site = await serveUnbinary(page);
  await page.goto("/#diff");
  await expect(page.locator("h1")).toHaveText("Text diff");
  expect(site.requests).toEqual([]);

  await page.keyboard.press("Control+k");
  await finder(page).fill("docx");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { level: 1, name: "Compare documents" })).toBeVisible();
  await expect(frameOf(page).getByRole("heading")).toHaveText("unbinary en");
  await expect(page.locator("#status")).toBeEmpty();
  expect(site.requests).toEqual(["/unbinary/?embed&lang=en"]);
  await expectAccessible(page);
});

test("keeps the files when someone goes to another tool and back", async ({ page }) => {
  const site = await serveUnbinary(page);
  await page.goto("/#documents");
  const chosen = frameOf(page).locator("#before");
  await chosen.setInputFiles({ name: "a.docx", mimeType: "", buffer: Buffer.from("a") });

  for (const [address, field] of [
    ["/#json", "#field-text"],
    ["/#", "#anything"],
  ]) {
    await page.goto(address);
    await expect(page.locator(field)).toBeVisible();
    await expect(page.locator("#guest")).toBeHidden();
  }
  await page.goto("/#documents");
  await expect(page.locator("#guest")).toBeVisible();
  expect(await chosen.evaluate((input) => input.files[0].name)).toBe("a.docx");
  expect(site.requests).toHaveLength(1);
});

test("follows the language of the page", async ({ page }) => {
  await serveUnbinary(page);
  await page.goto("/#documents");
  const ownPage = page.locator(".guest a");
  await expect(ownPage).toHaveAttribute("href", "https://eyestechno.github.io/unbinary/");
  await page.locator("#lang").selectOption("es");
  await expect(frameOf(page).getByRole("heading")).toHaveText("unbinary es");
  await expect(ownPage).toHaveText("Abrir en su propia página");
  await expect(ownPage).toHaveAttribute("href", "https://eyestechno.github.io/unbinary/es/");
});

test("the page in the frame has the colors chosen here", async ({ page }) => {
  await serveUnbinary(page);
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/#documents");
  await expect(page.locator("#status")).toBeEmpty();
  await page.getByRole("button", { name: "Dark mode" }).click();
  await expect(frameOf(page).locator("html")).toHaveCSS("color-scheme", "dark");
});

test("opens the search from inside the frame", async ({ page }) => {
  await serveUnbinary(page);
  await page.goto("/#documents");
  await expect(page.locator("#status")).toBeEmpty();
  await frameOf(page).locator("#before").focus();
  await page.keyboard.press("Control+k");
  await expect(finder(page)).toBeFocused();
});

// Firefox and Safari count a download from a frame as something that opens in it, so the policy of this page rules it.
test("lets the page in the frame download a file", async ({ page }) => {
  await serveUnbinary(page);
  await page.goto("/#documents");
  const files = frameOf(page).locator("#files");
  await files.evaluate((element) => {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob(["<p>report"], { type: "text/html" }));
    link.download = "report.html";
    link.textContent = "Get";
    element.append(link);
  });
  const download = page.waitForEvent("download");
  await files.getByRole("link", { name: "Get" }).click();
  expect((await download).suggestedFilename()).toBe("report.html");
});

test("has only one thing to scroll", async ({ page }) => {
  await serveUnbinary(page);
  await page.goto("/#documents");
  await expect(frameOf(page).locator("#files")).toBeVisible();
  const frameScrolls = () =>
    page.locator("#guest").evaluate((frame) => {
      return frame.contentDocument.documentElement.scrollHeight > frame.clientHeight;
    });
  await expect.poll(frameScrolls).toBe(isWide(page));
  const pageScrolls = await page.evaluate(() => document.documentElement.scrollHeight > innerHeight);
  expect(pageScrolls).toBe(!isWide(page));
});

test("says that it needs a connection, and tries again", async ({ page }) => {
  const site = await serveUnbinary(page);
  site.isUp = false;
  await page.goto("/#documents");
  await expect(page.locator("#status")).toContainText("needs a connection", { timeout: 20000 });
  await expect(page.locator("#guest")).toBeHidden();

  site.isUp = true;
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(frameOf(page).getByRole("heading")).toHaveText("unbinary en");
  await expect(page.locator("#status")).toBeEmpty();
});
