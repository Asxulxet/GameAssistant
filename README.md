# Games Assistant

A static, mobile-friendly scorekeeping web app. It is meant to be hosted on GitHub Pages — no build step, no bundler, and no external CDN.

The **Generic**, **Fingers**, **Rook**, **Sheep's Head**, and **Settlers of Catan** pads are fully working. Hearts and Spades are listed as **Coming soon** — each already has its own module under `js/pads/`.

## Features

- Home screen with every planned game, plus a Resume list for in-progress games.
- Shared card-game score pad (used by Generic, Fingers, Rook, and Sheep's Head)
  - Color-coded team columns (`#1`, `#2`, …) in the familiar 8-color palette.
  - Player names and a running total at the top, hand numbers down the left.
  - Frozen header (team #, names, and running totals) and frozen first column; the top-left corner stays put while you scroll in either direction.
  - Header cells are visibly but only slightly darker than the striped hand rows, with a divider under the frozen totals row.
  - Tap **+** to add a player. Hold a name (~half a second) to rename or remove them.
  - Undo the last change.
- **Generic scorekeeper**
  - Enter a score in each hand’s cell, including negatives. On iOS and Android, tap a cell and use the **±** button (the number keypad often has no minus key).
  - Games start with 1 hand. A new hand is added automatically when the last one is filled, and you can also tap **Add hand**.
  - Optional target score, with high score or low score winning.
- **Fingers**
  - Each hand has a compact Bid row and a taller Tricks row (whole numbers 0–10).
  - A made bid scores +25; a miss scores −5 per trick off. Leave a cell blank to skip that hand.
  - Games start with 1 hand and auto-add as you play, up to a maximum of 19 (the usual length shrinks with more players). Each hand’s score is shown under the tricks cell, with a black outline so it stays readable on the colored columns.
  - Once a hand is scored, a dense rank (1st, 2nd, 3rd…) appears above each player’s total. High score wins; ties share a rank and no ranks are skipped.
- **Rook**
  - Two or three partnership teams, each with two partner names.
  - Each hand has a trump color (tap to pick Yellow, Red, Green, or Black), a bid, a bidding team, and points taken by each team. A soft warning appears if the points do not total 180.
  - A team that makes its bid keeps the points it took; a set bidding team scores exactly −bid. No last-trick or “took everything” bonus.
  - Play to 300, 500, or a custom target. **First to target** (default) awards the win to the first team that reaches it, or the highest total if more than one does so on the same hand. **Bid out** requires a team to be the bidder and make its bid on the hand that takes it to the target.
  - Dense ranks appear above totals once a hand is scored. The top-left 3×3 corner (hand #, Trump, and Bid columns across the name header rows) is filled by an original Rook-inspired badge: a medium royal-blue field, white ROOK lettering, and a black crow-like bird holding a fanned hand of cards. It is not a copy of the licensed logo.
- **Sheep's Head**
  - Always four individual players. Games start with 1 hand and auto-add as you play.
  - Each hand, tap a player's cell to toggle **Partner** or **Anti-Partner** (a blank role plays as Anti-Partner). At most two players can be Partners.
  - Then choose a result: **Over Half**, **All**, **Shnider**, or **No Shnider**. The winning team (Partners with 61+, or Anti-Partners with 60+) marks Over Half. Partners mark All if they took all 120. The losing team marks Shnider if it took 31+ points, or No Shnider if not. A selection is copied to teammates.
  - Sides go to every player on the winning team (losers get 0, no penalties): two Partners win 1 or 2 sides (loser Shnider / No Shnider), or 4 if they mark All; a solo Partner wins 2, 4, or 8; Anti-Partners win 2 or 4. All is only valid for Partners. When Partners mark All, the other team's marks can be left blank.
  - A hand is scored once the selections are consistent. A small warning appears if they conflict, or if an Anti-Partner picks All.
  - With zero Partners (sometimes used late in a game after two players already have three boxes), each player is scored individually: Over Half is 2 sides, Shnider or No Shnider is 0.
  - Totals are drawn as boxes of four sides (top, right, bottom, left) plus a small number, and cap at 12 sides (three full boxes). Extra sides are discarded.
  - The game ends when only one player has fewer than 12 sides; a banner names the loser.
- **Settlers of Catan**
  - Interactive pointy-top hex board and per-roll resource/commodity production tracker (adapted from the user's Catan workbook).
  - Supports 2–8 players in eight colors (White, Blue, Green, Brown, Orange, Red, Purple, Gray). Players can be added, renamed, recolored, or removed during a game. Standard is the 3×3×3 19-hex island, 5–6 Player is the 3×4×4 30-hex island, and Custom uses three side lengths A, B, and C (each 2–8), starting prefilled with land or as blank ocean. The board can be zoomed from 75% to 250%.
  - Rotate the board in 60° steps with ⟲ 60° / ⟳ 60°. Labels stay upright, and the rotation is saved with the game.
  - Tap any hex to set its tile (Hill, Forest, Pasture, Field, Mountain, Gold Field, Desert, or Ocean), number (2–12), or move the Robber. Tap any buildable corner to place or upgrade a Settlement or City.
  - Tap a dice roll (2–12) to highlight matching tiles and display what each player collects, with a live **Cities & Knights** toggle for Cloth, Coins, and Paper.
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

When updating an already-hosted or installed copy, upload **every app file** (not only the files that changed). The installed app is served by a service worker; a partial upload can leave a mixed cache. After uploading, reopen the app once so it can pick up `games-assistant-v12`.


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

These checks cover generic, Fingers, Rook, and Sheep's Head scoring, win conditions, auto-adding hands, dense ranking, the long-press controller, header contrast, and the PWA files (manifest, icons, iOS meta tags, service-worker cache list).

## Privacy

Scores live only in your browser’s `localStorage`. Nothing is sent to a server.
