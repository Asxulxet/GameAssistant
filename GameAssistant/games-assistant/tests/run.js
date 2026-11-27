#!/usr/bin/env node
/**
 * Unit checks for generic and Fingers scoring, long-press, and PWA artifacts.
 * Run: node tests/run.js
 */
"use strict";

var fs = require("fs");
var path = require("path");
var assert = require("assert");

var root = path.resolve(__dirname, "..");
var scoring = require(path.join(root, "js/scoring.js"));

var failed = 0;
var passed = 0;

function test(name, fn) {
  try {
    fn();
    passed += 1;
    console.log("  ok  " + name);
  } catch (err) {
    failed += 1;
    console.error("  FAIL  " + name);
    console.error("        " + (err && err.stack ? err.stack.split("\n").slice(0, 4).join("\n        ") : err));
  }
}

console.log("Generic scoring");

test("adds a round to running totals", function () {
  var result = scoring.genericAddRound([10, 3], [5, 8]);
  assert.strictEqual(result.ok, true);
  assert.deepStrictEqual(result.totals, [15, 11]);
  assert.deepStrictEqual(result.roundScores, [5, 8]);
});

test("accepts zero and negative round scores", function () {
  var result = scoring.genericAddRound([20, 20], [0, -5]);
  assert.strictEqual(result.ok, true);
  assert.deepStrictEqual(result.totals, [20, 15]);
});

test("rejects a mismatched player count", function () {
  var result = scoring.genericAddRound([1, 2], [3]);
  assert.strictEqual(result.ok, false);
});

test("rejects non-numeric scores", function () {
  var result = scoring.genericAddRound([0, 0], ["x", 1]);
  assert.strictEqual(result.ok, false);
});

test("computes totals across several rounds", function () {
  var totals = scoring.genericTotals(3, [
    { scores: [1, 2, 3] },
    { scores: [4, 5, 6] }
  ]);
  assert.deepStrictEqual(totals, [5, 7, 9]);
});

test("high score wins when a target is reached", function () {
  var status = scoring.genericStatus([80, 105, 90], { target: 100, winCondition: "high" });
  assert.strictEqual(status.over, true);
  assert.deepStrictEqual(status.winners, [1]);
});

test("low score wins once anyone reaches the target", function () {
  var status = scoring.genericStatus([40, 100, 55], { target: 100, winCondition: "low" });
  assert.strictEqual(status.over, true);
  assert.deepStrictEqual(status.winners, [0]);
});

test("does not end the game before the target", function () {
  var status = scoring.genericStatus([12, 18], { target: 50, winCondition: "high" });
  assert.strictEqual(status.over, false);
  assert.deepStrictEqual(status.winners, []);
  assert.deepStrictEqual(status.leader, [1]);
});

test("treats a high-score tie as two winners", function () {
  var status = scoring.genericStatus([100, 100], { target: 100, winCondition: "high" });
  assert.strictEqual(status.over, true);
  assert.deepStrictEqual(status.winners, [0, 1]);
});

test("no target means the game is not over, but a leader is reported", function () {
  var status = scoring.genericStatus([3, 9, 5], { winCondition: "high" });
  assert.strictEqual(status.over, false);
  assert.deepStrictEqual(status.leader, [1]);
  assert.strictEqual(status.target, null);
});

test("undo removes the last round", function () {
  var rounds = [{ scores: [1, 2] }, { scores: [3, 4] }];
  var result = scoring.genericUndo(rounds);
  assert.strictEqual(result.ok, true);
  assert.strictEqual(result.rounds.length, 1);
  assert.deepStrictEqual(result.undone.scores, [3, 4]);
});

test("undo fails when there are no rounds", function () {
  var result = scoring.genericUndo([]);
  assert.strictEqual(result.ok, false);
});

console.log("\nFingers scoring");

test("skips a hand when bid or tricks is blank", function () {
  var a = scoring.fingersRoundScore("", 4);
  var b = scoring.fingersRoundScore(3, null);
  var c = scoring.fingersRoundScore(undefined, undefined);
  assert.strictEqual(a.ok && a.skipped, true);
  assert.strictEqual(a.score, 0);
  assert.strictEqual(b.skipped, true);
  assert.strictEqual(c.skipped, true);
});

test("awards +25 when bid equals tricks, including zero", function () {
  var made = scoring.fingersRoundScore(3, 3);
  var zero = scoring.fingersRoundScore(0, 0);
  assert.strictEqual(made.ok && made.made, true);
  assert.strictEqual(made.score, 25);
  assert.strictEqual(zero.score, 25);
});

test("penalizes 5 points per trick off", function () {
  var under = scoring.fingersRoundScore(4, 2);
  var over = scoring.fingersRoundScore(1, 6);
  assert.strictEqual(under.ok && under.made, false);
  assert.strictEqual(under.score, -10);
  assert.strictEqual(over.score, -25);
});

