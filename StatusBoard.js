// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: deep-gray; icon-glyph: magic;
// StatusBoard — real data from the statusboard-gas aggregate API.
// Layout A (information first):
//   Medium left top    = date / weather icon / min-max temp / rain
//     chance, tapping through to the Yahoo! Weather app.
//   Medium left bottom = upcoming events (starting at or after
//     now, through the next 30 days, nearest first, eight lines
//     as before, no heading so one more line fits), tapping
//     through to
//     Google Calendar. Tomorrow reads 明日, later days carry
//     their date. Shown only when there is an upcoming
//     event: with none, no line at all (owner's request
//     2026-12-20, replacing the old 予定なし line).
//   Medium right top = 2x2 grid, each cell taps through to its app:
//     asset delta -> /asset       SNS unread -> each SNS app
//     followers delta -> /social  sleep           -> Health app
//     (the SNS unread fallback total badge taps through to /reader)
//     No icons or labels at all (owner's choice 2026-12-19):
//     the numbers alone, as large as the cells allow. Sleep is
//     the one exception: it reads as hours:minutes ("6:01", to
//     compare directly with the Health app) with its wake date
//     ("12/18") in small type under it, because without the
//     date it was compared against the wrong day (2026-12-19).
//     The previous day's step count sits beside the sleep
//     time on the same line ("7:39 · 12,345歩", owner's
//     request 2026-12-20), with the shared date in small type
//     under them; when the dates differ, both are labelled
//     under the line so neither value is misdated.
//     The
//     SNS cell shows per-SNS icon + unread count badges
//     (X / Instagram / Threads): the unread counts the owner
//     sees in /reader (reader.snsUnreadBySns, the five 個人
//     notification feeds split by service), red when positive,
//     grey "0" at zero, grey "—" when unknown. Until reader-gas
//     serves the split, it falls back to the single total badge
//     (reader.snsUnread). This replaced the trailing-24h
//     reaction badges (and their clock mark) on 2026-12-20:
//     the owner chose the reader's unread counts, which know
//     read from unread, over reaction counts, which do not.
//   Medium right bottom = Gemini / Dot / Claude duet icons only
//     (no names); each icon opens its app (see APP_LINKS).
//   Small = date / weather / one numbers line.
//
// Data: one GET to the statusboard-gas /exec endpoint below, with
// the token read from the Scriptable Keychain (key
// STATUSBOARD_TOKEN, saved once by StatusBoardSetup.js). The token
// itself is never in this repository. The last successful JSON is
// cached on-device only; when the token is missing or the fetch
// fails, the cached copy is shown with its generatedAt time, and
// with no cache every item reads "—". A null section (source not
// wired up yet, or that source failed) also reads "—".
// Pure logic (formatting, fallback choice) is exported for Node
// tests. Drawing and the Keychain/Request/FileManager shell are
// exported too and tested in Node with Scriptable API mocks;
// on the device they run inside Scriptable.

const API_URL =
  "https://script.google.com/macros/s/AKfycbyngGfs0vCjwhU-v6EALKaU-HAoQA4CQl5EzwGyXS-fd_sMKpwPj-XtRmyfCHJldHwYfQ/exec";
const KEYCHAIN_KEY = "STATUSBOARD_TOKEN";
const CACHE_FILE = "statusboard-last.json";

// Shown when there is no live data and no cache: every section is
// null, so every item renders as "—" (events included).
const EMPTY_DATA = {
  weather: null,
  events: null,
  health: null,
  asset: null,
  tasks: null,
  reader: null,
  gmail: null,
  social: null,
  ai: null,
  alarm: null,
};

// Tap targets for the app row. URL schemes checked on the web
// 2026-12-17; none of them is officially documented, so any of them
// may stop working after an app update:
// - Gemini: googlegemini:// was reported to open the standalone
//   Gemini app. It did not open anything on the owner's device
//   because the Gemini app itself was uninstalled (found
//   2026-12-17). The app has been reinstalled; verify on device
//   that the scheme opens it.
// - Dot: Dot lives inside the ChatGPT app; chatgpt:// opens that app
//   (not Dot directly).
// - Claude duet: a separate standalone app from Claude itself.
//   hatch:// opens Muse, not Claude duet (confirmed on device
//   2026-12-17), and no dedicated URL scheme for Claude duet was
//   found in official documentation. https://claude.ai/duet is
//   used instead: it may open the app via universal link, and
//   otherwise opens the web version. Verify on device.
// The symbols are plain text glyphs so they render reliably in
// Scriptable and the three items stay visually distinct.
const APP_LINKS = [
  { name: "Gemini", icon: "✦", color: "#a78bfa", url: "googlegemini://" },
  { name: "Dot", icon: "●", color: "#f5f5f7", url: "chatgpt://" },
  { name: "Claude duet", icon: "✳", color: "#ff8c42", url: "https://claude.ai/duet" },
];

