# statusboard

StatusBoard is a home-screen widget for the
[Scriptable](https://scriptable.app/) app on iPhone. The medium widget
shows the date and weather (icon, min/max temperature, rain chance)
at the top left, tapping through to the Yahoo! Weather app, and upcoming events (today and
tomorrow, nearest first) at the bottom left, tapping through to Google Calendar. At
the top right, a 2x2 grid shows the asset delta, follower delta,
reactions, and sleep, each cell tapping through to the matching
app (/asset, /social, /reader, and the Health app). The bottom
right is an icon row (✦ Gemini, ● Dot, ✳ Claude duet) where each
item opens its app (Gemini opens via googlegemini://; it did not
open anything earlier only because the Gemini app was uninstalled,
found 2026-12-17, and the app has been reinstalled — device
verification pending). The data is still dummy
data; connecting it to real data sources is planned.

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

## Setup

1. Install Scriptable on the iPhone.
2. Put `StatusBoardLoader.js` in the Scriptable folder in iCloud
   Drive (once).
3. Add a Scriptable widget to the home screen and set its script to
   StatusBoardLoader.

## Tests

The pure logic of the widget (date formatting, tappable grid cells) is
tested with Node's built-in test runner. No dependencies are needed:

```sh
npm test
# or directly:
node --test tests/statusboard.test.mjs
```

## Notes

- No secret information (tokens, magic links, device IDs) is kept in
  this repository.
- The widget was previously kept in the
  [shortcuts](https://github.com/freddiefujiwara/shortcuts) repository
  as SuperWidget and moved here in December 2026.