test("rejects bids or tricks outside 0–10", function () {
  assert.strictEqual(scoring.fingersRoundScore(11, 2).ok, false);
  assert.strictEqual(scoring.fingersRoundScore(2, -1).ok, false);
  assert.strictEqual(scoring.fingersRoundScore(1.5, 1).ok, false);
});

test("sums only scored hands across players", function () {
  var result = scoring.fingersTotals(2, [
    { bid: [3, 2], tricks: [3, 0] },
    { bid: [1, ""], tricks: [1, 4] }
  ]);
  // p0: +25 and +25 = 50; p1: -10 and skipped = -10
  assert.deepStrictEqual(result.totals, [50, -10]);
  assert.deepStrictEqual(result.perRound[0], [25, -10]);
  assert.deepStrictEqual(result.perRound[1], [25, null]);
});

console.log("\nLong-press controller");

var sheet = require(path.join(root, "js/pads/sheet.js"));

test("fires after 500ms if the pointer stays put", function () {
  var now = 0;
  var timers = [];
  var ctrl = sheet.createLongPressController({
    delay: 500,
    setTimer: function (fn, ms) {
      var id = { at: now + ms, fn: fn };
      timers.push(id);
      return id;
    },
    clearTimer: function (id) {
      timers = timers.filter(function (t) { return t !== id; });
    }
  });
  var fired = 0;
  ctrl.pointerDown(10, 10, function () { fired += 1; });
  now = 499;
  timers.slice().forEach(function (t) { if (t.at <= now) t.fn(); });
  assert.strictEqual(fired, 0);
  now = 500;
  timers.slice().forEach(function (t) { if (t.at <= now) { t.fn(); } });
  assert.strictEqual(fired, 1);
});

test("cancels if the pointer moves too far before 500ms", function () {
  var timers = [];
  var ctrl = sheet.createLongPressController({
    delay: 500,
    slop: 12,
    setTimer: function (fn, ms) {
      var id = { fn: fn };
      timers.push(id);
      return id;
    },
    clearTimer: function (id) {
      timers = timers.filter(function (t) { return t !== id; });
    }
  });
  var fired = 0;
  ctrl.pointerDown(0, 0, function () { fired += 1; });
  ctrl.pointerMove(20, 0);
  timers.forEach(function (t) { t.fn(); });
  assert.strictEqual(fired, 0);
});

test("early pointerUp prevents the hold and reports it did not fire", function () {
  var ctrl = sheet.createLongPressController({
    delay: 500,
    setTimer: function (fn, ms) { return { fn: fn }; },
    clearTimer: function () {}
  });
  var fired = 0;
  ctrl.pointerDown(0, 0, function () { fired += 1; });
  var wasFired = ctrl.pointerUp();
  assert.strictEqual(wasFired, false);
  assert.strictEqual(fired, 0);
});

test("palette has the eight workbook colors and contrast ink for black vs gold", function () {
  assert.strictEqual(sheet.PALETTE.length, 8);
  assert.strictEqual(sheet.columnColor(0), "#F4B083");
  assert.strictEqual(sheet.columnColor(5), "#000000");
  assert.strictEqual(sheet.columnColor(8), "#F4B083");
  assert.strictEqual(sheet.inkFor("#000000"), "#fffdf8");
  assert.strictEqual(sheet.inkFor("#FFD965"), "#1c1915");
});


console.log("\nPWA artifacts");

function read(rel) {
  return fs.readFileSync(path.join(root, rel), "utf8");
}

function exists(rel) {
  return fs.existsSync(path.join(root, rel));
}

