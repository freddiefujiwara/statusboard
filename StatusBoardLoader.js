// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: deep-gray; icon-glyph: magic;
// StatusBoardLoader — place this file once in the Scriptable folder
// in iCloud Drive and point the home-screen widget at it.
//
// On each run it downloads the latest StatusBoard.js from the main
// branch of the public GitHub repository below, saves it as a cache
// file, and executes that downloaded code. Merging a pull request is
// therefore the deploy step. If the download fails, the cached copy
// from the last successful run is executed instead; if there is no
// cache yet, an error widget is shown. A timestamp query is
// appended so a CDN cache cannot serve a stale copy.

const SOURCE_URL =
  "https://raw.githubusercontent.com/freddiefujiwara/statusboard/main/StatusBoard.js";
const CACHE_NAME = "StatusBoardCached";

async function fetchLatest() {
  const req = new Request(`${SOURCE_URL}?t=${Date.now()}`);
  req.timeoutInterval = 5;
  const code = await req.loadString();
  if (!code || !code.includes("StatusBoard")) {
    throw new Error("unexpected response");
  }
  return code;
}

function errorWidget(message) {
  const w = new ListWidget();
  w.backgroundColor = new Color("#1c1c1e");
  w.setPadding(14, 16, 14, 16);
  w.refreshAfterDate = new Date(Date.now() + 15 * 60 * 1000);
  const title = w.addText("StatusBoard");
  title.font = Font.mediumSystemFont(13);
  title.textColor = Color.white();
  w.addSpacer(4);
  const body = w.addText(message);
  body.font = Font.systemFont(12);
  body.textColor = new Color("#aeaeb2");
  body.lineLimit = 3;
  return w;
}

const fm = FileManager.iCloud();
const cachePath = fm.joinPath(fm.documentsDirectory(), CACHE_NAME + ".js");

let ready = false;
try {
  const code = await fetchLatest();
  fm.writeString(cachePath, code);
  ready = true;
} catch (e) {
  // Offline or GitHub unreachable: fall back to the cached copy.
  if (fm.fileExists(cachePath)) {
    if (!fm.isFileDownloaded(cachePath)) {
      await fm.downloadFileFromiCloud(cachePath);
    }
    ready = true;
  }
}

if (ready) {
  // Executes the downloaded (or cached) StatusBoard code.
  importModule(CACHE_NAME);
} else {
  const w = errorWidget("最新版を取得できませんでした。通信状態を確認してください。");
  if (config.runsInWidget) {
    Script.setWidget(w);
  } else {
    await w.presentMedium();
  }
  Script.complete();
}
