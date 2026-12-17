// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: deep-gray; icon-glyph: key;
// StatusBoardSetup — run once in the Scriptable app on the iPhone
// to save the statusboard-gas token into the Keychain.
//
// Put this file in the Scriptable folder in iCloud Drive (once,
// like StatusBoardLoader.js), open Scriptable, run
// StatusBoardSetup, and paste the token you were given separately
// into the input field. The token is stored only in the Keychain
// under the key below; it is never written to a file or shown
// back. Running this again overwrites the saved token (use that
// when the token is rotated). The widget (StatusBoard.js, fetched
// by the loader) reads the same key.

const KEYCHAIN_KEY = "STATUSBOARD_TOKEN";

async function main() {
  const alreadySet = Keychain.contains(KEYCHAIN_KEY);
  const alert = new Alert();
  alert.title = "StatusBoard トークン設定";
  alert.message = alreadySet
    ? "トークンは保存済みです。新しいトークンを貼り付けると上書きします。"
    : "statusboard-gas のトークンを貼り付けてください。Keychain にだけ保存します。";
  alert.addTextField("トークンを貼り付け");
  alert.addAction("保存");
  alert.addCancelAction("キャンセル");
  const choice = await alert.presentAlert();
  if (choice === -1) return; // cancelled

  const token = (alert.textFieldValue(0) || "").trim();
  const done = new Alert();
  if (token === "") {
    done.title = "保存しませんでした";
    done.message = "入力が空でした。トークンを貼り付けて、もう一度実行してください。";
  } else {
    Keychain.set(KEYCHAIN_KEY, token);
    done.title = "保存しました";
    done.message =
      "トークンを Keychain（" + KEYCHAIN_KEY + "）に保存しました。" +
      "ホーム画面のウィジェットが次回更新時に実データを表示します。";
  }
  done.addAction("OK");
  await done.presentAlert();
}

await main();
Script.complete();
