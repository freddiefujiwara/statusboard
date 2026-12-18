// Unit tests for the pure logic in StatusBoard.js.
// Run with: node --test tests/statusboard.test.mjs
// All data here is dummy data (no real names, amounts, or times).

import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";

const require = createRequire(import.meta.url);
const {
  API_URL, KEYCHAIN_KEY, EMPTY_DATA,
  APP_LINKS, WEATHER_URL, CALENDAR_URL, HEALTH_URL,
  headerText, weatherLine, eventLines, rightTopCells, appIconLabel,
  smallLine, reactionText, snsBadgeText, reactionBadge, BADGE, FONT, formatSignedPercent, formatSignedCount,
  formatSleep, isValidPayload, parseCachedPayload, generatedAtLabel,
  resolveDisplayData, apiUrl, nextRefreshDate,
} =
  require("../StatusBoard.js");

// Dummy payload in the statusboard-gas response shape.
const DUMMY = {
  ok: true,
  generatedAt: "2030-01-01T08:00:00+09:00",
  weather: {
    summary: "くもり", icon: "☁️",
    tempMax: 12, tempMin: 5, precipChance: 20,
    asOf: "2030-01-01T07:00:00+09:00",
  },
  events: {
    today: [{ start: "2030-01-01T15:00:00+09:00", title: "作業" }],
    tomorrow: [{ start: "2030-01-02T10:00:00+09:00", title: "会議" }],
    next: { start: "2030-01-01T15:00:00+09:00", title: "作業" },
    asOf: "2030-01-01T08:00:00+09:00",
  },
  health: {
    weightDeltaKg: -0.3, weightAsOf: "2030-01-01T07:10:00+09:00",
    sleepMinutes: 360, sleepAsOf: "2030-01-01",
  },
  asset: {
    netAssets: 10000000, delta: -20000, deltaPercent: -0.2,
    asOf: "2030-01-01T07:30:00+09:00",
  },
  tasks: null,
  reader: { unread: 42, snsUnread: 5, asOf: "2030-01-01T08:00:00+09:00" },
  gmail: null,
  social: {
    followers: 1000, followersDelta: -3, newComments: 2, reactions: 5,
    asOf: "2030-01-01T07:00:00+09:00",
  },
  ai: null,
  alarm: null,
};

test("headerText formats weekday and day of month", () => {
  // 2026-12-17 is a Thursday.
  assert.equal(headerText(new Date(2026, 11, 17)), "THU 17");
  // 2026-12-20 is a Sunday; single-digit days are not zero-padded.
  assert.equal(headerText(new Date(2026, 11, 20)), "SUN 20");
  assert.equal(headerText(new Date(2027, 0, 1)), "FRI 1");
});

test("weatherLine shows icon, min/max temperature and rain chance", () => {
  assert.equal(weatherLine(DUMMY), "☁️ 5°/12° 20%");
});

test("weatherLine reads — for a null section and missing fields", () => {
  assert.equal(weatherLine({ weather: null }), "—");
  assert.equal(weatherLine(EMPTY_DATA), "—");
  assert.equal(weatherLine(null), "—");
  // Partial data keeps the line, with — in place of missing fields.
  assert.equal(
    weatherLine({ weather: { icon: "☀️", tempMin: null, tempMax: 10, precipChance: null } }),
    "☀️ —/10° —"
  );
  // Summary alone is shown as-is.
  assert.equal(weatherLine({ weather: { summary: "くもり" } }), "くもり");
});

test("left column tap targets are Yahoo Weather app and Google Calendar", () => {
  assert.equal(WEATHER_URL, "yjweather://");
  assert.equal(CALENDAR_URL, "googlecalendar://");
});

test("rightTopCells builds a 2x2 grid with icon labels and per-cell tap targets", () => {
  assert.deepEqual(rightTopCells(DUMMY), [
    [
      { text: "📈 -0.2%", url: "https://freddiefujiwara.com/asset" },
      { text: "", url: "https://freddiefujiwara.com/reader", badge: { text: "5", muted: false } },
    ],
    [
      { text: "👥 -3", url: "https://freddiefujiwara.com/social" },
      { text: "🌙 6.0h", url: "x-apple-health://" },
    ],
  ]);
  assert.equal(HEALTH_URL, "x-apple-health://");
});

test("rightTopCells reads — for null sections, keeping the icons", () => {
  assert.deepEqual(
    rightTopCells(EMPTY_DATA).flat().map((c) => c.text),
    ["📈 —", "", "👥 —", "🌙 —"]
  );
  assert.deepEqual(
    rightTopCells(null).flat().map((c) => c.text),
    ["📈 —", "", "👥 —", "🌙 —"]
  );
});

