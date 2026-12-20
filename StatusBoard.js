// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: deep-gray; icon-glyph: magic;
// StatusBoard — real data from the statusboard-gas aggregate API.
// Layout (card design, owner's reference image 2026-12-20):
//   Medium left top    = date pill (SUN 20) beside the weather
//     icon / min-max temp / rain chance, tapping through to
//     the Yahoo! Weather app.
//   Medium left bottom = "予定" heading (no count; owner
//     asked to drop the "08" on 2026-12-20),
//     then upcoming events (starting at or after now, through
//     the next 30 days, nearest first, eight lines as before),
//     tapping through to Google Calendar. Tomorrow reads 明日,
//     later days carry their date. Shown only when there is an
//     upcoming event: with none, no heading and no line at all
//     (owner's request 2026-12-20).
//   Medium right, top to bottom, each part tapping through to
//   its app:
//     SNS unread pills (X / Instagram / Threads icon + count,
//       dark red tint when positive; the fallback total badge
//       taps through to /reader until reader-gas serves the
//       split). The counts are the unread counts the owner
//       sees in /reader (reader.snsUnreadBySns).
//     Asset delta and follower delta side by side in one card
//       (-> /asset, /social), labelled 資産 / フォロワー数 like
//       the sleep/steps card, divided by a thin rule.
//     Sleep and the previous day's steps side by side in one
//       card (-> Health app), labelled 睡眠 / 歩数 with the
//       date at the card's top right; when the sleep and
//       steps dates differ, both are labelled there so
//       neither value is misdated. Sleep reads as
//       hours:minutes ("7:39") to compare directly with the
//       Health app.
//     Gemini / Dot / Claude duet icons, each in its own pill.
//   The whole widget is dark blue-grey with rounded cards and
//   thin borders, after the reference image. The medium
//   widget is wider than the image, so the numbers are a
//   little smaller than the image to keep eight event lines
//   and every card inside the height budget.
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
  { name: "Gemini", icon: "✦", color: "#a78bfa", pill: "#1d2a38", url: "googlegemini://" },
  { name: "Dot", icon: "●", color: "#f5f5f7", pill: "#1d2a38", url: "chatgpt://" },
  { name: "Claude duet", icon: "✳", color: "#ffffff", pill: "#0a7a42", url: "https://claude.ai/duet" },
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
  dateDow: 11,
  dateDay: 20,
  weather: 20,
  precip: 15,
  eventHeading: 11,
  eventLine: 11,
  // Asset / follower numbers inside their shared card, and
  // sleep / steps inside theirs: smaller than the old bare
  // 40pt grid numbers because each pair now shares one card
  // in the narrower right column (see the height budget).
  cellValue: 24,
  cellLabel: 9,
  sleepValue: 24,
  stepsValue: 20,
  cellSubtext: 9,
  snsIcon: 13,
  snsCount: 13,
  appIcon: 22,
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
  mediumPadding: { top: 12, left: 14, bottom: 10, right: 14 },
  smallPadding: { top: 14, left: 16, bottom: 14, right: 16 },
  columnSpacer: 6,
  // Left column carries the date/weather row and the events;
  // the right column carries the SNS pills and the cards.
  // 14 + 178 + 6 + 150 + 14 = 362, inside the 364 reference.
  leftColumnWidth: 178,
  rightColumnWidth: 150,
  datePillWidth: 62,
  datePillHeight: 32,
  datePillGap: 6,
  weatherGap: 4,
  weatherEventsGap: 6,
  eventHeadingGap: 3,
  eventLimit: 8,
  eventLineGap: 0,
  // Right column rows and the gaps between them. Three pills
  // across the 150pt column: 3 * 46 + 2 * 5 = 148.
  snsPillWidth: 46,
  snsPillHeight: 26,
  snsPillGap: 5,
  cardGap: 3,
  cardPadding: { top: 5, left: 8, bottom: 5, right: 8 },
  // Card halves: (150 - 16 padding - 1 divider - 2 * 1 gap) / 2.
  followerCellWidth: 65,
  sleepCellWidth: 65,
  dividerWidth: 1,
  dividerGap: 1,
  appPillWidth: 46,
  appPillHeight: 28,
  appPillGap: 5,
  badgeExtraCharWidth: 7,
  textMinimumScaleFactor: 0.7,
  smallHeaderGap: 4,
  smallWeatherGap: 6,
};

