/**
 * localStorage persistence for Games Assistant.
 */
(function (root) {
  "use strict";

  var KEY = "games-assistant.v1";

  function emptyStore() {
    return { version: 1, theme: "system", games: {}, installHintDismissed: false };
  }

  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      if (!raw) return emptyStore();
      var data = JSON.parse(raw);
      if (!data || typeof data !== "object") return emptyStore();
      if (!data.games || typeof data.games !== "object") data.games = {};
      if (!data.theme) data.theme = "system";
      if (data.version == null) data.version = 1;
      return data;
    } catch (err) {
      return emptyStore();
    }
  }

  function save(data) {
    localStorage.setItem(KEY, JSON.stringify(data));
  }

  function listGames() {
    var data = load();
    var list = [];
    Object.keys(data.games).forEach(function (id) {
      list.push(data.games[id]);
    });
    list.sort(function (a, b) {
      return (b.updatedAt || 0) - (a.updatedAt || 0);
    });
    return list;
  }

  function getGame(id) {
    return load().games[id] || null;
  }

  function putGame(game) {
    var data = load();
    game.updatedAt = Date.now();
    if (!game.createdAt) game.createdAt = game.updatedAt;
    data.games[game.id] = game;
    save(data);
    return game;
  }

  function deleteGame(id) {
    var data = load();
    delete data.games[id];
    save(data);
  }

  function inProgressFor(type) {
    return listGames().filter(function (g) {
      return g.type === type && g.status === "in-progress";
    });
  }

  function getTheme() {
    return load().theme || "system";
  }

  function setTheme(theme) {
    var data = load();
    data.theme = theme;
    save(data);
  }

  function getInstallHintDismissed() {
    return !!load().installHintDismissed;
  }

  function setInstallHintDismissed(value) {
    var data = load();
    data.installHintDismissed = !!value;
    save(data);
  }

  root.GamesAssistantStorage = {
    KEY: KEY,
    load: load,
    save: save,
    listGames: listGames,
    getGame: getGame,
    putGame: putGame,
    deleteGame: deleteGame,
    inProgressFor: inProgressFor,
    getTheme: getTheme,
    setTheme: setTheme,
    getInstallHintDismissed: getInstallHintDismissed,
    setInstallHintDismissed: setInstallHintDismissed
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
