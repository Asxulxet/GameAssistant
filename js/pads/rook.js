/**
 * Rook score pad, on the shared card-game sheet.
 * Two or three partnership teams. Each hand records trump, bid, bidding
 * team, and points taken. A made bid keeps the points taken; a set bidding
 * team scores exactly -bid. Hands total 180 points (soft warning only).
 */
(function (root) {
  "use strict";

  var S = root.GamesAssistant;
  var Sheet = root.GamesAssistantSheet;
  var MIN_TEAMS = S.ROOK_MIN_TEAMS;
  var MAX_TEAMS = S.ROOK_MAX_TEAMS;
  var undoStacks = {};

  var LOGO =
    '<svg class="rook-badge" viewBox="0 0 220 160" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Rook" preserveAspectRatio="xMidYMid meet">' +
    '<defs>' +
    '<linearGradient id="rook-field" x1="0" y1="0" x2="0" y2="1">' +
    '<stop offset="0" stop-color="#2B6CC4"/>' +
    '<stop offset="1" stop-color="#1E5AA8"/>' +
    '</linearGradient>' +
    '</defs>' +
    '<rect width="220" height="160" rx="10" fill="url(#rook-field)"/>' +
    '<rect x="4" y="4" width="212" height="152" rx="7" fill="none" stroke="#E8F1FC" stroke-width="1.6" opacity="0.42"/>' +
    '' +
    '<!-- Original crow-like rook bird, side-on, holding a fanned hand of cards. -->' +
    '<g transform="translate(-2,-4)">' +
    '<g fill="#161616">' +
    '<path d="M70 74' +
    'C48 58 28 48 8 50' +
    'C16 56 18 64 8 72' +
    'C18 70 20 78 8 90' +
    'C16 88 22 90 14 104' +
    'C32 96 50 92 68 86 Z"/>' +
    '<path d="M68 76' +
    'C60 50 78 26 114 30' +
    'C140 34 156 52 150 74' +
    'C146 94 128 110 102 110' +
    'C80 110 68 96 68 76 Z"/>' +
    '<circle cx="156" cy="50" r="23"/>' +
    '<path d="M174 42' +
    'C188 44 200 48 212 54' +
    'C200 54 190 55 178 58' +
    'C176 62 172 62 170 58' +
    'C168 50 170 44 174 42 Z"/>' +
    '<path d="M82 52' +
    'C98 34 132 36 146 56' +
    'C136 52 130 66 138 86' +
    'C126 78 116 76 106 84' +
    'C100 74 94 70 86 76' +
    'C82 64 80 56 82 52 Z"/>' +
    '<path d="M114 102' +
    'C118 112 128 120 142 122' +
    'L138 128' +
    'C122 124 108 114 106 102 Z"/>' +
    '</g>' +
    '<circle cx="162" cy="44" r="3.8" fill="#2B6CC4"/>' +
    '<circle cx="163.3" cy="43" r="1.2" fill="#F4F8FC"/>' +
    '' +
    '<!-- Four fanned cards, pips sized to stay legible when the badge is small. -->' +
    '<g>' +
    '<g transform="translate(108,62) rotate(-36)">' +
    '<rect width="32" height="44" rx="2.6" fill="#F7F3EA" stroke="#1c1915" stroke-width="1.2"/>' +
    '<path d="M16 7 L23 22 L16 37 L9 22 Z" fill="#C62828"/>' +
    '</g>' +
    '<g transform="translate(128,56) rotate(-14)">' +
    '<rect width="32" height="44" rx="2.6" fill="#F7F3EA" stroke="#1c1915" stroke-width="1.2"/>' +
    '<g fill="#1c1915" transform="translate(16,22)">' +
    '<circle cx="0" cy="-6.6" r="5.1"/>' +
    '<circle cx="-5.5" cy="1.4" r="5.1"/>' +
    '<circle cx="5.5" cy="1.4" r="5.1"/>' +
    '<path d="M-1.5 2 h3 v7 h4.2 l-5.7 6.4 h-1.8 l-5.7-6.4 h4.2 z"/>' +
    '</g>' +
    '</g>' +
    '<g transform="translate(148,54) rotate(8)">' +
    '<rect width="32" height="44" rx="2.6" fill="#F7F3EA" stroke="#1c1915" stroke-width="1.2"/>' +
    '<path d="M16 36 C16 36 5 25 5 16.2 C5 10 10 8.2 16 15 C22 8.2 27 10 27 16.2 C27 25 16 36 16 36Z" fill="#C62828"/>' +
    '</g>' +
    '<g transform="translate(166,60) rotate(30)">' +
    '<rect width="32" height="44" rx="2.6" fill="#F7F3EA" stroke="#1c1915" stroke-width="1.2"/>' +
    '<path d="M16 6 C16 6 5 19 5 24.4 C5 29.4 9.2 31 13.2 27.4 L12 36 h8 L18.8 27.4 C22.8 31 27 29.4 27 24.4 C27 19 16 6 16 6Z" fill="#1c1915"/>' +
    '</g>' +
    '</g>' +
    '' +
    '<g fill="none" stroke="#161616" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round">' +
    '<path d="M134 108 C142 116 154 118 168 112"/>' +
    '<path d="M132 104 C138 114 150 120 164 118"/>' +
    '<path d="M130 102 C132 112 136 120 146 124"/>' +
    '</g>' +
    '</g>' +
    '' +
    '<g fill="#FFFFFF" transform="translate(31,127)">' +
    '<path fill-rule="evenodd" d="M0 0 H17 C28 0 28 15.2 17.2 15.2 L30 26 H20 L10.2 15.2 H7 V26 H0 Z M7 3.6 V11.6 H15.4 C20.6 11.6 20.6 3.6 15.4 3.6 Z"/>' +
    '<path fill-rule="evenodd" transform="translate(40,0)" d="M16 0 C26.8 0 32 5.6 32 13 C32 20.4 26.8 26 16 26 C5.2 26 0 20.4 0 13 C0 5.6 5.2 0 16 0 Z M16 4.8 C9.6 4.8 7.2 8.2 7.2 13 C7.2 17.8 9.6 21.2 16 21.2 C22.4 21.2 24.8 17.8 24.8 13 C24.8 8.2 22.4 4.8 16 4.8 Z"/>' +
    '<path fill-rule="evenodd" transform="translate(82,0)" d="M16 0 C26.8 0 32 5.6 32 13 C32 20.4 26.8 26 16 26 C5.2 26 0 20.4 0 13 C0 5.6 5.2 0 16 0 Z M16 4.8 C9.6 4.8 7.2 8.2 7.2 13 C7.2 17.8 9.6 21.2 16 21.2 C22.4 21.2 24.8 17.8 24.8 13 C24.8 8.2 22.4 4.8 16 4.8 Z"/>' +
    '<path transform="translate(124,0)" d="M0 0 H7 V10.2 L18.4 0 H28 L14.2 13 L30 26 H20 L7 15 V26 H0 Z"/>' +
    '</g>' +
    '</svg>';

  function uid() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, function (ch) {
      return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch];
    });
  }

  function defaultTeam(i) {
    return {
      id: uid(),
      partners: ["Partner A", "Partner B"].map(function (base) {
        return i === 0 ? base : "Team " + (i + 1) + " " + base;
      })
    };
  }

  function defaultTeams() {
    return [
      { id: uid(), partners: ["Partner A", "Partner B"] },
      { id: uid(), partners: ["Partner C", "Partner D"] }
    ];
  }

  function teamLabel(team, i) {
    var names = ((team && team.partners) || []).map(function (n) { return String(n || "").trim(); }).filter(Boolean);
    return names.length ? names.join(" / ") : "Team " + (i + 1);
  }

  function emptyPoints(n) {
    var pts = [];
    for (var i = 0; i < n; i++) pts.push(null);
    return pts;
  }

  function emptyRound(n) {
    return { trump: null, bid: null, bidder: null, points: emptyPoints(n) };
  }

  function normalizeTeam(team, i) {
    var partners = (team && team.partners) ? team.partners.slice(0, 2) : [];
    while (partners.length < 2) partners.push("");
    if (team && !team.partners && team.name) {
      var parts = String(team.name).split(/\s*\/\s*/);
      partners = [parts[0] || "", parts[1] || ""];
    }
    return {
      id: (team && team.id) || uid(),
      partners: [
        String(partners[0] || "").trim() || ("Partner " + (i * 2 + 1)),
        String(partners[1] || "").trim() || ("Partner " + (i * 2 + 2))
      ]
    };
  }

  function migrate(game) {
    if (!game || typeof game !== "object") return game;
    if (!Array.isArray(game.teams) || !game.teams.length) {
      if (Array.isArray(game.players) && game.players.length) {
        game.teams = game.players.map(function (p, i) { return normalizeTeam(p, i); });
      } else {
        game.teams = defaultTeams();
      }
    }
    game.teams = game.teams.map(normalizeTeam);
    if (game.teams.length < MIN_TEAMS) {
      while (game.teams.length < MIN_TEAMS) game.teams.push(normalizeTeam(defaultTeam(game.teams.length), game.teams.length));
    }
    if (game.teams.length > MAX_TEAMS) game.teams = game.teams.slice(0, MAX_TEAMS);
    if (!game.options || typeof game.options !== "object") game.options = {};
    if (game.options.target == null) game.options.target = 300;
    if (game.options.winStyle !== "bid-out") game.options.winStyle = "first-to-target";
    if (!Array.isArray(game.rounds)) game.rounds = [];
    var n = game.teams.length;
    game.rounds.forEach(function (round) {
      if (round.trump === undefined) round.trump = null;
      if (round.bid === undefined) round.bid = null;
      if (round.bidder === undefined) round.bidder = null;
      if (!Array.isArray(round.points)) round.points = emptyPoints(n);
      while (round.points.length < n) round.points.push(null);
      if (round.points.length > n) round.points = round.points.slice(0, n);
    });
    if (!game.rounds.length) game.rounds.push(emptyRound(n));
    return game;
  }

  function createGame(draft) {
    draft = draft || {};
    var teams = (draft.teams || defaultTeams()).map(normalizeTeam);
    if (teams.length < MIN_TEAMS) {
      return { ok: false, error: "Rook is played with " + MIN_TEAMS + " or " + MAX_TEAMS + " teams." };
    }
    if (teams.length > MAX_TEAMS) {
      return { ok: false, error: "Rook allows at most " + MAX_TEAMS + " teams." };
    }
    var target = draft.target;
    if (target === "" || target == null) target = 300;
    else {
      target = Number(target);
      if (!isFinite(target) || target <= 0) {
        return { ok: false, error: "Target score must be a positive number." };
      }
    }
    var winStyle = draft.winStyle === "bid-out" ? "bid-out" : "first-to-target";
    return {
      ok: true,
      game: {
        id: draft.id || uid(),
        type: "rook",
        status: "in-progress",
        createdAt: draft.createdAt || Date.now(),
        updatedAt: Date.now(),
        teams: teams,
        options: { target: target, winStyle: winStyle },
        rounds: [emptyRound(teams.length)]
      }
    };
  }

  function snapshot(game) {
    return JSON.parse(JSON.stringify({
      teams: game.teams,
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
    game.teams = prev.teams;
    game.rounds = prev.rounds;
    game.options = prev.options;
    return true;
  }

  function filledHandCount(game) {
    var n = 0;
    (game.rounds || []).forEach(function (round) {
      if (S.rookHandFilled(round, game.teams.length)) n += 1;
    });
    return n;
  }

  function ensureAutoHand(game) {
    return S.appendEmptyIfLastFilled(
      game.rounds,
      function (round) { return S.rookHandFilled(round, game.teams.length); },
      function () { return emptyRound(game.teams.length); }
    );
  }

  function anyHandScored(result) {
    return (result.perRound || []).some(function (row) { return row != null; });
  }

  function ranksOf(result) {
    if (!anyHandScored(result)) return [];
    return S.denseRanks(result.totals).map(S.ordinal);
  }

  function leadersOf(st, result) {
    if (!anyHandScored(result)) return [];
    return st.leader || [];
  }

  function checkOf(round, teamCount) {
    var pts = round.points || [];
    var entered = 0;
    var total = 0;
    var i;
    for (i = 0; i < teamCount; i++) {
      if (S.isBlank(pts[i])) continue;
      entered += 1;
      total += Number(pts[i]) || 0;
    }
    if (!entered) return null;
    if (total === S.ROOK_HAND_POINTS && entered === teamCount) {
      return { ok: true, text: "180", aria: "Points total 180" };
    }
    return {
      ok: false,
      text: total + " \u2260 180",
      aria: "Points add to " + total + ", expected 180"
    };
  }

  function parseWhole(raw, allowEmpty) {
    var text = String(raw == null ? "" : raw).trim();
    if (text === "") return allowEmpty ? { ok: true, value: null } : { ok: false, error: "Enter a number." };
    var n = Number(text);
    if (!isFinite(n) || Math.floor(n) !== n) return { ok: false, error: "Enter a whole number." };
    return { ok: true, value: n };
  }

  function restoreScroll(el, fn) {
    var scroll = el.querySelector(".sheet-scroll");
    var top = scroll ? scroll.scrollTop : 0;
    var left = scroll ? scroll.scrollLeft : 0;
    fn();
    var next = el.querySelector(".sheet-scroll");
    if (next) {
      next.scrollTop = top;
      next.scrollLeft = left;
    }
  }

  /* ---------- Setup ---------- */

  function renderSetup(el, draft, emit) {
    draft.teams = (draft.teams && draft.teams.length ? draft.teams : defaultTeams()).map(normalizeTeam);
    if (draft.target == null || draft.target === "") draft.target = 300;
    if (draft.winStyle !== "bid-out") draft.winStyle = "first-to-target";

    function paint(error) {
      var preset = Number(draft.target) === 300 || Number(draft.target) === 500 ? String(draft.target) : "custom";
      var teamBlocks = draft.teams.map(function (team, i) {
        return (
          '<div class="panel team-setup" data-index="' + i + '">' +
            "<div class=\"field-label\">Team " + (i + 1) + "</div>" +
            '<div class="player-row">' +
              '<input class="input" type="text" maxlength="24" data-role="p0" aria-label="Team ' + (i + 1) + ' partner 1" value="' + escapeHtml(team.partners[0]) + '">' +
            "</div>" +
            '<div class="player-row">' +
              '<input class="input" type="text" maxlength="24" data-role="p1" aria-label="Team ' + (i + 1) + ' partner 2" value="' + escapeHtml(team.partners[1]) + '">' +
              '<button type="button" class="icon-btn" data-role="remove" aria-label="Remove team ' + (i + 1) + '"' +
                (draft.teams.length <= MIN_TEAMS ? " disabled" : "") + ">✕</button>" +
            "</div>" +
          "</div>"
        );
      }).join("");

      el.innerHTML =
        "<section>" +
          '<p class="lede">Rook is played by 2 or 3 partnership teams. Choose a target and how a team wins, then start scoring hands.</p>' +
          (error ? '<p class="error" role="alert">' + escapeHtml(error) + "</p>" : "") +
          teamBlocks +
          '<button type="button" class="btn btn-secondary" id="add-team"' +
            (draft.teams.length >= MAX_TEAMS ? " disabled" : "") + ">Add team</button>" +
          '<div class="panel" style="margin-top:14px">' +
            '<div class="field-label">Target score</div>' +
            '<div class="segmented" role="group" aria-label="Target score">' +
              '<button type="button" data-set-target="300" aria-pressed="' + (preset === "300") + '">300</button>' +
              '<button type="button" data-set-target="500" aria-pressed="' + (preset === "500") + '">500</button>' +
              '<button type="button" data-set-target="custom" aria-pressed="' + (preset === "custom") + '">Custom</button>' +
            "</div>" +
            '<div class="field" style="margin-top:10px' + (preset === "custom" ? "" : ";display:none") + '" id="custom-target-wrap">' +
              '<label for="custom-target">Custom target</label>' +
              '<input class="input" id="custom-target" type="number" inputmode="numeric" min="1" step="1" value="' +
                escapeHtml(preset === "custom" ? draft.target : "") + '">' +
            "</div>" +
          "</div>" +
          '<div class="panel">' +
            '<div class="field-label">How a team wins</div>' +
            '<div class="segmented" role="group" aria-label="Win style">' +
              '<button type="button" data-set-style="first-to-target" aria-pressed="' + (draft.winStyle !== "bid-out") + '">First to target</button>' +
              '<button type="button" data-set-style="bid-out" aria-pressed="' + (draft.winStyle === "bid-out") + '">Bid out</button>' +
            "</div>" +
            '<p class="hint" style="margin:10px 0 0">' +
              (draft.winStyle === "bid-out"
                ? "A team wins only by being the bidder and making its bid on the hand that takes its total to the target."
                : "The first team to reach the target wins. If two reach it on the same hand, the higher total wins.") +
            "</p>" +
          "</div>" +
          '<div class="actions" style="margin-top:16px">' +
            '<button type="button" class="btn btn-primary" id="start-game">Start game</button>' +
          "</div>" +
        "</section>";
    }

    function readForm() {
      el.querySelectorAll(".team-setup").forEach(function (block) {
        var i = Number(block.getAttribute("data-index"));
        if (!draft.teams[i]) return;
        var a = block.querySelector("[data-role='p0']");
        var b = block.querySelector("[data-role='p1']");
        draft.teams[i].partners = [a ? a.value : "", b ? b.value : ""];
      });
      var custom = el.querySelector("#custom-target");
      var pressed = el.querySelector("[data-set-target][aria-pressed='true']");
      var mode = pressed ? pressed.getAttribute("data-set-target") : "300";
      if (mode === "custom") {
        draft.target = custom && custom.value !== "" ? Number(custom.value) : "";
      } else {
        draft.target = Number(mode);
      }
    }

    paint();

    el.addEventListener("click", function (ev) {
      var remove = ev.target.closest("[data-role='remove']");
      if (remove) {
        readForm();
        if (draft.teams.length <= MIN_TEAMS) return;
        var block = remove.closest(".team-setup");
        draft.teams.splice(Number(block.getAttribute("data-index")), 1);
        paint();
        return;
      }
      if (ev.target.id === "add-team") {
        readForm();
        if (draft.teams.length >= MAX_TEAMS) return;
        draft.teams.push(normalizeTeam(defaultTeam(draft.teams.length), draft.teams.length));
        paint();
        return;
      }
      var setTarget = ev.target.closest("[data-set-target]");
      if (setTarget) {
        readForm();
        var mode = setTarget.getAttribute("data-set-target");
        draft.target = mode === "custom" ? (el.querySelector("#custom-target").value || "") : Number(mode);
        paint();
        return;
      }
      var setStyle = ev.target.closest("[data-set-style]");
      if (setStyle) {
        readForm();
        draft.winStyle = setStyle.getAttribute("data-set-style");
        paint();
        return;
      }
      if (ev.target.id === "start-game") {
        readForm();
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
    var result = S.rookTotals(game.teams.length, game.rounds);
    var st = S.rookStatus(game.teams.length, game.rounds, game.options);
    game.status = st.over ? "finished" : "in-progress";

    var banner = "";
    if (st.over && st.winners.length) {
      var names = st.winners.map(function (i) { return teamLabel(game.teams[i], i); });
      banner = names.length === 1 ? names[0] + " wins!" : "It's a tie: " + names.join(" and ") + ".";
    }

    var target = st.target;

    var extra = "";
    if (game._showOptions) {
      var preset = target === 300 || target === 500 ? String(target) : "custom";
      extra =
        '<div class="sheet-options">' +
          '<div class="panel" style="margin-top:8px">' +
            '<div class="field-label">Target score</div>' +
            '<div class="segmented" role="group" aria-label="Target score">' +
              '<button type="button" data-set-target="300" aria-pressed="' + (preset === "300") + '">300</button>' +
              '<button type="button" data-set-target="500" aria-pressed="' + (preset === "500") + '">500</button>' +
              '<button type="button" data-set-target="custom" aria-pressed="' + (preset === "custom") + '">Custom</button>' +
            "</div>" +
            '<div class="field" style="margin-top:10px" id="edit-target-wrap">' +
              '<label for="edit-target">Target</label>' +
              '<input class="input" id="edit-target" type="number" inputmode="numeric" min="1" step="1" value="' +
                escapeHtml(target == null ? "" : target) + '"' + (preset !== "custom" ? " readonly" : "") + ">" +
            "</div>" +
            '<div class="field-label" style="margin-top:12px">How a team wins</div>' +
            '<div class="segmented" role="group" aria-label="Win style">' +
              '<button type="button" data-set-style="first-to-target" aria-pressed="' + (game.options.winStyle !== "bid-out") + '">First to target</button>' +
              '<button type="button" data-set-style="bid-out" aria-pressed="' + (game.options.winStyle === "bid-out") + '">Bid out</button>' +
            "</div>" +
            '<div class="actions" style="margin-top:12px">' +
              '<button type="button" class="btn btn-primary" id="save-options">Save settings</button>' +
            "</div>" +
          "</div>" +
        "</div>";
    }

    var columns = game.teams.map(function (team, i) {
      return {
        id: team.id,
        name: teamLabel(team, i),
        partners: (team.partners || []).slice()
      };
    });

    var rows = game.rounds.map(function (round, r) {
      var scored = result.perRound[r];
      return {
        id: "h" + (r + 1),
        label: "#" + (r + 1),
        check: checkOf(round, game.teams.length),
        leads: [
          { value: round.trump || null },
          {
            bid: S.isBlank(round.bid) ? "" : round.bid,
            team: S.isBlank(round.bidder) ? null : round.bidder,
            teamLabel: S.isBlank(round.bidder) ? "" : "T" + (Number(round.bidder) + 1)
          }
        ],
        cells: game.teams.map(function (team, c) {
          var v = round.points[c];
          var sub = "";
          var subClass = "";
          if (scored) {
            var s = scored.scores[c];
            sub = (s > 0 ? "+" : "") + s;
            if (c === Number(round.bidder) && scored.set) subClass = "is-miss";
            else if (s < 0) subClass = "is-miss";
            else subClass = "is-made";
          }
          return {
            value: S.isBlank(v) ? "" : v,
            aria: "Hand " + (r + 1) + " points for " + teamLabel(team, c),
            subtitle: sub,
            subtitleClass: subClass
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
      partners: true,
      leadColumns: [
        { id: "trump", label: "Trump" },
        { id: "bid", label: "Bid" }
      ],
      totals: result.totals,
      leaders: leadersOf(st, result),
      ranks: ranksOf(result),
      rows: rows,
      banner: banner,
      extraHtml: extra,
      corner: {
        top: "",
        topHtml: LOGO,
        mid: "",
        partner: "",
        bottom: "Total"
      },
      canUndo: canUndo(game),
      minColumns: MIN_TEAMS,
      maxColumns: MAX_TEAMS,
      canAddColumn: game.teams.length < MAX_TEAMS,
      canRemoveColumn: game.teams.length > MIN_TEAMS,
      toolbar: [
        { id: "add-hand", label: "Add hand", onClick: function () {
          pushUndo(game);
          game.rounds.push(emptyRound(game.teams.length));
          save();
          refresh();
        } },
        { id: "edit-options", label: "Edit settings", onClick: function () {
          game._showOptions = !game._showOptions;
          refresh();
        } },
        { id: "new-game", label: "New game", className: "btn-ghost", onClick: function () {
          if (filledHandCount(game) && !confirm("Start a new Rook game? This one will stay under Resume until you delete it.")) {
            return;
          }
          emit("new-game", game);
        } }
      ],
      onCell: function (row, col, raw) {
        var parsed = parseWhole(raw, true);
        var input = el.querySelector('input[data-row="' + row + '"][data-col="' + col + '"]');
        if (!parsed.ok) {
          if (input) input.value = S.isBlank(game.rounds[row].points[col]) ? "" : game.rounds[row].points[col];
          return;
        }
        var prev = game.rounds[row].points[col];
        if (prev === parsed.value || (S.isBlank(prev) && parsed.value == null)) return;
        pushUndo(game);
        game.rounds[row].points[col] = parsed.value;
        var added = ensureAutoHand(game);
        save();
        if (added) refresh();
        else {
          var next = S.rookTotals(game.teams.length, game.rounds);
          var status = S.rookStatus(game.teams.length, game.rounds, game.options);
          game.status = status.over ? "finished" : "in-progress";
          Sheet.updateTotals(el, next.totals, leadersOf(status, next), ranksOf(next));
          Sheet.updateCheck(el, "h" + (row + 1), checkOf(game.rounds[row], game.teams.length));
          if (next.perRound[row]) {
            Sheet.updateSubscores(el, row, next.perRound[row].scores.map(function (s, c) {
              var cls = (c === Number(game.rounds[row].bidder) && next.perRound[row].set) || s < 0 ? "is-miss" : "is-made";
              return { text: (s > 0 ? "+" : "") + s, className: cls };
            }));
          }
          if (status.over) refresh();
        }
      },
      onTrump: function (row, color) {
        var prev = game.rounds[row].trump || null;
        if (prev === color) return;
        pushUndo(game);
        game.rounds[row].trump = color;
        save();
        refresh();
      },
      onBid: function (row, raw) {
        var parsed = parseWhole(raw, true);
        var input = el.querySelector('.sheet-bid-input[data-row="' + row + '"]');
        if (!parsed.ok) {
          if (input) input.value = S.isBlank(game.rounds[row].bid) ? "" : game.rounds[row].bid;
          return;
        }
        if (parsed.value === game.rounds[row].bid || (S.isBlank(game.rounds[row].bid) && parsed.value == null)) return;
        pushUndo(game);
        game.rounds[row].bid = parsed.value;
        var added = ensureAutoHand(game);
        save();
        if (added) refresh();
        else {
          var next = S.rookTotals(game.teams.length, game.rounds);
          var status = S.rookStatus(game.teams.length, game.rounds, game.options);
          game.status = status.over ? "finished" : "in-progress";
          Sheet.updateTotals(el, next.totals, leadersOf(status, next), ranksOf(next));
          if (status.over) refresh();
        }
      },
      onBidTeam: function (row, team) {
        var prev = game.rounds[row].bidder;
        if (prev === team || (S.isBlank(prev) && team == null)) return;
        pushUndo(game);
        game.rounds[row].bidder = team;
        var added = ensureAutoHand(game);
        save();
        refresh();
      },
      onAddColumn: function () {
        if (game.teams.length >= MAX_TEAMS) return;
        pushUndo(game);
        game.teams.push(normalizeTeam(defaultTeam(game.teams.length), game.teams.length));
        game.rounds.forEach(function (round) { round.points.push(null); });
        save();
        refresh();
      },
      onRenamePartners: function (index, names) {
        var next = [
          (names[0] || "").trim() || ("Partner " + (index * 2 + 1)),
          (names[1] || "").trim() || ("Partner " + (index * 2 + 2))
        ];
        if (next[0] === game.teams[index].partners[0] && next[1] === game.teams[index].partners[1]) return;
        pushUndo(game);
        game.teams[index].partners = next;
        save();
        refresh();
      },
      onRemove: function (index) {
        if (game.teams.length <= MIN_TEAMS) return;
        pushUndo(game);
        game.teams.splice(index, 1);
        game.rounds.forEach(function (round) {
          round.points.splice(index, 1);
          if (round.bidder != null) {
            if (round.bidder === index) round.bidder = null;
            else if (round.bidder > index) round.bidder -= 1;
          }
        });
        save();
        refresh();
      },
      onUndo: function () {
        if (!applyUndo(game)) return;
        save();
        refresh();
      }
    });

    var optionsPanel = el.querySelector(".sheet-options");
    if (optionsPanel) {
      optionsPanel.addEventListener("click", function (ev) {
        var setTarget = ev.target.closest("[data-set-target]");
        if (setTarget) {
          optionsPanel.querySelectorAll("[data-set-target]").forEach(function (btn) {
            btn.setAttribute("aria-pressed", btn === setTarget ? "true" : "false");
          });
          var input = el.querySelector("#edit-target");
          var mode = setTarget.getAttribute("data-set-target");
          if (input) {
            input.readOnly = mode !== "custom";
            if (mode !== "custom") input.value = mode;
          }
          return;
        }
        var setStyle = ev.target.closest("[data-set-style]");
        if (setStyle) {
          optionsPanel.querySelectorAll("[data-set-style]").forEach(function (btn) {
            btn.setAttribute("aria-pressed", btn === setStyle ? "true" : "false");
          });
          return;
        }
        if (ev.target.id === "save-options") {
          var raw = el.querySelector("#edit-target").value;
          var styleBtn = optionsPanel.querySelector("[data-set-style][aria-pressed='true']");
          var num = Number(raw);
          if (!isFinite(num) || num <= 0) return;
          pushUndo(game);
          game.options.target = num;
          game.options.winStyle = styleBtn && styleBtn.getAttribute("data-set-style") === "bid-out" ? "bid-out" : "first-to-target";
          game._showOptions = false;
          save();
          refresh();
        }
      });
    }
  }

  function summary(game) {
    migrate(game);
    var result = S.rookTotals(game.teams.length, game.rounds);
    var filled = filledHandCount(game);
    var parts = game.teams.map(function (t, i) {
      return teamLabel(t, i) + " " + result.totals[i];
    });
    return (filled ? filled + " hand" + (filled === 1 ? "" : "s") + " · " : "") + parts.join(", ");
  }

  root.GamesAssistantPads.register({
    id: "rook",
    name: "Rook",
    blurb: "Partnership bidding. Make the bid and keep your points, or go set for −bid.",
    status: "ready",
    sheet: true,
    createGame: createGame,
    renderSetup: renderSetup,
    renderPlay: renderPlay,
    summary: summary,
    migrate: migrate,
    defaultDraft: function () {
      return { teams: defaultTeams(), target: 300, winStyle: "first-to-target" };
    }
  });
})(typeof globalThis !== "undefined" ? globalThis : this);
