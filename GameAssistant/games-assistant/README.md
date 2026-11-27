# Games Assistant

A static, mobile-friendly scorekeeping web app. It is meant to be hosted on GitHub Pages — no build step, no bundler, and no external CDN.

The **Generic** and **Fingers** scorekeepers are fully working, on a shared card-game score pad (colored team columns, names and running totals at the top, hands down the left). Rook, Hearts, Sheep’s Head, Spades, and Settlers of Catan are listed as **Coming soon** — each already has its own module under `js/pads/`.

## Features

- Home screen with every planned game, plus a Resume list for in-progress games.
- Shared card-game score pad (used by Generic and Fingers)
  - Color-coded team columns (`#1`, `#2`, …) in the familiar 8-color palette.
  - Player names and a running total at the top, hand numbers down the left.
  - Sticky header and first column; the sheet scrolls sideways when there are many players.
  - Tap **+** to add a player. Hold a name (~half a second) to rename or remove them.
  - Undo the last change.
- **Generic scorekeeper**
  - Enter a score in each hand’s cell. Add more hands as you need them.
  - Optional target score, with high score or low score winning.
- **Fingers**
  - Each hand has a Bid row and a Tricks row (whole numbers 0–10).
  - A made bid scores +25; a miss scores −5 per trick off. Leave a cell blank to skip that hand.
  - 19 hands to start; you can add more. Each hand’s score is shown under the tricks cell.
- Game state is saved in `localStorage`. You can leave, come back, and resume, or start a new game.
- Installable as a Progressive Web App on Android and iOS (Add to Home Screen), with offline caching of the app files.

## Run it locally

Open `index.html` in a browser, or serve the folder so the service worker and install prompt can work:

```bash
python3 -m http.server 8080 --directory .
# then visit http://localhost:8080/
```

## Host on GitHub Pages

1. Create a GitHub repository and push this folder as the repo root (or as the `docs/` folder, or as a `gh-pages` branch).
2. In the repo settings, enable GitHub Pages from that source.
3. The app uses only **relative paths** (`./`, `css/styles.css`, `js/app.js`, and so on), so it works both at `https://you.github.io/repo/` and at a custom domain.
4. `.nojekyll` is included so GitHub Pages will not process the files with Jekyll.

If you open the site over HTTPS (as GitHub Pages does), Android Chrome can offer **Install app**. On iPhone and iPad, open the site in Safari, tap **Share**, then **Add to Home Screen**.

## Adding a game pad later

1. Open the stub in `js/pads/<game>.js`.
2. Change `status` from `"coming-soon"` to `"ready"`.
3. Implement the same hooks as `js/pads/generic.js`:
   - `defaultDraft()`
   - `createGame(draft)`
   - `renderSetup(element, draft, emit)`
   - `renderPlay(element, game, emit)`
   - `summary(game)` (used on the Resume list)
4. Put scoring helpers in that file or in `js/scoring.js`. Card games that share the colored-column layout can use `js/pads/sheet.js`.
5. Keep the script tag in `index.html` and the path in the `ASSETS` list in `sw.js`. Bump the `CACHE` name in `sw.js` so browsers pick up the new files.

`js/pads/registry.js` is the only registration point the shell uses, so a new pad does not need changes in `app.js` beyond the optional home-screen icon.

## Tests

```bash
node tests/run.js
```

These checks cover generic and Fingers scoring, the long-press controller, and the PWA files (manifest, icons, iOS meta tags, service-worker cache list).

## Privacy

Scores live only in your browser’s `localStorage`. Nothing is sent to a server.
