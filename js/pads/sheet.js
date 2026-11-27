/**
 * Shared card-game score sheet: colored team columns, names and running
 * totals at the top, hands down the left, sticky header and first column.
 * Works in the browser (GamesAssistantSheet) and in Node for long-press tests.
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.GamesAssistantSheet = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  var api = {};

  api.PALETTE = [
    "#F4B083",
    "#FFD965",
    "#9CC2E5",
    "#A9CD90",
    "#F0EFEF",
    "#000000",
    "#F3AD67",
    "#F38BCE"
  ];

  api.LONG_PRESS_MS = 500;
  api.LONG_PRESS_SLOP = 12;
  api.MAX_COLUMNS = 12;
  api.MAX_SIDE_BOXES = 3;

  /** Draw 0–12 sides as progressive boxes (top, right, bottom, left) plus a numeral. */
  api.sideBoxesHtml = function (sides) {
    var n = Number(sides);
    if (!isFinite(n) || n < 0) n = 0;
    n = Math.min(12, Math.floor(n));
    var html = '<div class="side-boxes" aria-label="' + n + " side" + (n === 1 ? "" : "s") + '">';
    var boxes = n === 0 ? 0 : Math.ceil(n / 4);
    var b, s;
    for (b = 0; b < boxes; b++) {
      s = Math.min(4, n - b * 4);
      html += '<span class="side-box' +
        (s >= 1 ? " has-t" : "") +
        (s >= 2 ? " has-r" : "") +
        (s >= 3 ? " has-b" : "") +
        (s >= 4 ? " has-l" : "") +
        '"></span>';
    }
    html += '<span class="side-num">' + n + "</span></div>";
    return html;
  };

  api.MIN_COLUMNS = 1;

  api.columnColor = function (index) {
    return api.PALETTE[index % api.PALETTE.length];
  };

  function parseHex(bg) {
    var hex = String(bg || "").replace("#", "");
    if (hex.length === 3) {
      hex = hex[0] + hex[0] + hex[1] + hex[1] + hex[2] + hex[2];
    }
    if (hex.length !== 6) return null;
    return {
      r: parseInt(hex.slice(0, 2), 16),
      g: parseInt(hex.slice(2, 4), 16),
      b: parseInt(hex.slice(4, 6), 16)
    };
  }

  function toHex(r, g, b) {
    function h(n) {
      var s = Math.round(Math.max(0, Math.min(255, n))).toString(16).toUpperCase();
      return s.length === 1 ? "0" + s : s;
    }
    return "#" + h(r) + h(g) + h(b);
  }

  api.mixHex = function (hex, target, amount) {
    var a = parseHex(hex);
    var b = parseHex(target);
    var t = Math.max(0, Math.min(1, Number(amount) || 0));
    if (!a || !b) return hex;
    return toHex(a.r + (b.r - a.r) * t, a.g + (b.g - a.g) * t, a.b + (b.b - a.b) * t);
  };

  api.luminance = function (bg) {
    var c = parseHex(bg);
    if (!c) return 1;
    return (0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b) / 255;
  };

  api.inkFor = function (bg) {
    return api.luminance(bg) > 0.45 ? "#1c1915" : "#fffdf8";
  };

  // Body stripes are mixed toward white. Headers are a visible but modest
  // luminance drop from the darker stripe (about 0.09, between the original
  // strong contrast and a near-identical stripe), including the black column.
  api.STRIPE_LIGHT = 0.26;
  api.STRIPE_DARK = 0.10;
  api.HEADER_CONTRAST = 0.09;

  api.adjustLuminance = function (hex, delta) {
    var c = parseHex(hex);
    if (!c) return hex;
    var y = api.luminance(hex);
    var target = Math.max(0, Math.min(1, y + delta));
    if (y <= 0) return target <= 0 ? "#000000" : api.mixHex("#000000", "#FFFFFF", target);
    var scale = target / y;
    return toHex(c.r * scale, c.g * scale, c.b * scale);
  };

  api.rowColor = function (index, stripe) {
    return api.mixHex(api.columnColor(index), "#FFFFFF", stripe ? api.STRIPE_DARK : api.STRIPE_LIGHT);
  };

  api.headerColor = function (index) {
    return api.adjustLuminance(api.rowColor(index, 1), -api.HEADER_CONTRAST);
  };

  /**
   * Flip the sign of a typed score. Empty or 0 becomes a leading minus
   * (so the next digits are negative); a lone minus clears the field.
   */
  api.toggleSign = function (raw) {
    var text = String(raw == null ? "" : raw).trim().replace(/[\u2212\u2013\u2014]/g, "-");
    if (text === "" || text === "0" || text === "0." || text === "+0") return "-";
    if (text === "-") return "";
    if (text.charAt(0) === "-") return text.slice(1);
    if (text.charAt(0) === "+") return "-" + text.slice(1);
    return "-" + text;
  };

  /**
   * Timer-driven long-press controller, used by the DOM binder and unit tests.
   * opts.setTimer(fn, ms) / opts.clearTimer(id) default to setTimeout/clearTimeout.
   */
  api.createLongPressController = function (opts) {
    opts = opts || {};
    var delay = opts.delay != null ? opts.delay : api.LONG_PRESS_MS;
    var slop = opts.slop != null ? opts.slop : api.LONG_PRESS_SLOP;
    var setTimer = opts.setTimer || function (fn, ms) { return setTimeout(fn, ms); };
    var clearTimer = opts.clearTimer || function (id) { clearTimeout(id); };
    var timer = null;
    var origin = null;
    var fired = false;

    function cancel() {
      if (timer != null) clearTimer(timer);
      timer = null;
      origin = null;
    }

    return {
      pointerDown: function (x, y, onFire) {
        cancel();
        fired = false;
        origin = { x: x, y: y };
        timer = setTimer(function () {
          timer = null;
          origin = null;
          fired = true;
          onFire();
        }, delay);
      },
      pointerMove: function (x, y) {
        if (!origin) return;
        if (Math.abs(x - origin.x) > slop || Math.abs(y - origin.y) > slop) {
          cancel();
        }
      },
      pointerUp: function () {
        var wasFired = fired;
        cancel();
        fired = false;
        return wasFired;
      },
      cancel: cancel,
      isPending: function () { return timer != null; }
    };
  };

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, function (ch) {
      return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch];
    });
  }

  function pointFromEvent(ev) {
    if (ev.touches && ev.touches.length) {
      return { x: ev.touches[0].clientX, y: ev.touches[0].clientY };
    }
    if (ev.changedTouches && ev.changedTouches.length) {
      return { x: ev.changedTouches[0].clientX, y: ev.changedTouches[0].clientY };
    }
    return { x: ev.clientX, y: ev.clientY };
  }

  /**
   * Bind press-and-hold (~500ms) on touch and mouse. Suppresses the iOS
   * callout/text-selection and the click that would follow a successful hold.
   */
  api.bindLongPress = function (el, onFire) {
    var ctrl = api.createLongPressController();
    var swallowClick = false;

    function down(ev) {
      if (ev.type === "mousedown" && ev.button !== 0) return;
      var p = pointFromEvent(ev);
      ctrl.pointerDown(p.x, p.y, function () {
        swallowClick = true;
        onFire(ev);
      });
    }

    function move(ev) {
      var p = pointFromEvent(ev);
      ctrl.pointerMove(p.x, p.y);
    }

    function up() {
      if (ctrl.pointerUp()) swallowClick = true;
    }

    el.addEventListener("touchstart", down, { passive: true });
    el.addEventListener("mousedown", down);
    el.addEventListener("touchmove", move, { passive: true });
    el.addEventListener("mousemove", move);
    el.addEventListener("touchend", up);
    el.addEventListener("touchcancel", up);
    el.addEventListener("mouseup", up);
    el.addEventListener("mouseleave", up);
    el.addEventListener("contextmenu", function (ev) {
      ev.preventDefault();
    });
    el.addEventListener("click", function (ev) {
      if (swallowClick) {
        ev.preventDefault();
        ev.stopPropagation();
        swallowClick = false;
      }
    }, true);
    return ctrl;
  };

  function closeMenus(root) {
    var menu = root.querySelector(".player-menu");
    if (menu) menu.remove();
    var modal = root.querySelector(".sheet-modal-backdrop");
    if (modal) modal.remove();
  }

  function showPlayerMenu(root, anchor, index, opts) {
    closeMenus(root);
    var menu = document.createElement("div");
    menu.className = "player-menu";
    menu.setAttribute("role", "menu");
    menu.innerHTML =
      '<button type="button" role="menuitem" data-menu="rename">Rename</button>' +
      '<button type="button" role="menuitem" data-menu="remove"' +
        (opts.canRemove ? "" : " disabled") + ">Remove</button>";
    document.body.appendChild(menu);
    menu.style.visibility = "hidden";
    menu.style.display = "block";
    var rect = anchor.getBoundingClientRect();
    var mw = menu.offsetWidth;
    var mh = menu.offsetHeight;
    var left = Math.min(Math.max(8, rect.left + (rect.width - mw) / 2), window.innerWidth - mw - 8);
    var top = rect.bottom + 6;
    if (top + mh > window.innerHeight - 8) top = Math.max(8, rect.top - mh - 6);
    menu.style.left = left + "px";
    menu.style.top = top + "px";
    menu.style.visibility = "visible";

    function dismiss(ev) {
      if (menu.contains(ev.target)) return;
      cleanup();
    }
    function cleanup() {
      document.removeEventListener("mousedown", dismiss, true);
      document.removeEventListener("touchstart", dismiss, true);
      menu.remove();
    }
    document.addEventListener("mousedown", dismiss, true);
    document.addEventListener("touchstart", dismiss, true);

    menu.addEventListener("click", function (ev) {
      var action = ev.target.getAttribute("data-menu");
      if (!action) return;
      cleanup();
      if (action === "rename") opts.onRename(index);
      if (action === "remove") opts.onRemove(index);
    });
  }

  function showRename(root, current, onSave) {
    closeMenus(root);
    var backdrop = document.createElement("div");
    backdrop.className = "sheet-modal-backdrop";
    backdrop.innerHTML =
      '<div class="sheet-modal" role="dialog" aria-labelledby="rename-title">' +
        '<h2 id="rename-title">Rename player</h2>' +
        '<label class="sr-only" for="rename-input">Player name</label>' +
        '<input class="input" id="rename-input" type="text" maxlength="24" value="' + escapeHtml(current) + '">' +
        '<div class="actions">' +
          '<button type="button" class="btn btn-secondary" data-cancel>Cancel</button>' +
          '<button type="button" class="btn btn-primary" data-save>Save</button>' +
        "</div>" +
      "</div>";
    document.body.appendChild(backdrop);
    var input = backdrop.querySelector("#rename-input");
    input.focus();
    input.select();
    function finish(save) {
      var value = input.value.trim();
      backdrop.remove();
      if (save) onSave(value);
    }
    backdrop.addEventListener("click", function (ev) {
      if (ev.target === backdrop || ev.target.getAttribute("data-cancel") != null) finish(false);
      if (ev.target.getAttribute("data-save") != null) finish(true);
    });
    input.addEventListener("keydown", function (ev) {
      if (ev.key === "Enter") finish(true);
      if (ev.key === "Escape") finish(false);
    });
  }


  api.TRUMP_COLORS = {
    yellow: { label: "Yellow", fill: "#E6C200", ink: "#1c1915" },
    red: { label: "Red", fill: "#C62828", ink: "#fffdf8" },
    green: { label: "Green", fill: "#1B7A3A", ink: "#fffdf8" },
    black: { label: "Black", fill: "#1A1A1A", ink: "#fffdf8" }
  };

  function showRenamePartners(root, names, onSave) {
    closeMenus(root);
    var a = names && names[0] ? names[0] : "";
    var b = names && names[1] ? names[1] : "";
    var backdrop = document.createElement("div");
    backdrop.className = "sheet-modal-backdrop";
    backdrop.innerHTML =
      '<div class="sheet-modal" role="dialog" aria-labelledby="rename-title">' +
        '<h2 id="rename-title">Rename partners</h2>' +
        '<label for="rename-a">Partner 1</label>' +
        '<input class="input" id="rename-a" type="text" maxlength="24" value="' + escapeHtml(a) + '">' +
        '<label for="rename-b">Partner 2</label>' +
        '<input class="input" id="rename-b" type="text" maxlength="24" value="' + escapeHtml(b) + '">' +
        '<div class="actions">' +
          '<button type="button" class="btn btn-secondary" data-cancel>Cancel</button>' +
          '<button type="button" class="btn btn-primary" data-save>Save</button>' +
        "</div>" +
      "</div>";
    document.body.appendChild(backdrop);
    var inputA = backdrop.querySelector("#rename-a");
    inputA.focus();
    inputA.select();
    function finish(save) {
      var next = [
        backdrop.querySelector("#rename-a").value.trim(),
        backdrop.querySelector("#rename-b").value.trim()
      ];
      backdrop.remove();
      if (save) onSave(next);
    }
    backdrop.addEventListener("click", function (ev) {
      if (ev.target === backdrop || ev.target.getAttribute("data-cancel") != null) finish(false);
      if (ev.target.getAttribute("data-save") != null) finish(true);
    });
    backdrop.querySelectorAll("input").forEach(function (input) {
      input.addEventListener("keydown", function (ev) {
        if (ev.key === "Enter") finish(true);
        if (ev.key === "Escape") finish(false);
      });
    });
  }

  function showPicker(root, anchor, html, onPick) {
    closeMenus(root);
    var menu = document.createElement("div");
    menu.className = "player-menu sheet-picker";
    menu.setAttribute("role", "menu");
    menu.innerHTML = html;
    document.body.appendChild(menu);
    menu.style.visibility = "hidden";
    menu.style.display = "block";
    var rect = anchor.getBoundingClientRect();
    var mw = menu.offsetWidth;
    var mh = menu.offsetHeight;
    var left = Math.min(Math.max(8, rect.left + (rect.width - mw) / 2), window.innerWidth - mw - 8);
    var top = rect.bottom + 6;
    if (top + mh > window.innerHeight - 8) top = Math.max(8, rect.top - mh - 6);
    menu.style.left = left + "px";
    menu.style.top = top + "px";
    menu.style.visibility = "visible";
    function dismiss(ev) {
      if (menu.contains(ev.target)) return;
      cleanup();
    }
    function cleanup() {
      document.removeEventListener("mousedown", dismiss, true);
      document.removeEventListener("touchstart", dismiss, true);
      menu.remove();
    }
    document.addEventListener("mousedown", dismiss, true);
    document.addEventListener("touchstart", dismiss, true);
    menu.addEventListener("click", function (ev) {
      var btn = ev.target.closest("[data-pick]");
      if (!btn) return;
      var value = btn.getAttribute("data-pick");
      cleanup();
      onPick(value);
    });
  }

  api.showTrumpPicker = function (root, anchor, onPick) {
    var html = '<div class="trump-grid">';
    ["yellow", "red", "green", "black"].forEach(function (id) {
      var meta = api.TRUMP_COLORS[id];
      html += '<button type="button" role="menuitem" class="trump-swatch" data-pick="' + id + '" ' +
        'style="background:' + meta.fill + ";color:" + meta.ink + '" aria-label="' + meta.label + '">' +
        escapeHtml(meta.label) + "</button>";
    });
    html += '<button type="button" role="menuitem" class="trump-clear" data-pick="">Clear</button></div>';
    showPicker(root, anchor, html, onPick);
  };

  api.showTeamPicker = function (root, anchor, teams, onPick) {
    var html = teams.map(function (team, i) {
      var label = team.label || ("Team " + (i + 1));
      return '<button type="button" role="menuitem" data-pick="' + i + '">' + escapeHtml(label) + "</button>";
    }).join("");
    html += '<button type="button" role="menuitem" data-pick="">Clear</button>';
    showPicker(root, anchor, html, onPick);
  };

  /**
   * Render the score sheet into `el`.
   *
   * opts.columns: [{ id, name, partners?: [name, name] }]
   * opts.totals: number[]
   * opts.leaders: number[] (optional highlight)
   * opts.ranks: string[] (optional "1st"/"2nd"/... labels above totals)
   * opts.allowNegative: show a ± toggle so scores can be entered as negatives
   * opts.partners: two partner name rows per column
   * opts.leadColumns: [{ id: "trump"|"bid", label }] sticky columns after the hand label
   * opts.rows: [{ id, label, tone, check, leads, cells }]
   * opts.corner: { top, topHtml, mid, partner, bottom }
   * opts.onCell: function(rowIndex, colIndex, rawValue)
   * opts.onTrump, opts.onBid, opts.onBidTeam, opts.onRenamePartners
   * opts.onAddColumn, opts.onRename(index, name), opts.onRemove(index)
   * opts.onUndo, opts.canUndo
   * opts.canAddColumn, opts.canRemoveColumn
   * opts.toolbar: extra HTML or buttons [{ id, label, className, disabled }]
   * opts.banner, opts.hint, opts.footer, opts.totalHtml, opts.boxes, opts.onRole; cells may set options for a select
   */
  api.render = function (el, opts) {
    opts = opts || {};
    var columns = opts.columns || [];
    var totals = opts.totals || [];
    var leaders = opts.leaders || [];
    var rows = opts.rows || [];
    var corner = opts.corner || { top: "Team #", mid: "", bottom: "Total" };
    var canAdd = opts.canAddColumn !== false && columns.length < (opts.maxColumns || api.MAX_COLUMNS);
    var canRemove = opts.canRemoveColumn !== false && columns.length > (opts.minColumns || api.MIN_COLUMNS);
    var showAdd = canAdd; // hide the + column entirely when another team cannot be added
    var hasPartners = !!opts.partners;
    var hasLeads = !!(opts.leadColumns && opts.leadColumns.length);
    var leadColumns = opts.leadColumns || [];
    var logoHtml = (corner && corner.topHtml) || opts.cornerHtml || "";
    var showLogoSlot = !!(logoHtml && hasLeads && hasPartners);
    var hasBoxes = !!(opts.boxes || (opts.totalHtml && opts.totalHtml.length));
    var tableClass = "score-sheet" + (hasPartners ? " has-partners" : "") +
      (hasLeads ? " has-leads" : "") + (logoHtml ? " has-logo" : "") +
      (hasBoxes ? " has-boxes" : "");
    var wrapClass = "sheet-wrap" + (hasPartners ? " has-partners" : "") +
      (hasLeads ? " has-leads" : "") + (logoHtml ? " has-logo" : "") +
      (hasBoxes ? " has-boxes" : "");

    function addCell(extraClass, inner) {
      if (!showAdd) return "";
      return '<th class="sheet-add ' + extraClass + '">' + (inner || "") + "</th>";
    }

    function leadHeaderCells(labels, underLogo) {
      if (!hasLeads) return "";
      return leadColumns.map(function (lead, i) {
        var label = labels && labels[i] != null ? labels[i] : "";
        return '<th class="sheet-lead sheet-lead-' + escapeHtml(lead.id) +
          (label ? " is-labeled" : " is-fill") +
          (underLogo ? " sheet-logo-under" : "") + '">' +
          (underLogo ? "" : escapeHtml(label)) + "</th>";
      }).join("");
    }

    function leadBodyCells(row, r) {
      if (!hasLeads) return "";
      var leads = row.leads || [];
      return leadColumns.map(function (lead, i) {
        var cell = leads[i] || {};
        var cls = "sheet-lead sheet-lead-" + escapeHtml(lead.id);
        if (lead.id === "trump") {
          var trump = cell.value;
          var meta = trump && api.TRUMP_COLORS[trump];
          var style = meta ? ' style="background:' + meta.fill + ";color:" + meta.ink + '"' : "";
          var aria = meta ? meta.label : "Choose trump";
          return '<td class="' + cls + (meta ? " has-trump" : "") + '">' +
            '<button type="button" class="sheet-trump-btn" data-row="' + r + '"' + style +
              ' aria-label="Hand ' + (r + 1) + ' trump: ' + escapeHtml(aria) + '">' +
              (meta ? escapeHtml(meta.label.charAt(0)) : "") +
            "</button></td>";
        }
        if (lead.id === "bid") {
          var bidVal = cell.bid == null || cell.bid === "" ? "" : cell.bid;
          var teamLabel = cell.teamLabel || (cell.team != null && cell.team !== "" ? "T" + (Number(cell.team) + 1) : "Team");
          var hasTeam = cell.team != null && cell.team !== "";
          return '<td class="' + cls + '"><div class="sheet-bid-cell">' +
            '<input type="text" inputmode="numeric" enterkeyhint="next" pattern="[0-9]*" ' +
              'class="sheet-bid-input" data-row="' + r + '" value="' + escapeHtml(bidVal) + '" ' +
              'aria-label="Hand ' + (r + 1) + ' bid">' +
            '<button type="button" class="sheet-bid-team' + (hasTeam ? " is-set" : "") + '" data-row="' + r + '" ' +
              'aria-label="Hand ' + (r + 1) + ' bidding team">' + escapeHtml(hasTeam ? teamLabel : "T?") +
            "</button></div></td>";
        }
        return '<td class="' + cls + '">' + escapeHtml(cell.value || "") + "</td>";
      }).join("");
    }

    function colStyle(i, role) {
      var bg = role === "header" ? api.headerColor(i) : api.rowColor(i, role === "dark" ? 1 : 0);
      var ink = api.inkFor(bg);
      return 'style="--col-bg:' + bg + ";--col-ink:" + ink + '"';
    }

    var numCells = columns.map(function (col, i) {
      return '<th class="sheet-num" ' + colStyle(i, "header") + ' scope="col">#' + (i + 1) + "</th>";
    }).join("");

    function nameCellsFor(partnerIndex) {
      return columns.map(function (col, i) {
        var label = hasPartners
          ? ((col.partners && col.partners[partnerIndex]) || "")
          : col.name;
        var ariaName = hasPartners
          ? (col.partners || []).filter(Boolean).join(" and ") || ("Team " + (i + 1))
          : col.name;
        return (
          '<th class="sheet-name' + (hasPartners ? " is-partner" : "") + '" ' + colStyle(i, "header") +
            ' data-col="' + i + '" scope="col" tabindex="0" ' +
            'aria-label="' + escapeHtml(ariaName) + '. Hold to rename or remove.">' +
            '<span class="sheet-name-text">' + escapeHtml(label) + "</span>" +
          "</th>"
        );
      }).join("");
    }

    var nameCells = nameCellsFor(0);
    var partnerCells = hasPartners ? nameCellsFor(1) : "";

    var ranks = opts.ranks || [];
    var totalHtml = opts.totalHtml || [];
    var totalCells = columns.map(function (col, i) {
      var lead = leaders.indexOf(i) !== -1 ? " is-lead" : "";
      var rankLabel = ranks[i] ? escapeHtml(ranks[i]) : "";
      var rankHtml = rankLabel ? '<span class="sheet-rank">' + rankLabel + "</span>" : "";
      var valueHtml = totalHtml[i] != null
        ? totalHtml[i]
        : '<span class="sheet-total-value">' + (totals[i] != null ? totals[i] : 0) + "</span>";
      return (
        '<td class="sheet-total' + lead + (rankLabel ? " has-rank" : "") + (totalHtml[i] != null ? " has-boxes" : "") + '" ' +
          colStyle(i, "header") + ' data-total="' + i + '">' +
          rankHtml +
          valueHtml +
        "</td>"
      );
    }).join("");

    var body = rows.map(function (row, r) {
      var tone = row.tone ? " is-" + row.tone : "";
      var stripe = row.tone === "bid" ? 0 : row.tone === "tricks" ? 1 : (r % 2);
      var cells = (row.cells || []).map(function (cell, c) {
        var value = cell.value == null || cell.value === "" ? "" : cell.value;
        var sub = cell.subtitle != null && cell.subtitle !== ""
          ? '<span class="sheet-subscore' + (cell.subtitleClass ? " " + cell.subtitleClass : "") + '">' +
              escapeHtml(cell.subtitle) + "</span>"
          : "";
        var min = cell.min != null ? ' min="' + cell.min + '"' : "";
        var max = cell.max != null ? ' max="' + cell.max + '"' : "";
        var aria = cell.aria ? ' aria-label="' + escapeHtml(cell.aria) + '"' : "";
        var readonly = cell.readonly ? " readonly" : "";
        var mode = opts.allowNegative ? "decimal" : "numeric";
        var pattern = opts.allowNegative ? ' pattern="-?[0-9]*[.]?[0-9]*"' : ' pattern="[0-9]*"';
        var signBtn = opts.allowNegative
          ? '<button type="button" class="sheet-sign" tabindex="-1" aria-label="Toggle negative">\xb1</button>'
          : "";
        var prefix = cell.prefixHtml || "";
        var options = cell.options;
        var stack = !!(prefix || cell.stack || options);
        var control;
        if (options) {
          control = '<select class="sheet-select" data-row="' + r + '" data-col="' + c + '"' + aria + ">";
          options.forEach(function (opt) {
            var val = opt && opt.value != null ? String(opt.value) : "";
            var lab = opt && opt.label != null ? String(opt.label) : val;
            control += '<option value="' + escapeHtml(val) + '"' +
              (String(value) === val ? " selected" : "") + ">" +
              escapeHtml(lab) + "</option>";
          });
          control += "</select>";
        } else {
          control =
            '<input type="text" inputmode="' + mode + '" enterkeyhint="next"' + pattern + " " +
              'data-row="' + r + '" data-col="' + c + '" value="' + escapeHtml(value) + '"' +
              min + max + aria + readonly + ">";
        }
        var inner = prefix + control + (options ? "" : signBtn) + sub;
        return (
          '<td class="sheet-cell' + tone + (stack ? " has-stack" : "") + '" ' + colStyle(c, stripe ? "dark" : "light") + ">" +
            (stack ? '<div class="sheet-cell-stack">' + inner + "</div>" : inner) +
          "</td>"
        );

      }).join("");
      var check = "";
      if (row.check) {
        check = '<span class="sheet-check' + (row.check.ok ? " is-ok" : " is-warn") + '"' +
          (row.check.aria ? ' aria-label="' + escapeHtml(row.check.aria) + '"' : "") + ">" +
          escapeHtml(row.check.text || "") + "</span>";
      }
      return (
        '<tr data-row-id="' + escapeHtml(String(row.id || r)) + '">' +
          '<th class="sheet-label" scope="row">' + escapeHtml(row.label) + check + "</th>" +
          leadBodyCells(row, r) +
          cells +
          (showAdd ? '<td class="sheet-trail"></td>' : "") +
        "</tr>"
      );
    }).join("");

    var tools = '<button type="button" class="btn btn-secondary" id="sheet-undo"' +
      (opts.canUndo ? "" : " disabled") + ">Undo</button>";
    if (opts.toolbar) {
      (opts.toolbar || []).forEach(function (btn) {
        tools += '<button type="button" class="btn ' + (btn.className || "btn-secondary") + '" id="' +
          escapeHtml(btn.id) + '"' + (btn.disabled ? " disabled" : "") + ">" +
          escapeHtml(btn.label) + "</button>";
      });
    }

    var banner = opts.banner
      ? '<div class="banner win" role="status">' + escapeHtml(opts.banner) + "</div>"
      : "";
    var colgroup = "";
    if (hasLeads) {
      colgroup = "<colgroup>" +
        '<col class="col-lead">' +
        leadColumns.map(function (lead) {
          return '<col class="col-' + escapeHtml(lead.id) + '">';
        }).join("") +
        columns.map(function () { return '<col class="col-team">'; }).join("") +
        (showAdd ? '<col class="col-add">' : "") +
        "</colgroup>";
    }

    var hint = opts.hint || "";
    var extra = opts.extraHtml || "";
    var cornerUnder = showLogoSlot ? " sheet-logo-under" : "";

    el.innerHTML =
      '<div class="' + wrapClass + '">' +
        banner +
        (hint ? '<p class="sheet-hint">' + hint + "</p>" : "") +
        extra +
        '<div class="sheet-scroll">' +
          (showLogoSlot
            ? ('<div class="sheet-logo-slot" aria-hidden="true">' + logoHtml + "</div>")
            : "") +
          '<table class="' + tableClass + '">' +
            colgroup +
            "<thead>" +
              "<tr>" +
                '<th class="sheet-corner sheet-h1' +
                  (logoHtml && !showLogoSlot ? " has-logo" : "") + cornerUnder + '">' +
                  (showLogoSlot ? "" : (corner.topHtml || escapeHtml(corner.top || ""))) + "</th>" +
                leadHeaderCells(null, showLogoSlot) +
                numCells +
                addCell("sheet-add-top") +
              "</tr>" +
              "<tr>" +
                '<th class="sheet-corner sheet-h2' + cornerUnder + '">' +
                  (showLogoSlot ? "" : escapeHtml(corner.mid || "")) + "</th>" +
                leadHeaderCells(null, showLogoSlot) +
                nameCells +
                addCell("sheet-add-mid",
                  '<button type="button" class="sheet-add-btn" id="sheet-add-col" aria-label="Add player">+</button>') +
              "</tr>" +
              (hasPartners
                ? ("<tr>" +
                    '<th class="sheet-corner sheet-partner' + cornerUnder + '">' +
                      (showLogoSlot ? "" : escapeHtml(corner.partner || "")) + "</th>" +
                    leadHeaderCells(null, showLogoSlot) +
                    partnerCells +
                    addCell("sheet-add-partner") +
                  "</tr>")
                : "") +
              '<tr class="sheet-head-total">' +
                '<th class="sheet-corner sheet-h3">' + escapeHtml(corner.bottom || "") + "</th>" +
                leadHeaderCells(leadColumns.map(function (lead) { return lead.label || ""; })) +
                totalCells +
                addCell("sheet-add-bot") +
              "</tr>" +
            "</thead>" +
            "<tbody>" + body + "</tbody>" +
          "</table>" +
        "</div>" +
        '<div class="sheet-toolbar">' + tools + "</div>" +
      "</div>";

    var scroll = el.querySelector(".sheet-scroll");

    function syncLogoSlot() {
      var slot = el.querySelector(".sheet-logo-slot");
      var table = el.querySelector(".score-sheet.has-logo");
      if (!slot || !table) return;
      var corner = table.querySelector("thead tr:nth-child(1) .sheet-corner");
      var bid = table.querySelector("thead tr:nth-child(3) .sheet-lead-bid");
      if (!corner || !bid) return;
      var a = corner.getBoundingClientRect();
      var b = bid.getBoundingClientRect();
      var w = Math.max(0, b.right - a.left);
      var h = Math.max(0, b.bottom - a.top);
      slot.style.width = w + "px";
      slot.style.height = h + "px";
      slot.style.marginBottom = -h + "px";
    }
    syncLogoSlot();
    if (typeof requestAnimationFrame === "function") {
      requestAnimationFrame(syncLogoSlot);
    }


    el.querySelectorAll(".sheet-name").forEach(function (th) {
      api.bindLongPress(th, function () {
        var index = Number(th.getAttribute("data-col"));
        showPlayerMenu(el, th, index, {
          canRemove: canRemove,
          onRename: function (i) {
            if (hasPartners) {
              var current = (columns[i] && columns[i].partners) || ["", ""];
              showRenamePartners(el, current, function (names) {
                if (opts.onRenamePartners) opts.onRenamePartners(i, names);
              });
              return;
            }
            var currentName = columns[i] ? columns[i].name : "";
            showRename(el, currentName, function (value) {
              if (opts.onRename) opts.onRename(i, value);
            });
          },
          onRemove: function (i) {
            var name = columns[i]
              ? (hasPartners
                  ? ((columns[i].partners || []).filter(Boolean).join(" / ") || "this team")
                  : columns[i].name)
              : "this player";
            if (!confirm("Remove " + name + "? Their scores for this game will be deleted.")) return;
            if (opts.onRemove) opts.onRemove(i);
          }
        });
      });
    });

    var addBtn = el.querySelector("#sheet-add-col");
    if (addBtn) {
      addBtn.addEventListener("click", function () {
        if (opts.onAddColumn) opts.onAddColumn();
      });
    }

    var undoBtn = el.querySelector("#sheet-undo");
    if (undoBtn && opts.onUndo) {
      undoBtn.addEventListener("click", function () { opts.onUndo(); });
    }

    (opts.toolbar || []).forEach(function (btn) {
      var node = el.querySelector("#" + btn.id);
      if (node && btn.onClick) node.addEventListener("click", btn.onClick);
    });

    el.querySelectorAll(".sheet-cell input").forEach(function (input) {
      input.addEventListener("change", function () {
        if (opts.onCell) {
          opts.onCell(Number(input.getAttribute("data-row")), Number(input.getAttribute("data-col")), input.value);
        }
      });
      input.addEventListener("focus", function () {
        input.select();
      });
    });

    el.querySelectorAll(".sheet-cell select").forEach(function (sel) {
      sel.addEventListener("change", function () {
        if (opts.onCell) {
          opts.onCell(Number(sel.getAttribute("data-row")), Number(sel.getAttribute("data-col")), sel.value);
        }
      });
    });

    el.querySelectorAll(".role-toggle").forEach(function (btn) {
      btn.addEventListener("click", function () {
        if (opts.onRole) {
          opts.onRole(Number(btn.getAttribute("data-row")), Number(btn.getAttribute("data-col")));
        }
      });
    });

    el.querySelectorAll(".sheet-sign").forEach(function (btn) {
      btn.addEventListener("mousedown", function (ev) { ev.preventDefault(); });
      btn.addEventListener("click", function (ev) {
        ev.preventDefault();
        var input = btn.parentElement && btn.parentElement.querySelector("input");
        if (!input || input.readOnly) return;
        input.value = api.toggleSign(input.value);
        if (input.value !== "-" && input.value !== "") {
          input.dispatchEvent(new Event("change", { bubbles: true }));
        }
        input.focus();
      });
    });

    el.querySelectorAll(".sheet-trump-btn").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var row = Number(btn.getAttribute("data-row"));
        api.showTrumpPicker(el, btn, function (value) {
          if (opts.onTrump) opts.onTrump(row, value || null);
        });
      });
    });

    el.querySelectorAll(".sheet-bid-input").forEach(function (input) {
      input.addEventListener("change", function () {
        if (opts.onBid) opts.onBid(Number(input.getAttribute("data-row")), input.value);
      });
      input.addEventListener("focus", function () { input.select(); });
    });

    el.querySelectorAll(".sheet-bid-team").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var row = Number(btn.getAttribute("data-row"));
        var teams = (opts.teamOptions || columns).map(function (col, i) {
          if (col && col.label) return { label: col.label };
          if (col && col.partners) {
            var joined = (col.partners || []).filter(Boolean).join(" / ");
            return { label: "Team " + (i + 1) + (joined ? " — " + joined : "") };
          }
          return { label: (col && col.name) || ("Team " + (i + 1)) };
        });
        api.showTeamPicker(el, btn, teams, function (value) {
          var team = value === "" || value == null ? null : Number(value);
          if (opts.onBidTeam) opts.onBidTeam(row, team);
        });
      });
    });

    return { scroll: scroll, el: el };
  };

  api.updateCheck = function (root, rowId, check) {
    var row = root.querySelector('tr[data-row-id="' + rowId + '"]');
    if (!row) return;
    var label = row.querySelector(".sheet-label");
    if (!label) return;
    var span = label.querySelector(".sheet-check");
    if (!check || !check.text) {
      if (span) span.remove();
      return;
    }
    if (!span) {
      span = document.createElement("span");
      label.appendChild(span);
    }
    span.className = "sheet-check" + (check.ok ? " is-ok" : " is-warn");
    span.textContent = check.text;
    if (check.aria) span.setAttribute("aria-label", check.aria);
  };

  api.updateTotals = function (root, totals, leaders, ranks) {
    leaders = leaders || [];
    ranks = ranks || [];
    root.querySelectorAll("[data-total]").forEach(function (cell) {
      var i = Number(cell.getAttribute("data-total"));
      var valueEl = cell.querySelector(".sheet-total-value");
      if (valueEl) valueEl.textContent = totals[i] != null ? totals[i] : 0;
      else cell.textContent = totals[i] != null ? totals[i] : 0;
      if (leaders.indexOf(i) !== -1) cell.classList.add("is-lead");
      else cell.classList.remove("is-lead");
      var rankEl = cell.querySelector(".sheet-rank");
      var rankLabel = ranks[i] || "";
      if (rankLabel) {
        if (!rankEl) {
          rankEl = document.createElement("span");
          rankEl.className = "sheet-rank";
          cell.insertBefore(rankEl, cell.firstChild);
        }
        rankEl.textContent = rankLabel;
        cell.classList.add("has-rank");
      } else if (rankEl) {
        rankEl.remove();
        cell.classList.remove("has-rank");
      }
    });
  };

  api.updateSubscores = function (root, rowIndex, subs) {
    (subs || []).forEach(function (item, c) {
      var input = root.querySelector('input[data-row="' + rowIndex + '"][data-col="' + c + '"]');
      if (!input) return;
      var td = input.parentElement;
      var span = td.querySelector(".sheet-subscore");
      if (item == null || item.text == null || item.text === "") {
        if (span) span.remove();
        return;
      }
      if (!span) {
        span = document.createElement("span");
        span.className = "sheet-subscore";
        td.appendChild(span);
      }
      span.textContent = item.text;
      span.className = "sheet-subscore" + (item.className ? " " + item.className : "");
    });
  };

  return api;
});
