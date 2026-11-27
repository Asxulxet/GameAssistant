/**
 * Pad registry. Each game is its own file that calls register().
 * To add a game later: copy a coming-soon pad, implement the hooks,
 * and add its script tag plus the path in sw.js.
 */
(function (root) {
  "use strict";

  var pads = [];
  var byId = {};

  function register(pad) {
    if (!pad || !pad.id) throw new Error("A pad needs an id.");
    if (byId[pad.id]) {
      pads = pads.filter(function (p) { return p.id !== pad.id; });
    }
    pads.push(pad);
    byId[pad.id] = pad;
  }

  root.GamesAssistantPads = {
    register: register,
    all: function () { return pads.slice(); },
    get: function (id) { return byId[id] || null; }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
