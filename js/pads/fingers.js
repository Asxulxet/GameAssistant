/**
 * Fingers score pad, on the shared card-game sheet.
 * Each hand has a Bid row and a Tricks row (0–10). A made bid scores +25;
 * a miss scores −5 per trick off. Blank bid or tricks skips that hand.
 */
(function (root) {
  "use strict";

  var S = root.GamesAssistant;
  var Sheet = root.GamesAssistantSheet;
  var MIN_PLAYERS = 2;
  var MAX_PLAYERS = 12;
  var START_HANDS = 1;
  var MAX_HANDS = S.FINGERS_MAX_ROUNDS;
  var undoStacks = {};

  function uid() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, function (ch) {
      return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch];
    });
  }

  function defaultPlayers() {
    return [
      { id: uid(), name: "Player 1" },
      { id: uid(), name: "Player 2" }
    ];
  }

  function emptyLine(n) {
    var line = [];
    for (var i = 0; i < n; i++) line.push(null);
    return line;
  }

  function emptyRound(n) {
    return { bid: emptyLine(n), tricks: emptyLine(n) };
  }

  function migrate(game) {
    if (!game || typeof game !== "object") return game;
    if (!Array.isArray(game.players) || !game.players.length) {
      game.players = defaultPlayers();
    }
    if (!Array.isArray(game.rounds)) game.rounds = [];
    var n = game.players.length;
    game.rounds.forEach(function (round) {
      if (!round.bid) round.bid = emptyLine(n);
      if (!round.tricks) round.tricks = emptyLine(n);
      while (round.bid.length < n) round.bid.push(null);
      while (round.tricks.length < n) round.tricks.push(null);
      if (round.bid.length > n) round.bid = round.bid.slice(0, n);
      if (round.tricks.length > n) round.tricks = round.tricks.slice(0, n);
    });
    if (!game.rounds.length) game.rounds.push(emptyRound(n));
    return game;
  }

  function createGame(draft) {
    var players = (draft.players || defaultPlayers()).map(function (p, i) {
      return {
        id: p.id || uid(),
        name: String(p.name || "").trim() || "Player " + (i + 1)
      };
    });
    if (players.length < MIN_PLAYERS) {
      return { ok: false, error: "Add at least " + MIN_PLAYERS + " players." };
    }
    var rounds = [];
    var i;
    for (i = 0; i < START_HANDS; i++) rounds.push(emptyRound(players.length));
    return {
      ok: true,
      game: {
        id: draft.id || uid(),
        type: "fingers",
        status: "in-progress",
        createdAt: draft.createdAt || Date.now(),
        updatedAt: Date.now(),
        players: players,
        options: {},
        rounds: rounds
      }
    };
  }

  function scored(game) {
    return S.fingersTotals(game.players.length, game.rounds);
  }

  function filledHandCount(game) {
    var n = 0;
    (game.rounds || []).forEach(function (round) {
      var i;
      for (i = 0; i < game.players.length; i++) {
        if (!S.isBlank((round.bid || [])[i]) || !S.isBlank((round.tricks || [])[i])) {
          n += 1;
          break;
        }
      }
    });
    return n;
  }

  function ensureAutoHand(game) {
    return S.appendEmptyIfLastFilled(
      game.rounds,
      function (round) { return S.fingersHandFilled(round, game.players.length); },
      function () { return emptyRound(game.players.length); },
      MAX_HANDS
    );
  }

  function snapshot(game) {
    return JSON.parse(JSON.stringify({ players: game.players, rounds: game.rounds }));
  }

  function pushUndo(game) {
    var stack = undoStacks[game.id] || (undoStacks[game.id] = []);
    stack.push(snapshot(game));
    if (stack.length > 40) stack.shift();
  }

  function canUndo(game) {
    return !!(undoStacks[game.id] && undoStacks[game.id].length);
  }

  function applyUndo(game) {
    var stack = undoStacks[game.id];
    if (!stack || !stack.length) return false;
    var prev = stack.pop();
    game.players = prev.players;
    game.rounds = prev.rounds;
    return true;
  }

  function parseEntry(raw) {
    var text = String(raw == null ? "" : raw).trim();
    if (text === "") return { ok: true, value: null };
    var n = Number(text);
    if (!isFinite(n) || Math.floor(n) !== n) return { ok: false, error: "Enter a whole number." };
    if (n < S.FINGERS_MIN || n > S.FINGERS_MAX) {
      return { ok: false, error: "Enter a number from 0 to 10." };
    }
    return { ok: true, value: n };
  }

  function subscore(score) {
    if (score == null) return { text: "", className: "is-skip" };
    if (score > 0) return { text: "+" + score, className: "is-made" };
    if (score < 0) return { text: String(score), className: "is-miss" };
    return { text: "0", className: "is-made" };
  }

  /* ---------- Setup ---------- */

  function renderSetup(el, draft, emit) {
    draft.players = draft.players && draft.players.length ? draft.players : defaultPlayers();

    function paint(error) {
      var rows = draft.players.map(function (p, i) {
        return (
          '<div class="player-row" data-index="' + i + '">' +
            '<input class="input" type="text" maxlength="24" data-role="name" aria-label="Player ' + (i + 1) + ' name" value="' + escapeHtml(p.name) + '">' +
            '<button type="button" class="icon-btn" data-role="remove" aria-label="Remove ' + escapeHtml(p.name) + '"' +
              (draft.players.length <= MIN_PLAYERS ? " disabled" : "") + ">✕</button>" +
          "</div>"
        );
      }).join("");
      el.innerHTML =
        '<section>' +
          '<p class="lede">Name the players, then keep bid and tricks on the pad. A made bid is +25; each trick off is −5.</p>' +
          '<div class="panel">' +
            '<div class="field-label">Players</div>' +
            '<div id="player-list">' + rows + "</div>" +
            '<button type="button" class="btn btn-secondary" id="add-player"' +
              (draft.players.length >= MAX_PLAYERS ? " disabled" : "") + ">Add player</button>" +
          "</div>" +
          (error ? '<p class="error" role="alert">' + escapeHtml(error) + "</p>" : "") +
          '<div class="actions">' +
            '<button type="button" class="btn btn-primary btn-block" id="start-game">Start game</button>' +
          "</div>" +
        "</section>";
    }
    el.addEventListener("input", function (ev) {
      if (ev.target.getAttribute && ev.target.getAttribute("data-role") === "name") {
        var row = ev.target.closest(".player-row");
        if (!row) return;
        var i = Number(row.getAttribute("data-index"));
        if (draft.players[i]) draft.players[i].name = ev.target.value;
      }
    });
    el.addEventListener("click", function (ev) {
        var remove = ev.target.closest("[data-role='remove']");
        if (remove) {
          if (draft.players.length > MIN_PLAYERS) {
            draft.players.splice(Number(remove.closest(".player-row").getAttribute("data-index")), 1);
            paint();
          }
          return;
        }
        if (ev.target.id === "add-player") {
          if (draft.players.length < MAX_PLAYERS) {
            draft.players.push({ id: uid(), name: "Player " + (draft.players.length + 1) });
            paint();
          }
          return;
        }
        if (ev.target.id === "start-game") {
          var names = el.querySelectorAll("[data-role='name']");
          for (var i = 0; i < names.length; i++) {
            if (draft.players[i]) draft.players[i].name = names[i].value;
          }
          var made = createGame(draft);
          if (!made.ok) {
            paint(made.error);
            return;
          }
          emit("start", made.game);
        }
    });
    paint();
  }

  /* ---------- Play ---------- */

  function anyHandScored(result) {
    return (result.perRound || []).some(function (row) {
      return (row || []).some(function (v) { return v != null; });
    });
  }

  function leadersOf(result) {
    if (!anyHandScored(result)) return [];
    var best = Math.max.apply(null, result.totals);
    if (!isFinite(best)) return [];
    return result.totals.map(function (t, i) { return t === best ? i : -1; }).filter(function (i) { return i >= 0; });
  }

  function ranksOf(result) {
    if (!anyHandScored(result)) return [];
    return S.denseRanks(result.totals).map(S.ordinal);
  }

  function renderPlay(el, game, emit) {
    migrate(game);
    var result = scored(game);
    game.status = "in-progress";

    var rows = [];
    game.rounds.forEach(function (round, r) {
      rows.push({
        id: "bid-" + (r + 1),
        label: "Bid #" + (r + 1),
        tone: "bid",
        cells: game.players.map(function (p, c) {
          var v = round.bid[c];
          return {
            value: S.isBlank(v) ? "" : v,
            min: 0,
            max: 10,
            aria: "Hand " + (r + 1) + " bid for " + p.name
          };
        })
      });
      rows.push({
        id: "tricks-" + (r + 1),
        label: "Tricks #" + (r + 1),
        tone: "tricks",
        cells: game.players.map(function (p, c) {
          var v = round.tricks[c];
          var sub = subscore(result.perRound[r] ? result.perRound[r][c] : null);
          return {
            value: S.isBlank(v) ? "" : v,
            min: 0,
            max: 10,
            aria: "Hand " + (r + 1) + " tricks for " + p.name,
            subtitle: sub.text,
            subtitleClass: sub.className
          };
        })
      });
    });

    function save() { emit("change", game); }

    Sheet.render(el, {
      columns: game.players,
      totals: result.totals,
      leaders: leadersOf(result),
      ranks: ranksOf(result),
      rows: rows,
      canUndo: canUndo(game),
      minColumns: MIN_PLAYERS,
      maxColumns: MAX_PLAYERS,
      canAddColumn: game.players.length < MAX_PLAYERS,
      canRemoveColumn: game.players.length > MIN_PLAYERS,
      toolbar: [
        { id: "add-hand", label: "Add hand", disabled: game.rounds.length >= MAX_HANDS, onClick: function () {
          if (game.rounds.length >= MAX_HANDS) return;
          pushUndo(game);
          game.rounds.push(emptyRound(game.players.length));
          save();
          renderPlay(el, game, emit);
        } },
        { id: "new-game", label: "New game", className: "btn-ghost", onClick: function () {
          if (filledHandCount(game) && !confirm("Start a new Fingers game? This one will stay under Resume until you delete it.")) {
            return;
          }
          emit("new-game", game);
        } }
      ],
      onCell: function (row, col, raw) {
        var hand = Math.floor(row / 2);
        var field = row % 2 === 0 ? "bid" : "tricks";
        var parsed = parseEntry(raw);
        var input = el.querySelector('input[data-row="' + row + '"][data-col="' + col + '"]');
        if (!parsed.ok) {
          var cur = game.rounds[hand][field][col];
          if (input) input.value = S.isBlank(cur) ? "" : cur;
          return;
        }
        var prev = game.rounds[hand][field][col];
        if (prev === parsed.value || (S.isBlank(prev) && parsed.value == null)) return;
        pushUndo(game);
        game.rounds[hand][field][col] = parsed.value;
        var added = ensureAutoHand(game);
        var next = scored(game);
        save();
        if (added) {
          renderPlay(el, game, emit);
          return;
        }
        Sheet.updateTotals(el, next.totals, leadersOf(next), ranksOf(next));
        var tricksRow = hand * 2 + 1;
        Sheet.updateSubscores(el, tricksRow, (next.perRound[hand] || []).map(function (s) {
          var sub = subscore(s);
          return { text: sub.text, className: sub.className };
        }));
      },
      onAddColumn: function () {
        if (game.players.length >= MAX_PLAYERS) return;
        pushUndo(game);
        game.players.push({ id: uid(), name: "Player " + (game.players.length + 1) });
        game.rounds.forEach(function (round) {
          round.bid.push(null);
          round.tricks.push(null);
        });
        save();
        renderPlay(el, game, emit);
      },
      onRename: function (index, name) {
        var next = (name || "").trim() || "Player " + (index + 1);
        if (next === game.players[index].name) return;
        pushUndo(game);
        game.players[index].name = next;
        save();
        renderPlay(el, game, emit);
      },
      onRemove: function (index) {
        if (game.players.length <= MIN_PLAYERS) return;
        pushUndo(game);
        game.players.splice(index, 1);
        game.rounds.forEach(function (round) {
          round.bid.splice(index, 1);
          round.tricks.splice(index, 1);
        });
        save();
        renderPlay(el, game, emit);
      },
      onUndo: function () {
        if (!applyUndo(game)) return;
        save();
        renderPlay(el, game, emit);
      }
    });
  }

  function summary(game) {
    migrate(game);
    var result = scored(game);
    var filled = filledHandCount(game);
    var parts = game.players.map(function (p, i) {
      return p.name + " " + result.totals[i];
    });
    return (filled ? filled + " hand" + (filled === 1 ? "" : "s") + " · " : "") + parts.join(", ");
  }

  root.GamesAssistantPads.register({
    id: "fingers",
    name: "Fingers",
    blurb: "Bid and tricks. +25 if you make it, −5 per trick off.",
    status: "ready",
    sheet: true,
    createGame: createGame,
    renderSetup: renderSetup,
    renderPlay: renderPlay,
    summary: summary,
    migrate: migrate,
    defaultDraft: function () {
      return { players: defaultPlayers() };
    }
  });
})(typeof globalThis !== "undefined" ? globalThis : this);
