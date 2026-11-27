#!/usr/bin/env node
/**
 * Headless Chrome smoke test: load the app, start a generic game, add a round.
 * Reports console errors and uncaught exceptions.
 *
 * Usage: node tests/browser-smoke.js [baseUrl]
 */
"use strict";

var http = require("http");
var fs = require("fs");
var path = require("path");
var { spawn } = require("child_process");

var root = path.resolve(__dirname, "..");
var port = 8765;
var base = process.argv[2] || "http://127.0.0.1:" + port + "/";
var chromePath = process.env.CHROME || "/usr/bin/google-chrome";
var debugPort = 9223;

function startStaticServer() {
  var types = {
    ".html": "text/html",
    ".js": "text/javascript",
    ".css": "text/css",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".webmanifest": "application/manifest+json",
    "": "text/html"
  };
  var server = http.createServer(function (req, res) {
    var urlPath = decodeURIComponent((req.url || "/").split("?")[0]);
    if (urlPath === "/") urlPath = "/index.html";
    var file = path.join(root, urlPath);
    if (!file.startsWith(root)) {
      res.writeHead(403);
      res.end();
      return;
    }
    fs.readFile(file, function (err, data) {
      if (err) {
        res.writeHead(404);
        res.end("not found");
        return;
      }
      var ext = path.extname(file);
      res.writeHead(200, { "Content-Type": types[ext] || "application/octet-stream" });
      res.end(data);
    });
  });
  return new Promise(function (resolve, reject) {
    server.listen(port, "127.0.0.1", function () { resolve(server); });
    server.on("error", reject);
  });
}

function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

async function getJson(url) {
  var res = await fetch(url);
  if (!res.ok) throw new Error("HTTP " + res.status + " for " + url);
  return res.json();
}

async function cdpSession(wsUrl) {
  var ws = new WebSocket(wsUrl);
  var id = 0;
  var pending = new Map();
  var messages = [];
  await new Promise(function (resolve, reject) {
    ws.addEventListener("open", resolve);
    ws.addEventListener("error", reject);
  });
  ws.addEventListener("message", function (ev) {
    var msg = JSON.parse(ev.data);
    messages.push(msg);
    if (msg.id && pending.has(msg.id)) {
      var p = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) p.reject(new Error(JSON.stringify(msg.error)));
      else p.resolve(msg.result);
    }
  });
  function send(method, params) {
    var thisId = ++id;
    return new Promise(function (resolve, reject) {
      pending.set(thisId, { resolve: resolve, reject: reject });
      ws.send(JSON.stringify({ id: thisId, method: method, params: params || {} }));
    });
  }
  return { send: send, messages: messages, close: function () { ws.close(); } };
}

