import test from "node:test";
import assert from "node:assert/strict";
import { shareTags } from "../tools/index.js";
import { ENDLESS, startingValues } from "./helpers.js";

const FULL = { ...startingValues(shareTags.fields), picture: null };

async function run(values, lang = "en") {
  const parts = await shareTags.run({ ...FULL, ...values }, lang);
  const [tags, problems] = parts.map(({ value }) => value).sort((a) => (a.startsWith("<") ? -1 : 1));
  return { problems, tags };
}
const check = (html, lang) => run({ mode: "check", html }, lang);

test("writes the tags of a page", async () => {
  const { problems, tags } = await run({});
  assert.equal(problems, "Nothing: it has everything.");
  assert.equal(
    tags,
    `<title>Bread in one hour</title>
<meta name="description" content="Four ingredients, one bowl and no kneading.">
<link rel="canonical" href="https://example.com/bread">
<meta property="og:type" content="website">
<meta property="og:title" content="Bread in one hour">
<meta property="og:description" content="Four ingredients, one bowl and no kneading.">
<meta property="og:url" content="https://example.com/bread">
<meta property="og:site_name" content="Home oven">
<meta property="og:image" content="https://example.com/bread.jpg">
<meta property="og:image:alt" content="A round loaf on a wooden table">
<meta name="twitter:card" content="summary_large_image">`,
  );
});

test("starts with the tags when it writes them, and with the advice when it checks them", async () => {
  const firstLabel = async (values) => (await shareTags.run({ ...FULL, ...values }, "en"))[0].label.en;
  assert.equal(await firstLabel({ mode: "write" }), "Tags");
  assert.equal(await firstLabel({ mode: "check" }), "To improve");
});

test("a text cannot leave its tag", async () => {
  const { tags } = await run({ title: '"><script>&', description: "", site: "" });
  assert.match(tags, /^<title>&quot;>&lt;script>&amp;<\/title>$/m);
  assert.match(tags, /og:title" content="&quot;>&lt;script>&amp;">$/m);
  assert.doesNotMatch(tags, /description|site_name/);
  await assert.rejects(run({ title: " " }), /Write the title/);
});

test("says what would look bad", async () => {
  const problems = async (values) => (await run(values)).problems;
  assert.match(await problems({ title: "a".repeat(71) }), /title has 71 characters/);
  assert.match(await problems({ description: "" }), /Without a description/);
  assert.match(await problems({ url: "example.com" }), /address of the page has to be complete/);
  assert.match(await problems({ image: "/a.jpg" }), /Now it is \/a\.jpg/);
  assert.match(await problems({ image: "http://example.com/a.svg?1" }), /https:\/\/: some[^]*SVG/);
  assert.match(await problems({ image: "" }), /has no image/);
  assert.match((await run({ image: "" }, "es")).problems, /No tiene imagen/);
});

test("reads the tags of a page and completes them", async () => {
  const { problems, tags } = await check(`<!-- <meta property="og:title" content="Old"> -->
<script>'<meta property="og:title" content="No">'</script><svg><title>Icon</title></svg>
<TITLE>Bread &amp; butter |
  Home</TITLE><meta content='Bread &quot;and&quot; butter' property=og:title />
<meta name="og:image" content="https://example.com/a.jpg"><meta property="og:image" content="/second.jpg">
<meta property="og:image:width" content="300"><meta property="og:image:height" content="300">
<meta property="og:locale" content="en_GB"><link rel="canonical" href="https://example.com/?a=1&amp;b=2">`);
  assert.equal(
    tags,
    `<title>Bread &amp; butter | Home</title>
<link rel="canonical" href="https://example.com/?a=1&amp;b=2">
<meta property="og:type" content="website">
<meta property="og:title" content="Bread &quot;and&quot; butter">
<meta property="og:url" content="https://example.com/?a=1&amp;b=2">
<meta property="og:image" content="https://example.com/a.jpg">
<meta property="og:image:width" content="300">
<meta property="og:image:height" content="300">
<meta name="twitter:card" content="summary_large_image">
<meta property="og:locale" content="en_GB">`,
  );
  assert.match(problems, /Without a description/);
  assert.match(problems, /With 300 × 300, the image goes small/);
  assert.match(problems, /missing: twitter:card\./);
  assert.match(problems, /property= in place of name=: og:image\./);
});

test("reads its own tags without finding anything to add", async () => {
  const { tags } = await run({});
  assert.deepEqual(await check(tags), { problems: "Nothing: it has everything.", tags });
});

test("says when there is nothing to read", async () => {
  await assert.rejects(check(" "), /Paste the HTML/);
  await assert.rejects(check("<p>Hello</p>"), /inside <head>/);
  await assert.rejects(check("a".repeat(2000001)), /too long/);
});

test("a strange page does not make it wait", async () => {
  for (const piece of ['<meta "', "<title>", "<!--", "<script>", "<meta a='"]) {
    const start = Date.now();
    await check(`<title>a</title>${piece.repeat(1.9e6 / piece.length)}`);
    assert.ok(Date.now() - start < ENDLESS, piece);
  }
});
