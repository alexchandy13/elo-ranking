// Page logic: matchups, answers, saving, eras, ranking.
{
  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const pickOne = list => list[Math.floor(Math.random() * list.length)];
  const signed = n => (n >= 0 ? "+" : "−") + Math.abs(Math.round(n));

  const SAVE_KEY = "nba-h2h-save-v1";
  const ANIM_KEY = "nba-h2h-anim";
  const CHUNK = 100; // answers per stored document

  const game = new Elo.Game(window.PLAYERS);
  const court = Court($("court"), { a: $("tagA"), b: $("tagB") });
  let cur = null;   // { pair: [a, b], off: id }
  let turn = 0;     // bumps whenever the matchup changes under a running play
  let anim = true;
  let account = null;
  let localOK = true;

  // ---------- saving ----------

  function readLocal() {
    try { return JSON.parse(localStorage.getItem(SAVE_KEY)); } catch { return null; }
  }

  function save() {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(game.toJSON())); localOK = true; } catch { localOK = false; }
    if (account) flush();
    showStatus();
  }

  function showStatus() {
    let text = "Not saved: this browser blocks storage, so use Export to keep your answers";
    if (account && !account.error) text = "Saved to your claude.ai account";
    else if (account) text = "Couldn't reach your account, saved in this browser";
    else if (localOK) text = "Saved in this browser";
    $("status").textContent = text;
  }

  const docId = d => (d.kind === "settings" ? "settings" : "h" + String(d.n).padStart(4, "0"));

  function wanted() {
    const data = game.toJSON();
    const docs = new Map([["settings", { kind: "settings", eras: data.eras }]]);
    for (let n = 0; n * CHUNK < data.history.length; n++) {
      const d = { kind: "chunk", n, events: data.history.slice(n * CHUNK, (n + 1) * CHUNK) };
      docs.set(docId(d), d);
    }
    return docs;
  }

  // One write at a time; only documents whose content changed are sent.
  async function flush() {
    const a = account;
    if (a.writing) { a.again = true; return; }
    a.writing = true;
    try {
      do {
        a.again = false;
        const want = wanted();
        for (const [id, d] of want) {
          const s = JSON.stringify(d);
          if (a.written.get(id) === s) continue;
          await a.db.doc(a.col + "/" + id).set(d);
          a.written.set(id, s);
        }
        for (const id of [...a.written.keys()]) {
          if (want.has(id)) continue;
          await a.db.doc(a.col + "/" + id).delete();
          a.written.delete(id);
        }
      } while (a.again);
      a.error = false;
    } catch (e) {
      console.warn("Saving to the account failed", e);
      a.error = true;
    }
    a.writing = false;
    showStatus();
  }

  async function connect() {
    const c = window.claude;
    if (!c || !c.use) return;
    const timeout = new Promise(r => setTimeout(() => r(null), 10000));
    const ready = (async () => {
      const db = await c.use("db");
      const user = await c.use("user");
      if (!db || !user) return null;
      const id = await user.id();
      if (!id) return null;
      const col = "data/users/" + id;
      return { db, col, snap: await db.collection(col).get() };
    })().catch(e => { console.warn("Account storage unavailable", e); return null; });
    const r = await Promise.race([ready, timeout]);
    if (!r) return;
    const docs = r.snap.docs.map(d => d.data());
    account = { db: r.db, col: r.col, written: new Map(), writing: false, again: false, error: false };
    for (const d of docs) account.written.set(docId(d), JSON.stringify(d));
    const settings = docs.find(d => d.kind === "settings");
    const chunks = docs.filter(d => d.kind === "chunk").sort((x, y) => x.n - y.n);
    if (settings || chunks.length) {
      game.load({ eras: settings ? settings.eras : null, history: chunks.flatMap(d => d.events) });
      try { localStorage.setItem(SAVE_KEY, JSON.stringify(game.toJSON())); } catch {}
      if (game.eras && $("erasDlg").open && !$("erasDlg").dataset.touched) $("erasDlg").close();
      turn++;
      nextPair();
      renderBoard();
    } else if (!(r.snap.metadata && r.snap.metadata.fromCache) && (game.history.length || game.eras)) {
      flush(); // first visit with an account: bring this browser's answers along
    }
    showStatus();
  }

  // ---------- matchups ----------

  function describe(p) {
    const styles = p.offense.join(", ") + " · " + p.defense.join(", ");
    return `${p.first - 1}–${p.last} · ${styles[0].toUpperCase() + styles.slice(1)}`;
  }

  function nextPair(pair) {
    pair = pair || game.nextPair();
    if (!pair) {
      cur = null;
      $("caption").textContent = "No matchups left in the eras you picked. Add an era to keep going.";
      renderPick();
      return;
    }
    cur = { pair, off: pickOne(pair) };
    const [a, b] = pair.map(id => game.byId[id]);
    const oSide = cur.off === a.id ? "a" : "b";
    const off = game.byId[cur.off], def = oSide === "a" ? b : a;
    court.setMatch({ oSide, dSide: oSide === "a" ? "b" : "a", oName: off.name, dName: def.name });
    $("caption").textContent = `${off.name} has the ball. ${def.name} is guarding. Who was better?`;
    renderPick();
  }

  function renderPick() {
    const on = !!cur;
    for (const id of ["pickA", "pickB", "tie", "dkA", "dkB", "dkBoth"]) $(id).disabled = !on;
    if (!on) return;
    cur.pair.forEach((id, i) => {
      const p = game.byId[id];
      const btn = $(i ? "pickB" : "pickA");
      btn.querySelector("b").textContent = p.name;
      btn.querySelector(".meta").textContent = describe(p);
      const games = game.games[id];
      btn.querySelector(".role").textContent =
        `${id === cur.off ? "On offense" : "On defense"} · Elo ${Math.round(game.rating[id])}` +
        (games ? ` after ${games} game${games > 1 ? "s" : ""}` : ", unrated");
      btn.setAttribute("aria-label", `${i + 1}: ${p.name} is better`);
      $(i ? "dkB" : "dkA").textContent = `${i + 4} · ${p.name}`;
    });
    $("counts").textContent = `Matchup ${game.matchCount() + 1} · ${game.available().length} players in your eras`;
  }

  // Turn an answer into a play on the court.
  function playFor(winner) {
    const off = game.byId[cur.off];
    const def = game.byId[cur.pair.find(id => id !== cur.off)];
    const shot = Court.SHOTS[pickOne(off.offense)];
    const O = off.name, D = def.name;
    if (winner === "tie") return { kind: shot, outcome: "tie", text: `Off the rim. Jump ball between ${O} and ${D}.` };
    if (winner === off.id) {
      const text = { jumper: `${O} rises over ${D}. Splash.`, drive: `${O} blows by ${D} and throws it down.`, post: `${O} backs down ${D} and drops in the hook.` }[shot];
      return { kind: shot, outcome: "make", text };
    }
    if (pickOne(def.defense) === "steals") return { kind: "steal", outcome: "steal", text: `${D} picks ${O}'s pocket.` };
    const text = { jumper: `${D} rejects ${O}'s jumper.`, drive: `${D} chases down ${O} and pins it.`, post: `${D} swats ${O}'s hook shot.` }[shot];
    return { kind: shot, outcome: "block", text };
  }

  async function answer(key) {
    if (court.busy()) { court.skip(); return; }
    if (!cur || document.querySelector("dialog[open]")) return;
    const [a, b] = cur.pair;
    const A = game.byId[a], B = game.byId[b];
    const mine = ++turn;
    if (key <= 3) {
      const before = [game.rating[a], game.rating[b]];
      game.record({ type: "match", a, b, score: { 1: 1, 2: 0, 3: 0.5 }[key], pair: [a, b] });
      save();
      renderBoard();
      const play = playFor(key === 1 ? a : key === 2 ? b : "tie");
      $("last").textContent = `${A.name} ${signed(game.rating[a] - before[0])}, ${B.name} ${signed(game.rating[b] - before[1])}`;
      if (anim) {
        $("caption").textContent = play.text;
        for (const id of ["pickA", "pickB", "tie", "dkA", "dkB", "dkBoth"]) $(id).disabled = true;
        await court.play(play.kind, play.outcome);
        if (mine !== turn) return;
      }
    } else {
      const ids = { 4: [a], 5: [b], 6: [a, b] }[key];
      game.record({ type: "unknown", ids, pair: [a, b] });
      save();
      $("last").textContent = `Skipped. ${ids.map(id => game.byId[id].name).join(" and ")} will come up less often.`;
    }
    nextPair();
  }

  function undo() {
    if (!game.history.length) { $("last").textContent = "Nothing to undo."; return; }
    turn++;
    if (court.busy()) court.skip();
    const pair = game.undo();
    save();
    renderBoard();
    $("last").textContent = "Undid your last answer.";
    nextPair(pair && pair.every(id => id in game.byId) ? pair : null);
  }

  // ---------- ranking ----------

  let boardRows = [];
  function renderBoard() {
    const ranked = game.leaderboard();
    const q = $("find").value.trim().toLowerCase();
    const hi = game.rating[ranked[0]], lo = game.rating[ranked[ranked.length - 1]];
    boardRows = ranked.map((id, i) => ({ rank: i + 1, id, p: game.byId[id], r: game.rating[id], g: game.games[id] }));
    const rows = boardRows.filter(row => !q || row.p.name.toLowerCase().includes(q));
    $("boardNote").textContent = ranked.length
      ? `${ranked.length} players rated so far, in the eras you picked.`
      : "Rate a few matchups and your ranking shows up here.";
    $("list").innerHTML = rows.map(row => {
      const w = hi > lo ? 8 + ((row.r - lo) / (hi - lo)) * 92 : 100;
      return `<li><span class="rk">${row.rank}</span><span class="nm">${esc(row.p.name)} <span class="gm">${row.g} game${row.g > 1 ? "s" : ""}</span></span><span class="el">${Math.round(row.r)}</span><span></span><span class="bar"><i style="width:${w.toFixed(1)}%"></i></span></li>`;
    }).join("") || (ranked.length ? `<li class="empty">No rated player matches “${esc(q)}”.</li>` : "");
  }

  addEventListener("claude:export", e => e.detail.setRows("#list", boardRows.map(r => ({
    Rank: String(r.rank), Player: r.p.name, Elo: String(Math.round(r.r)), Games: String(r.g),
  }))));

  // ---------- eras ----------

  function openEras() {
    const dlg = $("erasDlg");
    const chosen = game.eras ? new Set(game.eras) : new Set(Elo.ERAS.map(([e]) => e));
    $("eraList").innerHTML = Elo.ERAS.map(([era, label], i) => {
      const n = Object.values(game.playerEras).filter(s => s.has(era)).length;
      return `<label><input type="checkbox" id="era${i}" value="${i}" ${chosen.has(era) ? "checked" : ""}>${esc(label)}<span class="n">${n} players</span></label>`;
    }).join("");
    $("eraCancel").hidden = !game.eras;
    delete dlg.dataset.touched;
    updateEraCount();
    dlg.showModal();
  }

  function chosenEras() {
    return new Set(Elo.ERAS.filter((_, i) => $("era" + i).checked).map(([e]) => e));
  }

  function updateEraCount() {
    const set = chosenEras();
    const n = game.players.filter(p => game.inEras(p.id, set)).length;
    $("eraMsg").textContent = n < 2 ? "Pick eras with at least two players." : `${n} players selected.`;
    $("eraSave").disabled = n < 2;
  }

  $("eraList").addEventListener("change", () => { $("erasDlg").dataset.touched = "1"; updateEraCount(); });
  $("erasForm").addEventListener("submit", e => {
    if (e.submitter && e.submitter.value === "save") {
      game.eras = chosenEras();
      save();
      renderBoard();
      if (!cur || !cur.pair.every(id => game.available().includes(id))) { turn++; nextPair(); }
      else renderPick();
    }
  });
  $("erasDlg").addEventListener("cancel", e => { if (!game.eras) e.preventDefault(); });

  // ---------- import and export ----------

  let pending = null;
  $("file").addEventListener("change", async () => {
    pending = null;
    $("importGo").hidden = true;
    const f = $("file").files[0];
    if (!f) return;
    try {
      let data = JSON.parse(await f.text());
      if (Array.isArray(data)) data = { eras: null, history: data };
      if (!data || !Array.isArray(data.history)) throw new Error("no history");
      const answers = data.history.filter(e => e && e.type === "match").length;
      pending = data;
      $("importMsg").textContent = `This file has ${answers} answers. You have ${game.matchCount()} saved here.`;
      $("importGo").hidden = false;
    } catch {
      $("importMsg").textContent = "That file isn't a save from this game.";
    }
  });
  $("importGo").addEventListener("click", () => {
    if (!pending) return;
    game.load(pending);
    pending = null;
    $("importGo").hidden = true;
    $("file").value = "";
    save();
    $("importMsg").textContent = `Imported ${game.matchCount()} answers.`;
    $("out").value = JSON.stringify(game.toJSON());
    renderBoard();
    turn++;
    nextPair();
  });
  $("copyBtn").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText($("out").value);
      $("copyMsg").textContent = "Copied.";
    } catch {
      $("out").select();
      $("copyMsg").textContent = "Copy was blocked. The text is selected, so press Cmd+C or Ctrl+C.";
    }
  });
  $("dataBtn").addEventListener("click", () => {
    $("out").value = JSON.stringify(game.toJSON());
    $("copyMsg").textContent = "";
    $("importMsg").textContent = "";
    $("dataDlg").showModal();
  });
  $("dataClose").addEventListener("click", () => $("dataDlg").close());

  // ---------- controls ----------

  function setAnim(on) {
    anim = on;
    $("animBtn").textContent = on ? "Animations on" : "Animations off";
    $("animBtn").setAttribute("aria-pressed", String(on));
    try { localStorage.setItem(ANIM_KEY, on ? "1" : "0"); } catch {}
  }

  $("pickA").addEventListener("click", () => answer(1));
  $("pickB").addEventListener("click", () => answer(2));
  $("tie").addEventListener("click", () => answer(3));
  $("dkA").addEventListener("click", () => answer(4));
  $("dkB").addEventListener("click", () => answer(5));
  $("dkBoth").addEventListener("click", () => answer(6));
  $("undoBtn").addEventListener("click", undo);
  $("erasBtn").addEventListener("click", openEras);
  $("animBtn").addEventListener("click", () => setAnim(!anim));
  $("find").addEventListener("input", renderBoard);
  $("court").addEventListener("click", () => court.skip());

  addEventListener("keydown", e => {
    if (e.metaKey || e.ctrlKey || e.altKey || document.querySelector("dialog[open]")) return;
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    if (e.key >= "1" && e.key <= "6") { e.preventDefault(); answer(Number(e.key)); }
    else if (e.key === "u" || e.key === "U") undo();
    else if (e.key === "e" || e.key === "E") openEras();
    else if ((e.key === " " || e.key === "Enter") && court.busy()) { e.preventDefault(); court.skip(); }
  });

  // ---------- start ----------

  let animSaved = null;
  try { animSaved = localStorage.getItem(ANIM_KEY); } catch {}
  setAnim(animSaved !== "0");
  const stored = readLocal();
  if (stored) game.load(stored);
  nextPair();
  renderBoard();
  showStatus();
  if (!game.eras) openEras();
  connect();
}
