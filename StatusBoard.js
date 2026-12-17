// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: deep-gray; icon-glyph: magic;
// StatusBoard (mock data) — /shortcuts 2026-12-17
// Layout A (information first):
//   Medium left top    = date / weather icon / min-max temp / rain
//     chance, tapping through to the Yahoo! Weather app.
//   Medium left bottom = tomorrow's events, tapping through to
//     Google Calendar.
//   Medium right top = one row per area, each row taps through to
//     its app:
//     health row  -> /health
//     tasks+unread row -> /reader (仮置き: tasks and reader unread share
//       one row and one tap target for now; split when real data lands)
//     asset+reactions row -> /asset
//   Medium right bottom = Gemini / Dot / Claude icon row; each
//     symbol+name item opens its app (see APP_LINKS).
//   Small = date / weather / one numbers line.
// Data is dummy for now. Pure logic (headerText, weatherLine,
// rightRows, appIconLabel, smallLine)
// is exported for Node tests; drawing only runs inside Scriptable.

const MOCK = {
  weather: { icon: "☀️", min: 3, max: 11, precip: 0 },
  tomorrow: ["9:30 レッスン", "11:40 講座"],
  health: { weightDelta: "-0.3kg", sleep: "5.2h" },
  tasks: { due: 2 },
  reader: { unread: 12 },
  asset: { delta: "+0.4%" },
  social: { reactions: 3 },
};

// Tap targets for the icon row at the bottom right. URL schemes checked on the web
// 2026-12-17; none of them is officially documented, so any of them
// may stop working after an app update:
// - Gemini: googleapp://robin opens Gemini inside the Google app
//   (9to5Google, 2024-07-19). The standalone Gemini app's own scheme
//   is unconfirmed.
// - Dot: Dot lives inside the ChatGPT app; chatgpt:// opens that app
//   (not Dot directly).
// - Claude: hatch:// opens the Claude app (unofficial, user-confirmed).
//   The display name is "Claude" even though the scheme is hatch://.
// The symbols are plain text glyphs so they render reliably in
// Scriptable and the three items stay visually distinct.
const APP_LINKS = [
  { name: "Gemini", icon: "✦", url: "googleapp://robin" },
  { name: "Dot", icon: "●", url: "chatgpt://" },
  { name: "Claude", icon: "◐", url: "hatch://" },
];

// The label shown for one item in the bottom-right icon row.
function appIconLabel(app) {
  return `${app.icon} ${app.name}`;
}

// Yahoo! Weather app URL scheme (unofficial; verify on device).
const WEATHER_URL = "yjweather://";
const CALENDAR_URL = "googlecalendar://";

function headerText(date) {
  const dow = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"][date.getDay()];
  return `${dow} ${date.getDate()}`;
}

// The weather line shown at the top left: icon, min/max, rain chance.
function weatherLine(data) {
  const w = data.weather;
  return `${w.icon} ${w.min}°/${w.max}° 降水${w.precip}%`;
}

// The tappable rows on the right side of the medium widget.
// Each row is { text, url }; tapping the row opens url.
function rightRows(data) {
  return [
    {
      text: `体重 ${data.health.weightDelta}　睡眠 ${data.health.sleep}`,
      url: "https://freddiefujiwara.com/health",
    },
    {
      // 仮置き: tasks and reader unread share a row/tap target for now.
      text: `タスク 期限${data.tasks.due}　未読 ${data.reader.unread}`,
      url: "https://freddiefujiwara.com/reader",
    },
    {
      text: `資産 ${data.asset.delta}　反応 ${data.social.reactions}`,
      url: "https://freddiefujiwara.com/asset",
    },
  ];
}

// The single numbers line shown in the small widget.
function smallLine(data) {
  return `体重 ${data.health.weightDelta} ・ 未読 ${data.reader.unread}`;
}

function addText(parent, text, size, color, weight) {
  const t = parent.addText(text);
  t.font = weight === "light" ? Font.lightSystemFont(size)
    : weight === "medium" ? Font.mediumSystemFont(size)
    : Font.systemFont(size);
  t.textColor = new Color(color);
  t.lineLimit = 1;
  t.minimumScaleFactor = 0.7;
  return t;
}

function buildMedium(data, now) {
  const w = new ListWidget();
  w.backgroundColor = new Color("#1c1c1e");
  w.setPadding(14, 16, 14, 16);
  w.refreshAfterDate = new Date(now.getTime() + 15 * 60 * 1000);

  w.url = CALENDAR_URL;
  const row = w.addStack();
  row.layoutHorizontally();

  const left = row.addStack();
  left.layoutVertically();

  const weatherStack = left.addStack();
  weatherStack.layoutVertically();
  weatherStack.url = WEATHER_URL;
  addText(weatherStack, headerText(now), 11, "#aeaeb2", "medium");
  weatherStack.addSpacer(4);
  addText(weatherStack, weatherLine(data), 17, "#ffffff", "light");
  left.addSpacer(10);

  const calendarStack = left.addStack();
  calendarStack.layoutVertically();
  calendarStack.url = CALENDAR_URL;
  addText(calendarStack, "TOMORROW", 10, "#8e8e93", "medium");
  calendarStack.addSpacer(3);
  for (const ev of data.tomorrow) {
    addText(calendarStack, ev, 12.5, "#ffffff");
    calendarStack.addSpacer(2);
  }

  row.addSpacer(16);

  const right = row.addStack();
  right.layoutVertically();

  const rightTop = right.addStack();
  rightTop.layoutVertically();
  for (const r of rightRows(data)) {
    const stack = rightTop.addStack();
    stack.layoutVertically();
    stack.url = r.url;
    addText(stack, r.text, 12.5, "#64d2ff");
    rightTop.addSpacer(8);
  }

  right.addSpacer(4);

  const appRow = right.addStack();
  appRow.layoutHorizontally();
  appRow.centerAlignContent();
  APP_LINKS.forEach((app, i) => {
    if (i > 0) appRow.addSpacer(14);
    const stack = appRow.addStack();
    stack.layoutVertically();
    stack.url = app.url;
    addText(stack, appIconLabel(app), 13, "#aeaeb2", "medium");
  });

  return w;
}

function buildSmall(data, now) {
  const w = new ListWidget();
  w.backgroundColor = new Color("#1c1c1e");
  w.setPadding(14, 16, 14, 16);
  w.refreshAfterDate = new Date(now.getTime() + 15 * 60 * 1000);
  w.url = WEATHER_URL;
  addText(w, headerText(now), 11, "#aeaeb2", "medium");
  w.addSpacer(4);
  addText(w, weatherLine(data), 17, "#ffffff", "light");
  w.addSpacer(6);
  addText(w, smallLine(data), 12.5, "#64d2ff");
  return w;
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    MOCK, APP_LINKS, WEATHER_URL, CALENDAR_URL,
    headerText, weatherLine, rightRows, appIconLabel, smallLine,
  };
}

// Drawing runs only inside Scriptable (config/Script globals exist there).
if (typeof config !== "undefined" && typeof Script !== "undefined") {
  (async () => {
    const now = new Date();
    const family = config.widgetFamily;
    if (config.runsInWidget) {
      Script.setWidget(family === "small" ? buildSmall(MOCK, now) : buildMedium(MOCK, now));
    } else {
      await buildMedium(MOCK, now).presentMedium();
    }
    Script.complete();
  })();
}
