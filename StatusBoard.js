// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: deep-gray; icon-glyph: magic;
// StatusBoard (mock data) — /shortcuts 2026-12-17
// Layout A (information first):
//   Medium left top    = date / weather icon / min-max temp / rain
//     chance, tapping through to the Yahoo! Weather app.
//   Medium left bottom = tomorrow's events, tapping through to
//     Google Calendar.
//   Medium right top = 2x2 grid, each cell taps through to its app:
//     asset delta -> /asset    followers delta -> /social
//     reactions   -> /reader   sleep           -> Health app
//   Medium right bottom = Gemini / Dot / Claude icon row; each item
//     opens its app (see APP_LINKS).
//   Small = date / weather / one numbers line.
// Data is dummy for now. Pure logic (headerText, weatherLine,
// rightTopCells, smallLine)
// is exported for Node tests; drawing only runs inside Scriptable.

const MOCK = {
  weather: { icon: "☀️", min: 3, max: 11, precip: 0 },
  tomorrow: ["9:30 レッスン", "11:40 講座"],
  asset: { delta: "+0.4%" },
  social: { followersDelta: "+12", reactions: 3 },
  health: { sleep: "5.2h" },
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
  { name: "Gemini", icon: "✦", color: "#a78bfa", url: "googleapp://robin" },
  { name: "Dot", icon: "●", color: "#f5f5f7", url: "chatgpt://" },
  { name: "Claude", icon: "✳", color: "#ff8c42", url: "hatch://" },
];

// Yahoo! Weather app URL scheme (unofficial; verify on device).
const WEATHER_URL = "yjweather://";
const CALENDAR_URL = "googlecalendar://";
// Apple Health app URL scheme (unofficial; verify on device).
const HEALTH_URL = "x-apple-health://";

function headerText(date) {
  const dow = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"][date.getDay()];
  return `${dow} ${date.getDate()}`;
}

// The weather line shown at the top left: icon, min/max, rain chance.
function weatherLine(data) {
  const w = data.weather;
  return `${w.icon} ${w.min}°/${w.max}° 降水${w.precip}%`;
}

// The 2x2 grid at the top right of the medium widget.
// Returns two rows of two cells; each cell is { text, url } and
// tapping the cell opens url.
function rightTopCells(data) {
  return [
    [
      {
        text: `資産 ${data.asset.delta}`,
        url: "https://freddiefujiwara.com/asset",
      },
      {
        text: `フォロワー ${data.social.followersDelta}`,
        url: "https://freddiefujiwara.com/social",
      },
    ],
    [
      {
        text: `反応 ${data.social.reactions}`,
        url: "https://freddiefujiwara.com/reader",
      },
      {
        text: `睡眠 ${data.health.sleep}`,
        url: HEALTH_URL,
      },
    ],
  ];
}

// The single numbers line shown in the small widget.
function smallLine(data) {
  return `資産 ${data.asset.delta} ・ 反応 ${data.social.reactions}`;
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
  for (const cells of rightTopCells(data)) {
    const gridRow = right.addStack();
    gridRow.layoutHorizontally();
    cells.forEach((cell, i) => {
      if (i > 0) gridRow.addSpacer(12);
      const stack = gridRow.addStack();
      stack.layoutVertically();
      stack.url = cell.url;
      addText(stack, cell.text, 12.5, "#64d2ff");
    });
    right.addSpacer(8);
  }
  const appRow = right.addStack();
  appRow.layoutHorizontally();
  for (const app of APP_LINKS) {
    const stack = appRow.addStack();
    stack.layoutVertically();
    stack.url = app.url;
    addText(stack, `${app.icon} ${app.name}`, 12.5, app.color);
    appRow.addSpacer(12);
  }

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
    MOCK, APP_LINKS, WEATHER_URL, CALENDAR_URL, HEALTH_URL,
    headerText, weatherLine, rightTopCells, smallLine,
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