// The label shown for one item in the bottom-right icon row:
// the icon only, no name (owner's choice 2026-12-18, so the
// icons themselves can be as large as the row allows).
function appIconLabel(app) {
  return app.icon;
}

// Font sizes. Everything except the individual event lines is
// as large as the medium widget allows without clipping
// (owner's request 2026-12-18); event lines are 11 so eight
// of them fit (owner's request 2026-12-20: show as many
// events as possible). The right-top numbers went 30 -> 40
// on 2026-12-19 when their icons were dropped too, leaving the
// numbers alone in each cell; the columns widened with them
// and the badge grew to match, so the right side has no gaps.
const FONT = {
  date: 16,
  weather: 26,
  eventLine: 11,
  cellValue: 40,
  // Sleep and steps share one line, so neither can stay at
  // 40: sleep leads at 27, steps follow at 14.
  sleepValue: 27,
  stepsValue: 14,
  cellSubtext: 11,
  snsIcon: 15,
  appIcon: 44,
  smallDate: 14,
  smallWeather: 26,
  smallLine: 16,
};

// Layout constants, kept in one place so the tests can check the
// geometry budget (padding minimums, column widths, event lines)
// without a device. The medium padding was 10/12/10/12 until
// 2026-12-19, when the owner's screenshot showed the "S" of
// "SAT 19" clipped by the widget's rounded top-left corner:
// top/left padding is now 14/16, paid for by a smaller bottom
// padding, a narrower column spacer and a tighter weather/events
// gap, so the right side keeps its no-gap fill. The reference
// size is the assumed medium widget size the budget is checked
// against in tests; it is an assumption, not a device guarantee.
// On 2026-12-19 the owner's screenshot showed the Threads badge
// clipped at the right edge: the left column and the per-SNS
// columns had no fixed width, and the flexible spacers inside
// each SNS column let the three columns expand past their cell,
// pushing the last badge out of the widget. Both columns are
// now fixed-width, the SNS badge shrank a little, and the width
// budget is checked against a narrower 364pt reference, with a
// flexible spacer between the left column and the grid absorbing
// any extra width on wider devices so the grid stays anchored
// to the right padding edge.
const LAYOUT = {
  referenceMedium: { width: 364, height: 182 },
  mediumPadding: { top: 14, left: 16, bottom: 8, right: 12 },
  smallPadding: { top: 14, left: 16, bottom: 14, right: 16 },
  columnSpacer: 4,
  leftColumnWidth: 136,
  gridColumnWidth: 94,
  // The bottom grid row trades width: followers rarely need
  // more than "+16", while sleep + steps side by side do.
  // 70 + 6 + 118 keeps the row the same total width.
  followerCellWidth: 70,
  sleepCellWidth: 118,
  sleepStepsGap: 4,
  gridColumnGap: 6,
  // Between the two grid rows only (not after the second row).
  // 6 -> 3 on 2026-12-19 to pay for the sleep date line under
  // the sleep number without shrinking the 40pt numbers.
  gridRowGap: 3,
  badgeCellSpacer: 3,
  badgeExtraCharWidth: 7,
  // Per-SNS unread badges. The clock mark the trailing-24h
  // reaction badges carried is gone (2026-12-20: the counts are
  // reader unread now), so the badge is back to its pre-clock
  // size (19, font 13); the widest badge ("99+") still fits its
  // fixed 30pt column.
  snsBadgeSize: 19,
  snsBadgeFont: 13,
  snsBadgeExtraCharWidth: 3,
  snsColumnWidth: 30,
  snsColumnGap: 2,
  headerWeatherGap: 4,
  weatherEventsGap: 4,
  eventLimit: 8,
  eventLineGap: 0,
  textMinimumScaleFactor: 0.7,
  smallHeaderGap: 4,
  smallWeatherGap: 6,
};

