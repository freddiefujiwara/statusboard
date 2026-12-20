// Unit tests for the pure logic in StatusBoard.js.
// Run with: node --test tests/statusboard.test.mjs
// All data here is dummy data (no real names, amounts, or times).

import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const {
  API_URL, KEYCHAIN_KEY, EMPTY_DATA,
  APP_LINKS, WEATHER_URL, CALENDAR_URL, HEALTH_URL,
  headerText, headerParts, weatherLine, weatherParts, eventLines, rightTopCells, appIconLabel,
  smallLine, snsUnreadText, snsUnreadBadge, snsUnreadBadges, SNS_UNREAD_ICONS, BADGE, FONT, LAYOUT, THEME, formatSignedPercent, formatSignedCount,
  formatSleep, sleepDateLabel, formatSteps, sleepStepsDateText, isValidPayload, parseCachedPayload, generatedAtLabel,
  resolveDisplayData, apiUrl, nextRefreshDate,
  addText, addBadge, addCard, addDivider, headerLine, buildMedium, buildSmall,
  cachePath, readCache, writeCache, readToken, loadDisplayData,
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
    stepsPreviousDay: 12345, stepsAsOf: "2030-01-01",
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
  assert.deepEqual(headerParts(new Date(2026, 11, 20)), { dow: "SUN", day: "20" });
});