test("reactionText no longer falls back to the reader's overall unread", () => {
  assert.equal(reactionText(DUMMY), "反応 5");
  const noSocial = { ...DUMMY, social: null };
  assert.equal(reactionText(noSocial), "反応 —");
  const noReactions = {
    ...DUMMY,
    social: { followers: 1000, followersDelta: 1, reactions: null },
  };
  assert.equal(reactionText(noReactions), "反応 —");
  assert.equal(reactionText({ social: null, reader: null }), "反応 —");
});

test("snsBadgeText shows unread SNS notifications, hidden at 0 or when unknown", () => {
  assert.equal(snsBadgeText(DUMMY), "5");
  assert.equal(snsBadgeText({ reader: { snsUnread: 1 } }), "1");
  assert.equal(snsBadgeText({ reader: { snsUnread: 99 } }), "99");
  assert.equal(snsBadgeText({ reader: { snsUnread: 100 } }), "99+");
  assert.equal(snsBadgeText({ reader: { snsUnread: 2.4 } }), "2");
  assert.equal(snsBadgeText({ reader: { snsUnread: 0 } }), null);
  assert.equal(snsBadgeText({ reader: { snsUnread: -1 } }), null);
  assert.equal(snsBadgeText({ reader: { snsUnread: null, unread: 42 } }), null);
  assert.equal(snsBadgeText({ reader: null }), null);
  assert.equal(snsBadgeText(EMPTY_DATA), null);
  assert.equal(snsBadgeText(null), null);
  assert.equal(BADGE.color, "#ff3b30");
});

test("the reactions count is the badge only, with no label or value line", () => {
  const cells = rightTopCells(DUMMY).flat();
  const withBadge = cells.filter((c) => c.badge);
  assert.deepEqual(withBadge, [
    { text: "", url: "https://freddiefujiwara.com/reader", badge: { text: "5", muted: false } },
  ]);
  // The badge follows social.reactions, not reader.snsUnread.
  const other = { ...DUMMY, reader: { unread: 42, snsUnread: 9 } };
  assert.deepEqual(rightTopCells(other)[0][1].badge, { text: "5", muted: false });
});

test("reactionBadge is red when positive, grey 0 / — otherwise", () => {
  assert.deepEqual(reactionBadge(DUMMY), { text: "5", muted: false });
  assert.deepEqual(reactionBadge({ social: { reactions: 100 } }), { text: "99+", muted: false });
  assert.deepEqual(reactionBadge({ social: { reactions: 0 } }), { text: "0", muted: true });
  assert.deepEqual(reactionBadge({ social: { reactions: null } }), { text: "—", muted: true });
  assert.deepEqual(reactionBadge({ social: null }), { text: "—", muted: true });
  assert.deepEqual(reactionBadge(EMPTY_DATA), { text: "—", muted: true });
  assert.deepEqual(reactionBadge(null), { text: "—", muted: true });
});

test("right-top numbers are maximal and events show up to five lines", () => {
  assert.equal(FONT.cellValue, 30);
  assert.equal(FONT.cellIcon, 20);
  const now = new Date("2030-01-01T09:00:00+09:00");
  const events = {
    today: [10, 11, 12, 13, 14, 15].map((h) => ({
      start: `2030-01-01T${h}:00:00+09:00`, title: `予定${h}`,
    })),
    tomorrow: [],
  };
  assert.deepEqual(eventLines(events, now), [
    "10:00 予定10", "11:00 予定11", "12:00 予定12", "13:00 予定13",
    "14:00 予定14",
  ]);
});

test("smallLine shows asset delta and reactions, plus SNS unread when any", () => {
  assert.equal(smallLine(DUMMY), "📈 -0.2% ・ 反応 5 ・ SNS 5");
  assert.equal(smallLine({ ...DUMMY, reader: { snsUnread: 0 } }), "📈 -0.2% ・ 反応 5");
  assert.equal(smallLine(EMPTY_DATA), "📈 — ・ 反応 —");
});