// Yahoo! Weather app URL scheme (unofficial; verify on device).
const WEATHER_URL = "yjweather://";
const CALENDAR_URL = "googlecalendar://";
// Apple Health app URL scheme (unofficial; verify on device).
const HEALTH_URL = "x-apple-health://";

function headerText(date) {
  const dow = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"][date.getDay()];
  return `${dow} ${date.getDate()}`;
}

function isNum(value) {
  return typeof value === "number" && isFinite(value);
}

function section(data, name) {
  const value = data && data[name];
  return value && typeof value === "object" ? value : null;
}

// "+0.4%" / "-0.2%" / "0.0%", or "—" when the value is missing.
function formatSignedPercent(value) {
  if (!isNum(value)) return "—";
  const sign = value > 0 ? "+" : "";
  return `${sign}${value.toFixed(1)}%`;
}

// "+12" / "-3" / "0", or "—" when the value is missing.
function formatSignedCount(value) {
  if (!isNum(value)) return "—";
  const rounded = Math.round(value);
  return rounded > 0 ? `+${rounded}` : `${rounded}`;
}

// Sleep minutes as hours:minutes ("6:01"), matching how the
// Health app shows it, or "—" when missing. Rounded to the
// nearest minute first so 361 minutes reads "6:01", not "6:1".
function formatSleep(sleepMinutes) {
  if (!isNum(sleepMinutes) || sleepMinutes < 0) return "—";
  const total = Math.round(sleepMinutes);
  const minutes = String(total % 60).padStart(2, "0");
  return `${Math.floor(total / 60)}:${minutes}`;
}

// The sleep wake date ("2026-12-18") as a short "12/18" label
// shown under the sleep number, or null when there is no usable
// date (missing, not a string, or out of range).
function sleepDateLabel(sleepAsOf) {
  if (typeof sleepAsOf !== "string") return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(sleepAsOf);
  if (!match) return null;
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return `${month}/${day}`;
}

// Previous-day steps as "12,345歩", or null when missing or
// negative. Thousands separators match how the count is read
// elsewhere; the 歩 suffix is what tells it apart from the
// bare numbers around it.
function formatSteps(value) {
  if (!isNum(value) || value < 0) return null;
  return `${String(Math.round(value)).replace(/\B(?=(\d{3})+(?!\d))/g, ",")}歩`;
}

// The small date line under the sleep + steps line. Same date
// (the usual morning case, sleep wake date = yesterday =
// steps date) is shown once ("12/19"); different dates are
// both labelled ("睡眠12/19 · 歩数12/18") so neither value
// is mistaken for the other day's. Either date alone stands
// by itself; neither usable means null (no line).
function sleepStepsDateText(health) {
  const sleepDate = health && formatSleep(health.sleepMinutes) !== "—"
    ? sleepDateLabel(health.sleepAsOf)
    : null;
  const steps = health ? formatSteps(health.stepsPreviousDay) : null;
  const stepsDate = steps ? sleepDateLabel(health.stepsAsOf) : null;
  if (sleepDate && stepsDate) {
    return stepsDate !== sleepDate
      ? `睡眠${sleepDate} · 歩数${stepsDate}`
      : sleepDate;
  }
  return sleepDate || stepsDate;
}

// The weather line shown at the top left: icon, min/max, rain
// chance. `weather` is the statusboard-gas shape { summary, icon,
// tempMax, tempMin, precipChance, asOf }; a null section (or one
// with nothing usable) reads "—", and individual missing fields
// read "—" in place rather than dropping the whole line.
function weatherLine(data) {
  const w = section(data, "weather");
  if (!w) return "—";
  const hasTemp = isNum(w.tempMin) || isNum(w.tempMax);
  const hasPrecip = isNum(w.precipChance);
  if (!w.icon && !hasTemp && !hasPrecip) {
    return typeof w.summary === "string" && w.summary !== "" ? w.summary : "—";
  }
  const icon = typeof w.icon === "string" && w.icon !== "" ? w.icon : "—";
  const min = isNum(w.tempMin) ? `${Math.round(w.tempMin)}°` : "—";
  const max = isNum(w.tempMax) ? `${Math.round(w.tempMax)}°` : "—";
  const precip = hasPrecip ? `${Math.round(w.precipChance)}%` : "—";
  return `${icon} ${min}/${max} ${precip}`;
}