test("weatherLine shows icon, min/max temperature and rain chance", () => {
  assert.equal(weatherLine(DUMMY), "☁️ 5°/12° 20%");
  // The medium top row draws the parts separately (precip in
  // accent colour, after the reference image).
  assert.deepEqual(weatherParts(DUMMY), { icon: "☁️", temp: "5°/12°", precip: "20%" });
  assert.deepEqual(
    weatherParts({ weather: { icon: null, tempMin: null, tempMax: 10, precipChance: null } }),
    { icon: "—", temp: "—/10°", precip: "—" }
  );
  assert.equal(weatherParts({ weather: { summary: "くもり" } }), null);
  assert.equal(weatherParts(EMPTY_DATA), null);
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

test("rightTopCells builds a 2x2 grid of bare numbers with per-cell tap targets", () => {
  assert.deepEqual(rightTopCells(DUMMY), [
    [
      { text: "-0.2%", url: "https://freddiefujiwara.com/asset" },
      { text: "", url: "https://freddiefujiwara.com/reader", badge: { text: "5", muted: false }, snsBadges: null },
    ],
    [
      { text: "-3", width: LAYOUT.followerCellWidth, url: "https://freddiefujiwara.com/social" },
      {
        text: "6:00", sideText: "12,345歩", subtext: "1/1",
        width: LAYOUT.sleepCellWidth, url: "x-apple-health://",
      },
    ],
  ]);
  assert.equal(HEALTH_URL, "x-apple-health://");
});

test("rightTopCells reads — for null sections, numbers only", () => {
  assert.deepEqual(
    rightTopCells(EMPTY_DATA).flat().map((c) => c.text),
    ["—", "", "—", "—"]
  );
  assert.deepEqual(
    rightTopCells(null).flat().map((c) => c.text),
    ["—", "", "—", "—"]
  );
});

test("sleep cell carries its wake date, only with a usable value and date", () => {
  const sleepCell = (health) => rightTopCells({ health })[1][1];
  assert.deepEqual(sleepCell({ sleepMinutes: 361, sleepAsOf: "2030-12-18" }),
    {
      text: "6:01", sideText: null, subtext: "12/18",
      width: LAYOUT.sleepCellWidth, url: "x-apple-health://",
    });
  // Unknown or malformed date: number alone, no subtext.
  assert.equal(sleepCell({ sleepMinutes: 361 }).subtext, null);
  assert.equal(sleepCell({ sleepMinutes: 361, sleepAsOf: "junk" }).subtext, null);
  // No usable value: a bare — never gets a date.
  assert.deepEqual(sleepCell({ sleepMinutes: null, sleepAsOf: "2030-12-18" }),
    {
      text: "—", sideText: null, subtext: null,
      width: LAYOUT.sleepCellWidth, url: "x-apple-health://",
    });
  assert.equal(sleepCell(null).subtext, null);
});

test("sleep cell carries previous-day steps beside the sleep time", () => {
  const sleepCell = (health) => rightTopCells({ health })[1][1];
  const same = sleepCell({
    sleepMinutes: 459, sleepAsOf: "2030-12-19",
    stepsPreviousDay: 12345, stepsAsOf: "2030-12-19",
  });
  assert.equal(same.text, "7:39");
  assert.equal(same.sideText, "12,345歩");
  assert.equal(same.subtext, "12/19");
  assert.equal(sleepCell({
    sleepMinutes: 459, sleepAsOf: "2030-12-19",
    stepsPreviousDay: 12345, stepsAsOf: "2030-12-18",
  }).subtext, "睡眠12/19 · 歩数12/18");
  const stepsOnly = sleepCell({
    sleepMinutes: null, stepsPreviousDay: 8000, stepsAsOf: "2030-12-19",
  });
  assert.equal(stepsOnly.sideText, "8,000歩");
  assert.equal(stepsOnly.subtext, "12/19");
  assert.equal(sleepCell({
    sleepMinutes: null, stepsPreviousDay: 8000, stepsAsOf: "junk",
  }).subtext, null);
  const sleepOnly = sleepCell({
    sleepMinutes: 459, sleepAsOf: "2030-12-19", stepsPreviousDay: null,
  });
  assert.equal(sleepOnly.sideText, null);
  assert.equal(sleepOnly.subtext, "12/19");
  assert.equal(sleepStepsDateText(null), null);
  assert.equal(formatSteps(0), "0歩");
  assert.equal(formatSteps(999), "999歩");
  assert.equal(formatSteps(100000), "100,000歩");
  assert.equal(formatSteps(-1), null);
  assert.equal(formatSteps(null), null);
  assert.equal(formatSteps("12345"), null);
});

test("snsUnreadText shows the reader SNS unread total, — when unknown", () => {
  assert.equal(snsUnreadText(DUMMY), "SNS 5");
  assert.equal(snsUnreadText({ reader: { snsUnread: 0 } }), "SNS 0");
  assert.equal(snsUnreadText({ reader: { snsUnread: null, unread: 42 } }), "SNS —");
  assert.equal(snsUnreadText({ reader: null }), "SNS —");
  assert.equal(snsUnreadText(EMPTY_DATA), "SNS —");
  assert.equal(snsUnreadText(null), "SNS —");
  assert.equal(BADGE.color, "#ff3b30");
});

test("the SNS unread count is the badge only, with no label or value line", () => {
  const cells = rightTopCells(DUMMY).flat();
  const withBadge = cells.filter((c) => c.badge);
  assert.deepEqual(withBadge, [
    { text: "", url: "https://freddiefujiwara.com/reader", badge: { text: "5", muted: false }, snsBadges: null },
  ]);
  // The badge follows reader.snsUnread, not social.reactions.
  const other = { ...DUMMY, social: { ...DUMMY.social, reactions: 9 } };
  assert.deepEqual(rightTopCells(other)[0][1].badge, { text: "5", muted: false });
});

test("snsUnreadBadge is red when positive, grey 0 / — otherwise, no clock mark", () => {
  assert.deepEqual(snsUnreadBadge(DUMMY), { text: "5", muted: false });
  assert.deepEqual(snsUnreadBadge({ reader: { snsUnread: 100 } }), { text: "99+", muted: false });
  assert.deepEqual(snsUnreadBadge({ reader: { snsUnread: 0 } }), { text: "0", muted: true });
  assert.deepEqual(snsUnreadBadge({ reader: { snsUnread: null } }), { text: "—", muted: true });
  assert.deepEqual(snsUnreadBadge({ reader: null }), { text: "—", muted: true });
  assert.deepEqual(snsUnreadBadge(EMPTY_DATA), { text: "—", muted: true });
  assert.deepEqual(snsUnreadBadge(null), { text: "—", muted: true });
});

test("snsUnreadBadges splits X / Instagram / Threads, null without split", () => {
  const data = {
    reader: { snsUnread: 5, snsUnreadBySns: { x: 2, instagram: 0, threads: 3 } },
  };
  assert.deepEqual(snsUnreadBadges(data), [
    { key: "x", icon: "𝕏", color: "#f5f5f7", url: "twitter://timeline", text: "2", muted: false },
    { key: "instagram", icon: "◎", color: "#ff375f", url: "instagram://", text: "0", muted: true },
    { key: "threads", icon: "@", color: "#f5f5f7", url: "barcelona://mainfeed", text: "3", muted: false },
  ]);
  assert.equal(SNS_UNREAD_ICONS.length, 3);
  // Each badge taps through to its own app; the fallback total
  // badge cell still taps through to /reader.
  assert.deepEqual(
    SNS_UNREAD_ICONS.map((sns) => sns.url),
    ["twitter://timeline", "instagram://", "barcelona://mainfeed"]
  );
  assert.equal(rightTopCells(data)[0][1].url, "https://freddiefujiwara.com/reader");
  // Missing fields read grey —, counts cap at 99+.
  const partial = snsUnreadBadges({
    reader: { snsUnreadBySns: { x: 150, instagram: null } },
  });
  assert.deepEqual(partial.map((b) => b.text), ["99+", "—", "—"]);
  assert.deepEqual(partial.map((b) => b.muted), [false, true, true]);
  // No split yet (older reader-gas): null, cell falls back.
  assert.equal(snsUnreadBadges(DUMMY), null);
  assert.equal(snsUnreadBadges({ reader: { snsUnreadBySns: null } }), null);
  assert.equal(snsUnreadBadges({ reader: null }), null);
  assert.equal(snsUnreadBadges(null), null);
  const cells = rightTopCells(data);
  assert.equal(cells[0][1].snsBadges.length, 3);
});

test("card numbers fit their cards and events show up to eight lines", () => {
  assert.equal(FONT.cellValue, 24);
  assert.equal(FONT.sleepValue, 24);
  assert.equal(FONT.stepsValue, 20);
  assert.equal(FONT.eventLine, 11);
  assert.equal(FONT.cellSubtext, 9);
  assert.equal(FONT.appIcon, 22);
  assert.equal(BADGE.size, 34);
  const now = new Date("2030-01-01T09:00:00+09:00");
  const events = {
    today: [10, 11, 12, 13, 14, 15, 16, 17, 18].map((h) => ({
      start: `2030-01-01T${h}:00:00+09:00`, title: `予定${h}`,
    })),
    tomorrow: [],
  };
  assert.deepEqual(eventLines(events, now), [
    "10:00 予定10", "11:00 予定11", "12:00 予定12", "13:00 予定13",
    "14:00 予定14", "15:00 予定15", "16:00 予定16", "17:00 予定17",
  ]);
});

// Layout budget checks: the closest CI can get to a visual
// check. These verify the geometry constants against an assumed
// medium widget size, so squeezing padding or columns past the
// budget fails here instead of on the device (2026-12-19: the
// "S" of "SAT 19" was clipped by the rounded corner after the
// padding was tightened to 10/12). They cannot verify actual
// rendering: real glyph widths, Scriptable's line heights, the
// corner radius, or how iOS sizes the widget on a given device.
test("layout constants keep padding and size budgets", () => {
  const pad = LAYOUT.mediumPadding;
  assert.ok(pad.top >= 12, `medium top padding ${pad.top} < 12`);
  assert.ok(pad.left >= 14, `medium left padding ${pad.left} < 14`);
  assert.ok(pad.right >= 14, `medium right padding ${pad.right} < 14`);
  assert.ok(pad.bottom >= 10, `medium bottom padding ${pad.bottom} < 10`);
  const spad = LAYOUT.smallPadding;
  assert.ok(spad.top >= 14 && spad.left >= 16 && spad.right >= 16 && spad.bottom >= 14);

  const ref = LAYOUT.referenceMedium;
  // Width: padding + left column + spacer + right column, all
  // fixed-width in the drawing code, inside the 364 reference.
  const width =
    pad.left + pad.right + LAYOUT.leftColumnWidth +
    LAYOUT.columnSpacer + LAYOUT.rightColumnWidth;
  assert.ok(width <= ref.width, `width budget ${width} > ${ref.width}`);
  assert.ok(ref.width <= 364, `reference width ${ref.width} > 364`);
  // Three pills across the right column, SNS and app rows alike.
  assert.ok(3 * LAYOUT.snsPillWidth + 2 * LAYOUT.snsPillGap <= LAYOUT.rightColumnWidth);
  assert.ok(3 * LAYOUT.appPillWidth + 2 * LAYOUT.appPillGap <= LAYOUT.rightColumnWidth);
  // Card halves plus divider and card padding fill the card.
  const cardInner =
    2 * LAYOUT.followerCellWidth + LAYOUT.dividerWidth +
    2 * LAYOUT.dividerGap + LAYOUT.cardPadding.left + LAYOUT.cardPadding.right;
  assert.ok(cardInner <= LAYOUT.rightColumnWidth, `card inner ${cardInner}`);
  assert.equal(LAYOUT.sleepCellWidth, LAYOUT.followerCellWidth);
  // Date pill + weather fits the left column (icon/temp at an
  // estimated 0.55em per glyph, precip likewise).
  const topRowWidth =
    LAYOUT.datePillWidth + LAYOUT.datePillGap +
    FONT.weather + 6 * 0.5 * FONT.weather +
    LAYOUT.weatherGap + 3 * 0.55 * FONT.precip;
  assert.ok(topRowWidth <= LAYOUT.leftColumnWidth, `top row ${topRowWidth}`);

  // Height, estimating line height as 1.15x the font size.
  const lh = 1.15;
  const leftHeight =
    pad.top + pad.bottom + LAYOUT.datePillHeight +
    LAYOUT.weatherEventsGap + FONT.eventHeading * lh +
    LAYOUT.eventHeadingGap +
    LAYOUT.eventLimit * (FONT.eventLine * lh + LAYOUT.eventLineGap);
  assert.ok(leftHeight <= ref.height, `left height ${leftHeight} > ${ref.height}`);
  // Right: SNS pills, asset card, sleep card, app pills, gaps.
  const assetCardHeight =
    LAYOUT.cardPadding.top + LAYOUT.cardPadding.bottom +
    FONT.cellLabel * lh + FONT.cellValue * lh;
  const sleepCardHeight =
    LAYOUT.cardPadding.top + LAYOUT.cardPadding.bottom +
    FONT.cellLabel * lh + FONT.sleepValue * lh;
  const rightHeight =
    pad.top + pad.bottom + LAYOUT.snsPillHeight + LAYOUT.cardGap +
    assetCardHeight + LAYOUT.cardGap + sleepCardHeight +
    LAYOUT.cardGap + LAYOUT.appPillHeight;
  assert.ok(rightHeight <= ref.height, `right height ${rightHeight} > ${ref.height}`);

  // The widest fallback badge ("99+") fits the wide pill.
  const badgeWidth = 20 + 2 * LAYOUT.badgeExtraCharWidth;
  assert.ok(badgeWidth <= LAYOUT.rightColumnWidth);
  assert.ok(LAYOUT.textMinimumScaleFactor >= 0.7);
  // Longest asset value ("+12.3%") fits its card half once
  // minimumScaleFactor shrinking is allowed.
  const cellTextWidth = 6 * 0.55 * FONT.cellValue * LAYOUT.textMinimumScaleFactor;
  assert.ok(cellTextWidth <= LAYOUT.followerCellWidth,
    `cell text ${cellTextWidth} > ${LAYOUT.followerCellWidth}`);
  const sleepWidth = 5 * 0.55 * FONT.sleepValue * LAYOUT.textMinimumScaleFactor;
  assert.ok(sleepWidth <= LAYOUT.sleepCellWidth, `sleep ${sleepWidth}`);
  const stepsWidth = 8 * 0.55 * FONT.stepsValue * LAYOUT.textMinimumScaleFactor;
  assert.ok(stepsWidth <= LAYOUT.sleepCellWidth, `steps ${stepsWidth}`);
  // Labelled differing dates fit the steps half, shrunk.
  const dateWidth = 15 * 0.55 * FONT.cellSubtext * LAYOUT.textMinimumScaleFactor;
  assert.ok(dateWidth <= LAYOUT.sleepCellWidth, `date ${dateWidth}`);
});

test("smallLine shows asset delta and the SNS unread total", () => {
  assert.equal(smallLine(DUMMY), "-0.2% ・ SNS 5");
  assert.equal(smallLine({ ...DUMMY, reader: { snsUnread: 0 } }), "-0.2% ・ SNS 0");
  assert.equal(smallLine(EMPTY_DATA), "— ・ SNS —");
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
  // Sleep is hours:minutes, like the Health app, so the two
  // can be compared directly (361 minutes is "6:01", not 6.0h).
  assert.equal(formatSleep(402), "6:42");
  assert.equal(formatSleep(361), "6:01");
  assert.equal(formatSleep(360), "6:00");
  assert.equal(formatSleep(59), "0:59");
  assert.equal(formatSleep(600), "10:00");
  assert.equal(formatSleep(360.6), "6:01");
  assert.equal(formatSleep(-1), "—");
  assert.equal(formatSleep(null), "—");
  assert.equal(formatSleep(undefined), "—");
  // Wake date label: "2030-12-18" -> "12/18", null when unusable.
  assert.equal(sleepDateLabel("2030-12-18"), "12/18");
  assert.equal(sleepDateLabel("2030-01-01"), "1/1");
  assert.equal(sleepDateLabel(null), null);
  assert.equal(sleepDateLabel(undefined), null);
  assert.equal(sleepDateLabel(20301218), null);
  assert.equal(sleepDateLabel(""), null);
  assert.equal(sleepDateLabel("12/18"), null);
  assert.equal(sleepDateLabel("2030-00-18"), null);
  assert.equal(sleepDateLabel("2030-13-18"), null);
  assert.equal(sleepDateLabel("2030-12-00"), null);
  assert.equal(sleepDateLabel("2030-12-32"), null);
});

test("APP_LINKS lists Gemini, Dot and Claude duet with icons and tap targets", () => {
  assert.deepEqual(APP_LINKS.map((a) => a.name), ["Gemini", "Dot", "Claude duet"]);
  assert.deepEqual(APP_LINKS.map((a) => a.icon), ["✦", "●", "✳"]);
  // The three symbols must stay visually distinct.
  assert.equal(new Set(APP_LINKS.map((a) => a.icon)).size, 3);
  assert.equal(APP_LINKS[2].color, "#ffffff");
  assert.equal(APP_LINKS[2].pill, "#0a7a42");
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

test("eventLines draws future days from upcoming, with dates", () => {
  const now = new Date("2030-01-01T09:00:00+09:00");
  const events = {
    today: [],
    tomorrow: [],
    upcoming: [
      { start: "2030-01-01T07:00:00+09:00", title: "過去の予定" },
      { start: "2030-01-20T09:00:00+09:00", title: "未来の予定" },
      { start: "2030-01-01T10:00:00+09:00", title: "会議" },
      { start: "2030-01-02T09:30:00+09:00", title: "講座" },
      { start: "2030-01-05T11:00:00+09:00", title: "来週の予定" },
    ],
  };
  assert.deepEqual(eventLines(events, now), [
    "10:00 会議", "明日 9:30 講座", "1/5 11:00 来週の予定", "1/20 9:00 未来の予定",
  ]);
  // upcoming present but empty: no lines, even if today/tomorrow
  // (stale compatibility fields) still carry something past.
  assert.deepEqual(
    eventLines({ today: [{ start: "2030-01-01T15:00:00+09:00", title: "作業" }], tomorrow: [], upcoming: [] }, now),
    []
  );
  // upcoming alone (no today/tomorrow arrays) is valid.
  assert.deepEqual(
    eventLines({ upcoming: [{ start: "2030-01-03T10:00:00+09:00", title: "予定" }] }, now),
    ["1/3 10:00 予定"]
  );
});

test("eventLines shows nothing when nothing is upcoming, — when null", () => {
  const now = new Date("2030-01-01T20:00:00+09:00");
  // No upcoming events: no line at all (owner's request
  // 2026-12-20), not a 予定なし placeholder.
  assert.deepEqual(eventLines({ today: [], tomorrow: [] }, now), []);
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

test("nextRefreshDate aims at the next hourly JST slot, around the clock", () => {
  const iso = (d) => d.toISOString();
  // 05:00 JST -> same day 06:00 JST
  assert.equal(iso(nextRefreshDate(new Date("2030-01-02T05:00:00+09:00"))), "2030-01-01T21:00:00.000Z");
  // 10:30 JST -> 11:00 JST
  assert.equal(iso(nextRefreshDate(new Date("2030-01-02T10:30:00+09:00"))), "2030-01-02T02:00:00.000Z");
  // 23:30 JST -> next day 00:00 JST (no night gap)
  assert.equal(iso(nextRefreshDate(new Date("2030-01-02T23:30:00+09:00"))), "2030-01-02T15:00:00.000Z");
  // 03:11 JST -> same day 04:00 JST
  assert.equal(iso(nextRefreshDate(new Date("2030-01-02T03:11:00+09:00"))), "2030-01-01T19:00:00.000Z");
});

// ------------------------------------------------------------------
// Scriptable API mocks. Drawing, the Keychain/Request/FileManager
// shell, the loader and the setup script are executed in Node with
// these mocks so every source line is covered; on the device the
// same code runs against the real Scriptable APIs. All values are
// dummy data.

class MockStack {
  constructor() {
    this.children = [];
    this.texts = [];
    this.spacers = [];
  }
  addStack() {
    const stack = new MockStack();
    this.children.push(stack);
    return stack;
  }
  addText(text) {
    const entry = { text };
    this.texts.push(entry);
    return entry;
  }
  addSpacer(size) {
    this.spacers.push(size);
  }
  layoutHorizontally() { this.layout = "horizontal"; }
  layoutVertically() { this.layout = "vertical"; }
  centerAlignContent() { this.centered = true; }
  setPadding(...args) { this.padding = args; }
  async presentMedium() { this.presented = true; }
}

class MockColor {
  constructor(value) { this.value = value; }
  static white() { return new MockColor("#ffffff"); }
  static clear() { return new MockColor("clear"); }
}

class MockSize {
  constructor(width, height) { this.width = width; this.height = height; }
}

const MockFont = {
  systemFont: (size) => ({ kind: "system", size }),
  lightSystemFont: (size) => ({ kind: "light", size }),
  mediumSystemFont: (size) => ({ kind: "medium", size }),
  boldSystemFont: (size) => ({ kind: "bold", size }),
};

function installDrawingMocks() {
  globalThis.ListWidget = MockStack;
  globalThis.Color = MockColor;
  globalThis.Font = MockFont;
  globalThis.Size = MockSize;
}

function collectTexts(stack, out = []) {
  for (const entry of stack.texts) out.push(entry.text);
  for (const child of stack.children) collectTexts(child, out);
  return out;
}

test("buildMedium draws date pill, weather, heading, eight events, cards and app pills", () => {
  installDrawingMocks();
  const now = new Date("2030-01-01T09:00:00+09:00");
  const data = {
    ...DUMMY,
    events: {
      today: [10, 11, 12, 13, 14, 15, 16, 17, 18].map((h) => ({
        start: `2030-01-01T${h}:00:00+09:00`, title: `予定${h}`,
      })),
      tomorrow: [],
    },
  };
  const widget = buildMedium(data, now, "");
  const texts = collectTexts(widget);
  assert.ok(texts.includes("☁️"), "weather icon shown");
  assert.ok(texts.includes("5°/12°"), "min/max temperature shown");
  assert.ok(texts.includes("20%"));
  assert.ok(texts.includes("予定"), "events heading shown");
  assert.ok(!texts.includes("08"), "no shown event count in heading");
  for (const h of [10, 11, 12, 13, 14, 15, 16, 17]) {
    assert.ok(texts.some((t) => t.includes(`予定${h}`)), `event ${h} shown`);
  }
  assert.ok(!texts.some((t) => t.includes("予定18")), "ninth event dropped");
  for (const expected of ["資産", "-0.2%", "フォロワー数", "-3", "睡眠", "6:00", "歩数", "12,345歩", "1/1", "5", "✦", "●", "✳"]) {
    assert.ok(texts.includes(expected), `${expected} shown`);
  }
  // No clock mark: the counts are reader unread, not trailing
  // 24h reactions, and no "24時間の反応" wording anywhere.
  assert.equal(texts.filter((t) => t === "◷").length, 0);
  assert.ok(!texts.some((t) => t.includes("24時間")), "no 24h wording");
  assert.equal(widget.url, CALENDAR_URL);
  assert.ok(widget.refreshAfterDate instanceof Date);
  // The drawn padding is the checked LAYOUT padding, not a
  // separate literal that could drift from the budget test.
  assert.deepEqual(widget.padding, [12, 14, 10, 14]);
  assert.equal(widget.backgroundColor.value, THEME.background);
  const widths = [];
  const collectWidths = (stack) => {
    if (stack.size) widths.push(stack.size.width);
    for (const child of stack.children) collectWidths(child);
  };
  collectWidths(widget);
  // Right column, fallback SNS pill and both cards are the
  // fixed right-column width; card halves are fixed too.
  assert.equal(widths.filter((w) => w === LAYOUT.rightColumnWidth).length, 4);
  assert.equal(widths.filter((w) => w === LAYOUT.followerCellWidth).length, 5);
  assert.equal(widths.filter((w) => w === LAYOUT.datePillWidth).length, 1);
  assert.equal(widths.filter((w) => w === LAYOUT.appPillWidth).length, 3);
  // Without the per-SNS split, the fallback badge pill keeps
  // its /reader tap target.
  const wideUrls = [];
  const collectWideUrls = (stack) => {
    if (stack.size && stack.size.width === LAYOUT.rightColumnWidth) {
      wideUrls.push(stack.url);
    }
    for (const child of stack.children) collectWideUrls(child);
  };
  collectWideUrls(widget);
  assert.ok(wideUrls.includes("https://freddiefujiwara.com/reader"));
  assert.ok(wideUrls.includes("x-apple-health://"), "sleep card opens Health");
  // The left column is fixed-width too, so long event titles
  // cannot push the cards past the edge.
  assert.equal(widths.filter((w) => w === LAYOUT.leftColumnWidth).length, 1);
  // Each AI app pill centres its icon with a flexible spacer
  // on both sides.
  const appPills = [];
  const collectAppPills = (stack) => {
    if (stack.size && stack.size.width === LAYOUT.appPillWidth) {
      appPills.push(stack);
    }
    for (const child of stack.children) collectAppPills(child);
  };
  collectAppPills(widget);
  assert.equal(appPills.length, 3);
  for (const pill of appPills) {
    assert.equal(pill.layout, "horizontal");
    assert.equal(pill.centered, true);
    assert.deepEqual(pill.spacers, [undefined, undefined]);
  }
});

test("buildMedium shows no event line at all when there are no events", () => {
  installDrawingMocks();
  const now = new Date("2030-01-01T20:00:00+09:00");
  const data = { ...DUMMY, events: { today: [], tomorrow: [] } };
  const texts = collectTexts(buildMedium(data, now, ""));
  assert.ok(!texts.includes("予定なし"), "no 予定なし placeholder");
  assert.ok(!texts.includes("予定"), "no heading without events");
  assert.ok(texts.includes("12,345歩"), "previous-day steps shown");
});

test("buildMedium with empty data and a cache label still draws", () => {
  installDrawingMocks();
  const now = new Date("2030-01-01T09:00:00+09:00");
  const widget = buildMedium(EMPTY_DATA, now, "1/1 8:00時点");
  const texts = collectTexts(widget);
  // No cache date/time beside the weather (owner's request
  // 2026-12-20); it also squeezed the temperature out.
  assert.ok(!texts.some((t) => t.includes("1/1 8:00時点")), "no cache label in medium");
  assert.ok(texts.includes("—"));
  assert.ok(!texts.includes("📈"));
  // Muted badge for an unknown SNS unread count.
  assert.ok(texts.includes("—"));
});

test("buildMedium draws per-SNS icon badges when the split exists", () => {
  installDrawingMocks();
  const now = new Date("2030-01-01T09:00:00+09:00");
  const data = {
    ...DUMMY,
    reader: {
      ...DUMMY.reader,
      snsUnreadBySns: { x: 2, instagram: 1, threads: 2 },
    },
  };
  const widget = buildMedium(data, now, "");
  const texts = collectTexts(widget);
  for (const expected of ["𝕏", "◎", "@", "2", "1"]) {
    assert.ok(texts.includes(expected), `${expected} shown`);
  }
  // No clock marks on the unread badges.
  assert.equal(texts.filter((t) => t === "◷").length, 0);
  assert.ok(!texts.some((t) => t.includes("24時間")), "no 24h wording");
  // Each SNS pill is fixed-width with no flexible spacers
  // inside it, and opens its own app.
  const snsPills = [];
  const collectSnsPills = (stack) => {
    if (stack.size && stack.size.width === LAYOUT.snsPillWidth &&
        ["twitter://timeline", "instagram://", "barcelona://mainfeed"].includes(stack.url)) {
      snsPills.push(stack);
    }
    for (const child of stack.children) collectSnsPills(child);
  };
  collectSnsPills(widget);
  assert.equal(snsPills.length, 3);
  assert.deepEqual(
    snsPills.map((pill) => pill.url),
    ["twitter://timeline", "instagram://", "barcelona://mainfeed"]
  );
  // Positive counts get the dark-red pill, zero the card pill
  // (x=2 and threads=2 positive, instagram=1 positive here).
  for (const pill of snsPills) {
    assert.equal(pill.backgroundColor.value, THEME.snsPositive);
    assert.ok(!pill.spacers.includes(undefined), "no flexible spacer in SNS pill");
  }
  // No wide fallback pill / /reader link behind the SNS pills.
  const wideUrls = [];
  const collectWideUrls = (stack) => {
    if (stack.size && stack.size.width === LAYOUT.rightColumnWidth) {
      wideUrls.push(stack.url);
    }
    for (const child of stack.children) collectWideUrls(child);
  };
  collectWideUrls(widget);
  assert.ok(!wideUrls.includes("https://freddiefujiwara.com/reader"),
    "no /reader fallback behind the SNS pills");
  // A zero count gets the muted card pill instead.
  const zeroWidget = buildMedium(
    { ...DUMMY, reader: { snsUnreadBySns: { x: 0, instagram: 0, threads: 0 } } },
    now, ""
  );
  const zeroPills = [];
  const collectZero = (stack) => {
    if (stack.size && stack.size.width === LAYOUT.snsPillWidth &&
        ["twitter://timeline", "instagram://", "barcelona://mainfeed"].includes(stack.url)) {
      zeroPills.push(stack);
    }
    for (const child of stack.children) collectZero(child);
  };
  collectZero(zeroWidget);
  assert.equal(zeroPills.length, 3);
  for (const pill of zeroPills) {
    assert.equal(pill.backgroundColor.value, THEME.card);
  }
});

test("buildSmall draws date, weather and the numbers line", () => {
  installDrawingMocks();
  const now = new Date("2030-01-01T09:00:00+09:00");
  const widget = buildSmall(DUMMY, now, "");
  const texts = collectTexts(widget);
  assert.ok(texts.includes("☁️ 5°/12° 20%"));
  assert.ok(texts.some((t) => t.startsWith("-0.2%")));
  assert.equal(widget.url, WEATHER_URL);
  assert.deepEqual(widget.padding, [14, 16, 14, 16]);
  const labelled = buildSmall(EMPTY_DATA, now, "未取得");
  assert.ok(collectTexts(labelled)[0].includes("未取得"));
});

test("addText applies weight, colour and single-line limits", () => {
  installDrawingMocks();
  const parent = new MockStack();
  const light = addText(parent, "a", 10, "#ffffff", "light");
  const medium = addText(parent, "b", 10, "#ffffff", "medium");
  const plain = addText(parent, "c", 10, "#ffffff");
  assert.equal(light.font.kind, "light");
  assert.equal(medium.font.kind, "medium");
  assert.equal(plain.font.kind, "system");
  assert.equal(plain.textColor.value, "#ffffff");
  assert.equal(plain.lineLimit, 1);
  assert.equal(plain.minimumScaleFactor, 0.7);
});

test("addBadge sizes the pill to the text and greys muted badges", () => {
  installDrawingMocks();
  const parent = new MockStack();
  const red = addBadge(parent, { text: "5", muted: false });
  assert.equal(red.backgroundColor.value, BADGE.color);
  assert.equal(red.size.width, BADGE.size);
  const grey = addBadge(parent, { text: "99+", muted: true });
  assert.equal(grey.backgroundColor.value, BADGE.mutedColor);
  assert.ok(grey.size.width > BADGE.size);
  const fromString = addBadge(parent, "12");
  assert.equal(fromString.backgroundColor.value, BADGE.color);
  assert.ok(fromString.size.width > BADGE.size);
  // The widest fallback badge ("99+") fits the wide SNS pill
  // and carries no clock mark.
  const widest = addBadge(
    parent, { text: "99+", muted: false },
    20, FONT.snsCount, LAYOUT.badgeExtraCharWidth
  );
  assert.ok(widest.size.width <= LAYOUT.rightColumnWidth);
  assert.ok(!collectTexts(widest).includes("◷"));
});

test("addCard and addDivider draw the card chrome", () => {
  installDrawingMocks();
  const parent = new MockStack();
  const card = addCard(parent, 100, 26);
  assert.equal(card.backgroundColor.value, THEME.card);
  assert.equal(card.borderColor.value, THEME.cardBorder);
  assert.equal(card.borderWidth, 1);
  assert.equal(card.cornerRadius, 13);
  assert.equal(card.size.width, 100);
  const tall = addCard(parent, 100, 0, THEME.snsPositive, THEME.snsPositiveBorder);
  assert.equal(tall.backgroundColor.value, THEME.snsPositive);
  assert.equal(tall.cornerRadius, 14);
  const divider = addDivider(parent, 24);
  assert.equal(divider.backgroundColor.value, THEME.cardBorder);
  assert.equal(divider.size.width, LAYOUT.dividerWidth);
  assert.equal(divider.size.height, 24);
});

test("headerLine appends the label only when present", () => {
  const now = new Date(2026, 11, 17);
  assert.equal(headerLine(now, ""), "THU 17");
  assert.equal(headerLine(now, "未取得"), "THU 17 ・ 未取得");
});

test("pure logic branch edges", () => {
  // Non-object sections and empty weather fields.
  assert.equal(weatherLine({ weather: "x" }), "—");
  assert.equal(weatherLine({ weather: { summary: "" } }), "—");
  assert.equal(weatherLine({ weather: { icon: "", tempMin: 1, tempMax: 2, precipChance: 3 } }), "— 1°/2° 3%");
  // Invalid event starts and missing titles.
  const now = new Date("2030-01-01T09:00:00+09:00");
  assert.deepEqual(
    eventLines({ today: [{ start: "junk", title: "x" }, { start: "2030-01-01T10:00:00+09:00" }, null], tomorrow: null }, now),
    ["10:00 "]
  );
  assert.deepEqual(eventLines({ today: null, tomorrow: [] }, now), []);
  // Explicit limit.
  const many = {
    today: [10, 11, 12].map((h) => ({ start: `2030-01-01T${h}:00:00+09:00`, title: "x" })),
    tomorrow: [],
  };
  assert.equal(eventLines(many, now, 2).length, 2);
  // Cache without a timestamp falls back to a generic label.
  const noTime = { ...DUMMY, generatedAt: "junk" };
  assert.equal(resolveDisplayData(null, noTime).label, "キャッシュ表示");
  assert.equal(generatedAtLabel({ generatedAt: "junk" }), null);
  assert.equal(parseCachedPayload(42), null);
  assert.equal(isValidPayload({ ok: true }), true);
  // apiUrl default timestamp.
  assert.ok(apiUrl("dummy").includes("token=dummy&t="));
});

// --- Keychain / FileManager / Request shell, via globals. ---

function mockFileManager({ exists = false, content = "", readThrows = false, writeThrows = false } = {}) {
  const fm = {
    written: null,
    cacheDirectory: () => "/cache",
    joinPath: (a, b) => `${a}/${b}`,
    fileExists: () => exists,
    readString: () => {
      if (readThrows) throw new Error("read failed");
      return content;
    },
    writeString: (path, text) => {
      if (writeThrows) throw new Error("write failed");
      fm.written = { path, text };
    },
  };
  return fm;
}

test("cachePath joins the cache directory and file name", () => {
  assert.equal(cachePath(mockFileManager()), "/cache/statusboard-last.json");
});

test("readCache returns the parsed payload, or null on any problem", async () => {
  globalThis.FileManager = { local: () => mockFileManager({ exists: true, content: JSON.stringify(DUMMY) }) };
  assert.deepEqual(await readCache(), DUMMY);
  globalThis.FileManager = { local: () => mockFileManager({ exists: false }) };
  assert.equal(await readCache(), null);
  globalThis.FileManager = { local: () => mockFileManager({ exists: true, content: "{junk" }) };
  assert.equal(await readCache(), null);
  globalThis.FileManager = { local: () => mockFileManager({ exists: true, readThrows: true }) };
  assert.equal(await readCache(), null);
  globalThis.FileManager = { local: () => { throw new Error("no fm"); } };
  assert.equal(await readCache(), null);
});

test("writeCache stores JSON and swallows write failures", () => {
  const fm = mockFileManager();
  globalThis.FileManager = { local: () => fm };
  writeCache(DUMMY);
  assert.equal(fm.written.path, "/cache/statusboard-last.json");
  assert.deepEqual(JSON.parse(fm.written.text), DUMMY);
  globalThis.FileManager = { local: () => mockFileManager({ writeThrows: true }) };
  writeCache(DUMMY); // must not throw
});

test("readToken trims, and returns null when missing or broken", () => {
  globalThis.Keychain = { contains: () => true, get: () => "  dummy-token  " };
  assert.equal(readToken(), "dummy-token");
  globalThis.Keychain = { contains: () => false, get: () => "x" };
  assert.equal(readToken(), null);
  globalThis.Keychain = { contains: () => true, get: () => "   " };
  assert.equal(readToken(), null);
  globalThis.Keychain = { contains: () => true, get: () => 42 };
  assert.equal(readToken(), null);
  globalThis.Keychain = { contains: () => { throw new Error("locked"); } };
  assert.equal(readToken(), null);
});

test("loadDisplayData prefers live data and caches it", async () => {
  const fm = mockFileManager({ exists: true, content: JSON.stringify({ ...DUMMY, generatedAt: "2030-01-01T07:00:00+09:00" }) });
  globalThis.FileManager = { local: () => fm };
  globalThis.Keychain = { contains: () => true, get: () => "dummy-token" };
  globalThis.Request = class {
    constructor(url) { this.url = url; }
    async loadJSON() { return DUMMY; }
  };
  const display = await loadDisplayData();
  assert.equal(display.source, "live");
  assert.deepEqual(JSON.parse(fm.written.text), DUMMY);
});

test("loadDisplayData falls back to cache without a token or on failure", async () => {
  const cached = { ...DUMMY, generatedAt: "2030-01-01T07:00:00+09:00" };
  globalThis.FileManager = { local: () => mockFileManager({ exists: true, content: JSON.stringify(cached) }) };
  globalThis.Keychain = { contains: () => false, get: () => null };
  assert.equal((await loadDisplayData()).source, "cache");

  globalThis.Keychain = { contains: () => true, get: () => "dummy-token" };
  globalThis.Request = class { async loadJSON() { throw new Error("offline"); } };
  assert.equal((await loadDisplayData()).source, "cache");

  globalThis.Request = class { async loadJSON() { return { ok: false }; } };
  assert.equal((await loadDisplayData()).source, "cache");
});

test("loadDisplayData with no token and no cache is empty", async () => {
  globalThis.FileManager = { local: () => mockFileManager({ exists: false }) };
  globalThis.Keychain = { contains: () => false, get: () => null };
  const display = await loadDisplayData();
  assert.equal(display.source, "empty");
  assert.equal(display.label, "未取得");
});

// --- The Scriptable entry point (config/Script globals present). ---

async function runWidgetEntry({ family, runsInWidget, token, fetched, cacheContent }) {
  installDrawingMocks();
  const fm = mockFileManager({
    exists: cacheContent !== null,
    content: cacheContent || "",
  });
  globalThis.FileManager = { local: () => fm };
  globalThis.Keychain = {
    contains: () => token !== null,
    get: () => token,
  };
  globalThis.Request = class {
    constructor(url) { this.url = url; }
    async loadJSON() {
      if (fetched instanceof Error) throw fetched;
      return fetched;
    }
  };
  const seen = { widget: null, completed: false };
  globalThis.config = { widgetFamily: family, runsInWidget };
  globalThis.Script = {
    setWidget: (w) => { seen.widget = w; },
    complete: () => { seen.completed = true; },
  };
  const path = require.resolve("../StatusBoard.js");
  delete require.cache[path];
  try {
    require("../StatusBoard.js");
    // Let the entry-point IIFE settle.
    for (let i = 0; i < 10 && !seen.completed; i++) {
      await new Promise((resolve) => setImmediate(resolve));
    }
  } finally {
    delete globalThis.config;
    delete globalThis.Script;
    delete require.cache[path];
  }
  return seen;
}

test("entry point sets a small widget from live data", async () => {
  const seen = await runWidgetEntry({
    family: "small", runsInWidget: true, token: "dummy-token",
    fetched: DUMMY, cacheContent: null,
  });
  assert.ok(seen.widget);
  assert.equal(seen.completed, true);
});

test("entry point sets a medium widget from cache without a token", async () => {
  const seen = await runWidgetEntry({
    family: "medium", runsInWidget: true, token: null,
    fetched: null, cacheContent: JSON.stringify(DUMMY),
  });
  assert.ok(seen.widget);
  assert.equal(seen.completed, true);
});

test("entry point presents medium in the app when fetch fails", async () => {
  const seen = await runWidgetEntry({
    family: "medium", runsInWidget: false, token: "dummy-token",
    fetched: new Error("offline"), cacheContent: null,
  });
  assert.equal(seen.widget, null);
  assert.equal(seen.completed, true);
});

// --- Loader and setup scripts, executed with mocks via vm. ---

function runScriptableFile(relativePath, sandbox) {
  const url = new URL(relativePath, import.meta.url);
  const code = readFileSync(url, "utf8");
  // Top-level await: wrap in an async function, as Scriptable does.
  const wrapped = `(async () => {\n${code}\n})()`;
  return vm.runInNewContext(wrapped, sandbox, {
    filename: fileURLToPath(url),
  });
}

function loaderSandbox({ loadString, cacheExists, downloaded, runsInWidget }) {
  const seen = { imported: null, widget: null, completed: false, written: null, downloadedPath: null };
  const fm = {
    documentsDirectory: () => "/docs",
    joinPath: (a, b) => `${a}/${b}`,
    writeString: (path, text) => { seen.written = { path, text }; },
    fileExists: () => cacheExists,
    isFileDownloaded: () => downloaded,
    downloadFileFromiCloud: async (path) => { seen.downloadedPath = path; },
  };
  const sandbox = {
    console,
    Request: class {
      constructor(url) { this.url = url; }
      async loadString() { return loadString(this); }
    },
    FileManager: { iCloud: () => fm },
    ListWidget: MockStack,
    Color: MockColor,
    Font: MockFont,
    Size: MockSize,
    config: { runsInWidget },
    Script: {
      setWidget: (w) => { seen.widget = w; },
      complete: () => { seen.completed = true; },
    },
    importModule: (name) => { seen.imported = name; },
  };
  return { sandbox, seen };
}

test("loader downloads, caches and imports the latest code", async () => {
  const { sandbox, seen } = loaderSandbox({
    loadString: () => "// StatusBoard dummy code",
    cacheExists: false, downloaded: true, runsInWidget: true,
  });
  await runScriptableFile("../StatusBoardLoader.js", sandbox);
  assert.equal(seen.imported, "StatusBoardCached");
  assert.equal(seen.written.path, "/docs/StatusBoardCached.js");
  assert.ok(seen.written.text.includes("StatusBoard"));
});

test("loader falls back to a not-yet-downloaded cache file", async () => {
  const { sandbox, seen } = loaderSandbox({
    loadString: () => { throw new Error("offline"); },
    cacheExists: true, downloaded: false, runsInWidget: true,
  });
  await runScriptableFile("../StatusBoardLoader.js", sandbox);
  assert.equal(seen.downloadedPath, "/docs/StatusBoardCached.js");
  assert.equal(seen.imported, "StatusBoardCached");
});

test("loader falls back to a downloaded cache on unexpected responses", async () => {
  for (const bad of ["", "no marker here", null]) {
    const { sandbox, seen } = loaderSandbox({
      loadString: () => bad,
      cacheExists: true, downloaded: true, runsInWidget: true,
    });
    await runScriptableFile("../StatusBoardLoader.js", sandbox);
    assert.equal(seen.imported, "StatusBoardCached");
    assert.equal(seen.downloadedPath, null);
  }
});

test("loader shows an error widget when there is no cache", async () => {
  const inWidget = loaderSandbox({
    loadString: () => { throw new Error("offline"); },
    cacheExists: false, downloaded: true, runsInWidget: true,
  });
  await runScriptableFile("../StatusBoardLoader.js", inWidget.sandbox);
  assert.ok(inWidget.seen.widget);
  assert.equal(inWidget.seen.completed, true);
  assert.ok(collectTexts(inWidget.seen.widget).includes("StatusBoard"));

  const inApp = loaderSandbox({
    loadString: () => { throw new Error("offline"); },
    cacheExists: false, downloaded: true, runsInWidget: false,
  });
  await runScriptableFile("../StatusBoardLoader.js", inApp.sandbox);
  assert.equal(inApp.seen.widget, null);
  assert.equal(inApp.seen.completed, true);
});

function setupSandbox({ alreadySet, choices, fieldValue }) {
  const seen = { alerts: [], saved: null, completed: false };
  const queue = [...choices];
  class MockAlert {
    constructor() {
      this.actions = [];
      this.cancelActions = [];
      seen.alerts.push(this);
    }
    addTextField(placeholder) { this.placeholder = placeholder; }
    addAction(title) { this.actions.push(title); }
    addCancelAction(title) { this.cancelActions.push(title); }
    async presentAlert() { return queue.shift(); }
    textFieldValue() { return fieldValue; }
  }
  const sandbox = {
    console,
    Alert: MockAlert,
    Keychain: {
      contains: () => alreadySet,
      set: (key, value) => { seen.saved = { key, value }; },
    },
    Script: { complete: () => { seen.completed = true; } },
  };
  return { sandbox, seen };
}

test("setup saves a pasted token, trimmed, overwriting the old one", async () => {
  const { sandbox, seen } = setupSandbox({
    alreadySet: true, choices: [0, 0], fieldValue: "  dummy-token  ",
  });
  await runScriptableFile("../StatusBoardSetup.js", sandbox);
  assert.deepEqual(seen.saved, { key: "STATUSBOARD_TOKEN", value: "dummy-token" });
  assert.ok(seen.alerts[0].message.includes("保存済み"));
  assert.equal(seen.alerts[1].title, "保存しました");
  assert.equal(seen.completed, true);
});

test("setup does nothing when cancelled", async () => {
  const { sandbox, seen } = setupSandbox({
    alreadySet: false, choices: [-1], fieldValue: "dummy-token",
  });
  await runScriptableFile("../StatusBoardSetup.js", sandbox);
  assert.equal(seen.saved, null);
  assert.equal(seen.alerts.length, 1);
  assert.ok(seen.alerts[0].message.includes("貼り付けて"));
  assert.equal(seen.completed, true);
});

test("setup refuses an empty token", async () => {
  for (const fieldValue of ["", "   ", null]) {
    const { sandbox, seen } = setupSandbox({
      alreadySet: false, choices: [0, 0], fieldValue,
    });
    await runScriptableFile("../StatusBoardSetup.js", sandbox);
    assert.equal(seen.saved, null);
    assert.equal(seen.alerts[1].title, "保存しませんでした");
    assert.equal(seen.completed, true);
  }
});

test("more branch edges in pure logic and drawing", () => {
  installDrawingMocks();
  const now = new Date("2030-01-01T09:00:00+09:00");
  // Weather with non-string icon / summary and one-sided temps.
  assert.equal(
    weatherLine({ weather: { icon: 42, tempMin: 1, tempMax: null, precipChance: 0 } }),
    "— 1°/— 0%"
  );
  assert.equal(weatherLine({ weather: { summary: 42 } }), "—");
  assert.equal(
    weatherLine({ weather: { icon: "☀️", tempMin: null, tempMax: null, precipChance: 10 } }),
    "☀️ —/— 10%"
  );
  // Drawing with null data entirely.
  assert.ok(collectTexts(buildMedium(null, now, "")).includes("—"));
  assert.ok(collectTexts(buildSmall(null, now, "")).some((t) => t.includes("SNS —")));
  // Payload / cache edges.
  assert.equal(isValidPayload(42), false);
  assert.equal(parseCachedPayload(undefined), null);
  assert.equal(generatedAtLabel(undefined), null);
  assert.equal(resolveDisplayData({ ok: false }, { ok: false }).source, "empty");
});

test("loadDisplayData survives a cache write failure on live data", async () => {
  globalThis.FileManager = {
    local: () => mockFileManager({ exists: false, writeThrows: true }),
  };
  globalThis.Keychain = { contains: () => true, get: () => "dummy-token" };
  globalThis.Request = class { async loadJSON() { return DUMMY; } };
  assert.equal((await loadDisplayData()).source, "live");
});

