// Page logic: matchups, answers, saving, eras, ranking.
{
  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const pickOne = list => list[Math.floor(Math.random() * list.length)];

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

  const docId = d => (d.kind === "settings" || d.kind === "review" ? d.kind : "h" + String(d.n).padStart(4, "0"));

  function wanted() {
    const data = game.toJSON();
    const docs = new Map([["settings", { kind: "settings", eras: data.eras }]]);
    for (let n = 0; n * CHUNK < data.history.length; n++) {
      const d = { kind: "chunk", n, events: data.history.slice(n * CHUNK, (n + 1) * CHUNK) };
      docs.set(docId(d), d);
    }
    if (reviewUsed()) docs.set("review", { kind: "review", ...review });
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
    const saved = docs.find(d => d.kind === "review");
    if (saved) {
      useReview(saved);
      try { localStorage.setItem(REVIEW_KEY, JSON.stringify(review)); } catch {}
      if (cur) { drawMatch(); renderPick(); }
    }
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
    if (!saved && reviewUsed() && !(r.snap.metadata && r.snap.metadata.fromCache)) flush();
    showStatus();
  }

  // ---------- kits ----------

  const hex = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
  const shade = (c, k) => "#" + hex(c).map(v => Math.round(v * k).toString(16).padStart(2, "0")).join("");
  const light = c => { const [r, g, b] = hex(c); return 0.299 * r + 0.587 * g + 0.114 * b > 150; };
  const near = (x, y) => { const a = hex(x), b = hex(y); return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 110; };

  // The team colours a player wore in his best season there.
  function teamOf(p) {
    const t = window.TEAMS[p.team] || { name: p.team, jersey: "#5b6378", trim: "#f4f6fb" };
    const era = (t.eras || []).find(e => (!e.from || p.peak >= e.from) && (!e.until || p.peak <= e.until));
    return { ...t, ...era };
  }

  function roadKit(t) {
    return { jersey: t.jersey, trim: t.trim, shorts: shade(t.jersey, light(t.jersey) ? 0.78 : 0.66), shoe: light(t.jersey) ? "#1b1b1b" : t.trim, text: light(t.jersey) ? "#10162b" : "#ffffff" };
  }

  function homeKit(t) {
    return { jersey: "#f4f6fb", trim: t.jersey, shorts: "#c9d0de", shoe: t.jersey, text: light(t.jersey) ? "#10162b" : t.jersey };
  }

  // Player A wears road colours. Player B switches to white when the two clash.
  function kitsFor(a, b) {
    const ta = teamOf(a), tb = teamOf(b);
    const kb = a.team === b.team || near(ta.jersey, tb.jersey) ? homeKit(tb) : roadKit(tb);
    return [roadKit(ta), kb];
  }

  // ---------- checking players ----------
  // Every matchup asks whether each player's look and moves are right. Fixes
  // apply straight away and are kept, so they can be copied into players.csv.

  const REVIEW_KEY = "nba-h2h-review-v1";
  const LOOK = [
    ["skin", "Skin", ["light", "tan", "medium", "dark", "deep"]],
    ["hair", "Hair", ["black", "brown", "dirtyblond", "blond", "red"]],
    ["style", "Hair style", ["short", "stubble", "crop", "flow", "shortfro", "afro", "dreads", "cornrows", "bald"]],
    ["beard", "Beard", ["none", "stubble", "mustache", "goatee", "thick"]],
    ["headband", "Headband", ["no", "yes"]],
  ];
  const MOVES = [
    ["start", "Starts", ["perimeter", "post"]],
    ["score", "Scores by", ["drive", "shoot"]],
    ["finish", "Finishes", ["dunk", "layup"]],
    ["defense", "Defends by", ["steals", "blocks"]],
  ];
  const LABEL = Object.fromEntries([...LOOK, ...MOVES, ["height", "Height"], ["team", "Team"], ["num", "Number"]].map(([k, l]) => [k, l]));
  const WORD = { dirtyblond: "dirty blond", deep: "deep dark", crop: "crop cut", flow: "flow cut", dreads: "dreadlocks", shortfro: "short fro" };
  const word = v => WORD[v] || v;
  const MULTI = new Set(MOVES.map(([k]) => k));
  const feet = h => `${Math.floor(h / 12)}′${h % 12}″`;

  const flat = p => ({
    skin: p.look.skin, hair: p.look.hair, style: p.look.style, beard: p.look.beard,
    headband: p.look.headband ? "yes" : "no", height: p.height, team: p.team, num: p.num,
    start: [...p.start], score: [...p.score], finish: [...p.finish], defense: [...p.defense],
  });
  function setFlat(p, f) {
    p.look = { skin: f.skin, hair: f.hair, style: f.style, beard: f.beard, headband: f.headband === "yes" };
    Object.assign(p, { height: f.height, team: f.team, num: f.num, start: f.start, score: f.score, finish: f.finish, defense: f.defense });
  }
  const same = (x, y) => JSON.stringify(x) === JSON.stringify(y);
  const show = v => (Array.isArray(v) ? v.map(word).join(" + ") : typeof v === "number" ? feet(v) : word(String(v)));

  const ORIG = Object.fromEntries(window.PLAYERS.map(p => [p.id, flat(p)]));
  let review = { checked: {}, changes: {}, notes: {} };
  const editing = new Set(); // checked players whose panel was reopened this visit
  const reviewUsed = () => Object.keys(review.checked).length > 0;

  function useReview(r) {
    const keep = o => Object.fromEntries(Object.entries((r && o) || {}).filter(([id]) => id in ORIG));
    review = { checked: keep(r && r.checked), changes: keep(r && r.changes), notes: keep(r && r.notes) };
    for (const id in ORIG) {
      const f = { ...ORIG[id] };
      for (const [k, v] of Object.entries(review.changes[id] || {})) if (k in f) f[k] = v;
      setFlat(game.byId[id], f);
    }
  }

  function saveReview() {
    try { localStorage.setItem(REVIEW_KEY, JSON.stringify(review)); } catch {}
    if (account) flush();
    renderCheck();
  }

  function setField(id, key, value) {
    const p = game.byId[id];
    const f = { ...flat(p), [key]: value };
    setFlat(p, f);
    const diff = {};
    for (const k in f) if (!same(f[k], ORIG[id][k])) diff[k] = f[k];
    if (Object.keys(diff).length) review.changes[id] = diff; else delete review.changes[id];
    if (!review.checked[id]) editing.add(id); // keep the panel open while fixing
    review.checked[id] = true;
    if (key === "start" && cur && cur.off === id && !p.start.includes(cur.from)) cur.from = pickOne(p.start);
    if (cur && !court.busy()) drawMatch();
    if (cur) renderPick();
    saveReview();
  }

  function seg(i, key, label, opts, val) {
    const multi = MULTI.has(key);
    return `<div class="row"><span class="lab">${label}</span><div class="seg" role="group" aria-label="${label}">` +
      opts.map(o => `<button type="button" data-i="${i}" data-k="${key}" data-v="${o}" aria-pressed="${multi ? val.includes(o) : val === o}">${word(o)}</button>`).join("") +
      `</div></div>`;
  }

  const teamOptions = Object.entries(window.TEAMS).sort((x, y) => x[1].name.localeCompare(y[1].name));

  function renderCheck() {
    const box = $("check");
    if (!cur) { box.hidden = true; return; }
    box.hidden = false;
    const focus = document.activeElement && box.contains(document.activeElement) ? document.activeElement : null;
    const fsel = focus && (focus.dataset.k ? `[data-i="${focus.dataset.i}"][data-k="${focus.dataset.k}"]${focus.dataset.v ? `[data-v="${focus.dataset.v}"]` : ""}` : focus.dataset.act ? `[data-i="${focus.dataset.i}"][data-act]` : null);
    box.querySelector(".panels").innerHTML = cur.pair.map((id, i) => {
      const p = game.byId[id], f = flat(p);
      const checked = !!review.checked[id];
      const n = Object.keys(review.changes[id] || {}).length;
      const open = !checked || editing.has(id);
      const state = !checked ? "Is this right?" : n ? `Checked · ${n} change${n > 1 ? "s" : ""}` : "Checked";
      const btn = !checked
        ? `<button type="button" class="ok" data-i="${i}" data-act="ok">Looks right</button>`
        : `<button type="button" class="edit" data-i="${i}" data-act="${open ? "done" : "edit"}">${open ? "Done" : "Edit"}</button>`;
      let body = "";
      if (open) {
        const heights = [];
        for (let h = 66; h <= 91; h++) heights.push(`<option value="${h}"${h === f.height ? " selected" : ""}>${feet(h)}</option>`);
        const teams = teamOptions.map(([c, t]) => `<option value="${c}"${c === f.team ? " selected" : ""}>${esc(t.name)} (${c})</option>`).join("");
        body = `<div class="cols"><div><h3>Model</h3>` +
          LOOK.map(([k, l, o]) => seg(i, k, l, o, f[k])).join("") +
          `<div class="row"><span class="lab">Height</span><select data-i="${i}" data-k="height" aria-label="Height">${heights.join("")}</select></div>` +
          `<div class="row"><span class="lab">Jersey</span><select data-i="${i}" data-k="team" aria-label="Jersey">${teams}</select></div>` +
          `<div class="row"><span class="lab">Number</span><input type="text" class="num" data-i="${i}" data-k="num" value="${esc(f.num)}" maxlength="2" inputmode="numeric" aria-label="Number"></div>` +
          `</div><div><h3>Animations</h3>` + MOVES.map(([k, l, o]) => seg(i, k, l, o, f[k])).join("") +
          `<label class="row"><span class="lab">Notes</span><input type="text" data-i="${i}" data-k="note" value="${esc(review.notes[id] || "")}" placeholder="Anything else off?"></label>` +
          `</div></div>`;
      }
      return `<div class="chk${open ? " open" : ""}"><div class="chkhead"><b>${esc(p.name)}</b><span class="st${checked ? " done" : ""}">${state}</span>${btn}</div>${body}</div>`;
    }).join("");
    const total = Object.keys(review.checked).length;
    const fixes = Object.keys(review.changes).length + Object.keys(review.notes).filter(id => !review.changes[id]).length;
    $("checkCount").textContent = `${total} of ${window.PLAYERS.length} checked · ${fixes} to fix`;
    if (fsel) { const el = box.querySelector(fsel); if (el) el.focus(); }
  }

  $("check").addEventListener("click", e => {
    const b = e.target.closest("button");
    if (!b || !cur || !b.dataset.i) return;
    const id = cur.pair[Number(b.dataset.i)];
    if (b.dataset.act === "ok") { review.checked[id] = true; editing.delete(id); saveReview(); return; }
    if (b.dataset.act === "edit") { editing.add(id); renderCheck(); return; }
    if (b.dataset.act === "done") { editing.delete(id); renderCheck(); return; }
    const k = b.dataset.k, v = b.dataset.v;
    if (!k) return;
    if (MULTI.has(k)) {
      const all = MOVES.find(m => m[0] === k)[2];
      const now = flat(game.byId[id])[k];
      const next = all.filter(o => (o === v ? !now.includes(o) : now.includes(o)));
      if (!next.length) return; // every player needs at least one
      setField(id, k, next);
    } else setField(id, k, v);
  });
  $("check").addEventListener("change", e => {
    const el = e.target;
    if (!cur || !el.dataset.k) return;
    const id = cur.pair[Number(el.dataset.i)];
    if (el.dataset.k === "note") {
      const v = el.value.trim();
      if (v) review.notes[id] = v; else delete review.notes[id];
      if (!review.checked[id]) editing.add(id);
      review.checked[id] = true;
      saveReview();
    } else if (el.dataset.k === "num") {
      const v = el.value.replace(/\D/g, "").slice(0, 2);
      if (!v) { el.value = game.byId[id].num; return; }
      setField(id, "num", v);
    } else setField(id, el.dataset.k, el.dataset.k === "height" ? Number(el.value) : el.value);
  });

  function fixList() {
    const ids = [...new Set([...Object.keys(review.changes), ...Object.keys(review.notes)])]
      .sort((x, y) => game.byId[x].name.localeCompare(game.byId[y].name));
    return ids.map(id => ({
      id, name: game.byId[id].name,
      changes: Object.entries(review.changes[id] || {}).map(([k, v]) => ({ k, from: ORIG[id][k], to: v })),
      note: review.notes[id] || "",
    }));
  }

  $("fixBtn").addEventListener("click", () => {
    const list = fixList();
    $("fixList").innerHTML = list.map(x => `<li><b>${esc(x.name)}</b><ul>` +
      x.changes.map(c => `<li>${esc(LABEL[c.k])}: ${esc(show(c.from))} → <strong>${esc(show(c.to))}</strong></li>`).join("") +
      (x.note ? `<li>Note: ${esc(x.note)}</li>` : "") + `</ul></li>`).join("") || `<li class="empty">No fixes yet.</li>`;
    $("fixMsg").textContent = `${Object.keys(review.checked).length} of ${window.PLAYERS.length} players checked. ${list.length} need fixing.`;
    const out = {};
    for (const x of list) out[x.id] = { name: x.name, ...(review.changes[x.id] || {}), ...(x.note ? { note: x.note } : {}) };
    $("fixOut").value = JSON.stringify(out, null, 1);
    $("fixCopyMsg").textContent = "";
    $("fixDlg").showModal();
  });
  $("fixCopy").addEventListener("click", async () => {
    try { await navigator.clipboard.writeText($("fixOut").value); $("fixCopyMsg").textContent = "Copied."; }
    catch { $("fixOut").select(); $("fixCopyMsg").textContent = "Copy was blocked. The text is selected, so press Cmd+C or Ctrl+C."; }
  });
  $("fixClose").addEventListener("click", () => $("fixDlg").close());

  // ---------- matchups ----------


  function nextPair(pair) {
    pair = pair || game.nextPair();
    if (!pair) {
      cur = null;
      $("caption").textContent = "No matchups left in the eras you picked. Add an era to keep going.";
      renderPick();
      return;
    }
    // The ball handler starts on the left of the court, so he gets the left card.
    if (Math.random() < 0.5) pair = [pair[1], pair[0]];
    // Post-only players start in the post; players who do both get a coin flip.
    cur = { pair, off: pair[0], from: pickOne(game.byId[pair[0]].start) };
    drawMatch();
    $("caption").textContent = "";
    renderPick();
  }

  function drawMatch() {
    const [a, b] = cur.pair.map(id => game.byId[id]);
    const oSide = cur.off === a.id ? "a" : "b";
    const off = game.byId[cur.off], def = oSide === "a" ? b : a;
    cur.kits = kitsFor(a, b);
    const [oKit, dKit] = oSide === "a" ? cur.kits : [cur.kits[1], cur.kits[0]];
    court.setMatch({
      oSide, dSide: oSide === "a" ? "b" : "a", oName: off.name, dName: def.name,
      oKit, dKit, oLook: off.look, dLook: def.look, from: cur.from,
      oHeight: off.height, dHeight: def.height, oNum: off.num, dNum: def.num,
    });
  }

  function renderPick() {
    const on = !!cur;
    for (const id of ["pickA", "pickB", "tie", "dkA", "dkB", "dkBoth"]) $(id).disabled = !on;
    renderCheck();
    if (!on) return;
    cur.pair.forEach((id, i) => {
      const p = game.byId[id];
      const btn = $(i ? "pickB" : "pickA");
      btn.querySelector("b").textContent = p.name;
      const n = game.games[id];
      btn.querySelector(".meta").textContent = `${p.first - 1}–${p.last} · ${p.pos}`;
      btn.querySelector(".role").textContent = `${n} rating${n === 1 ? "" : "s"}`;
      btn.setAttribute("aria-label", `${i + 1}: ${p.name} is better`);
      btn.style.background = cur.kits[i].jersey;
      btn.style.color = cur.kits[i].text;
      btn.style.borderColor = cur.kits[i].trim;
      $(i ? "dkB" : "dkA").textContent = `${i + 4} · ${p.name}`;
    });
    $("counts").textContent = `Matchup ${game.matchCount() + 1} · ${game.available().length} players in your eras`;
  }

  // Turn an answer into a play on the court, using the ball handler's styles:
  // where he starts, whether he drives or shoots, and how he finishes.
  function playFor(winner) {
    const off = game.byId[cur.off];
    const def = game.byId[cur.pair.find(id => id !== cur.off)];
    const from = cur.from;
    const drive = pickOne(off.score) === "drive";
    const spec = { from, kind: drive ? "drive" : from === "post" ? "hook" : "jumper", finish: pickOne(off.finish) };
    const O = off.name, D = def.name;
    if (winner === "tie") return { ...spec, kind: "pass", outcome: "tie", text: `${O} swings it to a teammate.` };
    if (winner === off.id) {
      let text = `${O} rises over ${D}. Splash.`;
      if (spec.kind === "hook") text = `${O} backs down ${D} and drops in the hook.`;
      if (drive) {
        const move = from === "post" ? `spins baseline past ${D}` : `blows by ${D}`;
        text = `${O} ${move} and ${spec.finish === "dunk" ? "throws it down" : "lays it off the glass"}.`;
      }
      return { ...spec, outcome: "make", text };
    }
    if (pickOne(def.defense) === "steals") {
      const text = from === "post" ? `${D} digs down and strips ${O}.` : `${D} picks ${O}'s pocket.`;
      return { ...spec, kind: "steal", outcome: "steal", text };
    }
    let text = `${D} rejects ${O}'s jumper.`;
    if (spec.kind === "hook") text = `${D} swats ${O}'s hook shot.`;
    if (drive) text = from === "post" ? `${D} recovers and swats ${O} at the rim.` : `${D} chases down ${O} and pins it.`;
    return { ...spec, outcome: "block", text };
  }

  async function answer(key) {
    if (court.busy()) { court.skip(); return; }
    if (!cur || document.querySelector("dialog[open]")) return;
    const [a, b] = cur.pair;
    const A = game.byId[a], B = game.byId[b];
    const mine = ++turn;
    if (key <= 3) {
      game.record({ type: "match", a, b, score: { 1: 1, 2: 0, 3: 0.5 }[key], pair: [a, b] });
      save();
      renderBoard();
      const play = playFor(key === 1 ? a : key === 2 ? b : "tie");
      $("last").textContent = "";
      if (anim) {
        for (const id of ["pickA", "pickB", "tie", "dkA", "dkB", "dkBoth"]) $(id).disabled = true;
        await court.play(play);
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
  try { useReview(JSON.parse(localStorage.getItem(REVIEW_KEY))); } catch { useReview(null); }
  nextPair();
  renderBoard();
  showStatus();
  if (!game.eras) openEras();
  connect();
}