// The event lines shown at the bottom left: events starting at
// or after `now`, nearest first, at most `limit` lines (the
// count is unchanged; only the range widened). The source is
// `events.upcoming` (now through the next 30 days) so future
// plans fill the lines even when today and tomorrow are empty
// (owner's request 2026-12-20); until calendar-gas serves it
// (`upcoming` null/absent), today + tomorrow are used as
// before. Today's events are just "H:MM title", tomorrow's are
// prefixed with 明日, and later days carry their date ("1/5
// 10:00 title") so the day is clear. A null section
// (fetch/source failure) reads "—"; an empty-but-valid section
// reads as no lines at all (owner's request 2026-12-20: show
// events only when there are any). `events` is { today:
// [{start, title}], tomorrow: [...], upcoming: [...] | null }
// with ISO start times (the statusboard-gas shape).
function eventLines(events, now, limit = LAYOUT.eventLimit) {
  if (!events || (!Array.isArray(events.today) && !Array.isArray(events.tomorrow)
      && !Array.isArray(events.upcoming))) {
    return ["—"];
  }
  const source = Array.isArray(events.upcoming)
    ? events.upcoming
    : [].concat(events.today || [], events.tomorrow || []);
  const all = source
    .map((ev) => ({ start: new Date(ev && ev.start), title: (ev && ev.title) || "" }))
    .filter((ev) => !isNaN(ev.start) && ev.start >= now)
    .sort((a, b) => a.start - b.start)
    .slice(0, limit);
  if (all.length === 0) return [];
  // Format in Asia/Tokyo (UTC+9, no DST) regardless of device zone.
  const jst = (d) => new Date(d.getTime() + 9 * 60 * 60 * 1000);
  const dayNumber = (d) => {
    const t = jst(d);
    return Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate()) / 86400000;
  };
  const todayNumber = dayNumber(now);
  return all.map((ev) => {
    const t = jst(ev.start);
    const time = `${t.getUTCHours()}:${String(t.getUTCMinutes()).padStart(2, "0")}`;
    const diff = dayNumber(ev.start) - todayNumber;
    const prefix = diff === 0 ? "" : diff === 1 ? "明日 " : `${t.getUTCMonth() + 1}/${t.getUTCDate()} `;
    return `${prefix}${time} ${ev.title}`;
  });
}

// The SNS unread cell text for the small widget: reader.snsUnread
// (the unread SNS notifications in /reader's five 個人 feeds),
// or "SNS —" when that is missing. The reader's overall unread
// count is not shown (owner's choice 2026-12-18: only the SNS
// notifications matter here).
function snsUnreadText(data) {
  const reader = section(data, "reader");
  if (reader && isNum(reader.snsUnread)) {
    return `SNS ${Math.round(reader.snsUnread)}`;
  }
  return "SNS —";
}

// The badge on the SNS cell: the total unread SNS count itself.
// Red when positive; grey "0" at zero and grey "—" when the
// count is unknown, so the cell never looks empty by accident.
// Counts above 99 read "99+" so the circle stays small. This is
// the fallback until reader-gas serves the per-SNS split.
function snsUnreadBadge(data) {
  const reader = section(data, "reader");
  if (!reader || !isNum(reader.snsUnread)) return { text: "—", muted: true };
  const count = Math.round(reader.snsUnread);
  if (count <= 0) return { text: "0", muted: true };
  return { text: count > 99 ? "99+" : String(count), muted: false };
}

// Per-SNS unread badges: X / Instagram / Threads icon + count.
// Icons are plain glyphs (𝕏 / ◎ / @) so they render reliably in
// Scriptable without image assets. Counts come from
// reader.snsUnreadBySns (reader-gas split of the five 個人
// feeds: X freddie/anemone notifications, Instagram comments
// and DM, Threads replies — unread in /reader, checked against
// the synced read state). Returns null when the split is absent
// (older reader-gas), so the cell can fall back to the single
// total badge.
// Each column taps through to its own app (owner's request
// 2026-12-19). URL schemes checked on the web 2026-12-19; none
// is officially documented, so any may stop working after an
// app update — verify on device:
// - X: the app kept the twitter:// scheme after the rename;
//   twitter://timeline is reported to open the home timeline.
// - Instagram: instagram:// is reported to open the app.
// - Threads: barcelona://mainfeed is the al:ios:url Threads'
//   own site publishes in its page metadata.
const SNS_UNREAD_ICONS = [
  { key: "x", icon: "𝕏", color: "#f5f5f7", url: "twitter://timeline" },
  { key: "instagram", icon: "◎", color: "#ff375f", url: "instagram://" },
  { key: "threads", icon: "@", color: "#f5f5f7", url: "barcelona://mainfeed" },
];
function snsUnreadBadges(data) {
  const reader = section(data, "reader");
  const split = reader && reader.snsUnreadBySns;
  if (!split || typeof split !== "object") return null;
  return SNS_UNREAD_ICONS.map((sns) => {
    const value = split[sns.key];
    if (!isNum(value)) {
      return { key: sns.key, icon: sns.icon, color: sns.color, url: sns.url, text: "—", muted: true };
    }
    const count = Math.round(value);
    return {
      key: sns.key, icon: sns.icon, color: sns.color, url: sns.url,
      text: count <= 0 ? "0" : count > 99 ? "99+" : String(count),
      muted: count <= 0,
    };
  });
}