// Card colours after the reference image: dark blue-grey
// background, slightly lighter cards, thin borders.
const THEME = {
  background: "#141e28",
  card: "#1d2a38",
  cardBorder: "#33465a",
  datePill: "#24384a",
  text: "#ffffff",
  muted: "#9fb3c8",
  accent: "#7fd4ff",
  snsPositive: "#3a1f2b",
  snsPositiveBorder: "#6e2b3d",
  snsPositiveText: "#ff7a90",
};

// Yahoo! Weather app URL scheme (unofficial; verify on device).
const WEATHER_URL = "yjweather://";
const CALENDAR_URL = "googlecalendar://";
// Apple Health app URL scheme (unofficial; verify on device).
const HEALTH_URL = "x-apple-health://";

function headerParts(date) {
  const dow = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"][date.getDay()];
  return { dow, day: String(date.getDate()) };
}

function headerText(date) {
  const parts = headerParts(date);
  return `${parts.dow} ${parts.day}`;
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
function weatherParts(data) {
  const w = section(data, "weather");
  if (!w) return null;
  const hasTemp = isNum(w.tempMin) || isNum(w.tempMax);
  const hasPrecip = isNum(w.precipChance);
  if (!w.icon && !hasTemp && !hasPrecip) return null;
  const min = isNum(w.tempMin) ? `${Math.round(w.tempMin)}°` : "—";
  const max = isNum(w.tempMax) ? `${Math.round(w.tempMax)}°` : "—";
  return {
    icon: typeof w.icon === "string" && w.icon !== "" ? w.icon : "—",
    temp: `${min}/${max}`,
    precip: hasPrecip ? `${Math.round(w.precipChance)}%` : "—",
  };
}

function weatherLine(data) {
  const parts = weatherParts(data);
  if (parts) return `${parts.icon} ${parts.temp} ${parts.precip}`;
  const w = section(data, "weather");
  if (!w) return "—";
  return typeof w.summary === "string" && w.summary !== "" ? w.summary : "—";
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

// A rounded card / pill stack in the reference-image style:
// filled background, thin border, centred content. `fill` and
// `border` default to the card colours; SNS pills pass their
// positive (dark red) or muted colours instead.
function addCard(parent, width, height, fill, border) {
  const card = parent.addStack();
  card.backgroundColor = new Color(fill || THEME.card);
  card.borderColor = new Color(border || THEME.cardBorder);
  card.borderWidth = 1;
  card.cornerRadius = height ? Math.min(14, height / 2) : 14;
  card.size = new Size(width, height);
  card.centerAlignContent();
  return card;
}

// The thin vertical rule between the two halves of a card.
function addDivider(parent, height) {
  const divider = parent.addStack();
  divider.backgroundColor = new Color(THEME.cardBorder);
  divider.size = new Size(LAYOUT.dividerWidth, height);
  return divider;
}

function buildMedium(data, now, label) {
  const w = new ListWidget();
  w.backgroundColor = new Color(THEME.background);
  const pad = LAYOUT.mediumPadding;
  w.setPadding(pad.top, pad.left, pad.bottom, pad.right);
  w.refreshAfterDate = nextRefreshDate(now);
  w.url = CALENDAR_URL;

  const row = w.addStack();
  row.layoutHorizontally();

  // Left column: date pill + weather, then the events.
  const left = row.addStack();
  left.layoutVertically();
  // Fixed width: long event titles truncate inside the column
  // instead of pushing the right column past the widget edge.
  left.size = new Size(LAYOUT.leftColumnWidth, 0);

  const topRow = left.addStack();
  topRow.layoutHorizontally();
  topRow.centerAlignContent();
  topRow.url = WEATHER_URL;
  const datePill = addCard(
    topRow, LAYOUT.datePillWidth, LAYOUT.datePillHeight, THEME.datePill
  );
  datePill.layoutHorizontally();
  const parts = headerParts(now);
  addText(datePill, parts.dow, FONT.dateDow, THEME.muted, "medium");
  datePill.addSpacer(LAYOUT.weatherGap);
  addText(datePill, parts.day, FONT.dateDay, THEME.text, "medium");
  topRow.addSpacer(LAYOUT.datePillGap);
  const weather = weatherParts(data);
  if (weather) {
    // Icon, temperature and rain chance as separate texts so
    // each scales on its own; as one combined text the
    // temperature could be squeezed out of the fixed-width
    // left column on device (owner reported it missing
    // 2026-12-20, while the API returned tempMin/tempMax).
    // The cache date/time label that used to sit to the right
    // is gone at the owner's request the same day; it also
    // competed for this row's width.
    addText(topRow, weather.icon, FONT.weather, THEME.text, "light");
    topRow.addSpacer(LAYOUT.weatherGap);
    addText(topRow, weather.temp, FONT.weather, THEME.text, "light");
    topRow.addSpacer(LAYOUT.weatherGap);
    addText(topRow, weather.precip, FONT.precip, THEME.accent, "medium");
  } else {
    addText(topRow, weatherLine(data), FONT.weather, THEME.text, "light");
  }
  left.addSpacer(LAYOUT.weatherEventsGap);

  const calendarStack = left.addStack();
  calendarStack.layoutVertically();
  calendarStack.url = CALENDAR_URL;
  const lines = eventLines(data && data.events, now);
  if (lines.length > 0 && lines[0] !== "—") {
    // Heading only; the shown count ("08") was dropped at the
    // owner's request on 2026-12-20.
    addText(calendarStack, "予定", FONT.eventHeading, THEME.muted, "medium");
    calendarStack.addSpacer(LAYOUT.eventHeadingGap);
  }
  for (const ev of lines) {
    addText(calendarStack, ev, FONT.eventLine, THEME.text);
    calendarStack.addSpacer(LAYOUT.eventLineGap);
  }

  row.addSpacer(LAYOUT.columnSpacer);
  // Flexible space absorbs any width beyond the budget, keeping
  // the right column anchored to the right padding edge.
  row.addSpacer();

  // Right column: SNS pills, asset/follower card, sleep/steps
  // card, app pills.
  const right = row.addStack();
  right.layoutVertically();
  right.size = new Size(LAYOUT.rightColumnWidth, 0);
  const cells = rightTopCells(data);
  const assetCell = cells[0][0];
  const snsCell = cells[0][1];
  const followerCell = cells[1][0];
  const sleepCell = cells[1][1];

  const snsRow = right.addStack();
  snsRow.layoutHorizontally();
  if (snsCell.snsBadges) {
    snsCell.snsBadges.forEach((sns, j) => {
      if (j > 0) snsRow.addSpacer(LAYOUT.snsPillGap);
      const pill = addCard(
        snsRow, LAYOUT.snsPillWidth, LAYOUT.snsPillHeight,
        sns.muted ? THEME.card : THEME.snsPositive,
        sns.muted ? THEME.cardBorder : THEME.snsPositiveBorder
      );
      pill.layoutHorizontally();
      // Each SNS pill opens its own app, not /reader.
      pill.url = sns.url;
      addText(pill, sns.icon, FONT.snsIcon, sns.color, "medium");
      pill.addSpacer(LAYOUT.weatherGap);
      addText(
        pill, sns.text, FONT.snsCount,
        sns.muted ? THEME.text : THEME.snsPositiveText, "medium"
      );
    });
  } else {
    // Fallback total badge in one wide pill, tapping to /reader.
    const pill = addCard(snsRow, LAYOUT.rightColumnWidth, LAYOUT.snsPillHeight);
    pill.layoutHorizontally();
    pill.url = snsCell.url;
    addBadge(pill, snsCell.badge, 20, FONT.snsCount, LAYOUT.badgeExtraCharWidth);
  }
  right.addSpacer(LAYOUT.cardGap);

  // Asset delta and follower delta in one card, thin rule
  // between them. Each half keeps its own tap target and an
  // explicitly transparent background, so iOS does not paint
  // a pale blue link background over the card.
  const assetCard = addCard(right, LAYOUT.rightColumnWidth, 0);
  assetCard.layoutHorizontally();
  assetCard.setPadding(
    LAYOUT.cardPadding.top, LAYOUT.cardPadding.left,
    LAYOUT.cardPadding.bottom, LAYOUT.cardPadding.right
  );
  const assetHalf = assetCard.addStack();
  assetHalf.layoutVertically();
  assetHalf.size = new Size(LAYOUT.followerCellWidth, 0);
  assetHalf.url = assetCell.url;
  assetHalf.backgroundColor = Color.clear();
  // Labels like the sleep/steps card below, so the bare
  // numbers read as asset delta / follower delta (owner's
  // request 2026-12-20).
  addText(assetHalf, "資産", FONT.cellLabel, THEME.muted, "medium");
  addText(assetHalf, assetCell.text, FONT.cellValue, THEME.accent, "medium");
  assetCard.addSpacer(LAYOUT.dividerGap);
  addDivider(assetCard, FONT.cellValue + FONT.cellLabel);
  assetCard.addSpacer(LAYOUT.dividerGap);
  const followerHalf = assetCard.addStack();
  followerHalf.layoutVertically();
  followerHalf.size = new Size(LAYOUT.followerCellWidth, 0);
  followerHalf.url = followerCell.url;
  followerHalf.backgroundColor = Color.clear();
  addText(followerHalf, "フォロワー数", FONT.cellLabel, THEME.muted, "medium");
  addText(followerHalf, followerCell.text, FONT.cellValue, THEME.accent, "medium");
  right.addSpacer(LAYOUT.cardGap);

  // Sleep and previous-day steps in one card, labelled, with
  // the date at the top right. The whole card opens Health.
  const sleepCard = addCard(right, LAYOUT.rightColumnWidth, 0);
  sleepCard.layoutHorizontally();
  sleepCard.setPadding(
    LAYOUT.cardPadding.top, LAYOUT.cardPadding.left,
    LAYOUT.cardPadding.bottom, LAYOUT.cardPadding.right
  );
  sleepCard.url = sleepCell.url;
  const sleepHalf = sleepCard.addStack();
  sleepHalf.layoutVertically();
  sleepHalf.size = new Size(LAYOUT.sleepCellWidth, 0);
  addText(sleepHalf, "睡眠", FONT.cellLabel, THEME.muted, "medium");
  addText(sleepHalf, sleepCell.text, FONT.sleepValue, THEME.text, "medium");
  sleepCard.addSpacer(LAYOUT.dividerGap);
  addDivider(sleepCard, FONT.sleepValue + FONT.cellLabel);
  sleepCard.addSpacer(LAYOUT.dividerGap);
  const stepsHalf = sleepCard.addStack();
  stepsHalf.layoutVertically();
  stepsHalf.size = new Size(LAYOUT.sleepCellWidth, 0);
  const stepsLabel = stepsHalf.addStack();
  stepsLabel.layoutHorizontally();
  stepsLabel.size = new Size(LAYOUT.sleepCellWidth, 0);
  addText(stepsLabel, "歩数", FONT.cellLabel, THEME.muted, "medium");
  if (sleepCell.subtext) {
    stepsLabel.addSpacer();
    addText(stepsLabel, sleepCell.subtext, FONT.cellSubtext, THEME.muted, "medium");
  }
  addText(
    stepsHalf, sleepCell.sideText || "—",
    FONT.stepsValue, THEME.text, "medium"
  );
  right.addSpacer(LAYOUT.cardGap);

  const appRow = right.addStack();
  appRow.layoutHorizontally();
  APP_LINKS.forEach((app, i) => {
    if (i > 0) appRow.addSpacer(LAYOUT.appPillGap);
    const pill = addCard(
      appRow, LAYOUT.appPillWidth, LAYOUT.appPillHeight, app.pill
    );
    // Centre the icon in its pill with flexible spacers on
    // both sides (owner's request 2026-12-20); alignment
    // alone left the icons hugging the left edge on device.
    pill.layoutHorizontally();
    pill.centerAlignContent();
    pill.url = app.url;
    pill.addSpacer();
    addText(pill, appIconLabel(app), FONT.appIcon, app.color, "medium");
    pill.addSpacer();
  });

  return w;
}

function buildSmall(data, now, label) {
  const w = new ListWidget();
  w.backgroundColor = new Color(THEME.background);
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
    APP_LINKS, FONT, LAYOUT, THEME, WEATHER_URL, CALENDAR_URL, HEALTH_URL,
    headerText, headerParts, weatherLine, weatherParts, eventLines, rightTopCells, appIconLabel,
    smallLine, snsUnreadText, snsUnreadBadge, snsUnreadBadges, SNS_UNREAD_ICONS, BADGE, formatSignedPercent, formatSignedCount,
    formatSleep, sleepDateLabel, formatSteps, sleepStepsDateText, isValidPayload, parseCachedPayload, generatedAtLabel,
    resolveDisplayData, apiUrl, nextRefreshDate, REFRESH_SLOTS_JST,
    addText, addBadge, addCard, addDivider, headerLine, buildMedium, buildSmall,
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
