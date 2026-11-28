// The cast, drawn live from the game's shapes.json, rasterised to 1 bit like the
// Playdate (same rules as the game's shape tool). The Eye Dropper is drawn in
// code in the game, so it has its own little drawing here.
(function () {
  const CAST = [
    { key: "gloop", name: "Gloop", note: "crawls in", hits: "2 hits",
      text: "Crawls down its vein to you. Crank to aim, fire to weep." },
    { key: "gleep", name: "Gleep", note: "fast", hits: "1 hit",
      text: "A fast Gloop. Turn to it early." },
    { key: "glank", name: "Glank", note: "very tough", hits: "10 hits",
      text: "A tough Gloop: more than a volley. Or let a Popper deal with it." },
    { key: "pod", name: "Pod", note: "splits in two", hits: "2 hits",
      text: "It splits into two Gloops in the veins next door. Shoot it far out." },
    { key: "motherpod", name: "Mother Pod", note: "splits into Pods", hits: "3 hits",
      text: "It splits into two Pods. Each splits into Gloops. Start on it early." },
    { key: "popper", name: "Popper", note: "stop, wait, pop", hits: "1 hit, once armed",
      text: "A hit stops it. Wait and it arms. Then pop it to clear its whole vein." },
    { key: "plug", name: "Plug", note: "crush the jam", hits: "can't be shot dead",
      text: "Shove it back to crush the jam behind it. Too big a jam breaks it." },
    { key: "darter", name: "Darter", note: "stops, then darts", hits: "2 hits",
      text: "It stops halfway, winds up, then darts at you. Shoot it while it waits." },
    { key: "leech", name: "Leech", note: "finish what it feeds", hits: "1 hit",
      text: "It heals the one ahead when you stop. Finish it." },
    { key: "dropper", name: "Eye Dropper", note: "squeeze it", hits: "harmless",
      text: "Hits squeeze out drops. More hits, a bigger burst: SPLASH, GUSH, JACKPOT!" },
  ];

  const N = 40, Z = 4, SIZE = 8;          // raster size, zoom, creature size (px)
  const HEADING = Math.PI / 2;            // facing down the screen, toward you

  // values: a number n is n x size; [n, p] is n x size + p px
  const V = (v, R) => (typeof v === "number") ? v * R : v[0] * R + v[1];
  const tagOK = (when) => !when || when[0] === "!";   // no special state shown

  function geometry(L, r, hx, hy, frame) {
    const R = r * (L.scale || 1) + (L.throb ? (Math.floor(frame / L.throb.every) % 2) * L.throb.px : 0);
    const prims = [];
    for (const p of L.parts) {
      if (!tagOK(p.when) || p.kind === "pie") continue;
      let ax = hx, ay = hy;
      if (p.turn === false) { ax = 1; ay = 0; }
      const grow = p.pulse ? (Math.floor(frame / p.pulse.every) % 2) * p.pulse.px : 0;
      const shift = p.wiggle ? ((Math.floor(frame / p.wiggle.every) % 2 === 0) ? p.wiggle.px : -p.wiggle.px) : 0;
      const at = (u, v) => { u = V(u, R) + shift; v = V(v, R); return [ax * u - ay * v, ay * u + ax * v]; };
      const col = p.fill === "white" ? 2 : 1, dither = p.dither || 0;
      const k = p.kind;
      if (k === "circle") { const [x, y] = at(p.x, p.y); prims.push({ col, dither, t: "disc", x, y, r: V(p.r, R) + grow }); }
      else if (k === "ring") { const [x, y] = at(p.x, p.y); prims.push({ col, dither, t: "ring", x, y, r: V(p.r, R) + grow, w: p.w || 1 }); }
      else if (k === "arc") {
        const [x, y] = at(p.x, p.y); const rot = Math.atan2(ay, ax) * 180 / Math.PI;
        prims.push({ col, dither, t: "arc", x, y, r: V(p.r, R) + grow, a1: p.from + rot, a2: p.to + rot, w: p.w || 1 });
      }
      else if (k === "poly") prims.push({ col, dither, t: "poly", pts: p.pts.map(q => at(q[0], q[1])) });
      else if (k === "line") prims.push({ col, dither, t: "line", a: at(p.x1, p.y1), b: at(p.x2, p.y2), w: p.w || 1, round: !!p.round });
      else if (k === "rect") {
        const u0 = V(p.x, R) + shift, v0 = V(p.y, R), u1 = u0 + V(p.w, R), v1 = v0 + V(p.h, R);
        const c = (u, v) => [ax * u - ay * v, ay * u + ax * v];
        prims.push({ col, dither, t: "poly", pts: [c(u0, v0), c(u1, v0), c(u1, v1), c(u0, v1)], rect: ax === 1 && ay === 0 });
      }
      else if (k === "eye") {
        const [x, y] = at(p.x, p.y);
        let lx = hx, ly = hy; if (p.back) { lx = -hx; ly = -hy; }
        eyePrims(prims, x, y, V(p.r, R) + grow, lx, ly, p.look, p.outlined, frame);
      }
    }
    return prims;
  }

  function eyePrims(prims, x, y, er, hx, hy, kind, outlined, frame) {
    prims.push({ col: 2, t: "disc", x, y, r: er });
    if (outlined) prims.push({ col: 1, t: "ring", x, y, r: er, w: 1 });
    let pr = er * 0.5;
    if (kind === "greedy") pr = er * 0.72;
    else if (kind === "nervous") pr = Math.max(1, er * 0.3);
    else if (kind === "wide") pr = er * 0.35;
    const reach = er - pr - 0.5;
    let px = x + hx * reach; const py = y + hy * reach;
    if (kind === "nervous") px += (Math.floor(frame / 3) % 3) - 1;
    prims.push({ col: 1, t: "disc", x: px, y: py, r: pr });
    const box = (bx, by, w, hh) => prims.push({ col: 1, t: "poly", rect: true, pts: [[bx, by], [bx + w, by], [bx + w, by + hh], [bx, by + hh]] });
    if (kind === "squint") { box(x - er - 1, y - er - 1, 2 * er + 2, er * 0.8); box(x - er - 1, y + er * 0.35, 2 * er + 2, er); }
    else if (kind === "sleepy") box(x - er - 1, y - er - 1, 2 * er + 2, er + 1);
    else if (kind === "frown") prims.push({ col: 1, t: "line", a: [x - er - 1, y - er], b: [x + er + 1, y - er * 0.1], w: 3 });
  }

  // The Eye Dropper (theme/creatures.lua, D.dropperBody): a glass tube and a grey rubber bulb
  function dropperPrims(hx, hy, frame) {
    const prims = [];
    const bob = Math.sin(frame * 0.12) * 1.6;
    const px = -hy, py = hx;
    const ox = px * bob - hx * 4, oy = py * bob - hy * 4;
    const quad = (a, b, wa, wb) => [
      [ox + hx * a + px * wa, oy + hy * a + py * wa], [ox + hx * b + px * wb, oy + hy * b + py * wb],
      [ox + hx * b - px * wb, oy + hy * b - py * wb], [ox + hx * a - px * wa, oy + hy * a - py * wa]];
    const t0 = -2, t1 = 15, w0 = 5.5, w1 = 3.5;
    prims.push({ col: 2, t: "poly", pts: quad(t0, t1 + 2, w0 + 2, w1 + 2) });
    prims.push({ col: 1, t: "poly", pts: quad(t0, t1, w0, w1) });
    prims.push({ col: 2, t: "poly", pts: quad(t0, t1 - 2.5, w0 - 2.5, w1 - 2.5) });
    const a = t1 - 2.5 - (t1 - 2.5 - t0) * 0.4, wa = w1 - 2.5 + (w0 - w1) * 0.4;
    prims.push({ col: 1, dither: 0.5, t: "poly", pts: quad(a, t1 - 2.5, wa, w1 - 2.5) });
    const bx = ox - hx * 7, by = oy - hy * 7, rb = 7;
    prims.push({ col: 2, t: "disc", x: bx, y: by, r: rb + 2 });
    prims.push({ col: 1, t: "disc", x: bx, y: by, r: rb });
    prims.push({ col: 2, dither: 0.5, t: "disc", x: bx, y: by, r: rb - 2.5 });
    prims.push({ col: 2, t: "disc", x: bx - 2, y: by - 2, r: 1.5 });
    return prims;
  }

  // Bayer 4x4, as the Playdate's dither (dither = how see-through)
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  const scratch = document.createElement("canvas");
  scratch.width = scratch.height = N;
  const sctx = scratch.getContext("2d", { willReadFrequently: true });

  function raster(prims) {
    const buf = new Uint8Array(N * N);
    const C = Math.floor(N / 2) + 0.5;
    for (const q of prims) {
      sctx.clearRect(0, 0, N, N);
      sctx.fillStyle = sctx.strokeStyle = "#000";
      sctx.beginPath();
      if (q.t === "disc") { sctx.arc(C + q.x, C + q.y, Math.max(0, q.r), 0, Math.PI * 2); sctx.fill(); }
      else if (q.t === "ring") { sctx.lineWidth = q.w; sctx.arc(C + q.x, C + q.y, Math.max(0, q.r), 0, Math.PI * 2); sctx.stroke(); }
      else if (q.t === "arc") {
        sctx.lineWidth = q.w;
        sctx.arc(C + q.x, C + q.y, Math.max(0, q.r), (q.a1 - 90) * Math.PI / 180, (q.a2 - 90) * Math.PI / 180); sctx.stroke();
      }
      else if (q.t === "poly") {
        const o = q.rect ? C - 0.5 : C;
        q.pts.forEach(([x, y], j) => j ? sctx.lineTo(o + x, o + y) : sctx.moveTo(o + x, o + y)); sctx.closePath(); sctx.fill();
      }
      else if (q.t === "line") {
        sctx.lineWidth = q.w; sctx.lineCap = q.round ? "round" : "butt";
        sctx.moveTo(C + q.a[0], C + q.a[1]); sctx.lineTo(C + q.b[0], C + q.b[1]); sctx.stroke(); sctx.lineCap = "butt";
      }
      const img = sctx.getImageData(0, 0, N, N).data;
      for (let j = 0; j < N * N; j++) {
        if (img[j * 4 + 3] < 128) continue;
        if (q.dither) { const x = j % N, y = (j / N) | 0; if (BAYER[(y % 4) * 4 + (x % 4)] / 16 < q.dither) continue; }
        buf[j] = q.col;
      }
    }
    return buf;
  }

  function blit(ctx, buf) {
    ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, N * Z, N * Z);
    ctx.fillStyle = "#000";
    for (let j = 0; j < N * N; j++) if (buf[j] === 1) ctx.fillRect((j % N) * Z, ((j / N) | 0) * Z, Z, Z);
  }

  function card(c) {
    const el = document.createElement("article");
    el.className = "critter";
    const cv = document.createElement("canvas");
    cv.width = cv.height = N * Z;
    cv.setAttribute("role", "img");
    cv.setAttribute("aria-label", c.name);
    const h = document.createElement("h3"); h.textContent = c.name;
    const n = document.createElement("p"); n.className = "note"; n.textContent = c.note;
    const t = document.createElement("p"); t.textContent = c.text;
    const hits = document.createElement("p"); hits.className = "hits"; hits.textContent = c.hits;
    el.append(cv, h, n, t, hits);
    return { el, ctx: cv.getContext("2d"), c };
  }

  const script = document.currentScript;
  const box = document.getElementById("cast");
  fetch(script.dataset.shapes).then(r => r.json()).then(D => {
    const cards = CAST.filter(c => c.key === "dropper" || D[c.key]).map(card);
    cards.forEach(k => box.append(k.el));
    const hx = Math.cos(HEADING), hy = Math.sin(HEADING);
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let frame = 0;
    function draw() {
      for (const k of cards) {
        const prims = k.c.key === "dropper" ? dropperPrims(1, 0, frame) : geometry(D[k.c.key], SIZE, hx, hy, frame);
        blit(k.ctx, raster(prims));
      }
    }
    draw();
    if (!still) setInterval(() => { frame += 2; draw(); }, 1000 / 15);
  });
})();