// The 2x2 grid at the top right of the medium widget.
// Returns two rows of two cells; each cell is { text, url } and
// tapping the cell opens url. Null sections read "—". Asset,
// followers and sleep are the bare number, with no icon or
// text label; the sleep cell also carries `sideText`, the
// previous day's steps beside the sleep time, and `subtext`,
// the date line under them (null when no date is usable, so
// a bare "—" never gets a date). The SNS unread cell has no
// label or value line:
// its count is the `badge` ({ text, muted }), centred in the
// cell and sized to match the numbers around it.
function rightTopCells(data) {
  const asset = section(data, "asset");
  const social = section(data, "social");
  const health = section(data, "health");
  return [
    [
      {
        text: formatSignedPercent(asset && asset.deltaPercent),
        url: "https://freddiefujiwara.com/asset",
      },
      {
        text: "",
        url: "https://freddiefujiwara.com/reader",
        badge: snsUnreadBadge(data),
        snsBadges: snsUnreadBadges(data),
      },
    ],
    [
      {
        text: formatSignedCount(social && social.followersDelta),
        width: LAYOUT.followerCellWidth,
        url: "https://freddiefujiwara.com/social",
      },
      {
        text: formatSleep(health && health.sleepMinutes),
        sideText: health ? formatSteps(health.stepsPreviousDay) : null,
        subtext: sleepStepsDateText(health),
        width: LAYOUT.sleepCellWidth,
        url: HEALTH_URL,
      },
    ],
  ];
}

// The single numbers line shown in the small widget: asset delta
// and the total unread SNS count (no room for per-SNS badges).
function smallLine(data) {
  const asset = section(data, "asset");
  return `${formatSignedPercent(asset && asset.deltaPercent)} ・ ${snsUnreadText(data)}`;
}

// A payload counts as usable only when the aggregate API said so.
// Auth failure returns { ok: false } with no sections, and that
// must never replace the cache or render as data.
function isValidPayload(payload) {
  return Boolean(
    payload && typeof payload === "object" && !Array.isArray(payload) &&
    payload.ok === true
  );
}

// Parse the cached JSON text; anything unusable becomes null.
function parseCachedPayload(text) {
  if (typeof text !== "string" || text === "") return null;
  try {
    const payload = JSON.parse(text);
    return isValidPayload(payload) ? payload : null;
  } catch (e) {
    return null;
  }
}

// "12/18 7:05時点" from the payload's generatedAt (Asia/Tokyo),
// or null when there is no usable timestamp.
function generatedAtLabel(payload) {
  const at = payload && new Date(payload.generatedAt);
  if (!at || isNaN(at)) return null;
  const t = new Date(at.getTime() + 9 * 60 * 60 * 1000);
  const time = `${t.getUTCHours()}:${String(t.getUTCMinutes()).padStart(2, "0")}`;
  return `${t.getUTCMonth() + 1}/${t.getUTCDate()} ${time}時点`;
}

// Decide what to render: fresh data wins; otherwise the last
// successful cache, labelled with its generatedAt time; otherwise
// the all-null EMPTY_DATA labelled 未取得. Returns
// { data, source: "live"|"cache"|"empty", label } where label is
// the suffix shown next to the date ("" for live data).
function resolveDisplayData(fetched, cached) {
  if (isValidPayload(fetched)) {
    return { data: fetched, source: "live", label: "" };
  }
  if (isValidPayload(cached)) {
    return {
      data: cached,
      source: "cache",
      label: generatedAtLabel(cached) || "キャッシュ表示",
    };
  }
  return { data: EMPTY_DATA, source: "empty", label: "未取得" };
}

