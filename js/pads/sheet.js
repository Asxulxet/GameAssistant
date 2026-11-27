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

  /**
   * Render the score sheet into `el`.
   *
   * opts.columns: [{ id, name }]
   * opts.totals: number[]
   * opts.leaders: number[] (optional highlight)
   * opts.ranks: string[] (optional "1st"/"2nd"/... labels above totals)
   * opts.allowNegative: show a ± toggle so scores can be entered as negatives
   * opts.rows: [{ id, label, tone?: "bid"|"tricks"|"plain", cells: [{ value, min, max, aria, subtitle, subtitleClass }] }]
   * opts.corner: { top, mid, bottom } labels (default Team # / Players: / Total)
   * opts.onCell: function(rowIndex, colIndex, rawValue)
   * opts.onAddColumn, opts.onRename(index, name), opts.onRemove(index)
   * opts.onUndo, opts.canUndo
   * opts.canAddColumn, opts.canRemoveColumn
   * opts.toolbar: extra HTML or buttons [{ id, label, className, disabled }]
   * opts.banner, opts.hint, opts.footer
   */
  api.render = function (el, opts) {
    opts = opts || {};
    var columns = opts.columns || [];
    var totals = opts.totals || [];
    var leaders = opts.leaders || [];
    var rows = opts.rows || [];
    var corner = opts.corner || { top: "Team #", mid: "Players:", bottom: "Total" };
    var canAdd = opts.canAddColumn !== false && columns.length < (opts.maxColumns || api.MAX_COLUMNS);
    var canRemove = opts.canRemoveColumn !== false && columns.length > (opts.minColumns || api.MIN_COLUMNS);

    function colStyle(i, role) {
      var bg = role === "header" ? api.headerColor(i) : api.rowColor(i, role === "dark" ? 1 : 0);
      var ink = api.inkFor(bg);
      return 'style="--col-bg:' + bg + ";--col-ink:" + ink + '"';
    }

    var numCells = columns.map(function (col, i) {
      return '<th class="sheet-num" ' + colStyle(i, "header") + ' scope="col">#' + (i + 1) + "</th>";
    }).join("");

    var nameCells = columns.map(function (col, i) {
      return (
        '<th class="sheet-name" ' + colStyle(i, "header") + ' data-col="' + i + '" scope="col" tabindex="0" ' +
          'aria-label="' + escapeHtml(col.name) + '. Hold to rename or remove.">' +
          '<span class="sheet-name-text">' + escapeHtml(col.name) + "</span>" +
        "</th>"
      );
    }).join("");

    var ranks = opts.ranks || [];
    var totalCells = columns.map(function (col, i) {
      var lead = leaders.indexOf(i) !== -1 ? " is-lead" : "";
      var rankLabel = ranks[i] ? escapeHtml(ranks[i]) : "";
      var rankHtml = rankLabel ? '<span class="sheet-rank">' + rankLabel + "</span>" : "";
      return (
        '<td class="sheet-total' + lead + (rankLabel ? " has-rank" : "") + '" ' + colStyle(i, "header") + ' data-total="' + i + '">' +
          rankHtml +
          '<span class="sheet-total-value">' + (totals[i] != null ? totals[i] : 0) + "</span>" +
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
        return (
          '<td class="sheet-cell' + tone + '" ' + colStyle(c, stripe ? "dark" : "light") + ">" +
            '<input type="text" inputmode="' + mode + '" enterkeyhint="next"' + pattern + " " +
              'data-row="' + r + '" data-col="' + c + '" value="' + escapeHtml(value) + '"' +
              min + max + aria + readonly + ">" +
            signBtn +
            sub +
          "</td>"
        );
      }).join("");
      return (
        '<tr data-row-id="' + escapeHtml(row.id || r) + '">' +
          '<th class="sheet-label" scope="row">' + escapeHtml(row.label) + "</th>" +
          cells +
          '<td class="sheet-trail"></td>' +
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
    var hint = opts.hint != null
      ? opts.hint
      : "Hold a name to rename or remove. Tap + to add a player.";
    var extra = opts.extraHtml || "";

    el.innerHTML =
      '<div class="sheet-wrap">' +
        banner +
        (hint ? '<p class="sheet-hint">' + hint + "</p>" : "") +
        extra +
        '<div class="sheet-scroll">' +
          '<table class="score-sheet">' +
            "<thead>" +
              "<tr>" +
                '<th class="sheet-corner sheet-h1">' + escapeHtml(corner.top) + "</th>" +
                numCells +
                '<th class="sheet-add sheet-add-top"></th>' +
              "</tr>" +
              "<tr>" +
                '<th class="sheet-corner sheet-h2">' + escapeHtml(corner.mid) + "</th>" +
                nameCells +
                '<th class="sheet-add sheet-add-mid">' +
                  '<button type="button" class="sheet-add-btn" id="sheet-add-col" aria-label="Add player"' +
                    (canAdd ? "" : " disabled") + ">+</button>" +
                "</th>" +
              "</tr>" +
              "<tr>" +
                '<th class="sheet-corner sheet-h3">' + escapeHtml(corner.bottom) + "</th>" +
                totalCells +
                '<th class="sheet-add sheet-add-bot"></th>' +
              "</tr>" +
            "</thead>" +
            "<tbody>" + body + "</tbody>" +
          "</table>" +
        "</div>" +
        '<div class="sheet-toolbar">' + tools + "</div>" +
      "</div>";

    var scroll = el.querySelector(".sheet-scroll");

    el.querySelectorAll(".sheet-name").forEach(function (th) {
      api.bindLongPress(th, function () {
        var index = Number(th.getAttribute("data-col"));
        showPlayerMenu(el, th, index, {
          canRemove: canRemove,
          onRename: function (i) {
            var current = columns[i] ? columns[i].name : "";
            showRename(el, current, function (value) {
              if (opts.onRename) opts.onRename(i, value);
            });
          },
          onRemove: function (i) {
            var name = columns[i] ? columns[i].name : "this player";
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

    return { scroll: scroll, el: el };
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
