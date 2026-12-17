// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: deep-gray; icon-glyph: magic;
// StatusBoard (mock data) — /shortcuts 2026-12-17
// Medium: left = date/next event/weather, right = tomorrow + numbers.
// Small: compact single column. Data is dummy for now.
// Pure logic (headerText, numberLines, smallNumbersLine) is exported
// for Node tests; drawing only runs inside Scriptable.

const MOCK = {
  nextEvent: "明日8:00 排水管清掃",
  weather: "☁ 雨→晴れ 💧60%",
  tomorrow: ["18:10 徒歩 | 会社 → 二子玉川", "19:00 食事会（恵比寿）"],
  numbers: [
    ["体重", "-0.3kg"],
    ["睡眠", "6:42"],
    ["タスク", "3件"],
    ["中国語", "3/5"],
  ],
};

function headerText(date) {
  const dow = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"][date.getDay()];
  return `${dow} ${date.getDate()}`;
}

// Split [label, value] pairs into two display lines (first half, rest).
function numberLines(numbers) {
  const half = Math.ceil(numbers.length / 2);
  const format = (pairs) => pairs.map(([k, v]) => `${k} ${v}`).join(" ・ ");
  return [format(numbers.slice(0, half)), format(numbers.slice(half))];
}

// The single numbers line shown in the small widget: first and last pair.
function smallNumbersLine(numbers) {
  if (numbers.length === 0) return "";
  const [firstK, firstV] = numbers[0];
  const [lastK, lastV] = numbers[numbers.length - 1];
  if (numbers.length === 1) return `${firstK} ${firstV}`;
  return `${firstK} ${firstV} ・ ${lastK} ${lastV}`;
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

  row.addSpacer(16);

  const right = row.addStack();
  right.layoutVertically();
  const tomorrowStack = right.addStack();
  tomorrowStack.layoutVertically();
  tomorrowStack.url = "googlecalendar://";
  addText(tomorrowStack, "TOMORROW", 10, "#8e8e93", "medium");
  tomorrowStack.addSpacer(3);
  for (const ev of data.tomorrow) {
    addText(tomorrowStack, ev, 12.5, "#ffffff");
    tomorrowStack.addSpacer(2);
  }
  right.addSpacer(6);
  const numsStack = right.addStack();
  numsStack.layoutVertically();
  numsStack.url = "https://freddiefujiwara.com/health";
  const [line1, line2] = numberLines(data.numbers);
  addText(numsStack, line1, 12.5, "#64d2ff");
  numsStack.addSpacer(2);
  addText(numsStack, line2, 12.5, "#64d2ff");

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
  addText(w, smallNumbersLine(data.numbers), 12.5, "#64d2ff");
  return w;
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { MOCK, headerText, numberLines, smallNumbersLine };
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