// Refresh hopes hourly, around the clock (owner's request
// 2026-12-19 for more realtime badges; was
// 06:00 / 12:30 / 20:30, then hourly 06:00-23:00).
// The night gap was dropped on 2026-12-20:
// with no hope between 23:00 and 06:00 the badges stayed
// frozen at the previous evening's values all night, even
// though collection kept running. iOS decides the actual
// reload timing and budgets widget refreshes;
// refreshAfterDate is only a hint, so the widget may
// update earlier or later, and asking hourly does not
// guarantee hourly.
const REFRESH_SLOTS_JST = Array.from({ length: 24 }, (_, i) => [i, 0]);
function nextRefreshDate(now) {
  const jst = new Date(now.getTime() + 9 * 60 * 60 * 1000);
  let next = null;
  for (let day = 0; day <= 1; day++) {
    for (const [h, m] of REFRESH_SLOTS_JST) {
      const slotJst = Date.UTC(
        jst.getUTCFullYear(), jst.getUTCMonth(), jst.getUTCDate() + day, h, m
      );
      const slot = new Date(slotJst - 9 * 60 * 60 * 1000);
      // Tomorrow's 06:00 slot is always in the future, so the
      // first future slot found is the next refresh hope.
      if (slot > now && next === null) next = slot;
    }
  }
  return next;
}

function apiUrl(token, now = Date.now()) {
  return `${API_URL}?token=${encodeURIComponent(token)}&t=${now}`;
}

function addText(parent, text, size, color, weight) {
  const t = parent.addText(text);
  t.font = weight === "light" ? Font.lightSystemFont(size)
    : weight === "medium" ? Font.mediumSystemFont(size)
    : Font.systemFont(size);
  t.textColor = new Color(color);
  t.lineLimit = 1;
  t.minimumScaleFactor = LAYOUT.textMinimumScaleFactor;
  return t;
}

// Badge look: a red filled circle with the count in white, like an
// iOS app icon badge.
const BADGE = {
  color: "#ff3b30", mutedColor: "#636366", textColor: "#ffffff",
  size: 34, font: 19,
};

// Draw the badge into `parent` (a horizontal stack). A wider pill
// for two or more characters so "12" and "99+" still fit.
function addBadge(parent, badgeInfo, size, font, extraCharWidth) {
  const text = typeof badgeInfo === "string" ? badgeInfo : badgeInfo.text;
  const badgeSize = size || BADGE.size;
  const badge = parent.addStack();
  badge.backgroundColor = new Color(
    badgeInfo && badgeInfo.muted ? BADGE.mutedColor : BADGE.color
  );
  badge.cornerRadius = badgeSize / 2;
  const width = text.length <= 1 ? badgeSize
    : badgeSize + (text.length - 1) * (extraCharWidth || LAYOUT.badgeExtraCharWidth);
  badge.size = new Size(width, badgeSize);
  badge.centerAlignContent();
  const t = badge.addText(text);
  t.font = Font.boldSystemFont(font || BADGE.font);
  t.textColor = new Color(BADGE.textColor);
  t.lineLimit = 1;
  t.minimumScaleFactor = 0.6;
  return badge;
}

function headerLine(now, label) {
  return label ? `${headerText(now)} ・ ${label}` : headerText(now);
}

