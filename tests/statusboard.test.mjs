// Unit tests for the pure logic in StatusBoard.js.
// Run with: node --test tests/statusboard.test.mjs
// All data here is dummy data.

import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const {
  MOCK, APP_LINKS, WEATHER_URL, CALENDAR_URL, HEALTH_URL,
  headerText, weatherLine, eventLines, rightTopCells, appIconLabel, smallLine,
} =
  require("../StatusBoard.js");

const DUMMY = {
  weather: { icon: "☁️", min: 5, max: 12, precip: 20 },
  events: {
    today: [{ start: "2030-01-01T15:00:00+09:00", title: "作業" }],
    tomorrow: [{ start: "2030-01-02T10:00:00+09:00", title: "会議" }],
  },
  asset: { delta: "-0.2%" },
  social: { followersDelta: "-3", reactions: 5 },
  health: { sleep: "6.0h" },
};

test("headerText formats weekday and day of month", () => {
  // 2026-12-17 is a Thursday.
  assert.equal(headerText(new Date(2026, 11, 17)), "THU 17");
  // 2026-12-20 is a Sunday; single-digit days are not zero-padded.
  assert.equal(headerText(new Date(2026, 11, 20)), "SUN 20");
  assert.equal(headerText(new Date(2027, 0, 1)), "FRI 1");
});

test("weatherLine shows icon, min/max temperature and rain chance", () => {
  assert.equal(weatherLine(DUMMY), "☁️ 5°/12° 降水20%");
});

test("left column tap targets are Yahoo Weather app and Google Calendar", () => {
  assert.equal(WEATHER_URL, "yjweather://");
  assert.equal(CALENDAR_URL, "googlecalendar://");
});

test("rightTopCells builds a 2x2 grid with per-cell tap targets", () => {
  assert.deepEqual(rightTopCells(DUMMY), [
    [
      { text: "資産 -0.2%", url: "https://freddiefujiwara.com/asset" },
      { text: "フォロワー -3", url: "https://freddiefujiwara.com/social" },
    ],
    [
      { text: "反応 5", url: "https://freddiefujiwara.com/reader" },
      { text: "睡眠 6.0h", url: "x-apple-health://" },
    ],
  ]);
  assert.equal(HEALTH_URL, "x-apple-health://");
});

test("smallLine shows asset delta and reactions", () => {
  assert.equal(smallLine(DUMMY), "資産 -0.2% ・ 反応 5");
});

test("APP_LINKS lists Gemini, Dot and Claude duet with icons and tap targets", () => {
  assert.deepEqual(APP_LINKS.map((a) => a.name), ["Gemini", "Dot", "Claude duet"]);
  assert.deepEqual(APP_LINKS.map((a) => a.icon), ["✦", "●", "✳"]);
  // The three symbols must stay visually distinct.
  assert.equal(new Set(APP_LINKS.map((a) => a.icon)).size, 3);
  assert.equal(APP_LINKS[2].color, "#ff8c42");
  assert.equal(APP_LINKS[0].url, "googlegemini://");
  assert.equal(APP_LINKS[2].url, "https://claude.ai/duet");
  for (const app of APP_LINKS) {
    assert.ok(app.url.includes("://"), `${app.name} has a URL`);
  }
});

test("appIconLabel shows symbol and name for the icon row", () => {
  assert.deepEqual(APP_LINKS.map(appIconLabel), [
    "✦ Gemini",
    "● Dot",
    "✳ Claude duet",
  ]);
});

test("MOCK data has the shape the widget builders expect", () => {
  assert.equal(typeof MOCK.weather.icon, "string");
  assert.equal(typeof MOCK.weather.min, "number");
  assert.equal(typeof MOCK.weather.max, "number");
  assert.equal(typeof MOCK.weather.precip, "number");
  assert.ok(weatherLine(MOCK).length > 0);
  assert.ok(Array.isArray(MOCK.events.today));
  assert.ok(Array.isArray(MOCK.events.tomorrow));
  assert.ok(eventLines(MOCK.events, new Date()).length > 0);
  assert.deepEqual(rightTopCells(MOCK).map((r) => r.length), [2, 2]);
  assert.ok(smallLine(MOCK).length > 0);
});

test("eventLines shows upcoming today+tomorrow events, nearest first", () => {
  const now = new Date("2030-01-01T09:00:00+09:00");
  const events = {
    today: [
      { start: "2030-01-01T07:00:00+09:00", title: "過去の予定" },
      { start: "2030-01-01T15:00:00+09:00", title: "作業" },
      { start: "2030-01-01T10:00:00+09:00", title: "会議" },
    ],
    tomorrow: [
      { start: "2030-01-02T09:30:00+09:00", title: "講座" },
    ],
  };
  // Past events drop out; today's two nearest fill both lines.
  assert.deepEqual(eventLines(events, now), ["10:00 会議", "15:00 作業"]);
});

test("eventLines falls through to tomorrow with a 明日 prefix", () => {
  const now = new Date("2030-01-01T20:00:00+09:00");
  const events = {
    today: [{ start: "2030-01-01T15:00:00+09:00", title: "作業" }],
    tomorrow: [
      { start: "2030-01-02T11:40:00+09:00", title: "講座" },
      { start: "2030-01-02T09:30:00+09:00", title: "レッスン" },
    ],
  };
  assert.deepEqual(eventLines(events, now), [
    "明日 9:30 レッスン",
    "明日 11:40 講座",
  ]);
});

test("eventLines reads 予定なし when nothing is upcoming", () => {
  const now = new Date("2030-01-01T20:00:00+09:00");
  assert.deepEqual(eventLines({ today: [], tomorrow: [] }, now), ["予定なし"]);
  assert.deepEqual(eventLines(null, now), ["予定なし"]);
});
