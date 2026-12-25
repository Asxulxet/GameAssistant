/**
 * Settlers of Catan board and per-roll resource/commodity tracker.
 * Faithful mobile-friendly adaptation of the user's Catan workbook:
 * pointy-top hex ocean canvas, 7 land tiles (Hill, Forest, Pasture,
 * Field, Mountain, Gold Field, Desert), numbers 2-12, Robber, up to 6
 * player colors, Settlements and Cities on hex corners, and Base +
 * Cities & Knights yields (Cloth, Coins, Paper) per dice roll.
 */
(function (root) {
  "use strict";

  var S = root.GamesAssistant;
  var MIN_PLAYERS = 2;
  var MAX_PLAYERS = 8;
  var undoStacks = {};

  function uid() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  function escapeHtml(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (ch) {
      return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch];
    });
  }

  function defaultPlayers() {
    return ["White", "Blue", "Green", "Brown"].map(function (color) {
      return { id: uid(), color: color, name: color };
    });
  }

  function normalizePlayer(p, i) {
    var color = (p && S.CATAN_COLOR_META[p.color]) ? p.color : S.CATAN_COLORS[i % S.CATAN_COLORS.length];
    var name = String((p && p.name) || "").trim() || color;
    return { id: (p && p.id) || uid(), color: color, name: name };
  }

  function migrate(game) {
    if (!game || typeof game !== "object") return game;
    if (!Array.isArray(game.players) || !game.players.length) {
      game.players = defaultPlayers();
    }
    game.players = game.players.slice(0, MAX_PLAYERS).map(normalizePlayer);
    if (game.shape && game.shape.a && game.shape.b && game.shape.c) {
      game.shape = {
        a: S.catanClampDim(game.shape.a, S.CATAN_MIN_SIDE, S.CATAN_MAX_SIDE, 3),
        b: S.catanClampDim(game.shape.b, S.CATAN_MIN_SIDE, S.CATAN_MAX_SIDE, 3),
        c: S.catanClampDim(game.shape.c, S.CATAN_MIN_SIDE, S.CATAN_MAX_SIDE, 3)
      };
    }
    if (!game.rows || !game.cols) {
      var preset = S.catanPresetBoard(game.preset || "standard");
      game.rows = preset.rows;
      game.cols = preset.cols;
      if (!game.hexes || typeof game.hexes !== "object") game.hexes = preset.hexes;
    }
    if (!game.hexes || typeof game.hexes !== "object") game.hexes = {};
    if (!game.vertices || typeof game.vertices !== "object") game.vertices = {};
    game.citiesAndKnights = !!game.citiesAndKnights;
    game.rotation = S.catanNormalizeRotation(game.rotation);
    if (game.roll != null) {
      var r = Number(game.roll);
      game.roll = (isFinite(r) && r >= 2 && r <= 12) ? r : null;
    } else {
      game.roll = null;
    }
    return game;
  }

  function createGame(draft) {
    draft = draft || {};
    var players = (draft.players && draft.players.length ? draft.players : defaultPlayers()).map(normalizePlayer);
    if (players.length < MIN_PLAYERS || players.length > MAX_PLAYERS) {
      return { ok: false, error: "Choose between " + MIN_PLAYERS + " and " + MAX_PLAYERS + " players." };
    }
    var seenColors = {};
    for (var i = 0; i < players.length; i++) {
      if (seenColors[players[i].color]) {
        return { ok: false, error: "Each player needs a different color (" + players[i].color + " is used twice)." };
      }
      seenColors[players[i].color] = true;
    }
    var presetName = draft.preset || "standard";
    var board;
    if (presetName === "custom") {
      var sides = [draft.customA, draft.customB, draft.customC];
      var labels = ["A", "B", "C"];
      for (var si = 0; si < 3; si++) {
        var side = Number(sides[si]);
        if (!isFinite(side) || Math.round(side) !== side || side < S.CATAN_MIN_SIDE || side > S.CATAN_MAX_SIDE) {
          return { ok: false, error: "Side " + labels[si] + " must be a whole number from " + S.CATAN_MIN_SIDE + " to " + S.CATAN_MAX_SIDE + "." };
        }
      }
      board = S.catanShapeBoard(Number(draft.customA), Number(draft.customB), Number(draft.customC), draft.customFill === "ocean" ? "ocean" : "land");
    } else if (presetName === "expanded") {
      board = S.catanShapeBoard(3, 4, 4, "land", "expanded");
    } else {
      presetName = "standard";
      board = S.catanShapeBoard(3, 3, 3, "land", "standard");
    }
    return {
      ok: true,
      game: {
        id: draft.id || uid(),
        type: "catan",
        status: "in-progress",
        createdAt: draft.createdAt || Date.now(),
        updatedAt: Date.now(),
        preset: presetName,
        rows: board.rows,
        cols: board.cols,
        shape: board.shape,
        customFill: presetName === "custom" ? board.fill : null,
        citiesAndKnights: !!draft.citiesAndKnights,
        roll: 8,
        rotation: 0,
        players: players,
        hexes: board.hexes,
        vertices: {}
      }
    };
  }

  function snapshot(game) {
    return JSON.parse(JSON.stringify({
      players: game.players,
      citiesAndKnights: game.citiesAndKnights,
      roll: game.roll,
      rotation: game.rotation,
      hexes: game.hexes,
      vertices: game.vertices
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
    game.citiesAndKnights = prev.citiesAndKnights;
    game.roll = prev.roll;
    game.rotation = S.catanNormalizeRotation(prev.rotation);
    game.hexes = prev.hexes;
    game.vertices = prev.vertices;
    return true;
  }


  function addPlayerToGame(game) {
    migrate(game);
    if (game.players.length >= MAX_PLAYERS) return { ok: false, error: "At most " + MAX_PLAYERS + " players." };
    var color = nextUnusedColor(game.players);
    game.players.push({ id: uid(), color: color, name: color });
    return { ok: true, color: color };
  }

  function removePlayerFromGame(game, index) {
    migrate(game);
    if (game.players.length <= MIN_PLAYERS) return { ok: false, error: "Keep at least " + MIN_PLAYERS + " players." };
    if (index < 0 || index >= game.players.length) return { ok: false, error: "No such player." };
    var color = game.players[index].color;
    game.players.splice(index, 1);
    Object.keys(game.vertices || {}).forEach(function (vk) {
      if (game.vertices[vk] && game.vertices[vk].color === color) delete game.vertices[vk];
    });
    return { ok: true, color: color };
  }

  /* ---------- Setup ---------- */

  function nextUnusedColor(players) {
    var used = {};
    players.forEach(function (p) { used[p.color] = true; });
    for (var i = 0; i < S.CATAN_COLORS.length; i++) {
      if (!used[S.CATAN_COLORS[i]]) return S.CATAN_COLORS[i];
    }
    return S.CATAN_COLORS[0];
  }

  function customCountText(draft) {
    var a = Number(draft.customA), b = Number(draft.customB), c = Number(draft.customC);
    if (![a, b, c].every(function (n) { return isFinite(n) && Math.round(n) === n && n >= S.CATAN_MIN_SIDE && n <= S.CATAN_MAX_SIDE; })) {
      return "Each side must be a whole number from " + S.CATAN_MIN_SIDE + " to " + S.CATAN_MAX_SIDE + ".";
    }
    return a + " × " + b + " × " + c + " · " + S.catanHexCount(a, b, c) + " hexes";
  }

  function renderSetup(el, draft, emit) {
    draft.players = (draft.players && draft.players.length ? draft.players : defaultPlayers()).map(normalizePlayer);
    if (!draft.preset) draft.preset = "standard";
    if (draft.citiesAndKnights === undefined) draft.citiesAndKnights = false;
    if (draft.customA == null) draft.customA = 3;
    if (draft.customB == null) draft.customB = 3;
    if (draft.customC == null) draft.customC = 3;
    if (!draft.customFill) draft.customFill = "land";

    function paint(error) {
      var rows = draft.players.map(function (p, i) {
        var meta = S.CATAN_COLOR_META[p.color] || S.CATAN_COLOR_META.White;
        var colorOpts = S.CATAN_COLORS.map(function (c) {
          return '<option value="' + c + '"' + (c === p.color ? " selected" : "") + ">" + c + "</option>";
        }).join("");
        return (
          '<div class="catan-setup-row" data-index="' + i + '">' +
            '<span class="catan-swatch" style="background:' + meta.bg + ";border-color:" + meta.border + '"></span>' +
            '<select class="input catan-color-select" data-role="color" aria-label="Player ' + (i + 1) + ' color">' +
              colorOpts +
            "</select>" +
            '<input class="input" type="text" maxlength="20" data-role="name" aria-label="Player ' + (i + 1) + ' name" value="' +
              escapeHtml(p.name) + '">' +
            (draft.players.length > MIN_PLAYERS
              ? '<button type="button" class="btn btn-ghost catan-rm" data-role="remove" aria-label="Remove player">&times;</button>'
              : "") +
          "</div>"
        );
      }).join("");

      el.innerHTML =
        "<section>" +
          '<p class="lede">Track your Catan board, settlements, cities, and what every player collects on each dice roll.</p>' +
          '<div class="panel">' +
            '<div class="field-label">Players (2–8)</div>' +
            '<div id="catan-player-list">' + rows + "</div>" +
            (draft.players.length < MAX_PLAYERS
              ? '<button type="button" class="btn btn-secondary btn-sm" id="catan-add-player">+ Add player</button>'
              : "") +
          "</div>" +
          '<div class="panel">' +
            '<div class="field-label">Board &amp; Expansion</div>' +
            '<div class="catan-preset-grid" id="catan-presets">' +
              '<button type="button" class="catan-preset-btn' + (draft.preset === "standard" ? " is-active" : "") + '" data-preset="standard">' +
                '<strong>Standard</strong><span>3×3×3 · 19 hexes</span>' +
              "</button>" +
              '<button type="button" class="catan-preset-btn' + (draft.preset === "expanded" ? " is-active" : "") + '" data-preset="expanded">' +
                '<strong>5–6 Player</strong><span>3×4×4 · 30 hexes</span>' +
              "</button>" +
              '<button type="button" class="catan-preset-btn' + (draft.preset === "custom" ? " is-active" : "") + '" data-preset="custom">' +
                '<strong>Custom</strong><span>Set A × B × C</span>' +
              "</button>" +
            "</div>" +
            (draft.preset === "custom"
              ? '<div class="catan-custom-dims is-abc" id="catan-custom-dims">' +
                  '<label class="catan-dim">A' +
                    '<input class="input" id="catan-side-a" type="number" inputmode="numeric" min="' + S.CATAN_MIN_SIDE + '" max="' + S.CATAN_MAX_SIDE + '" step="1" value="' + escapeHtml(draft.customA) + '">' +
                  "</label>" +
                  '<label class="catan-dim">B' +
                    '<input class="input" id="catan-side-b" type="number" inputmode="numeric" min="' + S.CATAN_MIN_SIDE + '" max="' + S.CATAN_MAX_SIDE + '" step="1" value="' + escapeHtml(draft.customB) + '">' +
                  "</label>" +
                  '<label class="catan-dim">C' +
                    '<input class="input" id="catan-side-c" type="number" inputmode="numeric" min="' + S.CATAN_MIN_SIDE + '" max="' + S.CATAN_MAX_SIDE + '" step="1" value="' + escapeHtml(draft.customC) + '">' +
                  "</label>" +
                "</div>" +
                '<p class="catan-hex-count" id="catan-hex-count">' + customCountText(draft) + "</p>" +
                '<div class="catan-fill-row" role="group" aria-label="Starting board">' +
                  '<button type="button" class="catan-fill-btn' + (draft.customFill !== "ocean" ? " is-active" : "") + '" data-fill="land">Prefilled land</button>' +
                  '<button type="button" class="catan-fill-btn' + (draft.customFill === "ocean" ? " is-active" : "") + '" data-fill="ocean">Blank ocean</button>' +
                "</div>"
              : "") +
            '<label class="catan-ck-check">' +
              '<input type="checkbox" id="catan-ck"' + (draft.citiesAndKnights ? " checked" : "") + "> " +
              '<span><strong>Cities &amp; Knights</strong> — Cities produce Cloth, Coins, and Paper</span>' +
            "</label>" +
          "</div>" +
          (error ? '<p class="error" role="alert">' + escapeHtml(error) + "</p>" : "") +
          '<div class="actions">' +
            '<button type="button" class="btn btn-primary btn-block" id="start-game">Start game</button>' +
          "</div>" +
        "</section>";

      el.querySelector("#catan-player-list").addEventListener("input", function (ev) {
        var row = ev.target.closest(".catan-setup-row");
        if (!row) return;
        var i = Number(row.getAttribute("data-index"));
        if (ev.target.getAttribute("data-role") === "name") {
          draft.players[i].name = ev.target.value;
        }
      });

      el.querySelector("#catan-player-list").addEventListener("change", function (ev) {
        var row = ev.target.closest(".catan-setup-row");
        if (!row) return;
        var i = Number(row.getAttribute("data-index"));
        if (ev.target.getAttribute("data-role") === "color") {
          var prevColor = draft.players[i].color;
          var nextColor = ev.target.value;
          draft.players[i].color = nextColor;
          if (!draft.players[i].name || draft.players[i].name === prevColor) {
            draft.players[i].name = nextColor;
          }
          paint();
        }
      });

      el.querySelector("#catan-player-list").addEventListener("click", function (ev) {
        if (ev.target.getAttribute("data-role") === "remove") {
          var row = ev.target.closest(".catan-setup-row");
          var i = Number(row.getAttribute("data-index"));
          draft.players.splice(i, 1);
          paint();
        }
      });

      var addBtn = el.querySelector("#catan-add-player");
      if (addBtn) {
        addBtn.addEventListener("click", function () {
          var c = nextUnusedColor(draft.players);
          draft.players.push({ id: uid(), color: c, name: c });
          paint();
        });
      }

      el.querySelectorAll("[data-preset]").forEach(function (btn) {
        btn.addEventListener("click", function () {
          draft.preset = btn.getAttribute("data-preset");
          paint();
        });
      });

      [["#catan-side-a", "customA"], ["#catan-side-b", "customB"], ["#catan-side-c", "customC"]].forEach(function (pair) {
        var input = el.querySelector(pair[0]);
        if (!input) return;
        function sync() {
          draft[pair[1]] = input.value;
          var count = el.querySelector("#catan-hex-count");
          if (count) count.textContent = customCountText(draft);
        }
        input.addEventListener("input", sync);
        input.addEventListener("change", sync);
      });
      el.querySelectorAll("[data-fill]").forEach(function (btn) {
        btn.addEventListener("click", function () {
          draft.customFill = btn.getAttribute("data-fill");
          paint();
        });
      });

      el.querySelector("#catan-ck").addEventListener("change", function (ev) {
        draft.citiesAndKnights = !!ev.target.checked;
      });

      el.querySelector("#start-game").addEventListener("click", function () {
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

  /* ---------- Play ---------- */

  function hexPointsAttr(corners) {
    return corners.map(function (pt) {
      return pt.x.toFixed(1) + "," + pt.y.toFixed(1);
    }).join(" ");
  }

  function renderBoardSvg(game, grid, yields, zoom) {
    zoom = zoom || 1;
    var steps = S.catanNormalizeRotation(game.rotation);
    var box = S.catanRotatedViewBox(grid, steps);
    var angle = box.angle;

    var matchSet = {};
    (yields.matchingHexKeys || []).forEach(function (k) { matchSet[k] = true; });

    var hexSvg = grid.hexes.map(function (h) {
      var hd = game.hexes[h.key];
      var isLand = !!(hd && hd.tile);
      var meta = isLand ? (S.CATAN_TILE_META[hd.tile] || S.CATAN_TILE_META.Desert) : null;
      var fill = meta ? meta.bg : "#5b9bd5";
      var ink = meta ? meta.ink : "#ffffff";
      var isMatch = !!matchSet[h.key];
      var stroke = isMatch ? "#ffffff" : (isLand ? "#24211c" : "rgba(255,255,255,0.34)");
      var sw = isMatch ? "8" : (isLand ? "3.5" : "2");
      var pts = hexPointsAttr(h.corners);

      var label = "";
      if (isLand) {
        var tileLabel = hd.tile === "Gold Field" ? "Gold" : hd.tile;
        var hasNum = hd.tile !== "Desert" && hd.number != null && hd.number !== "";
        var numY = hasNum ? (h.y + 18) : h.y;
        var nameY = hasNum ? (h.y - 18) : (hd.robber ? h.y - 14 : h.y + 6);
        label += '<text x="' + h.x.toFixed(1) + '" y="' + nameY.toFixed(1) + '" text-anchor="middle" ' +
          'font-size="25" font-weight="800" fill="' + ink + '">' + escapeHtml(tileLabel) + "</text>";
        if (hasNum) {
          var isHot = Number(hd.number) === 6 || Number(hd.number) === 8;
          var numFill = hd.robber ? "rgba(0,0,0,0.45)" : (isHot && hd.tile !== "Hill" ? "#b91c1c" : ink);
          var numInner = '<text x="' + h.x.toFixed(1) + '" y="' + numY.toFixed(1) + '" text-anchor="middle" ' +
            'font-size="30" font-weight="800" fill="' + numFill + '">' + escapeHtml(hd.number) + "</text>";
          if (hd.robber) {
            numInner += '<line x1="' + (h.x - 24).toFixed(1) + '" y1="' + (numY - 10).toFixed(1) +
              '" x2="' + (h.x + 24).toFixed(1) + '" y2="' + (numY - 10).toFixed(1) +
              '" stroke="#b91c1c" stroke-width="5" stroke-linecap="round"/>';
          }
          label += numInner;
        }
        if (hd.robber) {
          var ry = hasNum ? (h.y + 44) : (h.y + 26);
          label += '<rect x="' + (h.x - 46).toFixed(1) + '" y="' + (ry - 21).toFixed(1) + '" width="92" height="27" rx="8" fill="#dc2626"/>' +
            '<text x="' + h.x.toFixed(1) + '" y="' + ry.toFixed(1) + '" text-anchor="middle" font-size="18" font-weight="900" fill="#ffffff">ROBBER</text>';
        }
      }

      return (
        '<g class="catan-hex' + (isLand ? " is-land" : " is-ocean") + (isMatch ? " is-match" : "") + '" ' +
          'data-hex="' + h.key + '" role="button" tabindex="0" ' +
          'aria-label="Hex ' + (h.r + 1) + "," + (h.c + 1) + (isLand ? " " + hd.tile + (hd.number ? " " + hd.number : "") : " Ocean") + '">' +
          '<polygon points="' + pts + '" fill="' + fill + '" stroke="' + stroke + '" stroke-width="' + sw + '" stroke-linejoin="round"/>' +
          (isMatch ? '<polygon points="' + pts + '" fill="none" stroke="#1c1915" stroke-width="2.5" stroke-dasharray="10 6" stroke-linejoin="round"/>' : "") +
          (label
            ? '<g class="catan-hex-labels"' + (angle ? ' transform="rotate(' + (-angle) + " " + h.x.toFixed(1) + " " + h.y.toFixed(1) + ')"' : "") + ">" + label + "</g>"
            : "") +
        "</g>"
      );
    }).join("");

    var vertSvg = grid.vertices.map(function (v) {
      var est = game.vertices[v.key];
      var touchesLand = v.hexKeys.some(function (hk) {
        return !!(game.hexes[hk] && game.hexes[hk].tile);
      });
      if (!touchesLand && !est) return "";

      var cx = v.x.toFixed(1);
      var cy = v.y.toFixed(1);
      var shape = "";
      var aria = "Empty corner";
      if (est && est.color && est.type) {
        var cm = S.CATAN_COLOR_META[est.color] || S.CATAN_COLOR_META.White;
        aria = est.color + " " + est.type;
        if (est.type === "City") {
          shape =
            '<rect x="' + (v.x - 25).toFixed(1) + '" y="' + (v.y - 25).toFixed(1) + '" width="50" height="50" rx="7" ' +
              'fill="' + cm.bg + '" stroke="#1c1915" stroke-width="4.5"/>' +
            '<text x="' + cx + '" y="' + (v.y + 8).toFixed(1) + '" text-anchor="middle" font-size="24" font-weight="900" fill="' + cm.ink + '">C</text>';
        } else {
          shape =
            '<circle cx="' + cx + '" cy="' + cy + '" r="24" fill="' + cm.bg + '" stroke="#1c1915" stroke-width="3.5"/>' +
            '<text x="' + cx + '" y="' + (v.y + 7).toFixed(1) + '" text-anchor="middle" font-size="21" font-weight="900" fill="' + cm.ink + '">S</text>';
        }
        shape = '<g class="catan-corner-mark"' + (angle ? ' transform="rotate(' + (-angle) + " " + v.x.toFixed(1) + " " + v.y.toFixed(1) + ')"' : "") + ">" + shape + "</g>";
      } else {
        shape = '<circle cx="' + cx + '" cy="' + cy + '" r="17" fill="#fee7ba" stroke="#5c4724" stroke-width="2.5"/>';
      }

      return (
        '<g class="catan-vertex' + (est ? " is-built" : "") + '" data-vertex="' + v.key + '" role="button" tabindex="0" aria-label="' + escapeHtml(aria) + '">' +
          '<circle cx="' + cx + '" cy="' + cy + '" r="36" fill="transparent"/>' +
          shape +
        "</g>"
      );
    }).join("");

    var styleAttr = ' style="width:' + (zoom * 100).toFixed(1) + '%;max-width:none"';
    var rotAttr = angle
      ? ' transform="rotate(' + angle + " " + box.cx.toFixed(1) + " " + box.cy.toFixed(1) + ')"'
      : "";

    return (
      '<svg class="catan-svg" data-rotation="' + steps + '" data-angle="' + angle + '" viewBox="' +
        box.x.toFixed(1) + " " + box.y.toFixed(1) + " " + box.w.toFixed(1) + " " + box.h.toFixed(1) + '"' +
        styleAttr + ' role="img" aria-label="Catan hex board, rotated ' + angle + ' degrees">' +
        '<g class="catan-board-rot"' + rotAttr + ">" +
          '<g class="catan-hexes">' + hexSvg + "</g>" +
          '<g class="catan-vertices">' + vertSvg + "</g>" +
        "</g>" +
      "</svg>"
    );
  }

  function renderPlay(el, game, emit) {
    migrate(game);
    var grid = S.catanGridFor(game);
    var modal = null; // { kind: "hex", key } | { kind: "vertex", key } | { kind: "player", index }
    var zoom = 1;
    var suppressTap = false;

    function save() { emit("change", game); }

    function paint() {
      var yields = S.catanRollYields(game);
      var scroll = el.querySelector(".catan-board-scroll");
      var scrollTop = scroll ? scroll.scrollTop : 0;
      var scrollLeft = scroll ? scroll.scrollLeft : 0;

      var rollBtns = S.CATAN_ROLLS.map(function (num) {
        var active = Number(game.roll) === num ? " is-active" : "";
        var hot = (num === 6 || num === 8) ? " is-hot" : "";
        var seven = num === 7 ? " is-seven" : "";
        return (
          '<button type="button" class="catan-roll-btn' + active + hot + seven + '" data-roll="' + num + '"' +
            ' aria-pressed="' + (active ? "true" : "false") + '">' + num + "</button>"
        );
      }).join("");

      var payoutRows = game.players.map(function (p, i) {
        var meta = S.CATAN_COLOR_META[p.color] || S.CATAN_COLOR_META.White;
        var y = yields.byColor[p.color] || { text: "None", items: [] };
        var hasYield = y.items && y.items.length > 0;
        return (
          '<button type="button" class="catan-payout-row' + (hasYield ? " has-yield" : " is-none") + '" ' +
            'style="background:' + meta.bg + ";color:" + meta.ink + ";border-color:" + meta.border + '" ' +
            'data-player-color="' + escapeHtml(p.color) + '" data-manage-player="' + i + '" aria-label="Edit ' + escapeHtml(p.name) + '">' +
            '<span class="catan-payout-name">' + escapeHtml(p.name) + "</span>" +
            '<span class="catan-payout-sep">:</span>' +
            '<span class="catan-payout-val">' + escapeHtml(y.text) + "</span>" +
          "</button>"
        );
      }).join("");

      var modalHtml = "";
      if (modal && modal.kind === "hex") {
        var hd = game.hexes[modal.key] || { tile: null, number: null, robber: false };
        var rc = modal.key.split(",");
        var tileBtns = S.CATAN_TILES.map(function (t) {
          var tm = S.CATAN_TILE_META[t];
          var active = hd.tile === t ? " is-active" : "";
          return (
            '<button type="button" class="catan-pick-btn' + active + '" data-pick-tile="' + escapeHtml(t) + '" ' +
              'style="background:' + tm.bg + ";color:" + tm.ink + '">' + escapeHtml(t) + "</button>"
          );
        }).join("") +
          '<button type="button" class="catan-pick-btn catan-pick-ocean' + (!hd.tile ? " is-active" : "") + '" data-pick-tile="">Ocean (clear)</button>';

        var showNums = !!(hd.tile && hd.tile !== "Desert");
        var numBtns = S.CATAN_TILE_NUMBERS.map(function (n) {
          var active = Number(hd.number) === n ? " is-active" : "";
          return '<button type="button" class="catan-num-btn' + active + '" data-pick-num="' + n + '">' + n + "</button>";
        }).join("") +
          '<button type="button" class="catan-num-btn' + (hd.number == null ? " is-active" : "") + '" data-pick-num="">None</button>';

        modalHtml =
          '<div class="catan-modal-backdrop" id="catan-modal-backdrop">' +
            '<div class="catan-modal" role="dialog" aria-modal="true" aria-label="Edit hex">' +
              '<div class="catan-modal-head">' +
                '<strong>Hex (' + (Number(rc[0]) + 1) + ", " + (Number(rc[1]) + 1) + ")</strong>" +
                '<button type="button" class="btn btn-ghost catan-close" id="catan-modal-close" aria-label="Close">&times;</button>' +
              "</div>" +
              '<div class="field-label">Tile</div>' +
              '<div class="catan-pick-grid">' + tileBtns + "</div>" +
              (showNums
                ? '<div class="field-label">Number</div><div class="catan-num-grid">' + numBtns + "</div>"
                : "") +
              (hd.tile
                ? '<div class="catan-modal-actions">' +
                    '<button type="button" class="btn ' + (hd.robber ? "btn-secondary" : "btn-danger") + '" id="catan-toggle-robber">' +
                      (hd.robber ? "Remove Robber" : "Move Robber here") +
                    "</button>" +
                    '<button type="button" class="btn btn-primary" id="catan-modal-done">Done</button>' +
                  "</div>"
                : '<div class="catan-modal-actions">' +
                    '<button type="button" class="btn btn-primary" id="catan-modal-done">Done</button>' +
                  "</div>") +
            "</div>" +
          "</div>";
      } else if (modal && modal.kind === "vertex") {
        var vObj = grid.vertexMap[modal.key];
        var cur = game.vertices[modal.key] || null;
        var adjDesc = (vObj ? vObj.hexKeys : []).map(function (hk) {
          var h = game.hexes[hk];
          if (!h || !h.tile) return null;
          return h.tile + (h.number ? " " + h.number : "");
        }).filter(Boolean).join(" · ") || "Ocean corner";

        var upgradeBtn = "";
        if (cur && cur.type === "Settlement") {
          var um = S.CATAN_COLOR_META[cur.color] || S.CATAN_COLOR_META.White;
          upgradeBtn =
            '<button type="button" class="btn btn-block catan-upgrade-btn" data-place-color="' + escapeHtml(cur.color) + '" data-place-type="City" ' +
              'style="background:' + um.bg + ";color:" + um.ink + ";border:2px solid " + um.border + '">' +
              "Upgrade to " + escapeHtml(cur.color) + " City" +
            "</button>";
        }

        var playerChoices = game.players.map(function (p) {
          var pm = S.CATAN_COLOR_META[p.color] || S.CATAN_COLOR_META.White;
          var isSet = cur && cur.color === p.color && cur.type === "Settlement";
          var isCity = cur && cur.color === p.color && cur.type === "City";
          return (
            '<div class="catan-est-row">' +
              '<span class="catan-est-label" style="background:' + pm.bg + ";color:" + pm.ink + ";border-color:" + pm.border + '">' +
                escapeHtml(p.name) +
              "</span>" +
              '<button type="button" class="btn btn-sm ' + (isSet ? "btn-primary" : "btn-secondary") + '" ' +
                'data-place-color="' + escapeHtml(p.color) + '" data-place-type="Settlement">Settlement</button>' +
              '<button type="button" class="btn btn-sm ' + (isCity ? "btn-primary" : "btn-secondary") + '" ' +
                'data-place-color="' + escapeHtml(p.color) + '" data-place-type="City">City</button>' +
            "</div>"
          );
        }).join("");

        modalHtml =
          '<div class="catan-modal-backdrop" id="catan-modal-backdrop">' +
            '<div class="catan-modal" role="dialog" aria-modal="true" aria-label="Edit corner">' +
              '<div class="catan-modal-head">' +
                '<div><strong>Corner</strong><div class="catan-modal-sub">' + escapeHtml(adjDesc) + "</div></div>" +
                '<button type="button" class="btn btn-ghost catan-close" id="catan-modal-close" aria-label="Close">&times;</button>' +
              "</div>" +
              upgradeBtn +
              '<div class="catan-est-list">' + playerChoices + "</div>" +
              '<div class="catan-modal-actions">' +
                (cur ? '<button type="button" class="btn btn-danger" id="catan-clear-vertex">Clear corner</button>' : "<span></span>") +
                '<button type="button" class="btn btn-primary" id="catan-modal-done">Done</button>' +
              "</div>" +
            "</div>" +
          "</div>";
      } else if (modal && modal.kind === "player") {
        var pi = modal.index;
        var player = game.players[pi];
        if (!player) {
          modal = null;
        } else {
          var used = {};
          game.players.forEach(function (other, oi) { if (oi !== pi) used[other.color] = true; });
          var colorBtns = S.CATAN_COLORS.map(function (c) {
            var cm = S.CATAN_COLOR_META[c];
            var active = player.color === c ? " is-active" : "";
            var taken = used[c] ? " disabled" : "";
            return '<button type="button" class="catan-pick-btn' + active + '" data-player-color-pick="' + c + '"' + taken +
              ' style="background:' + cm.bg + ";color:" + cm.ink + '">' + c + "</button>";
          }).join("");
          modalHtml =
            '<div class="catan-modal-backdrop" id="catan-modal-backdrop">' +
              '<div class="catan-modal" role="dialog" aria-modal="true" aria-label="Edit player">' +
                '<div class="catan-modal-head">' +
                  '<strong>Player</strong>' +
                  '<button type="button" class="btn btn-ghost catan-close" id="catan-modal-close" aria-label="Close">&times;</button>' +
                "</div>" +
                '<label class="catan-dim">Name' +
                  '<input class="input" id="catan-player-name" type="text" maxlength="20" value="' + escapeHtml(player.name) + '">' +
                "</label>" +
                '<div class="field-label" style="margin-top:10px">Color</div>' +
                '<div class="catan-pick-grid">' + colorBtns + "</div>" +
                '<div class="catan-modal-actions">' +
                  (game.players.length > MIN_PLAYERS
                    ? '<button type="button" class="btn btn-danger" id="catan-remove-player">Remove player</button>'
                    : "<span></span>") +
                  '<button type="button" class="btn btn-primary" id="catan-modal-done">Done</button>' +
                "</div>" +
              "</div>" +
            "</div>";
        }
      }

      el.innerHTML =
        '<div class="catan-wrap">' +
          '<div class="catan-top">' +
            '<div class="catan-roll-bar">' +
              '<div class="catan-roll-head">' +
                '<span class="catan-roll-title">Dice Roll' + (game.roll ? ": <strong>" + game.roll + "</strong>" : "") + "</span>" +
                '<button type="button" class="catan-ck-pill' + (game.citiesAndKnights ? " is-on" : "") + '" id="catan-ck-toggle" aria-pressed="' + (game.citiesAndKnights ? "true" : "false") + '">' +
                  "Cities &amp; Knights: " + (game.citiesAndKnights ? "On" : "Off") +
                "</button>" +
              "</div>" +
              '<div class="catan-rolls">' + rollBtns + "</div>" +
            "</div>" +
            '<div class="catan-payouts" aria-label="Resources collected on this roll">' + payoutRows + "</div>" +
          "</div>" +
          '<div class="catan-zoom" role="group" aria-label="Board zoom">' +
            '<button type="button" class="btn btn-secondary catan-zoom-btn" id="catan-zoom-out" aria-label="Zoom out">−</button>' +
            '<button type="button" class="btn btn-secondary catan-zoom-reset" id="catan-zoom-reset" aria-label="Reset zoom">' + Math.round(zoom * 100) + "%</button>" +
            '<button type="button" class="btn btn-secondary catan-zoom-btn" id="catan-zoom-in" aria-label="Zoom in">+</button>' +
            (game.players.length < MAX_PLAYERS
              ? '<button type="button" class="btn btn-secondary catan-add-player-play" id="catan-add-player-play">+ Player</button>'
              : "") +
          "</div>" +
          '<div class="catan-board-scroll" id="catan-board-scroll">' +
            renderBoardSvg(game, grid, yields, zoom) +
          "</div>" +
          '<div class="catan-tools">' +
            '<button type="button" class="btn btn-secondary catan-rotate" id="catan-rotate-left" aria-label="Rotate board left 60 degrees">⟲ 60°</button>' +
            '<button type="button" class="btn btn-secondary catan-rotate" id="catan-rotate-right" aria-label="Rotate board right 60 degrees">⟳ 60°</button>' +
            '<span class="catan-rot-label" id="catan-rot-label">' + (S.catanNormalizeRotation(game.rotation) * 60) + "°</span>" +
            '<button type="button" class="btn btn-secondary" id="catan-undo"' + (canUndo(game) ? "" : " disabled") + ">Undo</button>" +
            '<button type="button" class="btn btn-secondary" id="catan-clear-board">Clear board</button>' +
            '<button type="button" class="btn btn-ghost" id="catan-new-game">New game</button>' +
          "</div>" +
          modalHtml +
        "</div>";

      var newScroll = el.querySelector(".catan-board-scroll");
      if (newScroll) {
        newScroll.scrollTop = scrollTop;
        newScroll.scrollLeft = scrollLeft;
      }

      // Dice roll buttons
      el.querySelectorAll("[data-roll]").forEach(function (btn) {
        btn.addEventListener("click", function () {
          var n = Number(btn.getAttribute("data-roll"));
          if (game.roll === n) return;
          pushUndo(game);
          game.roll = n;
          save();
          paint();
        });
      });

      // Live C&K toggle
      el.querySelector("#catan-ck-toggle").addEventListener("click", function () {
        pushUndo(game);
        game.citiesAndKnights = !game.citiesAndKnights;
        save();
        paint();
      });

      // Hex taps
      el.querySelectorAll("[data-hex]").forEach(function (node) {
        node.addEventListener("click", function () {
          if (suppressTap) { suppressTap = false; return; }
          modal = { kind: "hex", key: node.getAttribute("data-hex") };
          paint();
        });
      });

      // Vertex taps
      el.querySelectorAll("[data-vertex]").forEach(function (node) {
        node.addEventListener("click", function (ev) {
          ev.stopPropagation();
          if (suppressTap) { suppressTap = false; return; }
          modal = { kind: "vertex", key: node.getAttribute("data-vertex") };
          paint();
        });
      });

      el.querySelectorAll("[data-manage-player]").forEach(function (node) {
        node.addEventListener("click", function () {
          modal = { kind: "player", index: Number(node.getAttribute("data-manage-player")) };
          paint();
        });
      });

      var addPlay = el.querySelector("#catan-add-player-play");
      if (addPlay) {
        addPlay.addEventListener("click", function () {
          if (game.players.length >= MAX_PLAYERS) return;
          pushUndo(game);
          var color = nextUnusedColor(game.players);
          game.players.push({ id: uid(), color: color, name: color });
          save();
          paint();
        });
      }

      function clampZoom(value) {
        var n = Number(value);
        if (!isFinite(n)) return 1;
        if (n < 0.75) return 0.75;
        if (n > 2.5) return 2.5;
        return Math.round(n * 100) / 100;
      }
      function setZoom(next) {
        zoom = clampZoom(next);
        paint();
      }
      el.querySelector("#catan-zoom-out").addEventListener("click", function () { setZoom(zoom - 0.25); });
      el.querySelector("#catan-zoom-in").addEventListener("click", function () { setZoom(zoom + 0.25); });
      el.querySelector("#catan-zoom-reset").addEventListener("click", function () { setZoom(1); });

      var boardScroll = el.querySelector("#catan-board-scroll");
      if (boardScroll) {
        var pinch = null;
        function touchDist(a, b) {
          var dx = a.clientX - b.clientX;
          var dy = a.clientY - b.clientY;
          return Math.sqrt(dx * dx + dy * dy);
        }
        boardScroll.addEventListener("touchstart", function (ev) {
          if (ev.touches.length === 2) {
            pinch = { dist: touchDist(ev.touches[0], ev.touches[1]), zoom: zoom };
            suppressTap = true;
          }
        }, { passive: true });
        boardScroll.addEventListener("touchmove", function (ev) {
          if (!pinch || ev.touches.length < 2) return;
          ev.preventDefault();
          var dist = touchDist(ev.touches[0], ev.touches[1]);
          if (!pinch.dist) return;
          var next = clampZoom(pinch.zoom * (dist / pinch.dist));
          if (Math.abs(next - zoom) < 0.01) return;
          zoom = next;
          var svg = boardScroll.querySelector(".catan-svg");
          if (svg) svg.style.width = (zoom * 100).toFixed(1) + "%";
          var label = el.querySelector("#catan-zoom-reset");
          if (label) label.textContent = Math.round(zoom * 100) + "%";
        }, { passive: false });
        function endPinch(ev) {
          if (pinch && (!ev.touches || ev.touches.length < 2)) pinch = null;
        }
        boardScroll.addEventListener("touchend", endPinch);
        boardScroll.addEventListener("touchcancel", endPinch);
        boardScroll.addEventListener("gesturestart", function (ev) { ev.preventDefault(); });
      }

      function rotateBy(delta) {
        pushUndo(game);
        game.rotation = S.catanNormalizeRotation(S.catanNormalizeRotation(game.rotation) + delta);
        save();
        paint();
      }
      el.querySelector("#catan-rotate-left").addEventListener("click", function () { rotateBy(-1); });
      el.querySelector("#catan-rotate-right").addEventListener("click", function () { rotateBy(1); });

      // Toolbar
      el.querySelector("#catan-undo").addEventListener("click", function () {
        if (!applyUndo(game)) return;
        modal = null;
        save();
        paint();
      });

      el.querySelector("#catan-clear-board").addEventListener("click", function () {
        if (!confirm("Clear all tiles, numbers, and buildings from this board?")) return;
        pushUndo(game);
        game.hexes = {};
        game.vertices = {};
        modal = null;
        save();
        paint();
      });

      el.querySelector("#catan-new-game").addEventListener("click", function () {
        if (!confirm("Start a new Catan game? This one will stay under Resume until you delete it.")) return;
        emit("new-game", game);
      });

      // Modal events
      var backdrop = el.querySelector("#catan-modal-backdrop");
      if (backdrop) {
        backdrop.addEventListener("click", function (ev) {
          if (ev.target === backdrop) {
            modal = null;
            paint();
          }
        });
        var closeBtn = el.querySelector("#catan-modal-close");
        if (closeBtn) closeBtn.addEventListener("click", function () { modal = null; paint(); });
        var doneBtn = el.querySelector("#catan-modal-done");
        if (doneBtn) doneBtn.addEventListener("click", function () {
          if (modal && modal.kind === "player") return;
          modal = null;
          paint();
        });

        if (modal && modal.kind === "player") {
          var nameInput = el.querySelector("#catan-player-name");
          function commitName() {
            var player = game.players[modal.index];
            if (!player || !nameInput) return;
            var next = String(nameInput.value || "").trim() || player.color;
            if (next === player.name) return;
            pushUndo(game);
            player.name = next;
            save();
          }
          if (nameInput) {
            nameInput.addEventListener("change", function () { commitName(); paint(); });
          }
          if (doneBtn) {
            doneBtn.addEventListener("click", function () { commitName(); modal = null; paint(); });
          }
          el.querySelectorAll("[data-player-color-pick]").forEach(function (btn) {
            btn.addEventListener("click", function () {
              var player = game.players[modal.index];
              if (!player || btn.disabled) return;
              commitName();
              var nextColor = btn.getAttribute("data-player-color-pick");
              if (nextColor === player.color) return;
              var taken = game.players.some(function (other, oi) { return oi !== modal.index && other.color === nextColor; });
              if (taken) return;
              pushUndo(game);
              var prev = player.color;
              if (!player.name || player.name === prev) player.name = nextColor;
              player.color = nextColor;
              Object.keys(game.vertices).forEach(function (vk) {
                if (game.vertices[vk] && game.vertices[vk].color === prev) game.vertices[vk].color = nextColor;
              });
              save();
              paint();
            });
          });
          var removePlayer = el.querySelector("#catan-remove-player");
          if (removePlayer) {
            removePlayer.addEventListener("click", function () {
              var player = game.players[modal.index];
              if (!player || game.players.length <= MIN_PLAYERS) return;
              if (!confirm("Remove " + player.name + "? Their settlements and cities will be cleared.")) return;
              pushUndo(game);
              var color = player.color;
              game.players.splice(modal.index, 1);
              Object.keys(game.vertices).forEach(function (vk) {
                if (game.vertices[vk] && game.vertices[vk].color === color) delete game.vertices[vk];
              });
              modal = null;
              save();
              paint();
            });
          }
        }

        if (modal && modal.kind === "hex") {
          el.querySelectorAll("[data-pick-tile]").forEach(function (btn) {
            btn.addEventListener("click", function () {
              var tile = btn.getAttribute("data-pick-tile");
              pushUndo(game);
              if (!tile) {
                delete game.hexes[modal.key];
              } else {
                var curH = game.hexes[modal.key] || { tile: null, number: null, robber: false };
                curH.tile = tile;
                if (tile === "Desert") curH.number = null;
                game.hexes[modal.key] = curH;
              }
              save();
              paint();
            });
          });
          el.querySelectorAll("[data-pick-num]").forEach(function (btn) {
            btn.addEventListener("click", function () {
              var raw = btn.getAttribute("data-pick-num");
              var curH = game.hexes[modal.key];
              if (!curH || !curH.tile) return;
              pushUndo(game);
              curH.number = raw === "" ? null : Number(raw);
              save();
              paint();
            });
          });
          var robBtn = el.querySelector("#catan-toggle-robber");
          if (robBtn) {
            robBtn.addEventListener("click", function () {
              var curH = game.hexes[modal.key];
              if (!curH || !curH.tile) return;
              pushUndo(game);
              if (curH.robber) {
                curH.robber = false;
              } else {
                Object.keys(game.hexes).forEach(function (k) {
                  if (game.hexes[k]) game.hexes[k].robber = false;
                });
                curH.robber = true;
              }
              save();
              paint();
            });
          }
        }

        if (modal && modal.kind === "vertex") {
          el.querySelectorAll("[data-place-color]").forEach(function (btn) {
            btn.addEventListener("click", function () {
              pushUndo(game);
              game.vertices[modal.key] = {
                color: btn.getAttribute("data-place-color"),
                type: btn.getAttribute("data-place-type")
              };
              modal = null;
              save();
              paint();
            });
          });
          var clrBtn = el.querySelector("#catan-clear-vertex");
          if (clrBtn) {
            clrBtn.addEventListener("click", function () {
              pushUndo(game);
              delete game.vertices[modal.key];
              modal = null;
              save();
              paint();
            });
          }
        }
      }
    }

    paint();
  }

  function summary(game) {
    migrate(game);
    var buildings = Object.keys(game.vertices || {}).length;
    var parts = [];
    if (game.citiesAndKnights) parts.push("C&K");
    if (game.roll) parts.push("Roll " + game.roll);
    parts.push(game.players.length + " players");
    if (buildings) parts.push(buildings + " building" + (buildings === 1 ? "" : "s"));
    return parts.join(" · ");
  }

  root.GamesAssistantPads.register({
    id: "catan",
    name: "Settlers of Catan",
    blurb: "Hex board and per-roll resource tracker (Base + Cities & Knights).",
    status: "ready",
    sheet: false,
    createGame: createGame,
    renderSetup: renderSetup,
    renderPlay: renderPlay,
    summary: summary,
    migrate: migrate,
    addPlayer: addPlayerToGame,
    removePlayer: removePlayerFromGame,
    defaultDraft: function () {
      return { players: defaultPlayers(), preset: "standard", citiesAndKnights: false };
    }
  });
})(typeof globalThis !== "undefined" ? globalThis : this);
