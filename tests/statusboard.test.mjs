// Unit tests for the pure logic in StatusBoard.js.
// Run with: node --test tests/statusboard.test.mjs
// All data here is dummy data.

import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { MOCK, headerText, numberLines, smallNumbersLine } =
  require("../StatusBoard.js");

test("headerText formats weekday and day of month", () => {
  // 2026-12-17 is a Thursday.
  assert.equal(headerText(new Date(2026, 11, 17)), "THU 17");
  // 2026-12-20 is a Sunday; single-digit days are not zero-padded.
  assert.equal(headerText(new Date(2026, 11, 20)), "SUN 20");
  assert.equal(headerText(new Date(2027, 0, 1)), "FRI 1");
});

test("numberLines splits pairs into two display lines", () => {
  const pairs = [["A", "1"], ["B", "2"], ["C", "3"], ["D", "4"]];
  assert.deepEqual(numberLines(pairs), ["A 1 ・ B 2", "C 3 ・ D 4"]);
});

test("numberLines handles odd and empty input", () => {
  assert.deepEqual(numberLines([["A", "1"], ["B", "2"], ["C", "3"]]),
    ["A 1 ・ B 2", "C 3"]);
  assert.deepEqual(numberLines([]), ["", ""]);
});

test("smallNumbersLine shows first and last pair", () => {
  const pairs = [["A", "1"], ["B", "2"], ["C", "3"]];
  assert.equal(smallNumbersLine(pairs), "A 1 ・ C 3");
  assert.equal(smallNumbersLine([["A", "1"]]), "A 1");
  assert.equal(smallNumbersLine([]), "");
});

test("MOCK data has the shape the widget builders expect", () => {
  assert.equal(typeof MOCK.nextEvent, "string");
  assert.ok(MOCK.nextEvent.length > 0);
  assert.equal(typeof MOCK.weather, "string");
  assert.ok(Array.isArray(MOCK.tomorrow));
  assert.ok(MOCK.tomorrow.every((s) => typeof s === "string"));
  assert.ok(Array.isArray(MOCK.numbers));
  assert.ok(MOCK.numbers.length >= 2);
  for (const pair of MOCK.numbers) {
    assert.equal(pair.length, 2);
    assert.ok(pair.every((s) => typeof s === "string"));
  }
});
