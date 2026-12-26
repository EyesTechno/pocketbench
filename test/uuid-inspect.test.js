import test from "node:test";
import assert from "node:assert/strict";
import { uuidInspect } from "../tools/index.js";

const read = (text) => Object.fromEntries(uuidInspect.run({ text }, "en").map((r) => [r.label.en, r.value]));

test("reads the examples of RFC 9562", () => {
  assert.equal(read("C232AB00-9414-11EC-B3C8-9F6BDECED846")["Date (UTC)"], "2022-02-22T19:22:22.0000000Z");
  assert.equal(read("C232AB00-9414-11EC-B3C8-9F6BDECED846")["Network card or random node"], "9f:6b:de:ce:d8:46");
  assert.equal(read("1EC9414C-232A-6B00-B3C8-9F6BDECED846")["Date (UTC)"], "2022-02-22T19:22:22.0000000Z");
  assert.equal(read("017F22E2-79B0-7CC3-98C4-DC0C0C07398F")["Date (UTC)"], "2022-02-22T19:22:22.000Z");
  for (const [text, version] of [
    ["5df41881-3aed-3515-88a7-2f4a814cf09e", /^3/],
    ["919108f7-52d1-4320-9bac-f847db4148a8", /^4/],
    ["2ed6657d-e927-568b-95e1-2665a8aea6a2", /^5/],
    ["2489E9AD-2EE2-8E00-8EC9-32D5F69181C0", /^8/],
  ]) {
    assert.match(read(text).Version, version);
    assert.equal(read(text)["Date (UTC)"], undefined);
  }
});

test("keeps dates at the limits", () => {
  assert.equal(read("00000000-0000-1000-8000-000000000000")["Date (UTC)"], "1582-10-15T00:00:00.0000000Z");
  assert.equal(read("00000001-0000-1000-8000-000000000000")["Date (UTC)"], "1582-10-15T00:00:00.0000001Z");
  assert.equal(read("ffffffff-ffff-1fff-bfff-ffffffffffff")["Date (UTC)"], "5236-03-31T21:21:00.6846975Z");
  assert.equal(read("ffffffff-ffff-7fff-bfff-ffffffffffff")["Date (UTC)"], "+010889-08-02T05:31:50.655Z");
});

test("reads other forms and special values", () => {
  const form = "919108f7-52d1-4320-9bac-f847db4148a8";
  for (const text of [form, ` {${form}} `, `urn:uuid:${form.toUpperCase()}`, form.replace(/-/g, "")]) {
    assert.equal(read(text)["Standard form"], form);
  }
  assert.equal(read("00000000-0000-0000-0000-000000000100")["Whole number"], "256");
  assert.match(read("00000000-0000-0000-0000-000000000000").Version, /^Nil/);
  assert.match(read("ffffffff-ffff-ffff-ffff-ffffffffffff").Version, /^Max/);
  assert.match(read("919108f7-52d1-4320-1bac-f847db4148a8").Version, /variant/);
});

test("rejects anything else", () => {
  for (const text of [
    "hello",
    "919108f7-52d1-4320-9bac-f847db4148a",
    "919108f752d1-4320-9bac-f847db4148a8",
    "{919108f7-52d1-4320-9bac-f847db4148a8",
  ]) {
    assert.throws(() => read(text), /32 digits/, text);
  }
});
