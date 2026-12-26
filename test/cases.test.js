import test from "node:test";
import assert from "node:assert/strict";
import { cases } from "../tools/index.js";
import { words } from "../tools/cases.js";

test("finds the words of any style", () => {
  for (const text of [
    "fooBarBaz",
    "FooBarBaz",
    "foo_bar_baz",
    "foo-bar-baz",
    "FOO_BAR_BAZ",
    "foo.bar.baz",
    " Foo  bar/baz! ",
    "foo__bar--baz",
  ]) {
    assert.deepEqual(words(text), ["foo", "bar", "baz"]);
  }
  assert.deepEqual(words("parseHTTPResponse"), ["parse", "http", "response"]);
  assert.deepEqual(words("XMLHttpRequest2Go"), ["xml", "http", "request2", "go"]);
  assert.deepEqual(words("userIDs and URLs"), ["user", "ids", "and", "urls"]);
  assert.deepEqual(words("getUserIDsNow"), ["get", "user", "ids", "now"]);
  assert.deepEqual(words("don't añadirÑandú año2024"), ["dont", "añadir", "ñandú", "año2024"]);
  assert.deepEqual(words("AIsland ABC aB"), ["a", "island", "abc", "a", "b"]);
});

test("writes every style, line by line", () => {
  const out = Object.fromEntries(
    cases.run({ text: "user profile ID\n\nñu2" }).map(({ label, value }) => [label.en, value]),
  );
  assert.deepEqual(out, {
    camelCase: "userProfileId\n\nñu2",
    PascalCase: "UserProfileId\n\nÑu2",
    snake_case: "user_profile_id\n\nñu2",
    "kebab-case": "user-profile-id\n\nñu2",
    CONSTANT_CASE: "USER_PROFILE_ID\n\nÑU2",
    "dot.case": "user.profile.id\n\nñu2",
    "Title Case": "User Profile Id\n\nÑu2",
    "Sentence case": "User profile id\n\nÑu2",
  });
  assert.throws(() => cases.run({ text: "-- !" }), /at least one letter/);
});
