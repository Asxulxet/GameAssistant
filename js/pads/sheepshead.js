/**
 * Sheep's Head score pad, on the shared card-game sheet.
 * Four individual players. Each hand, players toggle Partner or
 * Anti-Partner (blank acts as Anti-Partner) and pick Over Half, All,
 * Shnider, or No Shnider. Totals are drawn as boxes and cap at 12
 * sides. The game ends when only one player has fewer than 12 sides.
 */
(function (root) {
  "use strict";

  var S = root.GamesAssistant;
  var Sheet = root.GamesAssistantSheet;
  var PLAYERS = S.SHEEPSHEAD_MAX_PLAYERS;
  var MAX_SIDES = S.SHEEPSHEAD_MAX_SIDES;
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
    var list = [];
    var i;
    for (i = 0; i < PLAYERS; i++) {
      list.push({ id: uid(), name: "Player " + (i + 1) });
    }
    return list;
  }

  function normalizePlayer(player, i) {
    return {
      id: (player && player.id) || uid(),
      name: String((player && player.name) || "").trim() || ("Player " + (i + 1))
    };
  }

  function emptyRoles() {
    return [null, null, null, null];
  }

  function emptyMarks() {
    return [null, null, null, null];
  }

  function emptyRound() {
    return { roles: emptyRoles(), marks: emptyMarks() };
  }

  function migrate(game) {
    if (!game || typeof game !== "object") return game;
    if (!Array.isArray(game.players) || !game.players.length) {
      game.players = defaultPlayers();
    }
    game.players = game.players.map(normalizePlayer);
    if (game.players.length < PLAYERS) {
      while (game.players.length < PLAYERS) {
        game.players.push(normalizePlayer(null, game.players.length));
      }
    }
    if (game.players.length > PLAYERS) game.players = game.players.slice(0, PLAYERS);
    if (!Array.isArray(game.rounds)) game.rounds = [];
    game.rounds.forEach(function (round) {
      if (!Array.isArray(round.roles)) round.roles = emptyRoles();
      while (round.roles.length < PLAYERS) round.roles.push(null);
      if (round.roles.length > PLAYERS) round.roles = round.roles.slice(0, PLAYERS);
      if (!Array.isArray(round.marks)) round.marks = emptyMarks();
      while (round.marks.length < PLAYERS) round.marks.push(null);
      if (round.marks.length > PLAYERS) round.marks = round.marks.slice(0, PLAYERS);
    });
    if (!game.rounds.length) game.rounds.push(emptyRound());
    return game;
  }

  function createGame(draft) {
    draft = draft || {};
    var players = (draft.players && draft.players.length ? draft.players : defaultPlayers()).map(normalizePlayer);
    if (players.length !== PLAYERS) {
      return { ok: false, error: "Sheep's Head is played with " + PLAYERS + " players." };
    }
    return {
      ok: true,
      game: {
        id: draft.id || uid(),
        type: "sheepshead",
        status: "in-progress",
        createdAt: draft.createdAt || Date.now(),
        updatedAt: Date.now(),
        players: players,
        rounds: [emptyRound()]
      }
    };
  }

  function snapshot(game) {
    return JSON.parse(JSON.stringify({
      players: game.players,
      rounds: game.rounds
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
    return true;
  }

  function filledHandCount(game) {
    var n = 0;
    (game.rounds || []).forEach(function (round) {
      if (S.sheepsheadHandFilled(round, PLAYERS)) n += 1;
    });
    return n;
  }

  function ensureAutoHand(game) {
    return S.appendEmptyIfLastFilled(
      game.rounds,
      function (round) { return S.sheepsheadHandFilled(round, PLAYERS); },
      emptyRound
    );
  }

  function restoreScroll(el, fn) {
    var scroll = el.querySelector(".sheet-scroll");
    var top = scroll ? scroll.scrollTop : 0;
    var left = scroll ? scroll.scrollLeft : 0;
    fn();
    scroll = el.querySelector(".sheet-scroll");
    if (scroll) {
      scroll.scrollTop = top;
      scroll.scrollLeft = left;
    }
  }

  /* ---------- Setup ---------- */

  function renderSetup(el, draft, emit) {
    draft.players = draft.players && draft.players.length ? draft.players : defaultPlayers();
    while (draft.players.length < PLAYERS) draft.players.push(normalizePlayer(null, draft.players.length));
    if (draft.players.length > PLAYERS) draft.players = draft.players.slice(0, PLAYERS);
    draft.players = draft.players.map(normalizePlayer);

    function paint(error) {
      var rows = draft.players.map(function (p, i) {
        return (
          '<div class="player-row" data-index="' + i + '">' +
            '<input class="input" type="text" maxlength="24" data-role="name" aria-label="Player ' + (i + 1) + ' name" value="' +
              escapeHtml(p.name) + '">' +
          "</div>"
        );
      }).join("");

      el.innerHTML =
        "<section>" +
          '<p class="lede">Sheep\'s Head is scored in sides, drawn as boxes, for four players. The last player under 12 sides loses.</p>' +
          '<div class="panel">' +
            '<div class="field-label">Players</div>' +
            '<div id="player-list">' + rows + "</div>" +
          "</div>" +
          '<p class="hint">On each hand, tap Partner or Anti-Partner, then choose Over Half, All, Shnider, or No Shnider. The winning team marks Over Half, or Partners mark All if they took every trick. The losing team marks Shnider if they took 31+ points, or No Shnider if not. With no Partners (sometimes used late after two players already have 3 boxes), each player is scored on their own mark: Over Half is 2 sides, anything else is 0.</p>' +
          (error ? '<p class="error" role="alert">' + escapeHtml(error) + "</p>" : "") +
          '<div class="actions">' +
            '<button type="button" class="btn btn-primary btn-block" id="start-game">Start game</button>' +
          "</div>" +
        "</section>";

      el.querySelector("#player-list").addEventListener("input", function (ev) {
        if (ev.target.getAttribute("data-role") === "name") {
          var i = Number(ev.target.closest(".player-row").getAttribute("data-index"));
          draft.players[i].name = ev.target.value;
        }
      });
      el.querySelector("#start-game").addEventListener("click", function () {
        var names = el.querySelectorAll("[data-role='name']");
        var i;
        for (i = 0; i < names.length; i++) {
          if (draft.players[i]) draft.players[i].name = names[i].value;
        }
        var made = createGame(draft);
        if (!made.ok) {
          paint(made.error);
          return;
        }
        emit("start", made.game);
      });
    }
    paint();
  }


  function applyMark(round, col, mark) {
    var mates = S.sheepsheadTeammateIndexes(round.roles, col, PLAYERS);
    var copyAll = mark === "all" && S.sheepsheadRole(round.roles[col]) !== "partner";
    if (copyAll || mates.length <= 1) {
      round.marks[col] = mark;
      return;
    }
    mates.forEach(function (i) { round.marks[i] = mark; });
  }

  function syncTeamMarks(round, col) {
    var mates = S.sheepsheadTeammateIndexes(round.roles, col, PLAYERS);
    if (mates.length <= 1) return;
    var marks = [];
    var i, m;
    for (i = 0; i < mates.length; i++) {
      if (mates[i] === col) continue;
      m = S.sheepsheadMark(round.marks[mates[i]]);
      if (m && !m.error && marks.indexOf(m) === -1) marks.push(m);
    }
    if (marks.length === 1) {
      round.marks[col] = marks[0];
      return;
    }
    m = S.sheepsheadMark(round.marks[col]);
    if (m && !m.error && marks.length === 0) {
      applyMark(round, col, m);
    }
  }

  /* ---------- Play ---------- */

  function roleLabel(role) {
    return S.sheepsheadRole(role) === "partner" ? "Partner" : "Anti-Partner";
  }

  function renderPlay(el, game, emit) {
    migrate(game);
    var result = S.sheepsheadTotals(PLAYERS, game.rounds);
    var st = S.sheepsheadStatus(PLAYERS, game.rounds);
    game.status = st.over ? "finished" : "in-progress";

    var banner = "";
    if (st.over) {
      if (st.losers.length === 1) {
        banner = game.players[st.losers[0]].name + " loses.";
      } else if (st.losers.length === 0) {
        banner = "Everyone reached 12 sides.";
      }
    }

    var columns = game.players.map(function (p) {
      return { id: p.id, name: p.name };
    });

    var totalHtml = result.totals.map(function (n) {
      return Sheet.sideBoxesHtml(n);
    });

    var markOptions = [{ value: "", label: "" }].concat(S.SHEEPSHEAD_MARKS.map(function (id) {
      return { value: id, label: S.SHEEPSHEAD_MARK_LABELS[id] };
    }));

    var rows = game.rounds.map(function (round, r) {
      var scored = result.perRound[r];
      var hand = S.sheepsheadHandScore(round.roles, round);
      var check = null;
      if (game._roleWarn === r) {
        check = { ok: false, text: "Max 2 Partners", aria: "At most 2 players can be Partners" };
      } else if (hand && !hand.ok && hand.error) {
        check = { ok: false, text: "Invalid", aria: hand.error };
      } else if (hand && hand.warn && hand.warnText) {
        check = { ok: false, text: hand.warnText, aria: hand.warnText };
      }
      return {
        id: "h" + (r + 1),
        label: "#" + (r + 1),
        check: check,
        cells: game.players.map(function (p, c) {
          var isPartner = S.sheepsheadRole(round.roles[c]) === "partner";
          var display = S.isBlank(round.marks[c]) ? "" : round.marks[c];
          var sub = "";
          var subClass = "";
          if (scored && scored.scores[c] > 0) {
            sub = "+" + scored.scores[c];
            subClass = "is-made";
          }
          return {
            value: display,
            options: markOptions,
            aria: "Hand " + (r + 1) + " result for " + p.name,
            subtitle: sub,
            subtitleClass: subClass,
            prefixHtml:
              '<button type="button" class="role-toggle' +
                (isPartner ? " is-partner" : " is-anti") +
                '" data-row="' + r + '" data-col="' + c + '" ' +
                'aria-label="' + escapeHtml(p.name) + " role, " + roleLabel(round.roles[c]) +
                '. Tap to toggle.">' +
                roleLabel(round.roles[c]) +
              "</button>"
          };
        })
      };
    });

    function save() { emit("change", game); }

    function refresh() {
      restoreScroll(el, function () { renderPlay(el, game, emit); });
    }

    Sheet.render(el, {
      columns: columns,
      totals: result.totals,
      totalHtml: totalHtml,
      boxes: true,
      leaders: [],
      rows: rows,
      banner: banner,
      corner: { top: "Hand", mid: "", bottom: "Total" },
      canUndo: canUndo(game),
      minColumns: PLAYERS,
      maxColumns: PLAYERS,
      canAddColumn: false,
      canRemoveColumn: false,
      toolbar: [
        { id: "add-hand", label: "Add hand", onClick: function () {
          pushUndo(game);
          game.rounds.push(emptyRound());
          save();
          refresh();
        } },
        { id: "new-game", label: "New game", className: "btn-ghost", onClick: function () {
          if (filledHandCount(game) && !confirm("Start a new Sheep's Head game? This one will stay under Resume until you delete it.")) {
            return;
          }
          emit("new-game", game);
        } }
      ],
      onUndo: function () {
        if (!applyUndo(game)) return;
        save();
        refresh();
      },
      onRename: function (index, name) {
        pushUndo(game);
        game.players[index].name = String(name || "").trim() || ("Player " + (index + 1));
        save();
        refresh();
      },
      onRole: function (row, col) {
        var round = game.rounds[row];
        if (!round) return;
        var current = S.sheepsheadRole(round.roles[col]);
        var next = current === "partner" ? "anti" : "partner";
        if (next === "partner" && S.sheepsheadPartnerIndexes(round.roles).length >= 2) {
          game._roleWarn = row;
          refresh();
          return;
        }
        pushUndo(game);
        game._roleWarn = null;
        round.roles[col] = next;
        syncTeamMarks(round, col);
        save();
        if (ensureAutoHand(game)) save();
        refresh();
      },
      onCell: function (row, col, raw) {
        var round = game.rounds[row];
        if (!round) return;
        var parsed = S.sheepsheadMark(raw);
        if (parsed && parsed.error) {
          game._roleWarn = null;
          refresh();
          return;
        }
        pushUndo(game);
        applyMark(round, col, parsed || null);
        save();
        if (ensureAutoHand(game)) save();
        refresh();
      }
    });
  }

  function summary(game) {
    migrate(game);
    var result = S.sheepsheadTotals(PLAYERS, game.rounds);
    var filled = filledHandCount(game);
    var parts = game.players.map(function (p, i) {
      return p.name + " " + result.totals[i];
    });
    return (filled ? filled + " hand" + (filled === 1 ? "" : "s") + " · " : "") + parts.join(", ");
  }

  root.GamesAssistantPads.register({
    id: "sheepshead",
    name: "Sheep's Head",
    blurb: "Four players, sides drawn as boxes. Last one under 12 sides loses.",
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