function buildMedium(data, now, label) {
  const w = new ListWidget();
  w.backgroundColor = new Color("#1c1c1e");
  const pad = LAYOUT.mediumPadding;
  w.setPadding(pad.top, pad.left, pad.bottom, pad.right);
  w.refreshAfterDate = nextRefreshDate(now);

  w.url = CALENDAR_URL;
  const row = w.addStack();
  row.layoutHorizontally();

  const left = row.addStack();
  left.layoutVertically();
  // Fixed width: long event titles truncate inside the column
  // instead of pushing the right grid past the widget edge.
  left.size = new Size(LAYOUT.leftColumnWidth, 0);

  const weatherStack = left.addStack();
  weatherStack.layoutVertically();
  weatherStack.url = WEATHER_URL;
  addText(weatherStack, headerLine(now, label), FONT.date, "#aeaeb2", "medium");
  weatherStack.addSpacer(LAYOUT.headerWeatherGap);
  addText(weatherStack, weatherLine(data), FONT.weather, "#ffffff", "light");
  left.addSpacer(LAYOUT.weatherEventsGap);

  // No "予定" heading: the freed line shows one more event.
  const calendarStack = left.addStack();
  calendarStack.layoutVertically();
  calendarStack.url = CALENDAR_URL;
  for (const ev of eventLines(data && data.events, now)) {
    addText(calendarStack, ev, FONT.eventLine, "#ffffff");
    calendarStack.addSpacer(LAYOUT.eventLineGap);
  }

  row.addSpacer(LAYOUT.columnSpacer);
  // Flexible space absorbs any width beyond the budget, keeping
  // the grid anchored to the right padding edge.
  row.addSpacer();

  const right = row.addStack();
  right.layoutVertically();

  const rightTop = right.addStack();
  rightTop.layoutVertically();
  rightTopCells(data).forEach((cells, rowIndex) => {
    const gridRow = rightTop.addStack();
    gridRow.layoutHorizontally();
    cells.forEach((cell, i) => {
      if (i > 0) gridRow.addSpacer(LAYOUT.gridColumnGap);
      const stack = gridRow.addStack();
      stack.layoutVertically();
      // Fixed column width so the two columns line up. Wide
      // enough for a 40pt value like "+1.1%" with only slight
      // shrinking, and wide enough that the grid fills the
      // right side of the widget instead of leaving a gap.
      stack.size = new Size(cell.width || LAYOUT.gridColumnWidth, 0);
      // With per-SNS badges each column carries its own app link,
      // so the cell itself gets no URL: a link nested inside a
      // link made iOS paint a pale blue background behind each
      // SNS column (owner's screenshot 2026-12-19). The fallback
      // total badge keeps the cell's /reader tap target.
      if (!cell.snsBadges) stack.url = cell.url;
      if (cell.snsBadges) {
        // Per-SNS icon + count badges filling the cell: three
        // columns, icon above its count badge.
        const snsRow = stack.addStack();
        snsRow.layoutHorizontally();
        snsRow.centerAlignContent();
        cell.snsBadges.forEach((sns, j) => {
          if (j > 0) snsRow.addSpacer(LAYOUT.snsColumnGap);
          const col = snsRow.addStack();
          col.layoutVertically();
          col.centerAlignContent();
          // Fixed column width and no flexible spacers: flexible
          // spacers here let each column expand past the cell and
          // clipped the Threads badge at the right edge.
          col.size = new Size(LAYOUT.snsColumnWidth, 0);
          // Each SNS column opens its own app, not /reader.
          col.url = sns.url;
          // Explicitly transparent: linked stacks otherwise get a
          // pale blue background on device (2026-12-19 screenshot).
          // Color.clear() is Scriptable's transparent color.
          col.backgroundColor = Color.clear();
          addText(col, sns.icon, FONT.snsIcon, sns.color, "medium");
          const badgeRow = col.addStack();
          badgeRow.layoutHorizontally();
          badgeRow.centerAlignContent();
          addBadge(
            badgeRow, sns,
            LAYOUT.snsBadgeSize, LAYOUT.snsBadgeFont,
            LAYOUT.snsBadgeExtraCharWidth
          );
        });
      } else if (cell.badge) {
        // Badge only (no label), centred in the cell so the
        // cell does not look empty next to the big numbers.
        stack.addSpacer(LAYOUT.badgeCellSpacer);
        const badgeRow = stack.addStack();
        badgeRow.layoutHorizontally();
        badgeRow.centerAlignContent();
        badgeRow.addSpacer();
        addBadge(badgeRow, cell.badge);
        badgeRow.addSpacer();
        stack.addSpacer(LAYOUT.badgeCellSpacer);
      } else {
        if (cell.sideText) {
          // Sleep time and previous-day steps side by side on
          // one line (owner's request 2026-12-20), date under.
          const line = stack.addStack();
          line.layoutHorizontally();
          line.centerAlignContent();
          addText(line, cell.text, FONT.sleepValue, "#64d2ff", "medium");
          line.addSpacer(LAYOUT.sleepStepsGap);
          addText(line, cell.sideText, FONT.stepsValue, "#64d2ff", "medium");
        } else {
          addText(stack, cell.text, FONT.cellValue, "#64d2ff", "medium");
        }
        if (cell.subtext) {
          // Small date at the cell's bottom right, under the
          // sleep line; the flexible spacer before the app row
          // absorbs its height (see gridRowGap).
          const subRow = stack.addStack();
          subRow.layoutHorizontally();
          subRow.addSpacer();
          addText(subRow, cell.subtext, FONT.cellSubtext, "#aeaeb2", "medium");
        }
      }
    });
    if (rowIndex === 0) rightTop.addSpacer(LAYOUT.gridRowGap);
  });

  // Flexible space pushes the app row to the bottom, so the
  // right side is filled evenly instead of gapping in the middle.
  right.addSpacer();

  const appRow = right.addStack();
  appRow.layoutHorizontally();
  appRow.centerAlignContent();
  APP_LINKS.forEach((app, i) => {
    if (i > 0) appRow.addSpacer();
    const stack = appRow.addStack();
    stack.layoutVertically();
    stack.url = app.url;
    addText(stack, appIconLabel(app), FONT.appIcon, app.color, "medium");
  });

  return w;
}

