# statusboard

StatusBoard is a home-screen widget for the
[Scriptable](https://scriptable.app/) app on iPhone. The medium
widget follows the owner's reference image (2026-12-20): a dark
blue-grey background with rounded cards and thin borders. At the
top left, a date pill (for example "SUN 20") sits beside the
weather (icon, min/max temperature, rain chance as a bare
percentage in accent colour), tapping through to the Yahoo!
Weather app. Below it, a "予定" heading (no count)
precedes upcoming events (starting at or after now, through the
next 30 days via `events.upcoming`, nearest first, up to eight as
before, with tomorrow prefixed 明日 and later days carrying their
date, and no heading or line at all when there are none; until
calendar-gas serves `upcoming`, today + tomorrow are used),
tapping through to Google Calendar.
The right column stacks, top to bottom: per-SNS unread pills
(`reader.snsUnreadBySns`: 𝕏 / ◎ Instagram / @ Threads icon +
count, dark red tint when positive, plain card at zero or
unknown; these are the unread counts in /reader's five 個人
notification feeds, split by service, each pill opening its own
app — X via `twitter://timeline`, Instagram via `instagram://`,
Threads via `barcelona://mainfeed`, none of them officially
documented — and falling back to the single `reader.snsUnread`
total badge in one wide pill opening /reader until reader-gas
serves the split); one card with the asset delta
(`asset.deltaPercent`, labelled 資産) and follower delta
(`social.followersDelta`, labelled フォロワー数) side by side
across a thin divider,
each half tapping through to /asset and /social; one card with
sleep (`health.sleepMinutes`, shown as hours:minutes like the
Health app) and the previous day's step count
(`health.stepsPreviousDay`, for example "14,541歩") side by side,
labelled 睡眠 / 歩数 with the date at the card's top right
(`health.sleepAsOf` / `health.stepsAsOf`, shown once when they
match and labelled ("睡眠12/19 · 歩数12/18") when they differ,
so neither is compared against the wrong day), tapping through
to the Health app; and Gemini / Dot / Claude duet icons, each in
its own pill (Gemini opens via googlegemini://; it did not open
anything earlier only because the Gemini app was uninstalled,
found 2026-12-17, and the app has been reinstalled — device
verification pending). The medium widget is wider than the
reference image, so the card numbers are a little smaller than
the image to keep eight event lines and every card inside the
height budget.

The data is real: the widget makes one GET to the statusboard-gas
aggregate API (its `/exec` URL is the `API_URL` constant in
`StatusBoard.js`) and renders the sections it returns. A section
that is `null` (source not wired up yet, or that source failed)
reads "—" in place; empty-but-valid events show no line.

## How it works

- `StatusBoard.js` is the widget itself. This repository is its
  master copy.
- `StatusBoardLoader.js` is a small loader that runs on the iPhone.
  On each run it downloads the latest `StatusBoard.js` from the main
  branch of this repository, saves it as a cache file, and executes
  that downloaded code. Merging a pull request is therefore the
  deploy step: the widget on the home screen picks up the new
  version on its next refresh.
- If the download fails (for example, offline), the loader runs the
  cached copy from the last successful run instead. If there is no
  cache yet, it shows an error widget.
- Both downloads (the loader fetching `StatusBoard.js`, and the
  widget fetching the aggregate API) append a timestamp query
  (`?t=<milliseconds>`) so a CDN or HTTP cache cannot serve a stale
  copy after a merge.
- The loader itself lives on the iPhone, so merging a change to
  `StatusBoardLoader.js` does not update the device copy. Replace
  `StatusBoardLoader.js` in the Scriptable folder in iCloud Drive
  with the new version from this repository once, by hand.
- `StatusBoardSetup.js` is a one-time setup script that saves the
  statusboard-gas token into the Scriptable Keychain (see Setup).
  It is not downloaded by the loader; place it on the iPhone once,
  like the loader.
- The widget reads the token from the Keychain (key
  `STATUSBOARD_TOKEN`) and sends it as `?token=...` to the
  aggregate API. The token itself is never in this repository.
- The last successful JSON response is cached with FileManager
  (`statusboard-last.json` in the Scriptable documents folder).
  When the token is not set yet or the fetch fails, the widget
  shows that cached copy with its `generatedAt` time next to the
  date (for example `THU 18 ・ 12/18 7:05時点`). With no cache
  either, every item reads "—" and the date line adds 未取得.

## Setup

1. Install Scriptable on the iPhone.
2. Put `StatusBoardLoader.js` and `StatusBoardSetup.js` in the
   Scriptable folder in iCloud Drive (once).
3. Add a Scriptable widget to the home screen and set its script to
   StatusBoardLoader.
4. Save the token: open the Scriptable app, run
   `StatusBoardSetup`, paste the statusboard-gas token you were
   given separately into the input field, and tap 保存. The token
   is stored only in the Keychain under `STATUSBOARD_TOKEN`; it is
   not written to any file and is not shown back. Running
   `StatusBoardSetup` again overwrites the saved token (do that
   when the token is rotated).
5. The widget picks the token up on its next refresh and shows
   real data. Until then it shows the cache, or "—" / 未取得.

## Tests

All three source files (`StatusBoard.js`, `StatusBoardLoader.js`,
`StatusBoardSetup.js`) are tested with Node's built-in test runner.
The pure logic is tested directly; drawing, the
Keychain/Request/FileManager shell, the loader and the setup script
run against Scriptable API mocks, so line coverage is measured over
every source file. No dependencies are needed:

```sh
npm test
# or directly:
node --experimental-test-coverage --test tests/statusboard.test.mjs
```

`npm test` (via `tests/run.mjs`) prints the coverage table (line /
branch / function percentages and uncovered lines) after the test
results, and in GitHub Actions also surfaces it as a run annotation
and job summary. The runner also gates on coverage: every source
file must be in the table with 100% line and function coverage and
at least 99% branch coverage, or the test run fails.

The suite also checks the layout geometry budget: the `LAYOUT`
constants in `StatusBoard.js` (padding, column widths, gaps, event
line count) must keep minimum padding and fit an assumed medium
widget size, so squeezing the layout too far fails in CI. This is
not a visual check — real glyph widths, Scriptable line heights,
the widget corner radius and per-device widget sizes can only be
confirmed on the device.

## Notes

- No secret information (tokens, magic links, device IDs) is kept in
  this repository. The aggregate API's `/exec` URL is in
  `StatusBoard.js`, but access still requires the Keychain token.
- The widget was previously kept in the
  [shortcuts](https://github.com/freddiefujiwara/shortcuts) repository
  as SuperWidget and moved here in December 2026.
