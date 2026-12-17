// Pixel-art half court. Draws a 192x108 scene that CSS scales up.
// Plays are functions of t in [0, 1] that place both players and the ball.
(function () {
  const W = 192, H = 108;
  const GY = 96;               // floor line under the players' feet
  const RX = 171, RY = 57;     // rim centre
  const DUR = 2000;            // one play, in ms
  const HOLD = 450;            // pause on the last frame

  const SKIN = "#8a5634", SKIN_FAR = "#6f4329", HAIR = "#16120f";
  const KITS = {
    a: { jersey: "#f2711c", trim: "#ffd2b0", shorts: "#d85d0e", shoe: "#1b1b1b" },
    b: { jersey: "#f4f6fb", trim: "#1846c8", shorts: "#dde3f2", shoe: "#1846c8" },
  };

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
  const runPose = t => (Math.floor(t / 0.045) % 2 ? P.run1 : P.run2);
  const hand = (pl, j = "ha2") => [pl.x + pl.face * pl.pose[j][0], GY + pl.y + pl.pose[j][1]];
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

  // A rim-out that ends in a jump ball under the basket.
  const JUMP_X = [139, 153], JUMP_BALL = [146, 50];
  function rimOut(t, ta, p0, apex, tr, o, d, from) {
    const meet = ta + 0.16;
    let ball;
    if (t < ta) ball = arc(p0, [RX - 4, RY - 1], apex, seg(t, tr, ta));
    else if (t < meet) ball = arc([RX - 4, RY - 1], JUMP_BALL, RY - 22, seg(t, ta, meet));
    else ball = JUMP_BALL;
    if (t > from) {
      const k = ease(seg(t, from, meet));
      const up = -10 * ease(seg(t, meet, meet + 0.08));
      const moving = k > 0 && k < 1;
      const go = (p, x, face) => pl(L(p.x, x, k), L(p.y, 0, k) + up, face,
        up ? P.block : moving ? runPose(t) : P.stand);
      return { o: go(o, JUMP_X[0], 1), d: go(d, JUMP_X[1], -1), ball, swish: 0 };
    }
    return { o, d, ball, swish: 0 };
  }

  // Each play returns frame(t) -> { o, d, ball, swish }.
  const PLAYS = {
    jumper(outcome) {
      const tr = 0.32;
      const oAt = t => {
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
      const dAt = t => {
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

    drive(outcome) {
      const tr = 0.6;
      const oAt = t => {
        if (t < 0.1) return pl(70 + Math.sin(t * 90), 0, 1, P.dribble);
        if (t < 0.5) return pl(L(70, 150, seg(t, 0.1, 0.5)), 0, 1, runPose(t));
        if (t < tr) return pl(L(150, 162, seg(t, 0.5, tr)), -16 * ease(seg(t, 0.5, tr)), 1, mix(P.run1, P.dunk, seg(t, 0.5, tr)));
        if (outcome === "make") {
          if (t < 0.8) return pl(L(162, 164, seg(t, tr, 0.66)), L(-16, -12, seg(t, tr, 0.66)), 1, t < 0.66 ? P.dunk : P.hang);
          return pl(164, L(-12, 0, ease(seg(t, 0.8, 0.88))), 1, t > 0.9 ? P.cheer : P.stand);
        }
        return pl(L(162, 158, seg(t, tr, 0.74)), L(-16, 0, ease(seg(t, tr, 0.74))), 1, t < 0.66 ? P.shoot : P.stand);
      };
      const block = outcome === "block";
      const dAt = t => {
        if (t < 0.12) return pl(98, 0, -1, P.defense);
        if (t < 0.2) return pl(98, 0, 1, P.stand); // spun around, beaten
        if (!block) return pl(L(98, 140, seg(t, 0.2, 0.62)), 0, 1, t < 0.62 ? runPose(t) : P.stand);
        if (t < 0.52) return pl(L(98, 150, seg(t, 0.2, 0.52)), 0, 1, runPose(t));
        return pl(L(150, 160, seg(t, 0.52, 0.68)), jumpY(t, 0.5, 0.76, 15), 1, t < 0.74 ? P.block : P.stand);
      };
      return frameFor(oAt, dAt, tr, {
        before: (t, o) => (t < 0.5 ? dribble(o, t, 0.05) : held(o)),
        apex: RY - 6, ta: 0.64, tc: 0.63, away: [30, 40], outcome,
      });
    },

    post(outcome) {
      const tr = 0.56;
      const oAt = t => {
        if (t < 0.4) return pl(L(70, 132, ease(seg(t, 0.02, 0.4))) + Math.sin(t * 70) * 0.7, 0, -1, P.dribble);
        if (t < 0.47) return pl(L(132, 134, seg(t, 0.4, 0.47)), 0, 1, P.load);
        const pose = t < 0.66 ? P.hook : outcome === "make" && t > 0.86 ? P.cheer : P.stand;
        return pl(134, jumpY(t, 0.47, 0.65, 8), 1, pose);
      };
      const block = outcome === "block";
      const dAt = t => {
        const x = L(98, 144, ease(seg(t, 0.02, 0.4))) - (block ? 4 * seg(t, 0.46, 0.56) : 0);
        const y = block ? jumpY(t, 0.46, 0.66, 13) : jumpY(t, 0.52, 0.66, 4);
        const air = block ? t > 0.46 && t < 0.66 : t > 0.52 && t < 0.66;
        return pl(x, y, -1, air ? P.block : P.defense);
      };
      return frameFor(oAt, dAt, tr, {
        before: (t, o) => (t < 0.4 ? dribble(o, t) : held(o)),
        apex: 30, ta: 0.82, tc: 0.58, away: [-10, 36], outcome,
      });
    },

    steal() {
      const oAt = t => {
        if (t < 0.27) return pl(L(70, 80, seg(t, 0, 0.27)), 0, 1, P.dribble);
        if (t < 0.5) return pl(80, 0, 1, mix(P.dribble, P.stumble, seg(t, 0.27, 0.34)));
        if (t < 0.55) return pl(80, 0, -1, P.stand);
        return pl(L(80, 20, seg(t, 0.55, 1)), 0, -1, runPose(t));
      };
      const dAt = t => {
        if (t < 0.2) return pl(L(98, 96, seg(t, 0, 0.2)), 0, -1, P.defense);
        if (t < 0.3) return pl(L(96, 94, seg(t, 0.2, 0.3)), 0, -1, mix(P.defense, P.reach, seg(t, 0.2, 0.25)));
        return pl(L(94, 58, seg(t, 0.3, 0.5)) - (t > 0.5 ? (t - 0.5) * 156 : 0), 0, -1, runPose(t));
      };
      const poke = dribble(oAt(0.27), 0.27);
      return t => {
        const o = oAt(t), d = dAt(t);
        let ball;
        if (t < 0.27) ball = dribble(o, t);
        else if (t < 0.42) ball = arc(poke, [60, GY - 2], GY - 22, seg(t, 0.27, 0.42));
        else if (t < 0.5) ball = [L(60, 57, seg(t, 0.42, 0.5)), GY - 2];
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
      if (s.outcome === "make") return { o, d, ...madeBall(t, s.ta, p0, s.apex, tr) };
      if (s.outcome === "block") return { o, d, ...blockedBall(t, tr, s.tc, p0, contact, s.away) };
      return rimOut(t, s.ta, p0, s.apex, tr, o, d, Math.max(tr + 0.06, s.ta - 0.1));
    };
  }

  // ---- drawing ----

  function makeRandom(seed) {
    return () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  }

  function drawArena(ctx) {
    const rnd = makeRandom(7);
    const crowd = ["#f2711c", "#f4f6fb", "#4f7cf0", "#e9c46a", "#b58ad8", "#7d6aa3", "#e76f8a"];
    ctx.fillStyle = "#1c1530";
    ctx.fillRect(0, 0, W, 64);
    // Rows of fans, dimmer toward the rafters.
    for (let row = 0; row < 11; row++) {
      const y = 8 + row * 5;
      ctx.fillStyle = row % 2 ? "#251c3d" : "#2a2045";
      ctx.fillRect(0, y + 3, W, 2);
      for (let x = (row % 2) * 2; x < W; x += 4) {
        if (rnd() < 0.18) continue;
        ctx.globalAlpha = 0.35 + row * 0.06;
        ctx.fillStyle = crowd[Math.floor(rnd() * crowd.length)];
        ctx.fillRect(x, y + 1, 2, 2);
        ctx.fillStyle = "#3a2a22";
        ctx.fillRect(x, y, 2, 1);
      }
    }
    ctx.globalAlpha = 1;
    // Championship banners in the rafters.
    for (const bx of [14, 30, 46]) {
      ctx.fillStyle = "#f4f6fb";
      ctx.fillRect(bx, 0, 10, 12);
      ctx.fillStyle = "#f2711c";
      ctx.fillRect(bx + 2, 3, 6, 2);
      ctx.fillRect(bx + 3, 7, 4, 2);
    }
    // Scorer's table and ad boards.
    ctx.fillStyle = "#0d0a17";
    ctx.fillRect(0, 63, W, 1);
    ctx.fillStyle = "#1846c8";
    ctx.fillRect(0, 64, W, 12);
    ctx.fillStyle = "#2a59d6";
    ctx.fillRect(0, 64, W, 2);
    ctx.fillStyle = "#f4f6fb";
    for (let x = 6; x < W; x += 48) {
      ctx.fillRect(x, 68, 14, 4);
      ctx.fillRect(x + 17, 68, 3, 4);
      ctx.fillRect(x + 23, 68, 10, 4);
    }
    // Hardwood.
    ctx.fillStyle = "#d79c5f";
    ctx.fillRect(0, 76, W, 32);
    ctx.fillStyle = "#b97f48";
    ctx.fillRect(0, 76, W, 3);
    for (let y = 80; y < H; y += 4) {
      ctx.fillStyle = "#c98c52";
      ctx.fillRect(0, y, W, 1);
      for (let x = Math.floor(rnd() * 30); x < W; x += 24 + Math.floor(rnd() * 24)) {
        ctx.fillRect(x, y - 3, 1, 3);
      }
    }
    // Paint and lines.
    ctx.fillStyle = "#2a59d6";
    ctx.fillRect(130, 82, 56, 22);
    ctx.fillStyle = "#f4f6fb";
    ctx.fillRect(130, 82, 56, 1);
    ctx.fillRect(130, 103, 56, 1);
    ctx.fillRect(130, 82, 1, 22);
    ctx.fillRect(186, 80, 1, 28);
    for (let y = 80; y < 108; y += 2) ctx.fillRect(Math.round(92 - (y - 80) * 0.25), y, 1, 1);
    // Stanchion and backboard.
    ctx.fillStyle = "#2b2d36";
    ctx.fillRect(182, 84, 10, 14);
    ctx.fillStyle = "#4a4e5c";
    ctx.fillRect(182, 84, 10, 1);
    ctx.fillStyle = "#3a3d48";
    ctx.fillRect(187, 32, 3, 52);
    line(ctx, [188, 38], [180, 43], 2, "#3a3d48");
    ctx.fillStyle = "#9fb3c4";
    ctx.fillRect(176, 34, 3, 29);
    ctx.fillStyle = "#e8f1f8";
    ctx.fillRect(177, 35, 1, 27);
  }

  function brush(ctx, x, y, w, c) {
    ctx.fillStyle = c;
    ctx.fillRect(Math.round(x - w / 2), Math.round(y - w / 2), w, w);
  }

  function line(ctx, a, b, w, c) {
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]))));
    for (let i = 0; i <= n; i++) brush(ctx, L(a[0], b[0], i / n), L(a[1], b[1], i / n), w, c);
  }

  function drawPlayer(ctx, p, kit) {
    const J = k => [p.x + p.face * p.pose[k][0], GY + p.y + p.pose[k][1]];
    const limb = (a, b, c, color) => { line(ctx, J(a), J(b), 2, color); line(ctx, J(b), J(c), 2, color); };
    const shoe = k => {
      const [fx, fy] = J(k);
      ctx.fillStyle = kit.shoe;
      ctx.fillRect(Math.round(fx - 1 + (p.face > 0 ? 0 : -1)), Math.round(fy), 3, 1);
    };
    limb("hip", "kn1", "ft1", SKIN_FAR); shoe("ft1");
    limb("sh", "el1", "ha1", SKIN_FAR);
    limb("hip", "kn2", "ft2", SKIN); shoe("ft2");
    const hip = J("hip"), sh = J("sh");
    ctx.fillStyle = kit.shorts;
    ctx.fillRect(Math.round(hip[0] - 3), Math.round(hip[1] - 1), 6, 4);
    line(ctx, [L(hip[0], sh[0], 0.15), L(hip[1], sh[1], 0.15)], sh, 5, kit.jersey);
    line(ctx, [hip[0] - p.face * 2, hip[1] - 1], [sh[0] - p.face * 2, sh[1]], 1, kit.trim);
    const hx = Math.round(sh[0] + (sh[0] - hip[0]) * 0.3), hy = Math.round(sh[1] - 4);
    ctx.fillStyle = SKIN;
    ctx.fillRect(hx - 2, hy - 1, 5, 3);
    ctx.fillRect(hx - 1, hy - 2, 3, 5);
    ctx.fillStyle = HAIR;
    ctx.fillRect(hx - 2, hy - 2, 5, 1);
    ctx.fillRect(hx - 1, hy - 3, 3, 1);
    ctx.fillRect(hx + p.face, hy, 1, 1);
    limb("sh", "el2", "ha2", SKIN);
    return [hx, Math.min(hy - 3, J("ha1")[1], J("ha2")[1])];
  }

  function drawShadow(ctx, x, lift, w) {
    const s = Math.max(4, Math.round(w - lift / 3));
    ctx.fillStyle = "rgba(60, 30, 10, 0.28)";
    ctx.fillRect(Math.round(x - s / 2), GY + 1, s, 1);
    ctx.fillRect(Math.round(x - s / 2 + 1), GY, s - 2, 1);
  }

  function drawBall(ctx, b) {
    const x = Math.round(b[0]) - 2, y = Math.round(b[1]) - 2;
    ctx.fillStyle = "#e8661a";
    ctx.fillRect(x + 1, y, 2, 4);
    ctx.fillRect(x, y + 1, 4, 2);
    ctx.fillStyle = "#ff9a52";
    ctx.fillRect(x + 1, y + 1, 1, 1);
    ctx.fillStyle = "#7a2e05";
    ctx.fillRect(x + 2, y + 2, 1, 1);
  }

  function drawHoop(ctx, swish) {
    for (let r = 0; r < 9; r++) {
      const inset = r * 0.3, sway = swish * Math.sin(r * 1.3 + swish * 9) * 1.2;
      const y = RY + 1 + r + Math.round(swish * r * 0.25);
      ctx.fillStyle = "#f2f2f2";
      for (let x = Math.round(167 + inset + sway); x <= Math.round(175 - inset + sway); x++) {
        if ((x + r) % 2 === 0) ctx.fillRect(x, y, 1, 1);
      }
    }
    ctx.fillStyle = "#ff5a1f";
    ctx.fillRect(166, RY, 10, 1);
    ctx.fillStyle = "#b8380c";
    ctx.fillRect(166, RY + 1, 1, 1);
  }

  function Court(canvas, tags) {
    const ctx = canvas.getContext("2d");
    const bg = document.createElement("canvas");
    bg.width = W;
    bg.height = H;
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
      heads.d = drawPlayer(ctx, d, KITS[match.dSide]);
      heads.o = drawPlayer(ctx, o, KITS[match.oSide]);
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
      const o = pl(70, 0, 1, P.dribble);
      const sway = still.matches ? 0 : Math.sin(ms / 420) * 1.5;
      const d = pl(98 + sway, 0, -1, P.defense);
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
        match = m;
        idleStart = performance.now();
        for (const side of ["a", "b"]) tags[side].textContent = side === m.oSide ? m.oName : m.dName;
        kick();
      },
      // kind: jumper | drive | post | steal; outcome: make | block | tie
      play(kind, outcome) {
        const frame = kind === "steal" ? PLAYS.steal() : PLAYS[kind](outcome);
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
      drawAt(kind, outcome, t) {
        cancelAnimationFrame(raf);
        raf = 0;
        draw((kind === "steal" ? PLAYS.steal() : PLAYS[kind](outcome))(t));
      },
    };
  }

  window.Court = Court;
  window.Court.SHOTS = { shooter: "jumper", slasher: "drive", post: "post" };
})();
