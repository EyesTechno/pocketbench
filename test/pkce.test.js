import test from "node:test";
import assert from "node:assert/strict";
import { pkce } from "../tools/index.js";

const run = async (verifier = "") => (await pkce.run({ verifier })).map((r) => r.value);

test("matches the example of RFC 7636", async () => {
  const verifier = "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk";
  const challenge = "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM";
  assert.deepEqual(await run(` ${verifier} `), [
    verifier,
    challenge,
    `code_challenge=${challenge}&code_challenge_method=S256`,
  ]);
});

test("creates a different valid verifier each time", async () => {
  const [a] = await run();
  const [b] = await run();
  assert.match(a, /^[\w-]{43}$/);
  assert.notEqual(a, b);
});

test("rejects verifiers that servers would not accept", async () => {
  for (const verifier of ["a".repeat(42), "a".repeat(129), `${"a".repeat(43)}+`, `ñ${"a".repeat(43)}`]) {
    await assert.rejects(run(verifier), /43 to 128/);
  }
  for (const verifier of ["a".repeat(43), "~".repeat(128)]) assert.equal((await run(verifier))[0], verifier);
});
