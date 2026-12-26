import test from "node:test";
import assert from "node:assert/strict";
import { cacheControl } from "../tools/index.js";

const run = (text, lang = "en") =>
  Object.fromEntries(cacheControl.run({ text }, lang).map((r) => [r.label.en, r.value]));

test("sums up what browsers and CDNs do", () => {
  for (const [text, browser, cdn] of [
    [
      "Cache-Control: public, max-age=3600",
      "Used without asking for 1 hour, then checked.",
      "Used without asking for 1 hour, then checked.",
    ],
    [
      "max-age=60, s-maxage=86400",
      "Used without asking for 1 minute, then checked.",
      "Used without asking for 1 day, then checked.",
    ],
    ["PRIVATE, Max-Age=31536000", "Used without asking for 365 days, then checked.", "Not kept."],
    ["no-cache", "Kept, but checked every time.", "Kept, but checked every time."],
    ["no-store", "Never kept.", "Never kept."],
    ["max-age=0", "Kept, but it is old at once, so it is checked.", "Kept, but it is old at once, so it is checked."],
    [
      "public",
      "The cache decides, unless there is an Expires header.",
      "The cache decides, unless there is an Expires header.",
    ],
  ]) {
    assert.equal(run(text)["In short"], `Browser: ${browser}\nCDNs and proxies: ${cdn}`, text);
  }
});

test("explains each directive in both languages", () => {
  assert.equal(run("max-age=5400")["Each directive"], "max-age: It is fresh for 1.5 hours.");
  assert.equal(run("max-age=5400", "es")["Each directive"], "max-age: Es reciente durante 1,5 horas.");
  assert.equal(
    run('private="set-cookie, x-id", max-age=1')["Each directive"],
    'private="set-cookie, x-id": applies only to these headers: set-cookie, x-id.\nmax-age: It is fresh for 1 second.',
  );
});

test("reads requests", () => {
  const out = run("max-stale, only-if-cached");
  assert.equal(out["In short"], undefined);
  assert.match(out["Each directive"], /any old copy/);
  assert.match(run("max-stale=60")["Each directive"], /up to 1 minute/);
});

test("finds mistakes", () => {
  for (const [text, warning] of [
    ["no-store, max-age=60", /no effect/],
    ["public, private, max-age=1", /contradict/],
    ["private, s-maxage=9, max-age=1", /s-maxage has no effect/],
    ["public; max-age=60", /commas/],
    ["max-age=1h", /whole number/],
    ["max-age", /whole number/],
    ["max-age=-1", /whole number/],
    ["max-age=1, max-age=2", /more than once/],
    ["immutable", /needs a max-age/],
    ["public", /no max-age/],
    ["public=1, max-age=1", /does not take/],
  ]) {
    assert.match(run(text)["To review"] || "", warning, text);
  }
  assert.match(run("max-age=1, nocache")["Each directive"], /nocache: not a known/);
  assert.equal(run("no-store, must-understand, max-age=60")["To review"], undefined);
  assert.equal(run("no-store")["To review"], undefined);
});

test("rejects nothing at all", () => {
  for (const text of [" ", "Cache-Control:", ", ,"]) assert.throws(() => run(text), /Type a header/, text);
});
