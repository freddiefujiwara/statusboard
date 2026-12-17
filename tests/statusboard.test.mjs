// Unit tests for the pure logic in StatusBoard.js.
// Run with: node --test tests/statusboard.test.mjs
// All data here is dummy data.

import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { MOCK, APP_LINKS, headerText, rightRows, smallLine } =
  require("../StatusBoard.js");

const DUMMY = {
  nextEvent: "明日9:00 予定",
  weather: "曇り 5°/12° 降水20%",
  tomorrow: ["10:00 会議", "15:00 作業"],
  health: { weightDelta: "-0.5kg", sleep: "6.0h" },
  tasks: { due: 1 },
  reader: { unread: 7 },
  asset: { delta: "-0.2%" },
  social: { reactions: 5 },
};

test("headerText formats weekday and day of month", () => {
  // 2026-12-17 is a Thursday.
  assert.equal(headerText(new Date(2026, 11, 17)), "THU 17");
  // 2026-12-20 is a Sunday; single-digit days are not zero-padded.
  assert.equal(headerText(new Date(2026, 11, 20)), "SUN 20");
  assert.equal(headerText(new Date(2027, 0, 1)), "FRI 1");
});

test("rightRows builds one tappable row per area", () => {
  assert.deepEqual(rightRows(DUMMY), [
    {
      text: "体重 -0.5kg　睡眠 6.0h",
      url: "https://freddiefujiwara.com/health",
    },
    {
      text: "タスク 期限1　未読 7",
      url: "https://freddiefujiwara.com/reader",
    },
    {
      text: "資産 -0.2%　反応 5",
      url: "https://freddiefujiwara.com/asset",
    },
  ]);
});

test("smallLine shows weight delta and unread count", () => {
  assert.equal(smallLine(DUMMY), "体重 -0.5kg ・ 未読 7");
});

test("APP_LINKS lists Gemini, Dot and Muse with tap targets", () => {
  assert.deepEqual(APP_LINKS.map((a) => a.name), ["Gemini", "Dot", "Muse"]);
  for (const app of APP_LINKS) {
    assert.ok(app.url.includes("://"), `${app.name} has a URL`);
  }
});

test("MOCK data has the shape the widget builders expect", () => {
  assert.equal(typeof MOCK.nextEvent, "string");
  assert.ok(MOCK.nextEvent.length > 0);
  assert.equal(typeof MOCK.weather, "string");
  assert.ok(Array.isArray(MOCK.tomorrow));
  assert.ok(MOCK.tomorrow.every((s) => typeof s === "string"));
  assert.equal(rightRows(MOCK).length, 3);
  assert.ok(smallLine(MOCK).length > 0);
});
