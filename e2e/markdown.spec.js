import { test, expect } from "@playwright/test";

test("a hostile document shows its text and does nothing else", async ({ page }) => {
  const asked = [];
  page.on("request", (r) => asked.push(r.url()));
  await page.goto("/#markdown");
  const before = asked.length;
  await page.locator("#field-text").fill(`# Title
<script>window.ran = 1</script><img src=x onerror="window.ran = 1"><svg onload="window.ran = 1"><a xlink:href="javascript:1">svg</a></svg>
[one](javascript:window.ran=1) [two](https://example.com/) [three](#json) [four](JAVA&#x09;SCRIPT:1) [five](data:text/html,x)
<a href="https://example.com/" onclick="window.ran = 1" style="position:fixed;inset:0">six</a>
![pixel](https://evil.example/p.png) ![dot](data:image/gif;base64,R0lGODlhAQABAAAAACwAAAAAAQABAAA=)
<iframe src="https://evil.example"></iframe><form action="https://evil.example"><input name="password"><button>Send</button></form>
<div id="view" class="top" style="background:url(https://evil.example/b.png)">seven</div>
<math><mtext><table><mglyph><style><!--</style><img title="--&gt;&lt;img src=1 onerror=window.ran=1&gt;">
<base href="https://evil.example/"><meta http-equiv="refresh" content="0;url=https://evil.example">`);
  const view = page.locator(".document");
  await expect(view.getByRole("heading", { name: "Title" })).toBeVisible();
  await expect(view).toContainText("seven");
  await expect(view.getByText("Image: pixel")).toBeVisible();
  const seen = await view.evaluate((box) => ({
    tags: [...new Set(Array.from(box.querySelectorAll("*"), (e) => e.localName))].filter((tag) =>
      /script|svg|math|style|iframe|form|input|button|base|meta/.test(tag),
    ),
    attributes: [...new Set(Array.from(box.querySelectorAll("*")).flatMap((e) => e.getAttributeNames()))].sort(),
    links: Array.from(box.querySelectorAll("a"), (a) => a.href),
  }));
  expect(seen.tags).toEqual([]);
  expect(seen.attributes).toEqual(["alt", "class", "href", "rel", "src", "target"]);
  expect(seen.links).toEqual(["https://example.com/", "https://example.com/"]);
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => window.ran)).toBeUndefined();
  expect(asked.slice(before).filter((url) => !/^(data:|http:\/\/localhost)/.test(url))).toEqual([]);
});

test("a very deep document does not break the page", async ({ page }) => {
  await page.goto("/#markdown");
  await page.locator("#field-text").fill(`${"<div>".repeat(5000)}deep`);
  await expect(page.locator(".document")).toContainText("deep");
});
