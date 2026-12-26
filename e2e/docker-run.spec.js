import { expect, test } from "@playwright/test";
import { expectAccessible } from "./helpers.js";

test("turns a docker run command into a file of Compose", async ({ page }) => {
  await page.goto("/#dockerRun");
  const text = page.getByRole("textbox", { name: "docker run commands" });
  await text.fill("docker run --rm -p 8080:80 -v data:/data nginx:1.29");
  const result = page.locator("pre");
  await expect(result).toContainText('image: "nginx:1.29"');
  await expect(result).toContainText("# --rm: docker compose down removes the container");
  await expectAccessible(page);
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download" }).click();
  expect((await download).suggestedFilename()).toBe("compose.yaml");
  await text.fill("docker run --colour nginx");
  await expect(page.getByRole("status")).toHaveText("docker run does not have the option --colour.");
});
