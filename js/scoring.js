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

  api.FINGERS_MAX_ROUNDS = 19;

  api.ROOK_HAND_POINTS = 180;
  api.ROOK_MIN_TEAMS = 2;
  api.ROOK_MAX_TEAMS = 3;
  api.ROOK_TRUMPS = ["yellow", "red", "green", "black"];

  /**
   * Append an empty round when the last one is filled, up to an optional max.
   * Returns true if a round was added.
   */
  api.appendEmptyIfLastFilled = function (rounds, isFilled, emptyFactory, maxRounds) {
    if (!Array.isArray(rounds) || typeof isFilled !== "function" || typeof emptyFactory !== "function") {
      return false;
    }
    if (!rounds.length) {
      rounds.push(emptyFactory());
      return true;
    }
    if (maxRounds != null && rounds.length >= maxRounds) return false;
    if (isFilled(rounds[rounds.length - 1])) {
      rounds.push(emptyFactory());
      return true;
    }
    return false;
  };

  api.genericHandFilled = function (scores, playerCount) {
    if (!scores) return false;
    var n = playerCount != null ? playerCount : scores.length;
    if (n <= 0 || scores.length < n) return false;
    for (var i = 0; i < n; i++) {
      if (api.isBlank(scores[i])) return false;
    }
    return true;
  };

  api.fingersHandFilled = function (round, playerCount) {
    if (!round) return false;
    var bids = round.bid || [];
    var tricks = round.tricks || [];
    var n = playerCount != null ? playerCount : Math.max(bids.length, tricks.length);
    if (n <= 0) return false;
    for (var i = 0; i < n; i++) {
      if (api.isBlank(bids[i]) || api.isBlank(tricks[i])) return false;
    }
    return true;
  };

  api.rookHandFilled = function (round, teamCount) {
    if (!round) return false;
    if (api.isBlank(round.bid) || api.isBlank(round.bidder)) return false;
    var pts = round.points || [];
    var n = teamCount != null ? teamCount : pts.length;
    if (n <= 0 || pts.length < n) return false;
    for (var i = 0; i < n; i++) {
      if (api.isBlank(pts[i])) return false;
    }
    return true;
  };

  /**
   * Score one completed Rook hand.
   * Every team keeps the points it took, unless the bidding team took
   * fewer than its bid — then that team scores exactly -bid and its
   * taken points are not added. No last-trick or "took everything" bonus.
   */
  api.rookHandScore = function (bid, bidder, points) {
    var pts = Array.isArray(points) ? points : [];
    var teamCount = pts.length;
    var b = Number(bid);
    var t = Number(bidder);
    if (!isFinite(b) || b < 0 || Math.floor(b) !== b) {
      return { ok: false, error: "Bid must be a whole number of 0 or more." };
    }
    if (!isFinite(t) || Math.floor(t) !== t || t < 0 || t >= teamCount) {
      return { ok: false, error: "Pick a bidding team." };
    }
    var taken = [];
    var total = 0;
    var i;
    for (i = 0; i < teamCount; i++) {
      var p = Number(pts[i]);
      if (!isFinite(p) || Math.floor(p) !== p) {
        return { ok: false, error: "Points must be whole numbers." };
      }
      taken.push(p);
      total += p;
    }
    var made = taken[t] >= b;
    var scores = [];
    for (i = 0; i < teamCount; i++) {
      scores.push(i === t && !made ? -b : taken[i]);
    }
    return {
      ok: true,
      scores: scores,
      made: made,
      set: !made,
      pointsTotal: total,
      pointsOff: total - api.ROOK_HAND_POINTS,
      warn: total !== api.ROOK_HAND_POINTS
    };
  };

  api.rookTotals = function (teamCount, rounds) {
    var totals = [];
    var perRound = [];
    var i;
    for (i = 0; i < teamCount; i++) totals.push(0);
    (rounds || []).forEach(function (round) {
      if (!api.rookHandFilled(round, teamCount)) {
        perRound.push(null);
        return;
      }
      var result = api.rookHandScore(round.bid, round.bidder, round.points);
      if (!result.ok) {
        perRound.push(null);
        return;
      }
      for (i = 0; i < teamCount; i++) totals[i] += result.scores[i];
      perRound.push(result);
    });
    return { totals: totals, perRound: perRound };
  };

  /**
   * Win check. first-to-target (default): after a hand, teams that have
   * reached the target qualify; if more than one does so on the same hand,
   * the highest total wins (a tie is possible). bid-out: a team wins only
   * when it is the bidder, makes the bid, and its total is then at or
   * above the target. Later hands do not change a winner already decided.
   */
  api.rookStatus = function (teamCount, rounds, options) {
    options = options || {};
    var style = options.winStyle === "bid-out" ? "bid-out" : "first-to-target";
    var hasTarget = options.target != null && options.target !== "" && isFinite(Number(options.target));
    var target = hasTarget ? Number(options.target) : null;
    var running = [];
    var i;
    for (i = 0; i < teamCount; i++) running.push(0);
    var winners = [];
    var over = false;
    var handWon = -1;

    (rounds || []).forEach(function (round, r) {
      if (!api.rookHandFilled(round, teamCount)) return;
      var result = api.rookHandScore(round.bid, round.bidder, round.points);
      if (!result.ok) return;
      for (i = 0; i < teamCount; i++) running[i] += result.scores[i];
      if (over || !hasTarget) return;
      if (style === "first-to-target") {
        var reached = [];
        for (i = 0; i < teamCount; i++) {
          if (running[i] >= target) reached.push(i);
        }
        if (reached.length) {
          var best = running[reached[0]];
          for (i = 1; i < reached.length; i++) {
            if (running[reached[i]] > best) best = running[reached[i]];
          }
          winners = reached.filter(function (idx) { return running[idx] === best; });
          over = true;
          handWon = r;
        }
      } else if (result.made && running[Number(round.bidder)] >= target) {
        winners = [Number(round.bidder)];
        over = true;
        handWon = r;
      }
    });

    var leaders = [];
    if (running.length) {
      var top = Math.max.apply(null, running);
      for (i = 0; i < teamCount; i++) {
        if (running[i] === top) leaders.push(i);
      }
    }

    return {
      over: over,
      winners: winners,
      leader: leaders,
      target: target,
      winStyle: style,
      handWon: handWon,
      totals: running
    };
  };

  return api;
});