function pngSize(rel) {
  var buf = fs.readFileSync(path.join(root, rel));
  assert.ok(buf.length > 24, rel + " is too small to be a PNG");
  assert.strictEqual(buf.toString("ascii", 1, 4), "PNG", rel + " is not a PNG");
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

test("manifest has required PWA fields and relative start/scope", function () {
  var manifest = JSON.parse(read("manifest.webmanifest"));
  assert.ok(manifest.name);
  assert.ok(manifest.short_name);
  assert.strictEqual(manifest.start_url, "./");
  assert.strictEqual(manifest.scope, "./");
  assert.strictEqual(manifest.display, "standalone");
  assert.ok(manifest.theme_color);
  assert.ok(manifest.background_color);
  var sizes = manifest.icons.map(function (i) { return i.sizes; });
  var purposes = manifest.icons.map(function (i) { return i.purpose; });
  assert.ok(sizes.indexOf("192x192") !== -1);
  assert.ok(sizes.indexOf("512x512") !== -1);
  assert.ok(purposes.indexOf("maskable") !== -1);
  manifest.icons.forEach(function (icon) {
    assert.ok(!icon.src.startsWith("/"), "icon src should be relative: " + icon.src);
    assert.ok(exists(icon.src), "missing icon " + icon.src);
  });
});

test("PNG icons are the expected sizes", function () {
  assert.deepStrictEqual(pngSize("icons/icon-192.png"), { width: 192, height: 192 });
  assert.deepStrictEqual(pngSize("icons/icon-512.png"), { width: 512, height: 512 });
  assert.deepStrictEqual(pngSize("icons/icon-512-maskable.png"), { width: 512, height: 512 });
  assert.deepStrictEqual(pngSize("icons/apple-touch-icon.png"), { width: 180, height: 180 });
});

test("index.html has iOS and viewport-fit=cover tags", function () {
  var html = read("index.html");
  assert.ok(html.indexOf("viewport-fit=cover") !== -1);
  assert.ok(html.indexOf("apple-mobile-web-app-capable") !== -1);
  assert.ok(html.indexOf('content="yes"') !== -1);
  assert.ok(html.indexOf("apple-mobile-web-app-status-bar-style") !== -1);
  assert.ok(html.indexOf("apple-touch-icon") !== -1);
  assert.ok(html.indexOf("icons/apple-touch-icon.png") !== -1);
  assert.ok(html.indexOf("manifest.webmanifest") !== -1);
  assert.ok(html.indexOf("js/app.js") !== -1);
  assert.ok(html.indexOf("js/pads/generic.js") !== -1);
  assert.ok(html.indexOf("js/pads/sheet.js") !== -1);
  assert.ok(html.indexOf("js/pads/fingers.js") !== -1);
});

test("styles use safe-area insets", function () {
  var css = read("css/styles.css");
  assert.ok(css.indexOf("safe-area-inset-top") !== -1);
  assert.ok(css.indexOf("safe-area-inset-bottom") !== -1);
  assert.ok(css.indexOf("safe-area-inset-left") !== -1);
  assert.ok(css.indexOf("safe-area-inset-right") !== -1);
});

test("app.js registers a relative service worker and install hints", function () {
  var js = read("js/app.js");
  assert.ok(js.indexOf('register("./sw.js")') !== -1);
  assert.ok(js.indexOf("beforeinstallprompt") !== -1);
  assert.ok(js.indexOf("Add to Home Screen") !== -1);
});

test("service worker caches every app file with relative paths", function () {
  var sw = read("sw.js");
  assert.ok(sw.indexOf("caches.open") !== -1);
  assert.ok(sw.indexOf("cache.addAll") !== -1);

  var match = sw.match(/const ASSETS = \[([\s\S]*?)\];/);
  assert.ok(match, "ASSETS array not found");
  var assets = match[1].split("\n").map(function (line) {
    var m = line.match(/"([^"]+)"/);
    return m ? m[1] : null;
  }).filter(Boolean);

  assets.forEach(function (asset) {
    assert.ok(asset.startsWith("./"), "asset is not relative: " + asset);
    if (asset !== "./") {
      var rel = asset.replace(/^\.\//, "");
      assert.ok(exists(rel), "cached file missing: " + asset);
    }
  });

  var html = read("index.html");
  var hrefs = [];
  html.replace(/(?:src|href)="([^"]+)"/g, function (_, href) {
    if (!/^https?:|^data:|^mailto:/i.test(href)) hrefs.push(href);
  });
  hrefs.forEach(function (href) {
    var normalized = href.startsWith("./") ? href : "./" + href;
    assert.ok(assets.indexOf(normalized) !== -1, "index references " + href + " but SW does not cache it");
  });
});

test(".nojekyll exists for GitHub Pages", function () {
  assert.ok(exists(".nojekyll"));
  assert.ok(exists("README.md"));
});

test("service worker cache name was bumped for this release", function () {
  var sw = read("sw.js");
  assert.ok(sw.indexOf('CACHE = "games-assistant-v2"') !== -1);
  assert.ok(sw.indexOf("./js/pads/sheet.js") !== -1);
});

test("generic and fingers are ready; remaining pads are coming soon", function () {
  var generic = read("js/pads/generic.js");
  assert.ok(generic.indexOf('status: "ready"') !== -1);
  assert.ok(generic.indexOf("GamesAssistantSheet") !== -1);
  var fingers = read("js/pads/fingers.js");
  assert.ok(fingers.indexOf('status: "ready"') !== -1);
  assert.ok(fingers.indexOf("GamesAssistantSheet") !== -1);
  ["rook", "hearts", "sheepshead", "spades", "catan"].forEach(function (id) {
    var src = read("js/pads/" + id + ".js");
    assert.ok(src.indexOf('status: "coming-soon"') !== -1, id + " should be coming soon");
  });
  var all = read("index.html") + read("js/app.js") + read("README.md") + fingers + generic;
  assert.ok(!/canasta/i.test(all), "Canasta should not be referenced in the app");
});

console.log("\n" + passed + " passed, " + failed + " failed");
process.exit(failed ? 1 : 0);
