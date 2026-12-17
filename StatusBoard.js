// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: deep-gray; icon-glyph: magic;
// StatusBoard (mock data) — /shortcuts 2026-12-17
// Layout A (information first):
//   Medium left  = date / next event / weather / tomorrow's events.
//   Medium right = one row per area, each row taps through to its app:
//     health row  -> /health
//     tasks+unread row -> /reader (仮置き: tasks and reader unread share
//       one row and one tap target for now; split when real data lands)
//     asset+reactions row -> /asset
//     Gemini / Dot / Muse row -> each name opens its app (see APP_LINKS)
//   Small = date / next event / weather / one numbers line.
// Data is dummy for now. Pure logic (headerText, rightRows, smallLine)
// is exported for Node tests; drawing only runs inside Scriptable.

const MOCK = {
  nextEvent: "明日8:00 予定",
  weather: "晴れ 3°/11° 降水0%",
  tomorrow: ["9:30 レッスン", "11:40 講座"],
  health: { weightDelta: "-0.3kg", sleep: "5.2h" },
  tasks: { due: 2 },
  reader: { unread: 12 },
  asset: { delta: "+0.4%" },
  social: { reactions: 3 },
};

// Tap targets for the app row. URL schemes checked on the web
// 2026-12-17; none of them is officially documented, so any of them
// may stop working after an app update:
// - Gemini: googleapp://robin opens Gemini inside the Google app
//   (9to5Google, 2024-07-19). The standalone Gemini app's own scheme
//   is unconfirmed.
// - Dot: Dot lives inside the ChatGPT app; chatgpt:// opens that app
//   (not Dot directly).
// - Muse: hatch:// opens the Muse app (unofficial, user-confirmed).
const APP_LINKS = [
  { name: "Gemini", url: "googleapp://robin" },
  { name: "Dot", url: "chatgpt://" },
  { name: "Muse", url: "hatch://" },
];

function headerText(date) {
  const dow = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"][date.getDay()];
  return `${dow} ${date.getDate()}`;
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

  w.url = "googlecalendar://";
  const row = w.addStack();
  row.layoutHorizontally();

  const left = row.addStack();
  left.layoutVertically();
  left.url = "googlecalendar://";
  addText(left, headerText(now), 11, "#aeaeb2", "medium");
  left.addSpacer(4);
  const title = addText(left, data.nextEvent, 19, "#ffffff", "light");
  title.lineLimit = 2;
  left.addSpacer(6);
  addText(left, data.weather, 12.5, "#e5e5ea");
  left.addSpacer(10);
  addText(left, "TOMORROW", 10, "#8e8e93", "medium");
  left.addSpacer(3);
  for (const ev of data.tomorrow) {
    addText(left, ev, 12.5, "#ffffff");
    left.addSpacer(2);
  }

  row.addSpacer(16);

  const right = row.addStack();
  right.layoutVertically();
  for (const r of rightRows(data)) {
    const stack = right.addStack();
    stack.layoutVertically();
    stack.url = r.url;
    addText(stack, r.text, 12.5, "#64d2ff");
    right.addSpacer(8);
  }
  const appRow = right.addStack();
  appRow.layoutHorizontally();
  for (const app of APP_LINKS) {
    const stack = appRow.addStack();
    stack.layoutVertically();
    stack.url = app.url;
    addText(stack, app.name, 12.5, "#aeaeb2");
    appRow.addSpacer(12);
  }

  return w;
}

function buildSmall(data, now) {
  const w = new ListWidget();
  w.backgroundColor = new Color("#1c1c1e");
  w.setPadding(14, 16, 14, 16);
  w.refreshAfterDate = new Date(now.getTime() + 15 * 60 * 1000);
  w.url = "googlecalendar://";
  addText(w, headerText(now), 11, "#aeaeb2", "medium");
  w.addSpacer(4);
  const title = addText(w, data.nextEvent, 20, "#ffffff", "light");
  title.lineLimit = 2;
  w.addSpacer(6);
  addText(w, data.weather, 12.5, "#e5e5ea");
  w.addSpacer(2);
  addText(w, smallLine(data), 12.5, "#64d2ff");
  return w;
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { MOCK, APP_LINKS, headerText, rightRows, smallLine };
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
