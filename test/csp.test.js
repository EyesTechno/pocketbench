import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { csp } from "../tools/index.js";

const run = (text) => Object.fromEntries(csp.run({ text }, "en").map((r) => [r.label.en, r.value]));
const review = (text) => run(text)["To review"] || "";
const closed = "object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'";

test("explains what each directive allows", () => {
  assert.equal(
    run("Content-Security-Policy: DEFAULT-SRC 'SELF' https://a.com; img-src; upgrade-insecure-requests;")[
      "What it allows"
    ],
    "default-src: Anything without its own rule\n  this site, https://a.com\nimg-src: Images\n  " +
      "nothing\nupgrade-insecure-requests: Turns http:// addresses into https://",
  );
  assert.match(
    run("script-src 'nonce-R4nd0m' 'sha256-qznLcsROx4GACP2dm0UCKCzCG+HiZ1guq6ZZDob/Tng='")["What it allows"],
    /code with this nonce, code with this hash/,
  );
});

test("finds nothing wrong in a strict policy", () => {
  assert.equal(review(`script-src 'self'; ${closed}`), "");
  assert.equal(review("default-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"), "");
});

test("warns about scripts", () => {
  assert.match(review("img-src 'self'"), /Scripts have no limit/);
  assert.match(review("default-src 'unsafe-inline'"), /default-src allows 'unsafe-inline'/);
  for (const source of ["*", "https:", "data:"]) {
    assert.match(review(`script-src ${source}`), /an attacker can load/, source);
  }
  assert.match(review("script-src 'self' 'unsafe-eval'"), /unsafe-eval/);
  assert.match(review("script-src 'strict-dynamic'"), /blocks every script/);
  // Old browsers need the last three; new ones ignore them.
  assert.equal(
    review(`script-src 'nonce-abc' 'strict-dynamic' 'unsafe-inline' https: http:; ${closed}`),
    "A nonce must be different in every response.",
  );
});

test("warns about mistakes in the text", () => {
  assert.match(review("script-src self"), /self needs single quotes/);
  assert.match(review("script-src nonce-abc"), /needs single quotes/);
  assert.match(review("script-src 'sefl'"), /'sefl' is not a valid/);
  assert.match(review("script-src 'self'; script-src *"), /repeated/);
  assert.match(review("img-src 'none' a.com"), /'none' is ignored/);
  assert.match(run("scripts-src 'self'")["What it allows"], /do not know/);
});

test("reads several headers and tells which one only reports", () => {
  const out = run(
    "Content-Security-Policy: default-src 'self'\r\ncontent-security-policy-report-only: script-src 'none', img-src *",
  );
  assert.equal(out["Policy 1: What it allows"], "default-src: Anything without its own rule\n  this site");
  assert.match(out["Policy 2: What it allows"], /^script-src: JavaScript\n {2}nothing$/);
  assert.doesNotMatch(out["Policy 1: To review"], /Report-Only/);
  for (const n of [2, 3]) assert.match(out[`Policy ${n}: To review`], /^Report-Only: .*blocks nothing/);
  assert.match(run("default-src 'self';\n  script-src 'none'")["What it allows"], /default-src[^]*script-src/);
});

test("reads a <meta> tag and several policies", async () => {
  const page = await readFile(new URL("../index.html", import.meta.url), "utf8");
  const tag = page.match(/<meta\s+http-equiv="Content-Security-Policy"[^>]*>/)[0];
  assert.match(run(tag)["What it allows"], /connect-src: .*\n {2}nothing/);
  assert.match(review(tag), /ignore frame-ancestors/);
  assert.deepEqual(Object.keys(run("default-src 'self', script-src 'none'")), [
    "Policy 1: What it allows",
    "Policy 1: To review",
    "Policy 2: What it allows",
    "Policy 2: To review",
  ]);
  for (const text of [" ", "Content-Security-Policy:", ";,;"]) assert.throws(() => run(text), /Type a policy/);
});

test("tells which sources browsers ignore because of the others", () => {
  const allows = (text) => run(text)["What it allows"].split("\n  ").slice(1);
  assert.deepEqual(
    allows("script-src 'strict-dynamic' 'nonce-abc' 'self' https: a.com 'unsafe-inline' 'unsafe-eval'"),
    [
      "scripts loaded by an allowed script, code with this nonce, eval and similar",
      "Browsers ignore: 'self', https:, a.com, 'unsafe-inline'",
    ],
  );
  assert.deepEqual(allows("style-src 'self' 'unsafe-inline' 'nonce-abc'"), [
    "this site, code with this nonce",
    "Browsers ignore: 'unsafe-inline'",
  ]);
  // Images and the rest of default-src do not follow 'strict-dynamic'.
  assert.deepEqual(allows("default-src 'strict-dynamic' a.com 'unsafe-inline'"), [
    "scripts loaded by an allowed script, a.com, code written in the page itself",
  ]);
  assert.deepEqual(allows("script-src 'self' 'unsafe-inline'"), ["this site, code written in the page itself"]);
});
