// Rating engine: a port of elo.py, so a save works in both.
// Every answer is kept in `history`; ratings are always rebuilt from it.
(function () {
  const START = 1500;
  const K = 32;
  const NEARBY = 20; // opponents come from this many closest-rated players
  const UNSURE_WEIGHT = 3; // one "don't know" counts as three appearances
  const ABA = "ABA";
  const ERAS = [
    [1950, "1950s and earlier"], [1960, "1960s"], [1970, "1970s"],
    [1980, "1980s"], [1990, "1990s"], [2000, "2000s"], [2010, "2010s"],
    [2020, "2020s"], [ABA, "Anyone who played in the ABA"],
  ];

  // Decades holding at least 5 seasons, or 40%, of a career. Seasons are
  // named by the year they end but count by the year they start.
  function findEras(first, last) {
    const decades = [];
    for (let y = first; y <= last; y++) {
      decades.push(Math.max(1950, Math.floor((y - 1) / 10) * 10));
    }
    const count = d => decades.filter(x => x === d).length;
    return new Set(decades.filter(d => count(d) >= 5 || count(d) >= 0.4 * decades.length));
  }

  function shuffle(list) {
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  }

  function weightedPick(items, weights) {
    let r = Math.random() * weights.reduce((a, b) => a + b, 0);
    for (let i = 0; i < items.length; i++) {
      r -= weights[i];
      if (r < 0) return items[i];
    }
    return items[items.length - 1];
  }

  const pairKey = (a, b) => (a < b ? a + "|" + b : b + "|" + a);

  class Game {
    constructor(players) {
      this.players = players;
      this.byId = Object.fromEntries(players.map(p => [p.id, p]));
      this.playerEras = {};
      for (const p of players) {
        const eras = findEras(p.first, p.last);
        if (p.aba) eras.add(ABA);
        this.playerEras[p.id] = eras;
      }
      this.eras = null; // null until the player has chosen
      this.history = [];
      this.replay();
    }

    // Accepts a save from either version: {eras, history} or a bare list.
    load(data) {
      if (Array.isArray(data)) data = { eras: null, history: data };
      this.history = (data.history || []).filter(e => this.known(e));
      this.eras = data.eras == null ? null : new Set(data.eras);
      this.replay();
    }

    known(e) {
      const ids = e.type === "match" ? [e.a, e.b] : e.type === "unknown" ? e.ids : null;
      return ids ? ids.every(id => id in this.byId) : true;
    }

    toJSON() {
      const eras = this.eras && ERAS.map(([e]) => e).filter(e => this.eras.has(e));
      return { eras, history: this.history };
    }

    replay() {
      this.rating = {};
      this.games = {};
      this.unsure = {};
      for (const p of this.players) {
        this.rating[p.id] = START;
        this.games[p.id] = 0;
        this.unsure[p.id] = 0;
      }
      this.played = new Set();
      for (const e of this.history) this.apply(e);
    }

    apply(e) {
      if (e.type === "match") {
        const { a, b, score } = e;
        const expected = 1 / (1 + 10 ** ((this.rating[b] - this.rating[a]) / 400));
        const change = K * (score - expected);
        this.rating[a] += change;
        this.rating[b] -= change;
        this.games[a]++;
        this.games[b]++;
        this.played.add(pairKey(a, b));
      } else if (e.type === "unknown") {
        for (const id of e.ids) this.unsure[id]++;
        this.played.add(pairKey(...e.pair));
      }
      // Other types (such as the retired "skip") change nothing.
    }

    record(e) {
      this.history.push(e);
      this.apply(e);
    }

    // Drop the last answer and return the pair it was about.
    undo() {
      const e = this.history.pop();
      this.replay();
      return e && e.pair;
    }

    inEras(id, chosen) {
      if (chosen == null) return true;
      const eras = this.playerEras[id];
      if (eras.has(ABA) && !chosen.has(ABA)) return false;
      for (const e of eras) if (e !== ABA && chosen.has(e)) return true;
      return false;
    }

    available() {
      return this.players.map(p => p.id).filter(id => this.inEras(id, this.eras));
    }

    // Least-seen player against a similarly rated one they haven't faced.
    // Each "don't know" makes a player come up less often, never removes them.
    nextPair() {
      const pool = shuffle(this.available());
      const seen = id => this.games[id] + UNSURE_WEIGHT * this.unsure[id];
      for (const a of [...pool].sort((x, y) => seen(x) - seen(y))) {
        let rivals = pool.filter(p => p !== a && !this.played.has(pairKey(a, p)));
        if (!rivals.length) continue;
        rivals.sort((x, y) => Math.abs(this.rating[x] - this.rating[a]) - Math.abs(this.rating[y] - this.rating[a]));
        rivals = rivals.slice(0, NEARBY);
        const b = weightedPick(rivals, rivals.map(p => 1 / (1 + this.unsure[p])));
        return shuffle([a, b]);
      }
      return null;
    }

    leaderboard() {
      return this.available().filter(id => this.games[id])
        .sort((x, y) => this.rating[y] - this.rating[x]);
    }

    matchCount() {
      return this.history.filter(e => e.type === "match").length;
    }
  }

  window.Elo = { Game, ERAS, ABA, findEras, pairKey };
})();