async function main() {
  var errors = [];
  var server = null;
  var chrome = null;
  var session = null;

  try {
    if (!process.argv[2]) server = await startStaticServer();

    var userDir = fs.mkdtempSync("/tmp/ga-chrome-");
    chrome = spawn(chromePath, [
      "--headless=new",
      "--no-sandbox",
      "--disable-gpu",
      "--disable-dev-shm-usage",
      "--remote-debugging-port=" + debugPort,
      "--user-data-dir=" + userDir,
      "--no-first-run",
      "--no-default-browser-check",
      "about:blank"
    ], { stdio: ["ignore", "pipe", "pipe"] });

    var chromeErr = "";
    chrome.stderr.on("data", function (d) { chromeErr += d.toString(); });

    var version = null;
    for (var i = 0; i < 40; i++) {
      try {
        version = await getJson("http://127.0.0.1:" + debugPort + "/json/version");
        break;
      } catch (err) {
        await wait(150);
      }
    }
    if (!version) throw new Error("Chrome did not open a debug port.\n" + chromeErr);

    var targets = await getJson("http://127.0.0.1:" + debugPort + "/json/list");
    var page = targets.find(function (t) { return t.type === "page"; }) || targets[0];
    if (!page) throw new Error("No Chrome page target");

    session = await cdpSession(page.webSocketDebuggerUrl);
    await session.send("Runtime.enable");
    await session.send("Page.enable");
    await session.send("Console.enable");

    function waitForEvent(method, timeoutMs) {
      return new Promise(function (resolve, reject) {
        var start = Date.now();
        (function poll() {
          var found = session.messages.some(function (m) { return m.method === method; });
          if (found) return resolve();
          if (Date.now() - start > timeoutMs) return reject(new Error("Timed out waiting for " + method));
          setTimeout(poll, 50);
        })();
      });
    }

    var before = session.messages.length;
    await session.send("Page.navigate", { url: base });
    try {
      await waitForEvent("Page.loadEventFired", 8000);
    } catch (err) {
      await wait(1500);
    }
    await wait(300);

    var evalJs = async function (expression) {
      var result = await session.send("Runtime.evaluate", {
        expression: expression,
        awaitPromise: true,
        returnByValue: true
      });
      if (result.exceptionDetails) {
        var desc = (result.exceptionDetails.exception && result.exceptionDetails.exception.description) ||
          result.exceptionDetails.text;
        throw new Error(desc);
      }
      return result.result ? result.result.value : undefined;
    };

    await session.send("Emulation.setDeviceMetricsOverride", {
      width: 390,
      height: 844,
      deviceScaleFactor: 2,
      mobile: true
    });

    var shotDir = path.join("/workspace/games-assistant-design/screens");
    fs.mkdirSync(shotDir, { recursive: true });
    async function screenshot(name) {
      var result = await session.send("Page.captureScreenshot", { format: "png", fromSurface: true });
      var dest = path.join(shotDir, name);
      fs.writeFileSync(dest, Buffer.from(result.data, "base64"));
      console.log("  screenshot " + dest);
      return dest;
    }

    var info = await evalJs("({title: document.title, href: location.href, ready: document.readyState, hasGrid: !!document.querySelector('.game-grid'), text: document.body ? document.body.innerText.slice(0, 200) : ''})");
    if (!info || info.title !== "Games Assistant") {
      throw new Error("Unexpected page state: " + JSON.stringify(info));
    }
    if (!info.hasGrid) throw new Error("Home screen game grid missing");

    await evalJs("document.querySelector('[data-open=\"generic\"]').click()");
    await wait(200);
    var setup = await evalJs("!!document.querySelector('#start-game')");
    if (!setup) throw new Error("Generic setup screen did not appear");

    await evalJs("document.querySelector('#start-game').click()");
    await wait(300);
    var play = await evalJs("!!document.querySelector('.score-sheet') && !!document.querySelector('#sheet-add-col')");
    if (!play) throw new Error("Generic play sheet did not appear");

    await evalJs(
      "var a = document.querySelector('input[data-row=\"0\"][data-col=\"0\"]');\n" +
      "var b = document.querySelector('input[data-row=\"0\"][data-col=\"1\"]');\n" +
      "a.value = '7'; a.dispatchEvent(new Event('change', { bubbles: true }));\n" +
      "b.value = '3'; b.dispatchEvent(new Event('change', { bubbles: true }));"
    );
    await wait(200);
    var total0 = await evalJs("document.querySelector('[data-total=\"0\"]').textContent.trim()");
    if (String(total0) !== "7") throw new Error("Expected generic total 7 after first hand, got " + total0);

    await evalJs("document.getElementById('btn-back').click()");
    await wait(250);
    await evalJs("document.querySelector('[data-open=\"fingers\"]').click()");
    await wait(200);
    var fingersSetup = await evalJs("!!document.querySelector('#start-game') && document.body.innerText.indexOf('Coming soon') === -1");
    if (!fingersSetup) throw new Error("Fingers setup screen did not appear");

    await evalJs("document.querySelector('#start-game').click()");
    await wait(400);
    var fingersPlay = await evalJs("!!document.querySelector('.score-sheet') && !!document.querySelector('input[data-row=\"0\"][data-col=\"0\"]')");
    if (!fingersPlay) throw new Error("Fingers play sheet did not appear");
    await screenshot("fingers-phone.png");

    await evalJs(
      "var bid = document.querySelector('input[data-row=\"0\"][data-col=\"0\"]');\n" +
      "var tricks = document.querySelector('input[data-row=\"1\"][data-col=\"0\"]');\n" +
      "bid.value = '3'; bid.dispatchEvent(new Event('change', { bubbles: true }));\n" +
      "tricks.value = '3'; tricks.dispatchEvent(new Event('change', { bubbles: true }));"
    );
    await wait(200);
    var fingersTotal = await evalJs("document.querySelector('[data-total=\"0\"]').textContent.trim()");
    if (String(fingersTotal) !== "25") throw new Error("Expected Fingers total 25 for a made bid of 3, got " + fingersTotal);
    await screenshot("fingers-phone-scored.png");

    var box = await evalJs("(() => { var el = document.querySelector('.sheet-name'); var r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()");
    await session.send("Input.dispatchMouseEvent", { type: "mousePressed", x: box.x, y: box.y, button: "left", clickCount: 1 });
    await wait(600);
    var menuOpen = await evalJs("!!document.querySelector('.player-menu') && document.querySelector('.player-menu').innerText.indexOf('Rename') !== -1 && document.querySelector('.player-menu').innerText.indexOf('Remove') !== -1");
    if (!menuOpen) throw new Error("Long-press did not open the Rename/Remove menu");
    await screenshot("fingers-phone-menu.png");
    await session.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: box.x, y: box.y, button: "left", clickCount: 1 });

    session.messages.forEach(function (msg) {
      if (msg.method === "Runtime.exceptionThrown") {
        var ex = msg.params && msg.params.exceptionDetails;
        errors.push((ex && (ex.exception && ex.exception.description || ex.text)) || "uncaught exception");
      }
      if (msg.method === "Runtime.consoleAPICalled" && msg.params && msg.params.type === "error") {
        var args = (msg.params.args || []).map(function (a) { return a.value || a.description || ""; }).join(" ");
        // Service worker / favicon noise should still be reported if it is a real error
        errors.push("console.error: " + args);
      }
    });

    if (errors.length) {
      console.error("Browser console errors:");
      errors.forEach(function (e) { console.error("  - " + e); });
      process.exitCode = 1;
    } else {
      console.log("Headless Chrome: no console errors.");
      console.log("Smoke steps passed: home, generic sheet (7–3), Fingers pad (made bid +25), long-press menu.");
    }
  } finally {
    if (session) try { session.close(); } catch (e) {}
    if (chrome) {
      chrome.kill("SIGTERM");
    }
    if (server) server.close();
  }
}

main().catch(function (err) {
  console.error(err && err.stack || err);
  process.exit(1);
});
