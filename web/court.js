// Pixel-art half court. Draws a 192x108 scene that CSS scales up.
// Plays are functions of t in [0, 1] that place both players and the ball.
(function () {
  const W = 192, H = 108;
  const GY = 96;               // floor line under the players' feet
  const RX = 171, RY = 57;     // rim centre
  const DUR = 2000;            // one play, in ms
  const POST_O = 120, POST_D = 134; // where a post-up starts: back to the basket
  const HOLD = 450;            // pause on the last frame

  // Skin tones as [near limbs, far limbs], so the far arm and leg read as behind.
  const TONES = {
    light: ["#e9bd98", "#c99572"],
    tan: ["#d6a274", "#b58055"],
    medium: ["#c08457", "#9d6842"],
    dark: ["#7a4a2e", "#5c351f"],
    deep: ["#56331f", "#3f2416"],
  };
  const MATE_LOOK = { skin: "medium", hair: "black", style: "short" };
  // 3 x 5 pixel digits for jersey numbers, one string per row.
  const DIGITS = {
    0: ["111", "101", "101", "101", "111"], 1: ["010", "110", "010", "010", "111"],
    2: ["111", "001", "111", "100", "111"], 3: ["111", "001", "011", "001", "111"],
    4: ["101", "101", "111", "001", "001"], 5: ["111", "100", "111", "001", "111"],
    6: ["111", "100", "111", "101", "111"], 7: ["111", "001", "010", "010", "010"],
    8: ["111", "101", "111", "101", "111"], 9: ["111", "101", "111", "001", "111"],
  };
  const HAIR = { black: "#16120f", brown: "#5a3820", blond: "#d9b45a", dirtyblond: "#a98a52", red: "#b5502a" };

  // Joint positions for a player facing right, feet at y = 0.
  // "1" is the far limb, "2" the near one.
  const P = {
    stand:   { hip: [0, -11], sh: [0, -19], kn1: [-1, -5], ft1: [-2, 0], kn2: [1, -5], ft2: [2, 0], el1: [-2, -15], ha1: [-2, -11], el2: [2, -15], ha2: [2, -11] },
    dribble: { hip: [0, -10], sh: [1, -18], kn1: [-2, -5], ft1: [-3, 0], kn2: [3, -5], ft2: [3, 0], el1: [-1, -15], ha1: [2, -14], el2: [4, -14], ha2: [6, -11] },
    defense: { hip: [0, -10], sh: [1, -17], kn1: [-3, -5], ft1: [-5, 0], kn2: [3, -5], ft2: [5, 0], el1: [3, -18], ha1: [6, -21], el2: [4, -14], ha2: [7, -12] },
    load:    { hip: [0, -9], sh: [1, -17], kn1: [1, -5], ft1: [-1, 0], kn2: [2, -5], ft2: [1, 0], el1: [2, -14], ha1: [3, -17], el2: [3, -14], ha2: [4, -17] },
    shoot:   { hip: [0, -11], sh: [0, -19], kn1: [0, -6], ft1: [-1, 0], kn2: [1, -6], ft2: [1, 0], el1: [2, -23], ha1: [2, -27], el2: [3, -24], ha2: [3, -28] },
    follow:  { hip: [0, -11], sh: [0, -19], kn1: [0, -6], ft1: [-1, 0], kn2: [1, -6], ft2: [1, 0], el1: [2, -23], ha1: [3, -27], el2: [3, -24], ha2: [6, -26] },
    block:   { hip: [0, -11], sh: [1, -19], kn1: [-1, -6], ft1: [-2, -1], kn2: [1, -6], ft2: [1, -1], el1: [0, -23], ha1: [1, -27], el2: [2, -25], ha2: [4, -31] },
    reach:   { hip: [1, -10], sh: [5, -17], kn1: [-2, -5], ft1: [-4, 0], kn2: [5, -5], ft2: [7, 0], el1: [3, -15], ha1: [1, -12], el2: [8, -14], ha2: [11, -11] },
    run1:    { hip: [0, -11], sh: [2, -19], kn1: [3, -6], ft1: [2, -1], kn2: [-1, -5], ft2: [-4, -2], el1: [-2, -16], ha1: [-1, -13], el2: [4, -15], ha2: [5, -12] },
    run2:    { hip: [0, -11], sh: [2, -19], kn1: [-1, -5], ft1: [-4, -2], kn2: [3, -6], ft2: [2, -1], el1: [4, -15], ha1: [5, -12], el2: [-2, -16], ha2: [-1, -13] },
    dunk:    { hip: [0, -11], sh: [1, -19], kn1: [-1, -7], ft1: [-4, -4], kn2: [1, -6], ft2: [-1, -2], el1: [0, -22], ha1: [1, -25], el2: [4, -24], ha2: [7, -29] },
    layup:   { hip: [0, -11], sh: [1, -19], kn1: [-1, -6], ft1: [-2, -1], kn2: [2, -9], ft2: [1, -5], el1: [-1, -16], ha1: [-2, -13], el2: [3, -24], ha2: [5, -28] },
    pass:    { hip: [0, -11], sh: [1, -19], kn1: [-1, -5], ft1: [-3, 0], kn2: [2, -5], ft2: [3, 0], el1: [3, -16], ha1: [6, -16], el2: [4, -15], ha2: [7, -15] },
    ready:   { hip: [0, -11], sh: [0, -19], kn1: [-1, -5], ft1: [-2, 0], kn2: [1, -5], ft2: [2, 0], el1: [2, -17], ha1: [4, -20], el2: [3, -17], ha2: [5, -20] },
    hang:    { hip: [0, -11], sh: [0, -19], kn1: [-1, -6], ft1: [-2, -1], kn2: [1, -6], ft2: [0, -1], el1: [1, -24], ha1: [2, -29], el2: [2, -24], ha2: [3, -29] },
    hook:    { hip: [0, -11], sh: [0, -19], kn1: [0, -6], ft1: [-1, 0], kn2: [2, -7], ft2: [3, -3], el1: [-3, -17], ha1: [-5, -15], el2: [2, -24], ha2: [4, -29] },
    stumble: { hip: [-1, -10], sh: [-4, -17], kn1: [-2, -5], ft1: [-3, 0], kn2: [2, -5], ft2: [3, 0], el1: [-6, -18], ha1: [-8, -21], el2: [0, -15], ha2: [3, -16] },
    cheer:   { hip: [0, -11], sh: [0, -19], kn1: [-1, -5], ft1: [-2, 0], kn2: [1, -5], ft2: [2, 0], el1: [-2, -23], ha1: [-3, -27], el2: [2, -23], ha2: [3, -27] },
  };

  const clamp01 = k => Math.max(0, Math.min(1, k));
  const seg = (t, a, b) => clamp01((t - a) / (b - a));
  const ease = k => k * k * (3 - 2 * k);
  const L = (a, b, k) => a + (b - a) * k;
  const jumpY = (t, a, b, h) => { const k = seg(t, a, b); return -h * 4 * k * (1 - k); };
  const mix = (p, q, k) => {
    const r = {};
    for (const j in p) r[j] = [L(p[j][0], q[j][0], k), L(p[j][1], q[j][1], k)];
    return r;
  };
  // Height scale: 1 at 6'7", exaggerated 1.5x so differences read at pixel size.
  const heightScale = inches => Math.max(0.8, Math.min(1.25, 1 + (1.5 * (inches - 79)) / 84));
  let KO = 1, KD = 1; // scales of the ball handler and defender for the play being built
  const withK = (p, k) => ({ ...p, k });

  const runPose = t => (Math.floor(t / 0.045) % 2 ? P.run1 : P.run2);
  const hand = (pl, j = "ha2") => [pl.x + pl.face * pl.pose[j][0], GY + pl.y + pl.pose[j][1] * (pl.k || 1)];
  const held = pl => { const h = hand(pl); return [h[0] + pl.face, h[1] - 2]; };
  const dribble = (pl, t, rate = 0.07) => {
    const h = hand(pl);
    const k = Math.abs(Math.cos((t / rate) * Math.PI));
    return [h[0] + pl.face, L(GY - 2, h[1] + 2, k)];
  };
  // Quadratic path from p0 to p1 whose highest point is near `apex`.
  const arc = (p0, p1, apex, k) => {
    const c = 2 * apex - (p0[1] + p1[1]) / 2;
    return [L(p0[0], p1[0], k), (1 - k) ** 2 * p0[1] + 2 * (1 - k) * k * c + k * k * p1[1]];
  };
  const pl = (x, y, face, pose) => ({ x, y, face, pose });

  // Ball after a made shot that reaches the rim at `ta`.
  function madeBall(t, ta, p0, apex, tr) {
    if (t < ta) return { ball: arc(p0, [RX, RY - 1], apex, seg(t, tr, ta)), swish: 0 };
    if (t < ta + 0.07) return { ball: [RX, L(RY - 1, RY + 8, seg(t, ta, ta + 0.07))], swish: seg(t, ta, ta + 0.07) };
    const swish = 1 - seg(t, ta + 0.07, ta + 0.25);
    if (t < ta + 0.14) return { ball: [L(RX, RX - 3, seg(t, ta + 0.07, ta + 0.14)), L(RY + 8, GY - 2, seg(t, ta + 0.07, ta + 0.14))], swish };
    return { ball: arc([RX - 3, GY - 2], [RX - 9, GY - 2], GY - 9, seg(t, ta + 0.14, ta + 0.26)), swish };
  }

  // Ball after a block: it meets the defender's hand at `tc` and flies off.
  function blockedBall(t, tr, tc, p0, contact, away) {
    if (t < tc) return { ball: [L(p0[0], contact[0], seg(t, tr, tc)), L(p0[1], contact[1], seg(t, tr, tc))], swish: 0 };
    return { ball: arc(contact, away, Math.min(contact[1], away[1]) - 25, seg(t, tc, tc + 0.4)), swish: 0 };
  }

  // Each play returns frame(t) -> { o, d, ball, swish }.
  const PLAYS = {
    jumper(outcome) {
      const ko = KO, kd = KD;
      function oAt(t) { return withK(oRaw(t), ko); }
      function dAt(t) { return withK(dRaw(t), kd); }
      const tr = 0.32;
      const oRaw = t => {
        const x = L(70, 64, ease(seg(t, 0, 0.12)));
        const y = jumpY(t, 0.18, 0.46, 9);
        let pose = P.dribble;
        if (t >= 0.12) pose = mix(P.dribble, P.load, seg(t, 0.12, 0.18));
        if (t >= 0.18) pose = mix(P.load, P.shoot, seg(t, 0.18, 0.27));
        if (t >= tr) pose = mix(P.follow, P.stand, seg(t, 0.46, 0.55));
        if (outcome === "make" && t > 0.72) pose = P.cheer;
        return pl(x, y, 1, pose);
      };
      const block = outcome === "block";
      const dRaw = t => {
        const x = L(98, block ? 74 : 82, ease(seg(t, 0.06, block ? 0.24 : 0.3)));
        const y = block ? jumpY(t, 0.22, 0.5, 13) : jumpY(t, 0.3, 0.46, 5);
        const air = block ? t > 0.22 && t < 0.5 : t > 0.3 && t < 0.46;
        return pl(x, y, -1, air ? P.block : t > 0.5 ? P.stand : P.defense);
      };
      return frameFor(oAt, dAt, tr, {
        before: (t, o) => (t < 0.12 ? dribble(o, t) : held(o)),
        apex: 14, ta: 0.72, tc: 0.36, away: [-10, 30], outcome,
      });
    },

    // A drive to the rim, from the perimeter (blow-by) or the post (spin baseline).
    drive(outcome, finish, from) {
      const ko = KO, kd = KD;
      function oAt(t) { return withK(oRaw(t), ko); }
      function dAt(t) { return withK(dRaw(t), kd); }
      const tr = 0.6, post = from === "post";
      const dunk = finish === "dunk";
      const top = dunk ? -16 : -13;
      const oRaw = t => {
        if (post) {
          if (t < 0.36) return pl(L(POST_O, 132, ease(seg(t, 0.02, 0.36))) + Math.sin(t * 70) * 0.7, 0, -1, P.dribble);
          if (t < 0.5) return pl(L(132, 150, seg(t, 0.36, 0.5)), 0, 1, runPose(t));
        } else {
          if (t < 0.1) return pl(70 + Math.sin(t * 90), 0, 1, P.dribble);
          if (t < 0.5) return pl(L(70, 150, seg(t, 0.1, 0.5)), 0, 1, runPose(t));
        }
        const air = dunk ? P.dunk : P.layup;
        if (t < tr) return pl(L(150, dunk ? 162 : 160, seg(t, 0.5, tr)), top * ease(seg(t, 0.5, tr)), 1, mix(P.run1, air, seg(t, 0.5, tr)));
        if (outcome === "make" && dunk) {
          const hangY = -(GY - RY + 1 - 29 * ko);
          if (t < 0.8) return pl(L(162, 164, seg(t, tr, 0.66)), L(-16, hangY, seg(t, tr, 0.66)), 1, t < 0.66 ? P.dunk : P.hang);
          return pl(164, L(hangY, 0, ease(seg(t, 0.8, 0.88))), 1, t > 0.9 ? P.cheer : P.stand);
        }
        const x = dunk ? 162 : 160;
        const pose = t < 0.68 ? air : outcome === "make" && t > 0.86 ? P.cheer : P.stand;
        return pl(L(x, x + 3, seg(t, tr, 0.74)), L(top, 0, ease(seg(t, tr, 0.74))), 1, pose);
      };
      const block = outcome === "block";
      const x0 = post ? 144 : 98;
      const dRaw = t => {
        if (post) {
          if (t < 0.36) return pl(L(POST_D, 144, ease(seg(t, 0.02, 0.36))), 0, -1, P.defense);
          if (t < 0.42) return pl(144, 0, 1, P.stand); // sealed, turning around
        } else {
          if (t < 0.12) return pl(98, 0, -1, P.defense);
          if (t < 0.2) return pl(98, 0, 1, P.stand); // spun around, beaten
        }
        const go = post ? 0.42 : 0.2;
        if (!block) return pl(L(x0, post ? 150 : 140, seg(t, go, 0.62)), 0, 1, t < 0.62 ? runPose(t) : P.stand);
        if (t < 0.52) return pl(L(x0, 150, seg(t, go, 0.52)), 0, 1, runPose(t));
        return pl(L(150, 160, seg(t, 0.52, 0.68)), jumpY(t, 0.5, 0.76, 15), 1, t < 0.74 ? P.block : P.stand);
      };
      const before = post
        ? (t, o) => (t < 0.36 ? dribble(o, t) : t < 0.5 ? dribble(o, t, 0.05) : held(o))
        : (t, o) => (t < 0.5 ? dribble(o, t, 0.05) : held(o));
      return frameFor(oAt, dAt, tr, {
        before, apex: RY - 6, ta: dunk ? 0.64 : 0.74, tc: 0.63, away: [30, 40], outcome,
        glass: !dunk,
      });
    },

    post(outcome) {
      const ko = KO, kd = KD;
      function oAt(t) { return withK(oRaw(t), ko); }
      function dAt(t) { return withK(dRaw(t), kd); }
      const tr = 0.56;
      const oRaw = t => {
        if (t < 0.4) return pl(L(POST_O, 132, ease(seg(t, 0.02, 0.4))) + Math.sin(t * 70) * 0.7, 0, -1, P.dribble);
        if (t < 0.47) return pl(L(132, 134, seg(t, 0.4, 0.47)), 0, 1, P.load);
        const pose = t < 0.66 ? P.hook : outcome === "make" && t > 0.86 ? P.cheer : P.stand;
        return pl(134, jumpY(t, 0.47, 0.65, 8), 1, pose);
      };
      const block = outcome === "block";
      const dRaw = t => {
        const x = L(POST_D, 144, ease(seg(t, 0.02, 0.4))) - (block ? 4 * seg(t, 0.46, 0.56) : 0);
        const y = block ? jumpY(t, 0.46, 0.66, 13) : jumpY(t, 0.52, 0.66, 4);
        const air = block ? t > 0.46 && t < 0.66 : t > 0.52 && t < 0.66;
        return pl(x, y, -1, air ? P.block : P.defense);
      };
      return frameFor(oAt, dAt, tr, {
        before: (t, o) => (t < 0.4 ? dribble(o, t) : held(o)),
        apex: 30, ta: 0.82, tc: 0.58, away: [-10, 36], outcome,
      });
    },

    // A tie: the ball handler gives it up to a teammate on the far wing.
    pass(from) {
      const post = from === "post";
      const ko = KO, kd = KD;
      const ox = post ? POST_O : 70, dx = post ? POST_D : 98;
      const tp = 0.36, tc = 0.56; // pass, catch
      // He comes up from below the frame, closer to the camera: bottom left for a
      // kick-out from the post, bottom right for a swing from the perimeter.
      const MATE_X = post ? 32 : 150, MATE_Y = 9, mf = post ? 1 : -1;
      const mate = t => withK(
        t < 0.3 ? pl(MATE_X, L(44, MATE_Y, ease(seg(t, 0, 0.3))), mf, runPose(t)) : pl(MATE_X, MATE_Y, mf, P.ready),
        ko * 1.05);
      const o = t => {
        const sway = Math.sin(t * 40) * 0.6;
        if (t < tp - 0.06) return pl(ox + (post ? sway : 0), 0, post ? -1 : 1, P.dribble);
        return pl(ox, 0, post ? -1 : 1, t < tp + 0.12 ? P.pass : P.stand);
      };
      const d = t => pl(dx + Math.sin(t * 25) * 0.8, 0, -1, t < 0.75 ? P.defense : P.stand);
      return t => {
        const oo = withK(o(t), ko), dd = withK(d(t), kd), m = mate(t);
        let ball;
        if (t < tp - 0.06) ball = dribble(oo, t);
        else if (t < tp) ball = held(oo);
        else if (t < tc) ball = arc(held(withK(o(tp), ko)), held(withK(mate(tc), m.k)), GY - 22, seg(t, tp, tc));
        else ball = held(m); // he catches it and holds it
        return { o: oo, d: dd, mate: m, ball, swish: 0 };
      };
    },

    // The defender pokes the ball loose and takes it the other way.
    steal(from) {
      const ko = KO, kd = KD;
      function oAt(t) { return withK(oRaw(t), ko); }
      function dAt(t) { return withK(dRaw(t), kd); }
      const post = from === "post";
      const tp = post ? 0.34 : 0.27; // the poke
      const oRaw = t => {
        if (t < tp) return post
          ? pl(L(POST_O, POST_O + 4, ease(seg(t, 0, tp))) + Math.sin(t * 70) * 0.7, 0, -1, P.dribble)
          : pl(L(70, 80, seg(t, 0, tp)), 0, 1, P.dribble);
        const x = post ? POST_O + 4 : 80;
        if (t < 0.5) return pl(x, 0, post ? -1 : 1, mix(P.dribble, P.stumble, seg(t, tp, tp + 0.07)));
        if (t < 0.55) return pl(x, 0, -1, P.stand);
        return pl(L(x, 20, seg(t, 0.55, 1)), 0, -1, runPose(t));
      };
      const d0 = post ? POST_D + 2 : 98, d1 = post ? POST_D - 2 : 94;
      const loose = post ? 98 : 60;
      const dRaw = t => {
        if (t < tp - 0.07) return pl(post ? L(POST_D, d0, ease(seg(t, 0, tp))) : L(98, 96, seg(t, 0, 0.2)), 0, -1, P.defense);
        if (t < tp + 0.03) return pl(L(d0, d1, seg(t, tp - 0.07, tp + 0.03)), 0, -1, mix(P.defense, P.reach, seg(t, tp - 0.07, tp - 0.02)));
        if (t < 0.5) return pl(L(d1, loose - 2, seg(t, tp + 0.03, 0.5)), 0, -1, runPose(t));
        return pl(loose - 2 - (t - 0.5) * 2 * (loose + 18), 0, -1, runPose(t));
      };
      const poke = dribble(oAt(tp), tp);
      return t => {
        const o = oAt(t), d = dAt(t);
        let ball;
        if (t < tp) ball = dribble(o, t);
        else if (t < 0.42) ball = arc(poke, [loose, GY - 2], GY - 22, seg(t, tp, 0.42));
        else if (t < 0.5) ball = [L(loose, loose - 3, seg(t, 0.42, 0.5)), GY - 2];
        else ball = dribble(d, t, 0.05);
        return { o, d, ball, swish: 0 };
      };
    },
  };

  function frameFor(oAt, dAt, tr, s) {
    const p0 = held(oAt(tr));
    const contact = s.outcome === "block" ? hand(dAt(s.tc)) : null;
    return t => {
      const o = oAt(t), d = dAt(t);
      if (t < tr) return { o, d, ball: s.before(t, o), swish: 0 };
      if (s.outcome === "make" && s.glass) {
        const glass = [RX + 4, RY - 8], tg = tr + (s.ta - tr) * 0.55;
        if (t < tg) return { o, d, ball: arc(p0, glass, Math.min(p0[1], glass[1]) - 4, seg(t, tr, tg)), swish: 0 };
        return { o, d, ...madeBall(t, s.ta, glass, RY - 4, tg) };
      }
      if (s.outcome === "make") return { o, d, ...madeBall(t, s.ta, p0, s.apex, tr) };
      if (s.outcome === "block") return { o, d, ...blockedBall(t, tr, s.tc, p0, contact, s.away) };
      return { o, d, ...blockedBall(t, tr, s.tc, p0, hand(d), s.away) };
    };
  }

  // ---- drawing ----
  // 16-bit style: play positions are in court units; each unit is drawn as S x S
  // pixels, which leaves room for outlines, shading and faces.
  const S = 2;
  const OUT = "#1b1216"; // outline colour

  function makeRandom(seed) {
    return () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  }

  const rgb = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
  const hex = a => "#" + a.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("");
  const blend = (a, b, k) => { const x = rgb(a), y = rgb(b); return hex(x.map((v, i) => v + (y[i] - v) * k)); };
  const tint = (c, k) => (k < 1 ? blend(c, "#000000", 1 - k) : blend(c, "#ffffff", k - 1));

  function px(ctx, x, y, w, h, c) {
    ctx.fillStyle = c;
    ctx.fillRect(Math.round(x), Math.round(y), w, h);
  }

  // A square brush dragged from a to b (screen pixels).
  function stroke(ctx, a, b, w, c) {
    ctx.fillStyle = c;
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]))));
    for (let i = 0; i <= n; i++) ctx.fillRect(Math.round(L(a[0], b[0], i / n) - w / 2), Math.round(L(a[1], b[1], i / n) - w / 2), w, w);
  }

  function disc(ctx, cx, cy, r, c) {
    ctx.fillStyle = c;
    for (let y = -r; y <= r; y++) {
      const h = Math.floor(Math.sqrt(r * r - y * y) + 0.35);
      ctx.fillRect(Math.round(cx - h), Math.round(cy + y), 2 * h + 1, 1);
    }
  }

  function drawArena(ctx) {
    const rnd = makeRandom(7);
    const WW = W * S;
    // Back wall, darker toward the rafters.
    for (let y = 0; y < 128; y++) px(ctx, 0, y, WW, 1, blend("#100a1f", "#2a1f45", y / 128));
    // Arena lights glowing in the rafters.
    for (const lx of [70, 200, 330]) {
      for (let r = 26; r > 2; r -= 4) { ctx.globalAlpha = 0.05; disc(ctx, lx, 6, r, "#fff2cc"); }
      ctx.globalAlpha = 1;
      px(ctx, lx - 6, 2, 12, 3, "#fff6dc");
    }
    // Rows of fans: shirt, head and hair, a few with arms up.
    const shirts = ["#f2711c", "#f4f6fb", "#4f7cf0", "#e9c46a", "#b58ad8", "#7d6aa3", "#e76f8a", "#3fb6a8", "#d9d9d9"];
    const faces = ["#e9bd98", "#c08457", "#9d6842", "#7a4a2e"];
    for (let row = 0; row < 11; row++) {
      const y = 16 + row * 10;
      px(ctx, 0, y + 7, WW, 3, row % 2 ? "#221a38" : "#281e42");
      for (let x = (row % 2) * 3 + 2; x < WW - 4; x += 6 + Math.floor(rnd() * 2)) {
        if (rnd() < 0.12) continue;
        const shirt = shirts[Math.floor(rnd() * shirts.length)];
        px(ctx, x - 1, y + 4, 5, 4, shirt);
        px(ctx, x - 1, y + 4, 1, 4, tint(shirt, 0.75));
        px(ctx, x, y + 1, 3, 3, faces[Math.floor(rnd() * faces.length)]);
        px(ctx, x, y, 3, 1, rnd() < 0.7 ? "#2a1a12" : "#c9a05a");
        if (rnd() < 0.08) { px(ctx, x - 2, y - 2, 1, 5, faces[1]); px(ctx, x + 4, y - 2, 1, 5, faces[1]); }
      }
      // Rows further back sit in shadow.
      ctx.globalAlpha = Math.max(0, 0.55 - row * 0.055);
      px(ctx, 0, y - 1, WW, 11, "#0c0718");
      ctx.globalAlpha = 1;
    }
    // Championship banners.
    for (const bx of [22, 50, 78]) {
      px(ctx, bx - 1, 0, 22, 27, OUT);
      px(ctx, bx, 0, 20, 24, "#f4f6fb");
      px(ctx, bx, 0, 3, 24, "#d9dde8");
      px(ctx, bx + 4, 5, 12, 4, "#f2711c");
      px(ctx, bx + 6, 13, 8, 3, "#f2711c");
      px(ctx, bx + 4, 24, 12, 2, "#f4f6fb");
    }
    // Rail and LED ad boards.
    px(ctx, 0, 126, WW, 2, "#08050f");
    for (let y = 128; y < 152; y++) px(ctx, 0, y, WW, 1, blend("#2a63e8", "#123a9e", (y - 128) / 24));
    px(ctx, 0, 128, WW, 1, "#6f9bff");
    for (let x = 8; x < WW; x += 96) {
      px(ctx, x, 135, 30, 9, "#f4f6fb");
      px(ctx, x + 34, 135, 6, 9, "#f4f6fb");
      px(ctx, x + 46, 135, 20, 9, "#f4f6fb");
      px(ctx, x + 70, 137, 10, 5, "#f2711c");
    }
    // Hardwood: lit toward the camera, with planks, grain and a glossy reflection.
    for (let y = 152; y < H * S; y++) px(ctx, 0, y, WW, 1, blend("#b07644", "#e2aa6c", (y - 152) / 64));
    for (let y = 156; y < H * S; y += 6) {
      px(ctx, 0, y, WW, 1, "rgba(120, 66, 28, 0.35)");
      for (let x = Math.floor(rnd() * 50); x < WW; x += 40 + Math.floor(rnd() * 50)) px(ctx, x, y - 5, 1, 5, "rgba(120, 66, 28, 0.3)");
    }
    for (let i = 0; i < 500; i++) px(ctx, rnd() * WW, 152 + rnd() * 64, 2, 1, "rgba(140, 80, 36, 0.18)");
    ctx.globalAlpha = 0.12;
    px(ctx, 0, 152, WW, 6, "#2a63e8");
    ctx.globalAlpha = 1;
    // Paint, lane lines and baseline.
    for (let y = 164; y < 208; y++) px(ctx, 260, y, 112, 1, blend("#2552c8", "#2d62e0", (y - 164) / 44));
    px(ctx, 258, 162, 116, 2, "#f4f6fb");
    px(ctx, 258, 206, 116, 2, "#f4f6fb");
    px(ctx, 258, 162, 2, 46, "#f4f6fb");
    px(ctx, 371, 158, 2, 58, "#f4f6fb");
    stroke(ctx, [184, 160], [170, 216], 2, "#f4f6fb");
    // Stanchion: padded base, pole, arm.
    px(ctx, 362, 166, 22, 32, OUT);
    px(ctx, 364, 168, 20, 28, "#2b2d36");
    px(ctx, 364, 168, 20, 3, "#4a4e5c");
    px(ctx, 364, 180, 20, 1, "#20222a");
    px(ctx, 373, 62, 8, 106, OUT);
    px(ctx, 374, 62, 6, 106, "#3a3d48");
    px(ctx, 375, 62, 1, 106, "#5a5f70");
    stroke(ctx, [376, 76], [360, 86], 6, OUT);
    stroke(ctx, [376, 76], [360, 86], 4, "#3a3d48");
    // Backboard seen side-on: frame, glass and a lit edge.
    px(ctx, 350, 66, 9, 60, OUT);
    px(ctx, 351, 67, 7, 58, "#9fb3c4");
    px(ctx, 353, 68, 3, 56, "#e8f1f8");
    px(ctx, 353, 68, 1, 56, "#ffffff");
    px(ctx, 351, 118, 7, 7, "#f2711c");
  }

  function drawShadow(ctx, x, lift, w, floor = GY) {
    const s = Math.max(8, Math.round((w - lift / 3) * S));
    ctx.fillStyle = "rgba(60, 30, 10, 0.28)";
    ctx.fillRect(Math.round(x * S - s / 2), floor * S + 1, s, 2);
    ctx.fillRect(Math.round(x * S - s / 2 + 2), floor * S, s - 4, 1);
    ctx.fillRect(Math.round(x * S - s / 2 + 2), floor * S + 3, s - 4, 1);
  }

  function drawBall(ctx, b) {
    const x = Math.round(b[0] * S), y = Math.round(b[1] * S);
    disc(ctx, x, y, 4, OUT);
    disc(ctx, x, y, 3, "#e8661a");
    px(ctx, x - 3, y, 7, 1, "#a8440d");
    px(ctx, x, y - 3, 1, 7, "#a8440d");
    px(ctx, x - 2, y - 2, 2, 1, "#ffb27a");
    px(ctx, x - 2, y - 1, 1, 1, "#ffb27a");
  }

  function drawHoop(ctx, swish) {
    // Net: a diamond lattice that stretches and sways on a swish.
    for (let r = 0; r < 18; r++) {
      const inset = r * 0.33, sway = swish * Math.sin(r * 0.7 + swish * 9) * 2.4;
      const y = RY * S + 2 + r + Math.round(swish * r * 0.3);
      const x0 = Math.round(334 + inset + sway), x1 = Math.round(350 - inset + sway);
      for (let x = x0; x <= x1; x++) {
        if ((x + r) % 4 === 0) px(ctx, x, y, 1, 1, "#f2f2f2");
        else if ((x - r) % 4 === 0) px(ctx, x, y, 1, 1, "#bfc4cc");
      }
      if (r % 6 === 5) { px(ctx, x0, y, 1, 1, "#f2f2f2"); px(ctx, x1, y, 1, 1, "#f2f2f2"); }
    }
    // Rim: orange ring seen edge-on, with its bracket to the backboard.
    px(ctx, 331, RY * S - 1, 21, 4, OUT);
    px(ctx, 332, RY * S, 19, 2, "#ff5a1f");
    px(ctx, 332, RY * S, 19, 1, "#ff8a4f");
    px(ctx, 332, RY * S + 1, 19, 1, "#c8400f");
    px(ctx, 330, RY * S - 1, 3, 4, "#ff5a1f");
    px(ctx, 351, RY * S - 1, 3, 3, "#6b6f7c");
  }

  function drawNumber(ctx, num, cx, y, c) {
    const s = String(num || "").replace(/\D/g, "").slice(0, 2);
    if (!s) return;
    let x = Math.round(cx - (s.length * 4 - 1) / 2);
    for (const ch of s) {
      DIGITS[ch].forEach((row, j) => { for (let i = 0; i < 3; i++) if (row[i] === "1") px(ctx, x + i, y + j, 1, 1, c); });
      x += 4;
    }
  }

  function drawPlayer(ctx, p, kit, look, num) {
    const [SK, SKF] = TONES[look.skin] || TONES.dark;
    const HC = HAIR[look.hair] || HAIR.black;
    const f = p.face, k = p.k || 1;
    const J = n => [(p.x + f * p.pose[n][0]) * S, (GY + p.y + p.pose[n][1] * k) * S];
    // Outline every segment first, then fill, so joints don't show seams.
    const part = (pts, w, c) => {
      for (let i = 1; i < pts.length; i++) stroke(ctx, pts[i - 1], pts[i], w + 2, OUT);
      for (let i = 1; i < pts.length; i++) stroke(ctx, pts[i - 1], pts[i], w, c);
    };
    const leg = (kn, ft, skin) => {
      const hip = J("hip"), a = J(kn), b = J(ft);
      part([hip, a, b], 4, skin);
      const sock = [L(a[0], b[0], 0.55), L(a[1], b[1], 0.55)];
      stroke(ctx, sock, b, 4, "#f1f1f1");
      stroke(ctx, sock, [sock[0], sock[1] + 1], 4, kit.trim);
      const sx = f > 0 ? b[0] - 3 : b[0] - 4;
      px(ctx, sx - 1, b[1] - 2, 10, 5, OUT);
      px(ctx, sx, b[1] - 1, 8, 3, kit.shoe);
      px(ctx, sx, b[1] + 1, 8, 1, "#e9e9e9");
    };
    const arm = (el, ha, skin) => {
      part([J("sh"), J(el), J(ha)], 3, skin);
      const h = J(ha);
      disc(ctx, h[0], h[1], 2, OUT);
      px(ctx, h[0] - 1, h[1] - 1, 3, 3, skin);
    };

    leg("kn1", "ft1", SKF);
    arm("el1", "ha1", SKF);
    leg("kn2", "ft2", SK);

    const hip = J("hip"), sh = J("sh");
    // Shorts, with a trim stripe and the back half in shadow.
    px(ctx, hip[0] - 6, hip[1] - 3, 12, 10, OUT);
    px(ctx, hip[0] - 5, hip[1] - 2, 10, 8, kit.shorts);
    px(ctx, f > 0 ? hip[0] - 5 : hip[0] + 2, hip[1] - 2, 3, 8, tint(kit.shorts, 0.82));
    px(ctx, hip[0] - 5, hip[1] + 4, 10, 1, kit.trim);
    // Jersey: shaded back, side panel and trim at the neck.
    const waist = [L(hip[0], sh[0], 0.12), L(hip[1], sh[1], 0.12)];
    stroke(ctx, waist, sh, 12, OUT);
    stroke(ctx, waist, sh, 10, kit.jersey);
    stroke(ctx, [waist[0] - f * 3, waist[1]], [sh[0] - f * 3, sh[1]], 3, tint(kit.jersey, 0.84));
    stroke(ctx, [waist[0] - f * 4, waist[1] + 1], [sh[0] - f * 4, sh[1] + 1], 1, kit.trim);
    px(ctx, sh[0] - 2, sh[1] - 5, 5, 2, kit.trim);
    // Waistband where the jersey tucks into the shorts.
    px(ctx, hip[0] - 5, Math.round(waist[1]) + 1, 10, 1, kit.trim);
    px(ctx, sh[0] - 2, sh[1] - 7, 4, 3, SKF); // neck
    // Number centred on the torso, low enough to sit below the front arm.
    drawNumber(ctx, num, L(waist[0], sh[0], 0.45), Math.round(L(waist[1], sh[1], 0.5)), kit.text);

    // Head: 9 x 10 with rounded corners.
    const hcx = Math.round(sh[0] + (sh[0] - hip[0]) * 0.3), top = Math.round(sh[1] - 16);
    const left = hcx - 4, back = f > 0 ? left : left + 7;
    if (look.style === "afro") { disc(ctx, hcx - f, top + 3, 8, OUT); disc(ctx, hcx - f, top + 3, 7, HC); }
    // Long hair hangs behind the head, past the back of the neck.
    const bx = f > 0 ? left - 2 : left + 7;
    if (look.style === "dreads") {
      px(ctx, bx - 1, top + 1, 6, 14, OUT);
      for (let j = 0; j < 4; j++) px(ctx, bx + j, top + 2, 1, j % 2 ? 10 : 12, j % 2 ? tint(HC, 1.3) : HC);
    }
    px(ctx, left - 1, top, 11, 10, OUT);
    px(ctx, left, top - 1, 9, 12, OUT);
    px(ctx, left, top + 1, 9, 8, SK);
    px(ctx, left + 1, top, 7, 10, SK);
    px(ctx, back, top + 2, 2, 6, SKF);
    px(ctx, hcx - f - 1, top + 4, 2, 3, tint(SK, 0.78)); // ear
    px(ctx, f > 0 ? left + 9 : left - 1, top + 5, 1, 2, SK); // nose
    const ex = hcx + f * 2 - (f > 0 ? 0 : 1);
    px(ctx, ex, top + 4, 2, 2, "#f4f4f4");
    px(ctx, f > 0 ? ex + 1 : ex, top + 4, 1, 2, "#1a1012");
    px(ctx, hcx + f * 2 - 1, top + 8, 3, 1, tint(SK, 0.62)); // mouth
    if (look.style === "afro") {
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, W * S, top + 3);
      ctx.clip();
      disc(ctx, hcx - f, top + 3, 7, HC);
      ctx.restore();
      px(ctx, hcx - f - 3, top - 3, 3, 1, tint(HC, 1.35));
    } else if (look.style === "shortfro") {
      // A rounded cap a couple of pixels off the head, fuller at the back.
      const x0 = f > 0 ? left - 2 : left - 1, x1 = f > 0 ? left + 9 : left + 10, w = x1 - x0 + 1;
      const bo = f > 0 ? x0 : x1; // outer column at the back
      px(ctx, x0 + 2, top - 3, w - 4, 1, OUT);
      px(ctx, x0 + 1, top - 2, w - 2, 1, OUT);
      px(ctx, x0, top - 1, w, 4, OUT);
      px(ctx, bo, top + 3, 1, 4, OUT);
      px(ctx, x0 + 2, top - 2, w - 4, 1, HC);
      px(ctx, x0 + 1, top - 1, w - 2, 4, HC);
      px(ctx, f > 0 ? x0 + 1 : x1 - 3, top + 3, 3, 4, HC);
      px(ctx, f > 0 ? x0 + 1 : x1 - 3, top + 7, 3, 1, OUT);
      px(ctx, f > 0 ? x1 : x0, top + 2, 1, 1, OUT); // front edge of the hairline
      for (const [dx, dy] of [[3, -2], [6, -1], [2, 0], [8, 1], [5, 1]]) px(ctx, x0 + dx, top + dy, 1, 1, tint(HC, 1.3));
    } else if (look.style === "bald") {
      px(ctx, hcx - f * 2 - 1, top + 1, 2, 1, tint(SK, 1.35));
    } else if (look.style === "stubble") {
      // Buzzed: the scalp shows through, no volume or shine.
      const bz = blend(SK, HC, 0.62);
      px(ctx, left + 1, top, 7, 1, bz);
      px(ctx, left, top + 1, 9, 2, bz);
      px(ctx, back, top + 1, 2, 3, bz);
    } else if (look.style === "crop") {
      // Short faded sides with a textured top that sits forward on the brow.
      px(ctx, left + 1, top - 1, 7, 1, OUT);
      px(ctx, left + 1, top - 2, 2, 1, OUT);
      px(ctx, left + 4, top - 2, 2, 1, OUT);
      px(ctx, left + 1, top - 1, 2, 1, HC);
      px(ctx, left + 4, top - 1, 2, 1, HC);
      px(ctx, left + 1, top, 7, 1, HC);
      px(ctx, left, top + 1, 9, 2, HC);
      px(ctx, f > 0 ? left + 5 : left + 1, top + 3, 3, 1, HC);
      px(ctx, back, top + 1, 2, 3, blend(SK, HC, 0.6));
      px(ctx, left + 2, top, 2, 1, tint(HC, 1.45));
      px(ctx, left + 5, top + 1, 2, 1, tint(HC, 1.3));
    } else if (look.style === "flow") {
      // Swept back off the face and down to the neck, part of the head's outline.
      const edge = f > 0 ? left - 1 : left + 9;
      px(ctx, left, top - 1, 9, 1, OUT);
      px(ctx, left + 1, top - 1, 7, 1, HC);
      px(ctx, left, top, 9, 3, HC);
      px(ctx, back, top + 1, 2, 8, HC);
      px(ctx, edge, top, 1, 9, HC);
      // Wings: the ends flip out behind the neck.
      const w1 = edge - f, w2 = edge - 2 * f, w3 = edge - 3 * f;
      px(ctx, w1, top + 1, 1, 5, OUT);
      px(ctx, w1, top + 6, 1, 3, HC);
      px(ctx, w2, top + 5, 1, 2, OUT);
      px(ctx, w2, top + 7, 1, 2, HC);
      px(ctx, w3, top + 6, 1, 3, OUT);
      px(ctx, w2, top + 8, 1, 1, tint(HC, 1.3));
      px(ctx, back, top + 9, 2, 1, OUT);
      px(ctx, Math.min(edge, w2), top + 9, 3, 1, OUT);
      px(ctx, left + 2, top, 5, 1, tint(HC, 1.4));
      px(ctx, f > 0 ? left + 1 : left + 6, top + 3, 2, 1, HC);
    } else if (look.style === "dreads") {
      px(ctx, left, top - 1, 9, 1, OUT);
      px(ctx, left + 1, top - 1, 7, 1, HC);
      px(ctx, left, top, 9, 3, HC);
      px(ctx, back, top + 1, 2, 6, HC);
      for (let j = 0; j < 9; j += 2) px(ctx, left + j, top + (j % 4 ? 0 : 1), 1, 2, tint(HC, 1.35));
    } else if (look.style === "cornrows") {
      // Raised rows running front to back, over the top and back of the head,
      // with skin showing in the partings.
      const part = blend(SK, HC, 0.35);
      const edge = f > 0 ? left - 1 : left + 9, w1 = edge - f;
      // The front hairline stops at top + 2, so the lowest row sits above the brow.
      px(ctx, left, top - 3, 9, 1, OUT);
      px(ctx, left, top - 2, 9, 5, HC);
      px(ctx, back, top + 1, 2, 6, HC);
      px(ctx, edge, top - 2, 1, 9, HC);
      px(ctx, w1, top - 1, 1, 8, OUT);
      px(ctx, edge, top + 7, 1, 1, OUT);
      for (const y of [top - 1, top + 1]) px(ctx, Math.min(left, edge), y, 10, 1, part);
      px(ctx, Math.min(back, edge), top + 3, 3, 1, part);
      px(ctx, Math.min(back, edge), top + 5, 3, 1, part);
    } else {
      px(ctx, left + 1, top, 7, 1, HC);
      px(ctx, left, top + 1, 9, 2, HC);
      px(ctx, back, top + 1, 2, 4, HC);
      px(ctx, left + 2, top + 1, 3, 1, tint(HC, 1.4));
    }
    px(ctx, hcx + f * 2 - 1, top + 3, 3, 1, look.style === "bald" ? tint(SK, 0.5) : HC); // brow
    if (look.beard === "thick") {
      px(ctx, left + 1, top + 7, 7, 3, HC);
      px(ctx, left + 2, top + 10, 5, 1, HC);
      px(ctx, left + 1, top + 11, 7, 1, OUT);
      px(ctx, back + (f > 0 ? 1 : 0), top + 4, 1, 4, HC);
      px(ctx, hcx + f * 2 - 1, top + 8, 3, 1, tint(HC, 0.6));
    } else if (look.beard === "mustache" || look.beard === "goatee") {
      // A thin mustache over the lip, softened toward the skin so it doesn't dominate the face.
      const soft = blend(SK, HC, 0.6);
      px(ctx, hcx + f * 2 - 1, top + 7, 3, 1, soft);
      if (look.beard === "goatee") {
        // A small chin patch in the same soft tone, inside the face outline.
        px(ctx, hcx + f * 2 - 1, top + 9, 3, 1, soft);
        px(ctx, hcx + f * 2, top + 10, 1, 1, soft);
      }
    } else if (look.beard === "stubble") {
      const a = { deep: 0.7, dark: 0.6, medium: 0.42, tan: 0.36 }[look.skin] || 0.3;
      ctx.fillStyle = `rgba(10, 6, 4, ${a})`;
      ctx.fillRect(left + 1, top + 7, 7, 3);
      ctx.fillRect(back + (f > 0 ? 1 : 0), top + 4, 1, 3);
    }
    if (look.headband) {
      const band = kit.jersey === "#f4f6fb" ? kit.trim : "#f4f6fb";
      // A plain band wrapped around the head, no knot or tails.
      px(ctx, left - 1, top + 2, 11, 2, band);
      px(ctx, left - 1, top + 4, 11, 1, tint(band, 0.8));
    }

    arm("el2", "ha2", SK);
    return [hcx / S, Math.min(top - 2, J("ha1")[1], J("ha2")[1]) / S];
  }

  function build(s, ko = 1, kd = 1) {
    KO = ko;
    KD = kd;
    if (s.kind === "steal") return PLAYS.steal(s.from);
    if (s.kind === "pass") return PLAYS.pass(s.from);
    if (s.kind === "drive") return PLAYS.drive(s.outcome, s.finish, s.from);
    if (s.kind === "hook") return PLAYS.post(s.outcome);
    return PLAYS.jumper(s.outcome);
  }

  function Court(canvas, tags) {
    const ctx = canvas.getContext("2d");
    const bg = document.createElement("canvas");
    bg.width = W * S;
    bg.height = H * S;
    drawArena(bg.getContext("2d"));
    const still = matchMedia("(prefers-reduced-motion: reduce)");
    let match = null, play = null, raf = 0, idleStart = performance.now();

    function draw(f) {
      ctx.drawImage(bg, 0, 0);
      const { o, d } = f;
      drawShadow(ctx, o.x, -o.y, 10);
      drawShadow(ctx, d.x, -d.y, 10);
      if (f.ball) drawShadow(ctx, f.ball[0], GY - f.ball[1], 4);
      const nearRim = f.ball && Math.abs(f.ball[0] - RX) < 6 && f.ball[1] > RY - 3 && f.ball[1] < RY + 12;
      if (!nearRim) drawHoop(ctx, f.swish);
      const heads = {};
      heads.d = drawPlayer(ctx, d, match.dKit, match.dLook, match.dNum);
      heads.o = drawPlayer(ctx, o, match.oKit, match.oLook, match.oNum);
      if (f.mate) { // in the foreground, so drawn over everyone else
        drawShadow(ctx, f.mate.x, 0, 10, GY + f.mate.y);
        drawPlayer(ctx, f.mate, match.oKit, MATE_LOOK, match.oNum === "4" ? "7" : "4");
      }
      if (f.ball && f.ball[0] > -4 && f.ball[0] < W + 4) drawBall(ctx, f.ball);
      if (nearRim) drawHoop(ctx, f.swish);
      for (const role of ["o", "d"]) {
        const tag = tags[match[role + "Side"]];
        const [hx, hy] = heads[role];
        const visible = hx > -6 && hx < W + 6;
        tag.hidden = !visible;
        tag.style.left = (hx / W) * 100 + "%";
        tag.style.top = ((hy - 2) / H) * 100 + "%";
        // The left player's tag grows leftward, the right one's rightward.
        const left = f[role].x <= f[role === "o" ? "d" : "o"].x;
        tag.style.transform = `translate(${left ? -88 : -12}%, -100%)`;
      }
    }

    function idleFrame(ms) {
      const t = ms / DUR;
      const post = match.from === "post";
      const sway = still.matches ? 0 : Math.sin(ms / 420) * 1.5;
      const o = withK(post ? pl(POST_O + sway * 0.5, 0, -1, P.dribble) : pl(70, 0, 1, P.dribble), match.oK);
      const d = withK(post ? pl(POST_D + sway * 0.5, 0, -1, P.defense) : pl(98 + sway, 0, -1, P.defense), match.dK);
      return { o, d, ball: still.matches ? held(o) : dribble(o, t), swish: 0 };
    }

    function tick(now) {
      raf = 0;
      if (!match) return;
      if (play) {
        const t = Math.min(1, (now - play.start) / DUR);
        draw(play.frame(t));
        if (t >= 1 && now - play.start >= DUR + HOLD) {
          const done = play.done;
          play = null;
          done();
        }
      } else {
        draw(idleFrame(now - idleStart));
        if (still.matches) return;
      }
      raf = requestAnimationFrame(tick);
    }

    const kick = () => { if (!raf) raf = requestAnimationFrame(tick); };

    return {
      setMatch(m) {
        match = { ...m, oK: heightScale(m.oHeight || 79), dK: heightScale(m.dHeight || 79) };
        idleStart = performance.now();
        for (const role of ["o", "d"]) {
          const tag = tags[m[role + "Side"]], kit = m[role + "Kit"];
          tag.textContent = m[role + "Name"];
          tag.style.background = kit.jersey;
          tag.style.color = kit.text;
        }
        if (!play) draw(idleFrame(0)); // show the new matchup right away
        kick();
      },
      // spec: { kind: jumper | hook | drive | steal, outcome: make | block | tie,
      //         from: perimeter | post, finish: dunk | layup }
      play(spec) {
        const frame = build(spec, match.oK, match.dK);
        return new Promise(done => {
          const start = still.matches ? performance.now() - DUR : performance.now();
          play = { frame, start, done };
          kick();
        });
      },
      // Jump to the end of the running play and finish it now.
      skip() {
        if (!play) return;
        const { frame, done } = play;
        play = null;
        draw(frame(1));
        done();
        kick();
      },
      busy: () => !!play,
      // Draw one moment of a play without animating (for checking frames).
      drawAt(kind, outcome, t, extra = {}) {
        cancelAnimationFrame(raf);
        raf = 0;
        draw(build({ kind, outcome, ...extra }, match.oK, match.dK)(t));
      },
    };
  }

  window.Court = Court;
})();
