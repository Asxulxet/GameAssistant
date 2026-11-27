/**
 * Games Assistant scoring helpers.
 * Works in the browser (global GamesAssistant) and in Node (module.exports).
 * Game-specific pads will add their own modules later; this file covers
 * the generic scorekeeper only.
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.GamesAssistant = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  var api = {};

  api.genericAddRound = function (previousTotals, roundScores) {
    if (!previousTotals || !roundScores || previousTotals.length !== roundScores.length) {
      return { ok: false, error: "Player count does not match." };
    }
    var totals = [];
    for (var i = 0; i < previousTotals.length; i++) {
      var n = Number(roundScores[i]);
      if (!isFinite(n)) return { ok: false, error: "Each score must be a number." };
      totals.push((Number(previousTotals[i]) || 0) + n);
    }
    return { ok: true, totals: totals, roundScores: roundScores.map(Number) };
  };

  api.genericTotals = function (playerCount, rounds) {
    var totals = [];
    var i;
    for (i = 0; i < playerCount; i++) totals.push(0);
    if (!rounds) return totals;
    for (var r = 0; r < rounds.length; r++) {
      var scores = rounds[r].scores || rounds[r];
      for (i = 0; i < playerCount; i++) {
        totals[i] += Number(scores[i]) || 0;
      }
    }
    return totals;
  };

  /**
   * If a target is set, the game is over once any player reaches it.
   * High wins: the highest total wins (ties allowed).
   * Low wins: the lowest total wins once someone has reached the target
   * (typical of hearts-style games).
   */
  api.genericStatus = function (totals, options) {
    options = options || {};
    var target = options.target;
    var win = options.winCondition === "low" ? "low" : "high";
    if (!totals || !totals.length) {
      return { over: false, winners: [], leader: [], winCondition: win, target: target || null };
    }
    var reached = false;
    var hasTarget = target != null && target !== "" && isFinite(Number(target));
    if (hasTarget) {
      var t = Number(target);
      for (var i = 0; i < totals.length; i++) {
        if (totals[i] >= t) reached = true;
      }
    }
    var best = totals[0];
    var leaders = [0];
    for (var j = 1; j < totals.length; j++) {
      if (win === "high") {
        if (totals[j] > best) {
          best = totals[j];
          leaders = [j];
        } else if (totals[j] === best) {
          leaders.push(j);
        }
      } else if (totals[j] < best) {
        best = totals[j];
        leaders = [j];
      } else if (totals[j] === best) {
        leaders.push(j);
      }
    }
    return {
      over: !!reached,
      winners: reached ? leaders : [],
      leader: leaders,
      winCondition: win,
      target: hasTarget ? Number(target) : null
    };
  };

  api.genericUndo = function (rounds) {
    if (!rounds || !rounds.length) {
      return { ok: false, error: "Nothing to undo." };
    }
    var next = rounds.slice(0, -1);
    return { ok: true, rounds: next, undone: rounds[rounds.length - 1] };
  };

  api.isBlank = function (value) {
    return value === "" || value === null || value === undefined;
  };

  api.FINGERS_DEFAULT_ROUNDS = 19;
  api.FINGERS_MIN = 0;
  api.FINGERS_MAX = 10;
  api.FINGERS_MADE = 25;
  api.FINGERS_PER_OFF = 5;

  /**
   * One player's score for a Fingers hand.
   * Blank bid or tricks: the hand is skipped (score 0, skipped true).
   * Bid equals tricks: +25. Otherwise: -5 times the absolute difference.
   * Entered values must be whole numbers from 0 to 10.
   */
  api.fingersRoundScore = function (bid, tricks) {
    if (api.isBlank(bid) || api.isBlank(tricks)) {
      return { ok: true, skipped: true, score: 0, made: false };
    }
    var b = Number(bid);
    var t = Number(tricks);
    if (!isFinite(b) || !isFinite(t) || Math.floor(b) !== b || Math.floor(t) !== t) {
      return { ok: false, error: "Bid and tricks must be whole numbers." };
    }
    if (b < api.FINGERS_MIN || b > api.FINGERS_MAX || t < api.FINGERS_MIN || t > api.FINGERS_MAX) {
      return { ok: false, error: "Bid and tricks must be between 0 and 10." };
    }
    var made = b === t;
    var score = made ? api.FINGERS_MADE : -api.FINGERS_PER_OFF * Math.abs(b - t);
    return { ok: true, skipped: false, score: score, made: made };
  };

  api.fingersTotals = function (playerCount, rounds) {
    var totals = [];
    var perRound = [];
    var i;
    for (i = 0; i < playerCount; i++) totals.push(0);
    if (!rounds) return { totals: totals, perRound: perRound };
    for (var r = 0; r < rounds.length; r++) {
      var round = rounds[r] || {};
      var bids = round.bid || [];
      var tricks = round.tricks || [];
      var row = [];
      for (i = 0; i < playerCount; i++) {
        var result = api.fingersRoundScore(bids[i], tricks[i]);
        if (!result.ok) {
          row.push(null);
          continue;
        }
        row.push(result.skipped ? null : result.score);
        if (!result.skipped) totals[i] += result.score;
      }
      perRound.push(row);
    }
    return { totals: totals, perRound: perRound };
  };

  /**
   * Dense ranking (1, 2, 2, 3). Ties share a rank and the next rank is
   * not skipped. High score wins unless preferHigh is false.
   */
  api.denseRanks = function (scores, preferHigh) {
    var list = Array.isArray(scores) ? scores : [];
    var items = list.map(function (s, i) {
      return { i: i, s: Number(s) || 0 };
    });
    items.sort(function (a, b) {
      if (a.s !== b.s) return preferHigh === false ? a.s - b.s : b.s - a.s;
      return a.i - b.i;
    });
    var ranks = [];
    var i;
    for (i = 0; i < list.length; i++) ranks.push(0);
    var rank = 0;
    var prev = null;
    for (i = 0; i < items.length; i++) {
      if (i === 0 || items[i].s !== prev) rank += 1;
      ranks[items[i].i] = rank;
      prev = items[i].s;
    }
    return ranks;
  };

  api.ordinal = function (n) {
    var num = Number(n);
    if (!isFinite(num) || num <= 0) return "";
    num = Math.floor(num);
    var v = num % 100;
    var suffix = "th";
    if (v < 11 || v > 13) {
      switch (num % 10) {
        case 1: suffix = "st"; break;
        case 2: suffix = "nd"; break;
        case 3: suffix = "rd"; break;
      }
    }
    return num + suffix;
  };

  return api;
});
