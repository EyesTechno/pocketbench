import test from "node:test";
import assert from "node:assert/strict";
import { idDate } from "../tools/index.js";

const run = (text) =>
  Object.fromEntries(idDate.run({ text }).map((r) => [r.label.en.replace(": date (UTC)", ""), r.value]));

test("reads the examples each project publishes", () => {
  assert.deepEqual(run("01ARZ3NDEKTSV4RRFFQ69G5FAV"), { ULID: "2016-07-30T23:54:10.259Z" });
  assert.deepEqual(run("507f1f77bcf86cd799439011"), { "MongoDB ObjectId": "2012-10-17T21:13:27.000Z" });
  assert.deepEqual(run("0ujtsYcgvSTl8PAuAdqWYSMnLOv"), { KSUID: "2017-10-10T04:00:47.000Z" });
  assert.equal(run("175928847299117063").Discord, "2016-04-30T11:18:25.796Z");
  assert.equal(run("1541815603606036480")["X (Twitter)"], "2022-06-28T16:07:40.105Z");
});

test("reads other ways to write them and the limits", () => {
  assert.equal(run(' ObjectId("507f1f77bcf86cd799439011") ')["MongoDB ObjectId"], "2012-10-17T21:13:27.000Z");
  assert.equal(run("01arz3ndektsv4rrffq69g5fav").ULID, "2016-07-30T23:54:10.259Z");
  assert.equal(run("7ZZZZZZZZZZZZZZZZZZZZZZZZZ").ULID, "+010889-08-02T05:31:50.655Z");
  assert.equal(run("aWgEPTl1tmebfsQzFP4bxwgy80V").KSUID, "2150-06-19T23:21:35.000Z");
});

test("rejects anything else", () => {
  for (const text of [
    "",
    "hello",
    "8ZZZZZZZZZZZZZZZZZZZZZZZZZ",
    "zzzzzzzzzzzzzzzzzzzzzzzzzzz",
    "99999999999999999999",
    "1234",
  ]) {
    assert.throws(() => run(text), /is not a ULID/, text);
  }
  assert.throws(() => run("017f22e2-79b0-7cc3-98c4-dc0c0c07398f"), /UUID inspector/);
});