test("number formatters sign, round, and read — when missing", () => {
  assert.equal(formatSignedPercent(0.4), "+0.4%");
  assert.equal(formatSignedPercent(-0.2), "-0.2%");
  assert.equal(formatSignedPercent(0), "0.0%");
  assert.equal(formatSignedPercent(null), "—");
  assert.equal(formatSignedPercent(undefined), "—");
  assert.equal(formatSignedCount(12), "+12");
  assert.equal(formatSignedCount(-3), "-3");
  assert.equal(formatSignedCount(0), "0");
  assert.equal(formatSignedCount(null), "—");
  assert.equal(formatSleep(402), "6.7h");
  assert.equal(formatSleep(360), "6.0h");
  assert.equal(formatSleep(null), "—");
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

test("appIconLabel shows the icon only, no name", () => {
  assert.deepEqual(APP_LINKS.map(appIconLabel), ["✦", "●", "✳"]);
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
  // Past events drop out; the rest show nearest first, tomorrow last.
  assert.deepEqual(eventLines(events, now), ["10:00 会議", "15:00 作業", "明日 9:30 講座"]);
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

test("eventLines reads 予定なし when nothing is upcoming, — when null", () => {
  const now = new Date("2030-01-01T20:00:00+09:00");
  assert.deepEqual(eventLines({ today: [], tomorrow: [] }, now), ["予定なし"]);
  // A null section is a failure, not "no events".
  assert.deepEqual(eventLines(null, now), ["—"]);
  assert.deepEqual(eventLines(undefined, now), ["—"]);
});

test("isValidPayload requires ok:true", () => {
  assert.equal(isValidPayload(DUMMY), true);
  assert.equal(isValidPayload({ ok: false }), false);
  assert.equal(isValidPayload(null), false);
  assert.equal(isValidPayload("ok"), false);
  assert.equal(isValidPayload([{ ok: true }]), false);
});

test("parseCachedPayload round-trips and rejects junk", () => {
  assert.deepEqual(parseCachedPayload(JSON.stringify(DUMMY)), DUMMY);
  assert.equal(parseCachedPayload(""), null);
  assert.equal(parseCachedPayload(null), null);
  assert.equal(parseCachedPayload("{not json"), null);
  assert.equal(parseCachedPayload(JSON.stringify({ ok: false })), null);
});

test("generatedAtLabel formats the cache time in Asia/Tokyo", () => {
  assert.equal(generatedAtLabel(DUMMY), "1/1 8:00時点");
  // UTC input is converted to JST.
  assert.equal(
    generatedAtLabel({ generatedAt: "2030-01-01T23:05:00Z" }),
    "1/2 8:05時点"
  );
  assert.equal(generatedAtLabel({}), null);
  assert.equal(generatedAtLabel(null), null);
});

test("resolveDisplayData prefers live, then labelled cache, then empty", () => {
  const live = resolveDisplayData(DUMMY, null);
  assert.equal(live.source, "live");
  assert.equal(live.data, DUMMY);
  assert.equal(live.label, "");

  // Fetch failure / auth failure / no token: cache with its time.
  for (const fetched of [null, undefined, { ok: false }]) {
    const fromCache = resolveDisplayData(fetched, DUMMY);
    assert.equal(fromCache.source, "cache");
    assert.equal(fromCache.data, DUMMY);
    assert.equal(fromCache.label, "1/1 8:00時点");
  }

  // No cache either: every section null, labelled 未取得.
  const empty = resolveDisplayData(null, null);
  assert.equal(empty.source, "empty");
  assert.equal(empty.data, EMPTY_DATA);
  assert.equal(empty.label, "未取得");
  assert.equal(weatherLine(empty.data), "—");
  assert.deepEqual(
    eventLines(empty.data.events, new Date("2030-01-01T09:00:00+09:00")),
    ["—"]
  );
});

test("apiUrl appends the encoded token and a cache-busting timestamp", () => {
  assert.ok(API_URL.startsWith("https://script.google.com/macros/s/"));
  assert.equal(
    apiUrl("a b", 1234567890),
    `${API_URL}?token=a%20b&t=1234567890`
  );
});

test("setup script saves the token under the same Keychain key", () => {
  assert.equal(KEYCHAIN_KEY, "STATUSBOARD_TOKEN");
  const setup = readFileSync(
    new URL("../StatusBoardSetup.js", import.meta.url),
    "utf8"
  );
  assert.ok(setup.includes(`const KEYCHAIN_KEY = "${KEYCHAIN_KEY}";`));
  assert.ok(setup.includes("Keychain.set(KEYCHAIN_KEY, token)"));
  // The widget reads the token from the Keychain, never from a literal.
  const widget = readFileSync(new URL("../StatusBoard.js", import.meta.url), "utf8");
  assert.ok(widget.includes("Keychain.get(KEYCHAIN_KEY)"));
  assert.ok(!widget.includes("?token=") || widget.includes("?token=${encodeURIComponent(token)}"));
});

test("nextRefreshDate aims at the next 06:00/12:30/20:30 JST slot", () => {
  const iso = (d) => d.toISOString();
  // 05:00 JST -> same day 06:00 JST
  assert.equal(iso(nextRefreshDate(new Date("2030-01-02T05:00:00+09:00"))), "2030-01-01T21:00:00.000Z");
  // 10:00 JST -> 12:30 JST
  assert.equal(iso(nextRefreshDate(new Date("2030-01-02T10:00:00+09:00"))), "2030-01-02T03:30:00.000Z");
  // 21:00 JST -> next day 06:00 JST
  assert.equal(iso(nextRefreshDate(new Date("2030-01-02T21:00:00+09:00"))), "2030-01-02T21:00:00.000Z");
});
