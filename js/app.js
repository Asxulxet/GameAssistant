/**
 * Games Assistant shell: home, routing, theme, resume, and PWA install.
 */
(function () {
  "use strict";

  var store = window.GamesAssistantStorage;
  var pads = window.GamesAssistantPads;
  var main = document.getElementById("main");
  var titleEl = document.getElementById("title");
  var backBtn = document.getElementById("btn-back");
  var themeBtn = document.getElementById("btn-theme");

  var view = { name: "home", type: null, game: null, draft: null };
  var resumeExpanded = false;
  var deferredPrompt = null;

  /* ---------- Theme ---------- */

  function preferredTheme() {
    return window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches
      ? "dark"
      : "light";
  }

  function applyTheme(theme) {
    var resolved = theme === "system" ? preferredTheme() : theme;
    document.documentElement.setAttribute("data-theme", resolved);
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", resolved === "dark" ? "#121614" : "#1f6b4a");
  }

  function cycleTheme() {
    var current = store.getTheme();
    var next = current === "system" ? (preferredTheme() === "dark" ? "light" : "dark")
      : current === "dark" ? "light" : "dark";
    store.setTheme(next);
    applyTheme(next);
  }

  applyTheme(store.getTheme());
  themeBtn.addEventListener("click", cycleTheme);
  if (window.matchMedia) {
    window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", function () {
      if (store.getTheme() === "system") applyTheme("system");
    });
  }

  /* ---------- PWA ---------- */

  function isStandalone() {
    return (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) ||
      window.navigator.standalone === true;
  }

  function isIos() {
    var ua = window.navigator.userAgent || "";
    var iOSDevice = /iPad|iPhone|iPod/.test(ua);
    var iPadOs = navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1;
    return iOSDevice || iPadOs;
  }

  function isIosSafari() {
    if (!isIos()) return false;
    var ua = window.navigator.userAgent || "";
    var isWebKit = /WebKit/.test(ua);
    var isOther = /CriOS|FxiOS|EdgiOS|OPiOS|DuckDuckGo/.test(ua);
    return isWebKit && !isOther;
  }

  if ("serviceWorker" in navigator) {
    window.addEventListener("load", function () {
      navigator.serviceWorker.register("./sw.js").catch(function () {
        /* Offline cache is optional; the app still works. */
      });
    });
  }

  window.addEventListener("beforeinstallprompt", function (event) {
    event.preventDefault();
    deferredPrompt = event;
    if (view.name === "home") render();
  });

  window.addEventListener("appinstalled", function () {
    deferredPrompt = null;
    store.setInstallHintDismissed(true);
    if (view.name === "home") render();
  });

  function installHintHtml() {
    if (isStandalone() || store.getInstallHintDismissed()) return "";
    if (deferredPrompt) {
      return (
        '<div class="install-hint" id="install-hint">' +
          "<p>Install Games Assistant on this device for a full-screen app and offline use.</p>" +
          '<button type="button" class="btn btn-primary" id="btn-install">Install app</button>' +
          '<button type="button" class="icon-btn dismiss" id="btn-install-dismiss" aria-label="Dismiss">✕</button>' +
        "</div>"
      );
    }
    if (isIos()) {
      var where = isIosSafari()
        ? "Tap the Share button, then <strong>Add to Home Screen</strong>."
        : "Open this page in Safari, tap Share, then <strong>Add to Home Screen</strong>.";
      return (
        '<div class="install-hint" id="install-hint">' +
          "<p>Install this app on your iPhone or iPad. " + where + "</p>" +
          '<button type="button" class="icon-btn dismiss" id="btn-install-dismiss" aria-label="Dismiss">✕</button>' +
        "</div>"
      );
    }
    return "";
  }

  function bindInstallHint(root) {
    var dismiss = root.querySelector("#btn-install-dismiss");
    if (dismiss) {
      dismiss.addEventListener("click", function () {
        store.setInstallHintDismissed(true);
        render();
      });
    }
    var install = root.querySelector("#btn-install");
    if (install) {
      install.addEventListener("click", function () {
        if (!deferredPrompt) return;
        deferredPrompt.prompt();
        deferredPrompt.userChoice.finally(function () {
          deferredPrompt = null;
          render();
        });
      });
    }
  }

  /* ---------- Icons for home tiles ---------- */

  var ICONS = {
    generic: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M5 6h14M5 12h10M5 18h14"/></svg>',
    fingers: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 14V7a1 1 0 0 1 2 0v5M12 13V5a1 1 0 0 1 2 0v8M16 13v-3a1 1 0 0 1 2 0v5c0 3-2 5-6 5h-1c-3 0-5-2-5-5v-4a1 1 0 0 1 2 0v3"/></svg>',
    rook: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 20h12M8 20V10l-2-2h4l2-4 2 4h4l-2 2v10"/></svg>',
    hearts: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 20s-7-4.4-7-9.2C5 8 7 6 9.2 6c1.3 0 2.4.6 2.8 1.6C12.4 6.6 13.5 6 14.8 6 17 6 19 8 19 10.8 19 15.6 12 20 12 20z"/></svg>',
    sheepshead: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="13" r="5"/><path d="M8 10c-1-3 1-5 4-5s5 2 4 5M9 13h.01M15 13h.01M10 16c1 .8 3 .8 4 0"/></svg>',
    spades: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 3c5 5 7 8 7 10.5A4.5 4.5 0 0 1 13 18l1 3H10l1-3A4.5 4.5 0 0 1 5 13.5C5 11 7 8 12 3z"/></svg>',
    catan: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M12 3l8 4.5v9L12 21l-8-4.5v-9L12 3z"/></svg>'
  };

  /* ---------- Formatting ---------- */

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, function (ch) {
      return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch];
    });
  }

  function formatWhen(ts) {
    if (!ts) return "";
    try {
      return new Date(ts).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
    } catch (err) {
      return "";
    }
  }


  function showPadError(root, err) {
    var message = err && err.message ? err.message : String(err || "Unknown error");
    var stack = err && err.stack ? err.stack : "";
    root.innerHTML =
      '<div class="error pad-error" role="alert">' +
        "<p><strong>Couldn't open this game.</strong></p>" +
        "<p class=\"hint\">The score pad hit an error while drawing. You can go back and try again, or upload a fresh copy of the app.</p>" +
        '<pre class="pad-error-detail">' + escapeHtml(stack || message) + "</pre>" +
      "</div>";
    if (window.console && console.error) console.error(err);
  }

  /* ---------- Views ---------- */

  function goHome() {
    view = { name: "home", type: null, game: null, draft: null };
    render();
  }

  function openType(type) {
    var pad = pads.get(type);
    if (!pad) return;
    if (pad.status === "coming-soon") {
      view = { name: "coming-soon", type: type, game: null, draft: null };
      render();
      return;
    }
    var open = store.inProgressFor(type);
    view = { name: "setup", type: type, game: null, draft: pad.defaultDraft ? pad.defaultDraft() : {}, existing: open };
    render();
  }

  function openGame(game) {
    view = { name: "play", type: game.type, game: game, draft: null };
    render();
  }

  function renderHome() {
    titleEl.textContent = "Games Assistant";
    backBtn.hidden = true;

    var resume = store.listGames().filter(function (g) { return g.status === "in-progress"; });
    var resumeHtml = "";
    if (resume.length) {
      resumeHtml =
        '<button type="button" class="resume-toggle" id="resume-toggle" aria-expanded="' + (resumeExpanded ? "true" : "false") + '" aria-controls="resume-list">' +
          '<span>Resume a game (' + resume.length + ")</span>" +
          '<span class="resume-chevron" aria-hidden="true">' + (resumeExpanded ? "▾" : "▸") + "</span>" +
        "</button>" +
        '<div class="resume-list" id="resume-list"' + (resumeExpanded ? "" : " hidden") + ">";
      resume.forEach(function (g) {
        var pad = pads.get(g.type);
        var name = pad ? pad.name : g.type;
        var summary = pad && pad.summary ? pad.summary(g) : (g.players || []).map(function (p) { return p.name; }).join(", ");
        resumeHtml +=
          '<div class="resume-card" data-game-id="' + escapeHtml(g.id) + '">' +
            '<button type="button" class="resume-body" data-resume="' + escapeHtml(g.id) + '">' +
              "<h3>" + escapeHtml(name) + "</h3>" +
              "<p>" + escapeHtml(formatWhen(g.updatedAt) + (summary ? " · " + summary : "")) + "</p>" +
            "</button>" +
            '<button type="button" class="icon-btn" data-delete="' + escapeHtml(g.id) + '" aria-label="Delete saved game">✕</button>' +
          "</div>";
      });
      resumeHtml += "</div>";
    }

    var cards = pads.all().map(function (pad) {
      var coming = pad.status === "coming-soon";
      return (
        '<button type="button" class="game-card" data-open="' + pad.id + '">' +
          '<span class="tile-icon" aria-hidden="true">' + (ICONS[pad.id] || ICONS.generic) + "</span>" +
          "<span>" +
            "<h2>" + escapeHtml(pad.name) + "</h2>" +
            "<p>" + escapeHtml(pad.blurb) + "</p>" +
            (coming ? '<span class="badge">Coming soon</span>' : '<span class="badge ready">Ready</span>') +
          "</span>" +
        "</button>"
      );
    }).join("");

    main.innerHTML =
      installHintHtml() +
      '<p class="lede">Keep score at the table. Generic, Fingers, Rook, Sheep\'s Head, and Settlers of Catan are ready; more tailored pads are on the way.</p>' +
      resumeHtml +
      '<h2 class="section-title">Games</h2>' +
      '<div class="game-grid">' + cards + "</div>";

    bindInstallHint(main);

    var resumeToggle = main.querySelector("#resume-toggle");
    if (resumeToggle) {
      resumeToggle.addEventListener("click", function () {
        resumeExpanded = !resumeExpanded;
        render();
      });
    }
    main.querySelectorAll("[data-open]").forEach(function (btn) {
      btn.addEventListener("click", function () { openType(btn.getAttribute("data-open")); });
    });
    main.querySelectorAll("[data-resume]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var game = store.getGame(btn.getAttribute("data-resume"));
        if (game) openGame(game);
      });
    });
    main.querySelectorAll("[data-delete]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        if (!confirm("Delete this saved game?")) return;
        store.deleteGame(btn.getAttribute("data-delete"));
        render();
      });
    });
  }

  function renderComingSoon() {
    var pad = pads.get(view.type);
    titleEl.textContent = pad ? pad.name : "Coming soon";
    backBtn.hidden = false;
    var extra = "A tailored score pad for " + (pad ? pad.name : "this game") + " will be added next. In the meantime, you can keep score with the generic pad.";
    main.innerHTML =
      '<div class="coming-soon panel">' +
        "<h2>Coming soon</h2>" +
        "<p>" + extra + "</p>" +
        '<div class="actions" style="justify-content:center">' +
          '<button type="button" class="btn btn-primary" id="use-generic">Open generic scorekeeper</button>' +
          '<button type="button" class="btn btn-secondary" id="back-home">Back to games</button>' +
        "</div>" +
      "</div>";
    main.querySelector("#use-generic").addEventListener("click", function () { openType("generic"); });
    main.querySelector("#back-home").addEventListener("click", goHome);
  }

  function renderSetup() {
    var pad = pads.get(view.type);
    titleEl.textContent = "New " + (pad ? pad.name : "game");
    backBtn.hidden = false;

    var existingHtml = "";
    if (view.existing && view.existing.length) {
      existingHtml =
        '<div class="panel">' +
          "<p class=\"hint\" style=\"margin:0 0 10px\">You have a game in progress. Resume it, or start a new one.</p>" +
          view.existing.map(function (g) {
            var summary = pad && pad.summary ? pad.summary(g) : "";
            return (
              '<div class="actions" style="margin-top:8px">' +
                '<button type="button" class="btn btn-primary btn-block" data-resume="' + escapeHtml(g.id) + '">Resume' +
                  (summary ? " — " + escapeHtml(summary) : "") + "</button>" +
              "</div>"
            );
          }).join("") +
        "</div>";
    }

    main.innerHTML = existingHtml + '<div id="pad-root"></div>';
    main.querySelectorAll("[data-resume]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var game = store.getGame(btn.getAttribute("data-resume"));
        if (game) openGame(game);
      });
    });
    var setupRoot = main.querySelector("#pad-root");
    try {
      pad.renderSetup(setupRoot, view.draft, function (eventName, game) {
        if (eventName === "start") {
          store.putGame(game);
          openGame(game);
        }
      });
    } catch (err) {
      showPadError(setupRoot, err);
    }
  }

  function renderPlay() {
    var pad = pads.get(view.type);
    var game = view.game;
    if (!pad || !game) {
      goHome();
      return;
    }
    titleEl.textContent = pad.name;
    backBtn.hidden = false;
    main.classList.toggle("sheet-mode", !!pad.sheet);
    main.innerHTML = '<div id="pad-root"></div>';
    var playRoot = main.querySelector("#pad-root");
    try {
      pad.renderPlay(playRoot, game, function (eventName, next) {
        if (eventName === "change") {
          store.putGame(next);
          view.game = next;
          return;
        }
        if (eventName === "new-game") {
          if (next) store.putGame(next);
          view = { name: "setup", type: view.type, game: null, draft: pad.defaultDraft ? pad.defaultDraft() : {}, existing: [] };
          render();
        }
      });
    } catch (err) {
      showPadError(playRoot, err);
    }
  }

  function render() {
    if (view.name !== "play") main.classList.remove("sheet-mode");
    if (view.name === "home") renderHome();
    else if (view.name === "coming-soon") renderComingSoon();
    else if (view.name === "setup") renderSetup();
    else if (view.name === "play") renderPlay();
  }

  backBtn.addEventListener("click", function () {
    if (view.name === "play" && view.game) {
      store.putGame(view.game);
    }
    goHome();
  });

  render();
})();
