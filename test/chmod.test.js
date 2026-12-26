import test from "node:test";
import assert from "node:assert/strict";
import { chmod } from "../tools/index.js";

const run = (text) => Object.fromEntries(chmod.run({ text }, "en").map((r) => [r.label.en, r.value]));

test("reads every way to write the same permissions", () => {
  for (const text of [
    "755",
    "0755",
    "0o755",
    "rwxr-xr-x",
    "-rwxr-xr-x",
    "drwxr-xr-x@",
    "u=rwx,go=rx",
    "u=rwx, g=rx, o=rx",
    "a=rx,u=rwx",
    "=rx,u=rwx",
  ]) {
    const out = run(text);
    assert.deepEqual([out.Number, out.Letters, out["For chmod"]], ["755", "rwxr-xr-x", "u=rwx,g=rx,o=rx"], text);
  }
  assert.equal(run("0").Number, "000");
  assert.equal(run("7").Letters, "------rwx");
  assert.equal(run("u=").Letters, "---------");
});

test("handles setuid, setgid and sticky", () => {
  for (const [number, letters, clauses] of [
    ["4755", "rwsr-xr-x", "u=rwxs,g=rx,o=rx"],
    ["2750", "rwxr-s---", "u=rwx,g=rxs,o="],
    ["1777", "rwxrwxrwt", "u=rwx,g=rwx,o=rwxt"],
    ["7000", "--S--S--T", "u=s,g=s,o=t"],
  ]) {
    for (const text of [number, letters, clauses]) {
      assert.deepEqual([run(text).Number, run(text).Letters], [number, letters], text);
    }
  }
  assert.match(run("4755").Meaning, /setuid/);
});

test("agrees with itself for every mode", () => {
  for (let mode = 0; mode <= 0o7777; mode++) {
    const out = run(mode.toString(8));
    assert.equal(run(out.Letters).Number, out.Number);
    assert.equal(run(out["For chmod"]).Number, out.Number);
  }
});

test("explains them, also as a umask", () => {
  assert.equal(run("640").Meaning, "Owner: read, write\nGroup: read\nEveryone else: nothing");
  assert.match(run("666").Meaning, /Anyone on the system/);
  assert.doesNotMatch(run("1777").Meaning, /Anyone on the system/);
  assert.equal(run("027")["If it is a umask"], "New files: 640\nNew folders: 750");
  assert.equal(run("755")["If it is a umask"], undefined);
});

test("rejects anything else", () => {
  for (const text of ["", "888", "77777", "rwx", "rwxrwxrwz", "755 file", "u:rwx", "xwrxwrxwr"]) {
    assert.throws(() => run(text), /permissions such as/, text);
  }
  for (const text of ["+x", "u+rw", "go-w"]) assert.throws(() => run(text), /current permissions/, text);
});