function buildSmall(data, now, label) {
  const w = new ListWidget();
  w.backgroundColor = new Color("#1c1c1e");
  const pad = LAYOUT.smallPadding;
  w.setPadding(pad.top, pad.left, pad.bottom, pad.right);
  w.refreshAfterDate = nextRefreshDate(now);
  w.url = WEATHER_URL;
  addText(w, headerLine(now, label), FONT.smallDate, "#aeaeb2", "medium");
  w.addSpacer(LAYOUT.smallHeaderGap);
  addText(w, weatherLine(data), FONT.smallWeather, "#ffffff", "light");
  w.addSpacer(LAYOUT.smallWeatherGap);
  addText(w, smallLine(data), FONT.smallLine, "#64d2ff", "medium");
  return w;
}

// --- Scriptable-only shell: Keychain, cache file, fetch. ---

function cachePath(fm) {
  return fm.joinPath(fm.cacheDirectory(), CACHE_FILE);
}

async function readCache() {
  try {
    const fm = FileManager.local();
    const path = cachePath(fm);
    if (!fm.fileExists(path)) return null;
    return parseCachedPayload(fm.readString(path));
  } catch (e) {
    return null;
  }
}

function writeCache(payload) {
  try {
    const fm = FileManager.local();
    fm.writeString(cachePath(fm), JSON.stringify(payload));
  } catch (e) {
    // Caching is best-effort; the live data is still shown.
  }
}

function readToken() {
  try {
    if (!Keychain.contains(KEYCHAIN_KEY)) return null;
    const token = Keychain.get(KEYCHAIN_KEY);
    return typeof token === "string" && token.trim() !== "" ? token.trim() : null;
  } catch (e) {
    return null;
  }
}

// Fetch live data when a token is set; fall back to the cache on
// any failure (no token, network error, ok:false, bad JSON).
async function loadDisplayData() {
  const cached = await readCache();
  const token = readToken();
  if (!token) return resolveDisplayData(null, cached);
  try {
    const req = new Request(apiUrl(token));
    req.timeoutInterval = 10;
    const fetched = await req.loadJSON();
    if (isValidPayload(fetched)) writeCache(fetched);
    return resolveDisplayData(fetched, cached);
  } catch (e) {
    return resolveDisplayData(null, cached);
  }
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    API_URL, KEYCHAIN_KEY, CACHE_FILE, EMPTY_DATA,
    APP_LINKS, FONT, LAYOUT, WEATHER_URL, CALENDAR_URL, HEALTH_URL,
    headerText, weatherLine, eventLines, rightTopCells, appIconLabel,
    smallLine, snsUnreadText, snsUnreadBadge, snsUnreadBadges, SNS_UNREAD_ICONS, BADGE, formatSignedPercent, formatSignedCount,
    formatSleep, sleepDateLabel, formatSteps, sleepStepsDateText, isValidPayload, parseCachedPayload, generatedAtLabel,
    resolveDisplayData, apiUrl, nextRefreshDate, REFRESH_SLOTS_JST,
    addText, addBadge, headerLine, buildMedium, buildSmall,
    cachePath, readCache, writeCache, readToken, loadDisplayData,
  };
}

// Drawing runs only inside Scriptable (config/Script globals exist there).
if (typeof config !== "undefined" && typeof Script !== "undefined") {
  (async () => {
    const now = new Date();
    const family = config.widgetFamily;
    const display = await loadDisplayData();
    if (config.runsInWidget) {
      Script.setWidget(
        family === "small"
          ? buildSmall(display.data, now, display.label)
          : buildMedium(display.data, now, display.label)
      );
    } else {
      await buildMedium(display.data, now, display.label).presentMedium();
    }
    Script.complete();
  })();
}
