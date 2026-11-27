/**
 * Generic scorekeeper, rendered on the shared card-game sheet.
 * Saved games keep the same { players, rounds: [{ scores }], options } shape.
 */
(function (root) {
  "use strict";

  var S = root.GamesAssistant;
  var Sheet = root.GamesAssistantSheet;
  var MIN_PLAYERS = 2;
  var MAX_PLAYERS = 12;
  var DEFAULT_HANDS = 20;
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

  function emptyScores(n) {
    var scores = [];
    for (var i = 0; i < n; i++) scores.push(null);
    return scores;
  }

  function migrate(game) {
    if (!game || typeof game !== "object") return game;
    if (!Array.isArray(game.players) || !game.players.length) {
      game.players = defaultPlayers();
    }
    if (!game.options || typeof game.options !== "object") {
      game.options = { target: null, winCondition: "high" };
    }
    if (!Array.isArray(game.rounds)) game.rounds = [];
    var n = game.players.length;
    game.rounds.forEach(function (round) {
      if (!round.scores) round.scores = emptyScores(n);
      while (round.scores.length < n) round.scores.push(null);
      if (round.scores.length > n) round.scores = round.scores.slice(0, n);
    });
    var needed = Math.max(DEFAULT_HANDS, game.rounds.length);
    while (game.rounds.length < needed) {
      game.rounds.push({ scores: emptyScores(n) });
    }
    return game;
  }

  function filledRoundCount(game) {
    var count = 0;
    (game.rounds || []).forEach(function (round) {
      var scores = round.scores || [];
      for (var i = 0; i < scores.length; i++) {
        if (!S.isBlank(scores[i])) {
          count += 1;
          break;
        }
      }
    });
    return count;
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
    var target = draft.target;
    if (target === "" || target == null) target = null;
    else {
      target = Number(target);
      if (!isFinite(target) || target <= 0) {
        return { ok: false, error: "Target score must be a positive number, or left blank." };
      }
    }
    var rounds = [];
    var i;
    for (i = 0; i < DEFAULT_HANDS; i++) rounds.push({ scores: emptyScores(players.length) });
    return {
      ok: true,
      game: {
        id: draft.id || uid(),
        type: "generic",
        status: "in-progress",
        createdAt: draft.createdAt || Date.now(),
        updatedAt: Date.now(),
        players: players,
        options: {
          target: target,
          winCondition: draft.winCondition === "low" ? "low" : "high"
        },
        rounds: rounds
      }
    };
  }

  function totalsOf(game) {
    return S.genericTotals(game.players.length, game.rounds);
  }

  function syncStatus(game) {
    var st = S.genericStatus(totalsOf(game), game.options);
    game.status = st.over ? "finished" : "in-progress";
    return st;
  }

  function snapshot(game) {
    return JSON.parse(JSON.stringify({
      players: game.players,
      rounds: game.rounds,
      options: game.options
    }));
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
    game.options = prev.options;
    return true;
  }

  function parseScore(raw) {
    var text = String(raw == null ? "" : raw).trim();
    if (text === "") return { ok: true, value: null };
    var n = Number(text);
    if (!isFinite(n)) return { ok: false, error: "Enter a number." };
    return { ok: true, value: n };
  }

  /* ---------- Setup (unchanged flow) ---------- */

  function renderSetup(el, draft, emit) {
    draft.players = draft.players && draft.players.length ? draft.players : defaultPlayers();
    if (!draft.winCondition) draft.winCondition = "high";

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
          '<p class="lede">Add players and, if you like, a score you are playing to. You can also add or rename players on the score pad.</p>' +
          '<div class="panel">' +
            '<div class="field-label">Players</div>' +
            '<div id="player-list">' + rows + "</div>" +
            '<button type="button" class="btn btn-secondary" id="add-player"' +
              (draft.players.length >= MAX_PLAYERS ? " disabled" : "") + ">Add player</button>" +
          "</div>" +
          '<div class="panel">' +
            '<div class="field">' +
              '<label for="target">Target score (optional)</label>' +
              '<input class="input" id="target" type="number" inputmode="numeric" min="1" step="1" placeholder="None" value="' +
                (draft.target ? escapeHtml(draft.target) : "") + '">' +
            "</div>" +
            '<div class="field-label">Win condition</div>' +
            '<div class="segmented" role="group" aria-label="Win condition">' +
              '<button type="button" data-win="high" aria-pressed="' + (draft.winCondition !== "low") + '">High score wins</button>' +
              '<button type="button" data-win="low" aria-pressed="' + (draft.winCondition === "low") + '">Low score wins</button>' +
            "</div>" +
            '<p class="hint" style="margin-top:10px">If a target is set, the game ends when anyone reaches it. With “low score wins,” the lowest total at that point is the winner.</p>' +
          "</div>" +
          (error ? '<p class="error" role="alert">' + escapeHtml(error) + "</p>" : "") +
          '<div class="actions">' +
            '<button type="button" class="btn btn-primary btn-block" id="start-game">Start game</button>' +
          "</div>" +
        "</section>";
      bindSetup(el, draft, emit, paint);
    }
    paint();
  }

  function readSetup(el, draft) {
    var names = el.querySelectorAll("[data-role='name']");
    for (var i = 0; i < names.length; i++) {
      if (draft.players[i]) draft.players[i].name = names[i].value;
    }
    var target = el.querySelector("#target");
    draft.target = target ? target.value : draft.target;
  }

  function bindSetup(el, draft, emit, paint) {
    el.querySelector("#player-list").addEventListener("input", function (ev) {
      if (ev.target.getAttribute("data-role") === "name") {
        var i = Number(ev.target.closest(".player-row").getAttribute("data-index"));
        draft.players[i].name = ev.target.value;
      }
    });
    el.addEventListener("click", function (ev) {
      var remove = ev.target.closest("[data-role='remove']");
      if (remove) {
        readSetup(el, draft);
        if (draft.players.length > MIN_PLAYERS) {
          var i = Number(remove.closest(".player-row").getAttribute("data-index"));
          draft.players.splice(i, 1);
          paint();
        }
        return;
      }
      if (ev.target.id === "add-player") {
        readSetup(el, draft);
        if (draft.players.length < MAX_PLAYERS) {
          draft.players.push({ id: uid(), name: "Player " + (draft.players.length + 1) });
          paint();
        }
        return;
      }
      var winBtn = ev.target.closest("[data-win]");
      if (winBtn) {
        readSetup(el, draft);
        draft.winCondition = winBtn.getAttribute("data-win");
        paint();
        return;
      }
      if (ev.target.id === "start-game") {
        readSetup(el, draft);
        var made = createGame(draft);
        if (!made.ok) {
          paint(made.error);
          return;
        }
        emit("start", made.game);
      }
    });
  }

  /* ---------- Play ---------- */

  function renderPlay(el, game, emit) {
    migrate(game);
    var st = syncStatus(game);
    var totals = totalsOf(game);
    var banner = "";
    if (st.over && st.winners.length) {
      var winners = st.winners.map(function (i) { return game.players[i].name; });
      banner = winners.length === 1 ? winners[0] + " wins!" : "It's a tie: " + winners.join(" and ") + ".";
    }
    var hint = "Hold a name to rename or remove. Tap + to add a player.";
    if (st.target) {
      hint += " Playing to " + st.target + ", " + (st.winCondition === "low" ? "low" : "high") + " score wins.";
    }

    var extra = "";
    if (game._showOptions) {
      var t = game.options.target == null ? "" : game.options.target;
      extra =
        '<div class="sheet-options">' +
          '<div class="panel" style="margin-top:8px">' +
            '<div class="field">' +
              '<label for="edit-target">Target score (optional)</label>' +
              '<input class="input" id="edit-target" type="number" inputmode="numeric" min="1" step="1" placeholder="None" value="' + escapeHtml(t) + '">' +
            "</div>" +
            '<div class="segmented" role="group" aria-label="Win condition">' +
              '<button type="button" data-set-win="high" aria-pressed="' + (game.options.winCondition !== "low") + '">High score wins</button>' +
              '<button type="button" data-set-win="low" aria-pressed="' + (game.options.winCondition === "low") + '">Low score wins</button>' +
            "</div>" +
            '<div class="actions">' +
              '<button type="button" class="btn btn-primary" id="save-options">Save options</button>' +
            "</div>" +
          "</div>" +
        "</div>";
    }

    var rows = game.rounds.map(function (round, r) {
      return {
        id: "h" + (r + 1),
        label: "#" + (r + 1),
        cells: game.players.map(function (p, c) {
          var v = round.scores[c];
          return {
            value: S.isBlank(v) ? "" : v,
            aria: "Hand " + (r + 1) + " score for " + p.name
          };
        })
      };
    });

    function save() {
      syncStatus(game);
      emit("change", game);
    }

    Sheet.render(el, {
      columns: game.players,
      totals: totals,
      leaders: st.leader || [],
      rows: rows,
      banner: banner,
      hint: hint,
      extraHtml: extra,
      canUndo: canUndo(game),
      minColumns: MIN_PLAYERS,
      maxColumns: MAX_PLAYERS,
      canAddColumn: game.players.length < MAX_PLAYERS,
      canRemoveColumn: game.players.length > MIN_PLAYERS,
      toolbar: [
        { id: "add-hand", label: "Add hand", onClick: function () {
          pushUndo(game);
          game.rounds.push({ scores: emptyScores(game.players.length) });
          save();
          renderPlay(el, game, emit);
        } },
        { id: "edit-options", label: "Edit target", onClick: function () {
          game._showOptions = !game._showOptions;
          renderPlay(el, game, emit);
        } },
        { id: "new-game", label: "New game", className: "btn-ghost", onClick: function () {
          if (filledRoundCount(game) && !confirm("Start a new generic game? This one will stay under Resume until you delete it.")) {
            return;
          }
          emit("new-game", game);
        } }
      ],
      onCell: function (row, col, raw) {
        var parsed = parseScore(raw);
        var input = el.querySelector('input[data-row="' + row + '"][data-col="' + col + '"]');
        if (!parsed.ok) {
          if (input) input.value = S.isBlank(game.rounds[row].scores[col]) ? "" : game.rounds[row].scores[col];
          return;
        }
        var prev = game.rounds[row].scores[col];
        if (prev === parsed.value || (S.isBlank(prev) && parsed.value == null)) return;
        pushUndo(game);
        game.rounds[row].scores[col] = parsed.value;
        var next = syncStatus(game);
        Sheet.updateTotals(el, totalsOf(game), next.leader || []);
        save();
      },
      onAddColumn: function () {
        if (game.players.length >= MAX_PLAYERS) return;
        pushUndo(game);
        game.players.push({ id: uid(), name: "Player " + (game.players.length + 1) });
        game.rounds.forEach(function (round) { round.scores.push(null); });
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
        game.rounds.forEach(function (round) { round.scores.splice(index, 1); });
        save();
        renderPlay(el, game, emit);
      },
      onUndo: function () {
        if (!applyUndo(game)) return;
        save();
        renderPlay(el, game, emit);
      }
    });

    var optionsPanel = el.querySelector(".sheet-options");
    if (optionsPanel) {
      optionsPanel.addEventListener("click", function (ev) {
        var setWin = ev.target.closest("[data-set-win]");
        if (setWin) {
          optionsPanel.querySelectorAll("[data-set-win]").forEach(function (btn) {
            btn.setAttribute("aria-pressed", btn === setWin ? "true" : "false");
          });
          return;
        }
        if (ev.target.id === "save-options") {
          var raw = el.querySelector("#edit-target").value;
          var winBtn = optionsPanel.querySelector('[data-set-win][aria-pressed="true"]');
          pushUndo(game);
          if (raw === "") game.options.target = null;
          else {
            var num = Number(raw);
            if (!isFinite(num) || num <= 0) return;
            game.options.target = num;
          }
          game.options.winCondition = winBtn && winBtn.getAttribute("data-set-win") === "low" ? "low" : "high";
          game._showOptions = false;
          save();
          renderPlay(el, game, emit);
        }
      });
    }
  }

  function summary(game) {
    migrate(game);
    var totals = totalsOf(game);
    var filled = filledRoundCount(game);
    var parts = game.players.map(function (p, i) {
      return p.name + " " + totals[i];
    });
    return (filled ? filled + " hand" + (filled === 1 ? "" : "s") + " · " : "") + parts.join(", ");
  }

  root.GamesAssistantPads.register({
    id: "generic",
    name: "Generic",
    blurb: "Any game. Running totals, hands down the left, and an optional target.",
    status: "ready",
    sheet: true,
    createGame: createGame,
    renderSetup: renderSetup,
    renderPlay: renderPlay,
    summary: summary,
    migrate: migrate,
    defaultDraft: function () {
      return { players: defaultPlayers(), target: "", winCondition: "high" };
    }
  });
})(typeof globalThis !== "undefined" ? globalThis : this);
