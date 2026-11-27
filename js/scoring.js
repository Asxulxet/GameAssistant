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


  api.SHEEPSHEAD_HAND_POINTS = 120;
  api.SHEEPSHEAD_MAX_SIDES = 12;
  api.SHEEPSHEAD_MIN_PLAYERS = 4;
  api.SHEEPSHEAD_MAX_PLAYERS = 4;

  api.SHEEPSHEAD_MARKS = ["over-half", "all", "shnider", "no-shnider"];
  api.SHEEPSHEAD_MARK_LABELS = {
    "over-half": "Over Half",
    "all": "All",
    "shnider": "Shnider",
    "no-shnider": "No Shnider"
  };

  api.sheepsheadRole = function (role) {
    return role === "partner" ? "partner" : "anti";
  };

  api.sheepsheadPartnerIndexes = function (roles) {
    var out = [];
    var list = roles || [];
    for (var i = 0; i < list.length; i++) {
      if (api.sheepsheadRole(list[i]) === "partner") out.push(i);
    }
    return out;
  };

  api.sheepsheadTeammateIndexes = function (roles, col, playerCount) {
    var n = playerCount != null ? playerCount : api.SHEEPSHEAD_MAX_PLAYERS;
    var partners = api.sheepsheadPartnerIndexes(roles || []);
    var out = [];
    var i;
    if (partners.length === 0) {
      if (col >= 0 && col < n) out.push(col);
      return out;
    }
    var wantPartner = partners.indexOf(col) !== -1;
    for (i = 0; i < n; i++) {
      var isPartner = partners.indexOf(i) !== -1;
      if (isPartner === wantPartner) out.push(i);
    }
    return out;
  };

  /** Normalize a dropdown mark, or null if blank. */
  api.sheepsheadMark = function (raw) {
    if (api.isBlank(raw)) return null;
    var key = String(raw);
    if (api.SHEEPSHEAD_MARKS.indexOf(key) !== -1) return key;
    return { error: "Choose Over Half, All, Shnider, or No Shnider." };
  };

  /**
   * Sides from card points for one scoring table (reference mapping).
   * two: >=61 -> 1, >=90 -> 2, 120 -> 4
   * solo: >=61 -> 2, >=90 -> 4, 120 -> 8
   * anti: >=60 -> 2, >=90 -> 4 (no 120 bonus; Anti cannot take all 120)
   */
  api.sheepsheadSidesFromPoints = function (mode, points) {
    var p = Number(points);
    if (!isFinite(p)) return 0;
    if (mode === "two") {
      if (p >= 120) return 4;
      if (p >= 90) return 2;
      if (p >= 61) return 1;
      return 0;
    }
    if (mode === "solo") {
      if (p >= 120) return 8;
      if (p >= 90) return 4;
      if (p >= 61) return 2;
      return 0;
    }
    if (p >= 90) return 4;
    if (p >= 60) return 2;
    return 0;
  };

  /**
   * Sides awarded to each player on the winning team.
   * result is the losing team's mark ("shnider" or "no-shnider"),
   * or "all" when Partners took every trick.
   * two: 1 / 2 / 4; solo: 2 / 4 / 8; anti: 2 / 4 (All is not valid for Anti).
   */
  api.sheepsheadSidesForWin = function (mode, result) {
    if (result === "all") {
      if (mode === "two") return 4;
      if (mode === "solo") return 8;
      return 0;
    }
    if (mode === "two") return result === "no-shnider" ? 2 : result === "shnider" ? 1 : 0;
    if (mode === "solo") return result === "no-shnider" ? 4 : result === "shnider" ? 2 : 0;
    if (mode === "anti") return result === "no-shnider" ? 4 : result === "shnider" ? 2 : 0;
    return 0;
  };

  function sheepsheadTeamState(indexes, marks) {
    var values = [];
    var blank = 0;
    var i, m, parsed;
    for (i = 0; i < indexes.length; i++) {
      parsed = api.sheepsheadMark((marks || [])[indexes[i]]);
      if (parsed && parsed.error) return { error: parsed.error };
      m = parsed;
      if (m == null) {
        blank += 1;
        continue;
      }
      if (values.indexOf(m) === -1) values.push(m);
    }
    return {
      values: values,
      mark: values.length === 1 ? values[0] : null,
      filled: indexes.length - blank,
      blank: blank,
      mixed: values.length > 1,
      complete: blank === 0 && values.length === 1 && indexes.length > 0
    };
  }

  function sheepsheadCanComplete(partners, pState, aState, antiHasAll) {
    if (antiHasAll) return false;
    if (pState.mixed || aState.mixed) return false;
    var pMark = pState.mark;
    var aMark = aState.mark;
    // Partners All: remaining partners can be All; antis may be anything except All.
    if (!pMark || pMark === "all") {
      if (!antiHasAll) return true;
    }
    // Partners Over Half, antis the same Shnider or No Shnider.
    if ((!pMark || pMark === "over-half") && (!aMark || aMark === "shnider" || aMark === "no-shnider")) {
      return true;
    }
    // Antis Over Half, partners the same Shnider or No Shnider.
    if ((!aMark || aMark === "over-half") && (!pMark || pMark === "shnider" || pMark === "no-shnider")) {
      return true;
    }
    return false;
  }

  /**
   * Score one Sheep's Head hand from role toggles and result marks.
   * marks: per-player "over-half", "all", "shnider", "no-shnider", or blank.
   * A team-mode hand is scored when one team is all Over Half and the
   * other is all the same Shnider/No Shnider, or when every Partner
   * marks All (losers may stay blank or hold any mark other than All).
   * All is only valid for Partners. In zero-Partner mode, each player
   * is scored individually: Over Half -> 2, Shnider/No Shnider -> 0.
   */
  api.sheepsheadHandScore = function (roles, input) {
    input = input || {};
    var list = Array.isArray(roles) ? roles : [];
    var marksIn = input.marks || [];
    var n = Math.max(list.length, marksIn.length, api.SHEEPSHEAD_MAX_PLAYERS);
    var partners = api.sheepsheadPartnerIndexes(list.length ? list : new Array(n));
    var scores = [];
    var marks = [];
    var i;
    for (i = 0; i < n; i++) {
      scores.push(0);
      marks.push(null);
    }
    var mode = partners.length === 0 ? "individual" : (partners.length === 1 ? "solo" : "two");
    if (partners.length > 2) {
      return {
        ok: false,
        error: "At most 2 players can be Partners.",
        scores: scores,
        marks: marks,
        mode: "invalid",
        scored: false
      };
    }

    for (i = 0; i < n; i++) {
      var parsed = api.sheepsheadMark(marksIn[i]);
      if (parsed && parsed.error) {
        return {
          ok: false,
          error: parsed.error,
          scores: scores,
          marks: marks,
          mode: mode,
          scored: false
        };
      }
      marks[i] = parsed || null;
    }

    var antis = [];
    for (i = 0; i < n; i++) {
      if (partners.indexOf(i) === -1) antis.push(i);
    }

    var antiHasAll = false;
    for (i = 0; i < antis.length; i++) {
      if (marks[antis[i]] === "all") antiHasAll = true;
    }

    function base(extra) {
      var out = {
        ok: true,
        scores: scores,
        marks: marks,
        mode: mode,
        scored: false
      };
      var k;
      for (k in extra) {
        if (Object.prototype.hasOwnProperty.call(extra, k)) out[k] = extra[k];
      }
      return out;
    }

    if (partners.length === 0) {
      var filled = 0;
      for (i = 0; i < n; i++) {
        if (marks[i]) filled += 1;
      }
      if (antiHasAll) {
        return base({
          warn: true,
          warnText: "All: Partners only",
          scored: false
        });
      }
      if (filled !== n) return base({});
      for (i = 0; i < n; i++) {
        scores[i] = marks[i] === "over-half" ? 2 : 0;
      }
      return base({ scored: true, scores: scores });
    }

    var pState = sheepsheadTeamState(partners, marks);
    var aState = sheepsheadTeamState(antis, marks);
    if (pState.error || aState.error) {
      return {
        ok: false,
        error: (pState.error || aState.error),
        scores: scores,
        marks: marks,
        mode: mode,
        scored: false
      };
    }

    if (antiHasAll) {
      return base({
        warn: true,
        warnText: "All: Partners only"
      });
    }

    if (pState.complete && pState.mark === "all") {
      var allSides = api.sheepsheadSidesForWin(mode, "all");
      for (i = 0; i < n; i++) {
        scores[i] = partners.indexOf(i) !== -1 ? allSides : 0;
      }
      return base({ scored: true, scores: scores, winner: "partner", result: "all" });
    }

    var loserMark;
    if (pState.complete && pState.mark === "over-half" && aState.complete &&
        (aState.mark === "shnider" || aState.mark === "no-shnider")) {
      loserMark = aState.mark;
      var pSides = api.sheepsheadSidesForWin(mode, loserMark);
      for (i = 0; i < n; i++) {
        scores[i] = partners.indexOf(i) !== -1 ? pSides : 0;
      }
      return base({ scored: true, scores: scores, winner: "partner", result: loserMark });
    }

    if (aState.complete && aState.mark === "over-half" && pState.complete &&
        (pState.mark === "shnider" || pState.mark === "no-shnider")) {
      loserMark = pState.mark;
      var aSides = api.sheepsheadSidesForWin("anti", loserMark);
      for (i = 0; i < n; i++) {
        scores[i] = partners.indexOf(i) === -1 ? aSides : 0;
      }
      return base({ scored: true, scores: scores, winner: "anti", result: loserMark });
    }

    var anyMark = false;
    for (i = 0; i < n; i++) {
      if (marks[i]) anyMark = true;
    }
    var can = sheepsheadCanComplete(partners, pState, aState, antiHasAll);
    if (anyMark && !can) {
      return base({
        warn: true,
        warnText: "Mismatch"
      });
    }
    return base({});
  };

  api.sheepsheadHandFilled = function (round, playerCount) {
    if (!round) return false;
    var roles = round.roles || [];
    var n = playerCount != null ? playerCount : Math.max(roles.length, api.SHEEPSHEAD_MAX_PLAYERS);
    while (roles.length < n) roles = roles.concat([null]);
    var result = api.sheepsheadHandScore(roles.slice(0, n), round);
    return !!(result && result.ok && result.scored);
  };

  api.sheepsheadTotals = function (playerCount, rounds) {
    var n = playerCount != null ? playerCount : api.SHEEPSHEAD_MAX_PLAYERS;
    var totals = [];
    var perRound = [];
    var i;
    for (i = 0; i < n; i++) totals.push(0);
    (rounds || []).forEach(function (round) {
      if (!api.sheepsheadHandFilled(round, n)) {
        perRound.push(null);
        return;
      }
      var result = api.sheepsheadHandScore(round.roles, round);
      if (!result.ok || !result.scored) {
        perRound.push(null);
        return;
      }
      var applied = [];
      for (i = 0; i < n; i++) {
        var next = totals[i] + (result.scores[i] || 0);
        var capped = Math.min(next, api.SHEEPSHEAD_MAX_SIDES);
        applied.push(capped - totals[i]);
        totals[i] = capped;
      }
      perRound.push({
        scores: result.scores,
        applied: applied,
        marks: result.marks,
        mode: result.mode,
        winner: result.winner,
        result: result.result
      });
    });
    return { totals: totals, perRound: perRound };
  };

  /**
   * The game ends when only one player has fewer than 12 sides.
   * That player is the loser. If every player reaches 12 on the same
   * hand, the game is over with no single loser.
   */
  api.sheepsheadStatus = function (playerCount, rounds) {
    var n = playerCount != null ? playerCount : api.SHEEPSHEAD_MAX_PLAYERS;
    var running = [];
    var i;
    for (i = 0; i < n; i++) running.push(0);
    var over = false;
    var losers = [];
    var handEnded = -1;

    (rounds || []).forEach(function (round, r) {
      if (over) return;
      if (!api.sheepsheadHandFilled(round, n)) return;
      var result = api.sheepsheadHandScore(round.roles, round);
      if (!result.ok || !result.scored) return;
      for (i = 0; i < n; i++) {
        running[i] = Math.min(api.SHEEPSHEAD_MAX_SIDES, running[i] + (result.scores[i] || 0));
      }
      var below = [];
      for (i = 0; i < n; i++) {
        if (running[i] < api.SHEEPSHEAD_MAX_SIDES) below.push(i);
      }
      if (below.length <= 1) {
        over = true;
        losers = below;
        handEnded = r;
      }
    });

    return {
      over: over,
      losers: losers,
      totals: running,
      handEnded: handEnded
    };
  };

  return api;
});
