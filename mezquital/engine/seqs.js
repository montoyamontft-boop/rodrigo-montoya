'use strict';
// Secuencias de motion graphics — tiempos de la "línea final" (con testimonios), en segundos.
// Cada secuencia: { id, a, b, draw(ctx, t) }. Sección «Motion graphics» del documento de testimonios.

const LAKE = [128, 178, 212];
const WARM = [226, 196, 150];
const MAIZ = [212, 204, 112], ALFALFA = [110, 176, 92];

// ---------------------------------------------------------------- shared scene helpers
function terrainBegin() { tctx.setTransform(DPR, 0, 0, DPR, 0, 0); tctx.clearRect(0, 0, W, H); return tctx; }
function terrainEnd(ctx, alpha = 1, v = {}) {
  // soft elliptical vignette so the map floats on the footage
  const g = tctx.createRadialGradient(v.cx ?? W / 2, v.cy ?? H / 2, 0, v.cx ?? W / 2, v.cy ?? H / 2, v.r ?? W * 0.6);
  g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(v.inner ?? 0.62, 'rgba(0,0,0,1)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  tctx.save(); tctx.globalCompositeOperation = 'destination-in';
  tctx.translate(v.cx ?? W / 2, v.cy ?? H / 2); tctx.scale(1, v.sy ?? 0.78); tctx.translate(-(v.cx ?? W / 2), -(v.cy ?? H / 2));
  tctx.fillStyle = g; tctx.fillRect(-W, -H, W * 3, H * 3); tctx.restore();
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha *= alpha; ctx.drawImage(tcv, 0, 0); ctx.restore();
}
// camera keyframes: {t, c:[lon,lat], w (world width on screen), pitch, yaw, exag, base, cy, e}
function camKeys(t, keys) {
  let i = 0; while (i < keys.length - 1 && t > keys[i + 1].t) i++;
  const k0 = keys[i], k1 = keys[Math.min(i + 1, keys.length - 1)];
  const u = k1 === k0 ? 0 : (k1.e || E.inOutCubic)(inv(k0.t, k1.t, t));
  const c0 = merc(...k0.c), c1 = merc(...k1.c);
  const w = Math.exp(lerp(Math.log(k0.w), Math.log(k1.w), u));
  // zoom toward the target: keep the destination fixed on screen while scaling
  const g = Math.abs(k0.w - k1.w) > 1e-9 ? (k0.w - w) / (k0.w - k1.w) : u;
  const L = (n, d) => lerp(k0[n] ?? d, k1[n] ?? d, u);
  return new Camera({ x: lerp(c0[0], c1[0], g), y: lerp(c0[1], c1[1], g), s: W / w, pitch: L('pitch', 0), yaw: L('yaw', 0), exag: L('exag', 1), base: L('base', 0), cy: L('cy', H / 2), cx: L('cx', W / 2) });
}
const PT = n => WORLD.P[n];
function screenOf(cam, grids, w, lift = 0, hFixed = null) { const p = [0, 0, 0]; cam.project(w[0], w[1], hFixed ?? (elevAt(grids, w[0], w[1]) + lift), p); return p; }
function strokeDraped(ctx, cam, grids, rings, o) {
  ctx.save();
  ctx.strokeStyle = rgba(o.c || COL.bone, o.a ?? 0.9); ctx.lineWidth = o.w || 1.6; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  if (o.dash) { ctx.setLineDash(o.dash); ctx.lineDashOffset = o.dashOffset || 0; }
  if (o.glow) { ctx.shadowColor = rgba(o.c || COL.bone, 0.8); ctx.shadowBlur = o.glow; }
  for (const r of rings) {
    const pts = drape(cam, grids, densify(r, o.densify || 0.00004), o.lift || 30, o.h);
    strokePartial(ctx, pts, o.p ?? 1, o.p0 || 0, o.close);
  }
  ctx.restore();
}
function bigNumber(ctx, str, x, y, t, tin, tout, o = {}) {
  const p = tw(t, tin, 1.0, E.outExpo), q = tout != null ? tw(t, tout, 0.45, E.inCubic) : 0;
  revealText(ctx, str, x, y, { size: o.size || 150, weight: o.weight || 200, ls: -2, align: o.align || 'left', p, q, color: o.color, shadow: 30 });
}
function smallCaps(ctx, str, x, y, t, tin, tout, o = {}) {
  revealText(ctx, str.toUpperCase(), x, y, { size: o.size || 17, weight: o.weight || 600, ls: (o.size || 17) * 0.2, align: o.align || 'left', p: tw(t, tin, 0.8), q: tout != null ? tw(t, tout, 0.4, E.inCubic) : 0, color: o.color, alpha: o.alpha ?? 0.92, shadow: 16 });
}
function nearestOn(line, pt) { let b = 0, bd = Infinity; line.forEach((p, i) => { const d = (p[0] - pt[0]) ** 2 + (p[1] - pt[1]) ** 2; if (d < bd) { bd = d; b = i; } }); return b; }
function tunnelRoute() {
  // Túnel Emisor Oriente — trazo ESQUEMÁTICO: del norte de la zona urbana (Ecatepec) a la salida en
  // Atotonilco de Tula, sobre el cauce El Salto–Tula. Solo los extremos se anclan a geografía real.
  const R = WORLD.V.tula_river; const k = nearestOn(R, PT('mun_Atotonilco de Tula'));
  const a = PT('mun_Ecatepec de Morelos'), b = R[k];
  const mid = [(a[0] + b[0]) / 2 - (b[1] - a[1]) * 0.08, (a[1] + b[1]) / 2 + (b[0] - a[0]) * 0.08];
  const pts = []; for (let i = 0; i <= 60; i++) { const u = i / 60; pts.push([(1 - u) * (1 - u) * a[0] + 2 * (1 - u) * u * mid[0] + u * u * b[0], (1 - u) * (1 - u) * a[1] + 2 * (1 - u) * u * mid[1] + u * u * b[1]]); }
  return { pts, outIdx: k };
}
function underground(ctx, cam, grids, pts, depth, p, t, o = {}) {
  // tunnel drawn below the terrain + vertical shafts at both ends
  const P = [0, 0, 0];
  const sp = pts.map(w => { cam.project(w[0], w[1], elevAt(grids, w[0], w[1]) - depth, P); return [P[0], P[1]]; });
  const top = pts.map(w => { cam.project(w[0], w[1], elevAt(grids, w[0], w[1]) + 20, P); return [P[0], P[1]]; });
  ctx.save();
  ctx.strokeStyle = rgba(COL.ochre, 0.35 * (o.a ?? 1)); ctx.lineWidth = 1;
  // faint curtain between surface and tunnel: reads as "bajo tierra"
  const n = sp.length, pe = Math.floor((n - 1) * clamp(p));
  for (let i = 0; i <= pe; i += 3) { ctx.beginPath(); ctx.moveTo(top[i][0], top[i][1]); ctx.lineTo(sp[i][0], sp[i][1]); ctx.stroke(); }
  ctx.strokeStyle = rgba(COL.ochreHi, 0.95 * (o.a ?? 1)); ctx.lineWidth = 3;
  ctx.shadowColor = rgba(COL.ochre, 0.9); ctx.shadowBlur = 14;
  ctx.setLineDash([10, 7]); ctx.lineDashOffset = -t * 40;
  strokePartial(ctx, sp, p);
  ctx.restore();
  return { sp, top };
}

// ================================================================ 1 · La cuenca cerrada y la salida al norte
const S1 = { id: 's1', a: 1.9, b: 50.6 };
S1.draw = function (ctx, t) {
  const A = env(t, S1.a, S1.b, 0.8, 0.5);
  const cam = camKeys(t, [
    { t: 1.9, c: [-102.2, 23.2], w: 0.098, pitch: 0.42, exag: 26, base: 0, cy: 560 },
    { t: 6.2, c: [-99.15, 20.15], w: 0.0118, pitch: 0.24, exag: 4.2, base: 1800, cy: 540, e: E.inOutExpo },
    { t: 9.0, c: [-99.12, 19.98], w: 0.0108, pitch: 0.26, exag: 4.0, base: 2000, cy: 540 },
    { t: 21.6, c: [-99.10, 19.92], w: 0.0099, pitch: 0.30, yaw: 0.02, exag: 4.0, base: 2100, cy: 540, e: E.inOutSine },
    { t: 24.8, c: [-99.06, 19.47], w: 0.0056, pitch: 1.0, yaw: -0.10, exag: 8, base: 2240, cy: 600, e: E.inOutCubic },
    { t: 29.0, c: [-99.10, 19.56], w: 0.0060, pitch: 1.03, yaw: -0.16, exag: 8, base: 2240, cy: 600, e: E.inOutSine },
    { t: 36.9, c: [-99.17, 19.76], w: 0.0058, pitch: 1.0, yaw: -0.26, exag: 8, base: 2240, cy: 600, e: E.inOutCubic },
    { t: 41.0, c: [-99.17, 19.76], w: 0.0062, pitch: 0.98, yaw: -0.30, exag: 8, base: 2240, cy: 600, e: E.inOutSine },
    { t: 47.5, c: [-99.20, 19.80], w: 0.0080, pitch: 0.95, yaw: -0.34, exag: 8, base: 2240, cy: 610, e: E.inOutCubic },
    { t: 50.6, c: [-99.21, 19.82], w: 0.0084, pitch: 0.94, yaw: -0.36, exag: 8, base: 2240, cy: 610, e: E.inOutSine },
  ]);
  const wv = W / cam.s;
  const grids = wv > 0.026 ? [WORLD.mexico] : [WORLD.region, WORLD.mexico];
  // time-driven style table
  const hid = 0.42 + 0.4 * tw(t, 3.3, 1.4, E.inOutCubic) - 0.25 * tw(t, 21.6, 2, E.inOutCubic);
  const cd = tw(t, 6.4, 0.9, E.inOutCubic) * (1 - 0.6 * tw(t, 21.6, 2));
  const glowOn = tw(t, 9.1, 1.6, E.inOutCubic) * (1 - tw(t, 20.6, 1.4, E.inOutCubic));
  const cu = tw(t, 24.6, 1.6, E.inOutCubic);
  const level = lerp(2229, 2241, tw(t, 25.0, 3.6, E.inOutSine));
  const lakeOn = tw(t, 24.9, 0.6, E.lin);
  const notch = tw(t, 29.1, 1.6, E.outCubic) * 260;
  const sp = PT('spill');
  const natF = 1 - 0.65 * tw(t, 20.8, 2.4, E.inOutCubic);   // national grid recedes as the camera tilts
  const STY = [
    { c: COL.bone, a: 0.15 * natF },                  // 0 neighbours
    { c: COL.bone, a: 0.40 * natF },                  // 1 land
    { c: COL.bone, a: hid },                          // 2 Hidalgo
    { c: COL.bone, a: 0.4 + 0.55 * cd },              // 3 CDMX
    { c: mix(COL.bone, WARM, glowOn), a: 0.40 + 0.2 * glowOn },  // 4..6 hñähñu glow levels
    { c: mix(COL.bone, WARM, glowOn), a: 0.40 + 0.38 * glowOn },
    { c: mix(COL.bone, WARM, glowOn), a: 0.40 + 0.55 * glowOn },
    { c: LAKE, a: 0.95 * lakeOn, w: 1.7 },            // 7 lake surface
    { c: COL.bone, a: 0.40 + 0.5 * cu },              // 8 cuenca de México
    { c: COL.bone, a: 0.40 + 0.6 * cu },              // 9 cuenca rim (high ground)
  ];
  terrainBegin();
  drawTerrain(tctx, cam, grids, {
    styles: STY, spacing: wv > 0.026 ? 6 : 6.6, depthFade: [0.5, 0.8], widthByDepth: true,
    style(s) {
      if (s.grid === WORLD.mexico) {
        if (!(s.bits & 3)) { s.k = -1; return; }
        s.h = Math.max(0, s.h);
        s.k = (s.bits & 8) ? 3 : (s.bits & 4) ? 2 : (s.bits & 1) ? 1 : 0; return;
      }
      const b = s.bits;
      if (notch > 0) { const d = Math.hypot(s.wx - sp[0], (s.wy - sp[1]) * 1.6) / 0.00007; if (d < 1) s.h -= notch * (1 - d * d); }
      if ((b & 1) && cu > 0) {
        if (lakeOn > 0 && s.h < level) { s.h = level; s.k = 7; return; }
        s.k = s.h > 2700 ? 9 : 8; return;
      }
      if (b & 8) { s.k = 3; return; }
      if (glowOn > 0.01 && s.glow > 0.12) { s.k = s.glow > 0.6 ? 6 : s.glow > 0.35 ? 5 : 4; return; }
      s.k = (b & 4) ? 2 : 1;
    },
  });
  ctx.save(); ctx.globalAlpha = A;
  terrainEnd(ctx, 1, { cy: lerp(540, 520, tw(t, 21.6, 3)), r: W * 0.62, sy: lerp(0.8, 0.72, tw(t, 21.6, 3)), inner: 0.55 });
  const V = WORLD.V;
  // --- 01.9–21.6 plan view overlays
  const planOut = tw(t, 20.9, 0.7, E.inCubic);
  if (t < 22) {
    const oa = 1 - planOut;
    strokeDraped(ctx, cam, grids, V.hidalgo, { p: tw(t, 3.2, 1.8, E.inOutCubic), a: 0.85 * oa, w: 1.6, lift: 40, close: true });
    strokeDraped(ctx, cam, grids, V.cuenca_tula, { p: tw(t, 4.4, 2.0, E.inOutCubic), a: 0.9 * oa, w: 1.6, dash: [5, 6], dashOffset: -t * 10, lift: 40, close: true, c: COL.bone });
    strokeDraped(ctx, cam, grids, V.cdmx, { p: tw(t, 6.4, 1.2, E.inOutCubic), a: 0.95 * oa, w: 1.8, lift: 40, close: true });
    const hP = screenOf(cam, grids, merc(-98.62, 20.78));
    marker(ctx, hP[0], hP[1], t, 3.6, 20.9, { label: 'Hidalgo', dir: [1, -1], r: 0, ring: false, lead: 20 });
    const tq = screenOf(cam, grids, merc(-99.75, 20.42));
    marker(ctx, tq[0], tq[1], t, 5.0, 20.9, { label: 'Cuenca del río Tula', dir: [-1, -1], r: 4 });
    const vm = screenOf(cam, grids, PT('mezquital'));
    marker(ctx, vm[0], vm[1], t, 4.7, 20.9, { label: 'Valle del Mezquital', dir: [1, -1], r: 6, size: 19 });
    const cm = screenOf(cam, grids, PT('cdmx'));
    marker(ctx, cm[0], cm[1], t, 6.5, 20.9, { label: 'Ciudad de México', dir: [1, 1], r: 6, size: 19 });
    // geographic relation: the valley lies north of the city
    const ar = tw(t, 6.9, 1.4, E.inOutCubic) * oa;
    if (ar > 0 && t < 15.2) {
      const a = [cm[0] - 14, cm[1] - 22], b = [vm[0] - 12, vm[1] + 26];
      ctx.save(); ctx.strokeStyle = rgba(COL.bone, 0.75 * oa * (1 - tw(t, 14.6, 0.6))); ctx.lineWidth = 1.4; ctx.setLineDash([3, 6]);
      const pts = arcPts(a, b, -0.18); const tip = strokePartial(ctx, pts, ar);
      ctx.restore();
      if (ar > 0.98) { const q = along(pts, 0.995); arrowHead(ctx, q[0], q[1], q[2], 8, COL.bone, 0.8 * oa * (1 - tw(t, 14.6, 0.6))); }
    }
    // hñähñu territory
    const ix = screenOf(cam, grids, merc(-99.32, 20.62));
    marker(ctx, ix[0], ix[1], t, 9.5, 20.6, { label: 'Territorio hñähñu (otomí)', dir: [-1, -1], r: 0, ring: false, lead: 30, textColor: WARM, color: WARM });
    // +100 años: ochre flow from the capital to the valley
    const fl = tw(t, 15.3, 1.8, E.inOutCubic);
    if (fl > 0) {
      const a = [cm[0] + 10, cm[1] - 18], b = [vm[0] + 16, vm[1] + 22];
      const pts = arcPts(a, b, 0.22, 80);
      ctx.save(); ctx.strokeStyle = rgba(COL.ochre, 0.9 * oa); ctx.lineWidth = 3.2; ctx.shadowColor = rgba(COL.ochre, 0.6); ctx.shadowBlur = 10;
      strokePartial(ctx, pts, fl); ctx.restore();
      flowParticles(ctx, pts, t, { color: COL.ochreHi, speed: 150, gap: 16, size: 2.6, len: 9, head: fl, alpha: oa });
      if (fl > 0.98) { const q = along(pts, 0.995); arrowHead(ctx, q[0], q[1], q[2], 11, COL.ochre, oa); }
      const n = Math.round(100 * tw(t, 15.5, 2.6, E.outCubic));
      const x0 = 110;
      revealText(ctx, '+' + n, x0, 760, { size: 150, weight: 200, ls: -3, p: tw(t, 15.4, 0.9), q: planOut, color: COL.ochreHi, shadow: 30 });
      const wn = textW(ctx, '+' + n, 150, 200, -3);
      revealText(ctx, 'años', x0 + wn + 18, 760, { size: 44, weight: 300, p: tw(t, 15.6, 0.9), q: planOut, color: COL.ochreHi, shadow: 20 });
    }
    source(ctx, 'Gaceta UAEH, con datos de INPI e INALI', t, 9.1, 15.0);
    source(ctx, 'García-Salazar, Estudios Sociales (CIAD), 2019', t, 15.2, 21.4);
  }
  // --- 24.6 cuenca rim + lakes
  if (t > 24.4) {
    const rimP = tw(t, 24.6, 2.6, E.inOutCubic);
    strokeDraped(ctx, cam, grids, V.cuenca_mexico, { p: rimP, a: 0.95 * (1 - 0.5 * tw(t, 41, 2)), w: 2.2, glow: 12, lift: 30, close: true });
    const lab = screenOf(cam, grids, merc(-98.82, 19.28), 60);
    marker(ctx, lab[0], lab[1], t, 25.6, 36.6, { label: 'Cuenca de México', sub: 'sin salida natural al mar', dir: [1, -1], r: 0, ring: false, lead: 40, size: 19 });
  }
  // --- 29.0 desagüe 1607 at the northern rim (spill point derived from the DEM: Huehuetoca)
  if (t > 28.8) {
    const s = screenOf(cam, grids, sp, 60);
    marker(ctx, s[0], s[1], t, 29.1, 41.0, { label: '1607 · Desagüe hacia el norte', dir: [-1, -1], r: 6, size: 18, lead: 70 });
    // lake water leaves through the cut and runs down the Tula side
    const R = V.tula_river;
    const route = [merc(-99.10, 19.70), merc(-99.17, 19.80), sp, ...R.slice(0, 160).map(p => [p[0], p[1]])];
    const pts = drape(cam, grids, densify(route, 0.00003), 25);
    const fp = tw(t, 30.0, 3.0, E.inOutCubic) * (1 - tw(t, 40.5, 1.2));
    if (fp > 0) flowParticles(ctx, pts, t, { color: LAKE, speed: 120, gap: 10, size: 3.2, len: 11, head: fp, alpha: fp > 0 ? Math.min(1, fp * 3) : 0, seed: 3 });
    source(ctx, 'Encyclopedia.com, «Desagüe»', t, 29.0, 36.7);
  }
  // --- 36.9 years 1607 → 2019
  if (t > 36.7 && t < 47.6) {
    const yp = tw(t, 37.0, 3.4, E.inOutCubic);
    const yr = Math.round(lerp(1607, 2019, yp));
    const x = W - 96;
    bigNumber(ctx, String(yr), x, 250, t, 36.9, 46.9, { align: 'right', size: 160 });
    const bar = tw(t, 36.95, 0.8, E.outExpo) * (1 - tw(t, 46.9, 0.5, E.inCubic));
    ctx.save(); ctx.strokeStyle = rgba(COL.bone, 0.35 * bar); ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(x - 430, 290); ctx.lineTo(x, 290); ctx.stroke();
    ctx.strokeStyle = rgba(COL.ochreHi, 0.95 * bar); ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(x - 430, 290); ctx.lineTo(x - 430 + 430 * yp, 290); ctx.stroke();
    font(ctx, 14, 600, 2); ctx.fillStyle = rgba(COL.bone, 0.6 * bar); ctx.textAlign = 'left'; ctx.fillText('1607', x - 430, 316);
    ctx.textAlign = 'right'; ctx.fillText('2019', x, 316);
    ctx.restore();
  }
  // --- 41.0 Túnel Emisor Oriente (2019 · 62 km)
  if (t > 40.8) {
    const tr = tunnelRoute();
    const tp = tw(t, 41.1, 2.6, E.inOutCubic);
    const { sp: tsp } = underground(ctx, cam, grids, tr.pts, 800, tp, t, { a: 1 - tw(t, 50.1, 0.5) });
    const m = tsp[Math.floor(tsp.length * 0.42)];
    marker(ctx, m[0], m[1], t, 42.2, 47.3, { label: 'Túnel Emisor Oriente', sub: '2019 · 62 km', dir: [1, 1], r: 5, size: 19, color: COL.ochreHi, lead: 60 });
    source(ctx, 'Presidencia de la República, comunicado 851-19', t, 41.0, 47.3);
    // 47.5 water exits through the tunnel into the Tula basin
    const fp = tw(t, 47.5, 1.6, E.inOutCubic);
    if (fp > 0) {
      const R = WORLD.V.tula_river;
      const down = drape(cam, grids, densify(R.slice(tr.outIdx, tr.outIdx + 240).map(p => [p[0], p[1]]), 0.00003), 25);
      const all = [...tsp, ...down];
      flowParticles(ctx, all, t, { color: COL.ochreHi, speed: 170, gap: 12, size: 2.6, len: 10, head: fp, seed: 9 });
      ctx.save(); ctx.strokeStyle = rgba(COL.ochre, 0.85); ctx.lineWidth = 2.6; strokePartial(ctx, down, tw(t, 48.1, 1.6, E.inOutCubic)); ctx.restore();
    }
  }
  rotulo(ctx, ['1607–2019: cuatro siglos', 'sacando el agua hacia el norte'], t, 47.6, 50.55);
  ctx.restore();
};

// ================================================================ 2 · El riego y la cosecha que regresa
const S2 = { id: 's2', a: 64.0, b: 79.7 };
const GRID_ORDER = (() => { const o = []; for (let r = 0; r < 30; r++) for (let c = 0; c < 30; c++) o.push([r, c, (29 - r) * 0.6 + c * 0.4 + hash(r * 31 + c) * 9]); o.sort((a, b) => a[2] - b[2]); return o; })();
S2.draw = function (ctx, t) {
  const A = env(t, S2.a, S2.b, 0.7, 0.6);
  const cam = camKeys(t, [
    { t: 63.6, c: [-99.16, 20.16], w: 0.0050, pitch: 0.82, yaw: 0.10, exag: 6, base: 1900, cy: 600 },
    { t: 72.6, c: [-99.20, 20.27], w: 0.0046, pitch: 0.90, yaw: 0.16, exag: 6, base: 1900, cy: 600, e: E.inOutSine },
    { t: 79.7, c: [-99.20, 20.30], w: 0.0044, pitch: 0.92, yaw: 0.19, exag: 6, base: 1900, cy: 600, e: E.inOutSine },
  ]);
  const grids = [WORLD.region];
  const gr = tw(t, 64.2, 3.6, E.inOutCubic);           // irrigation spreads
  const diss = tw(t, 76.6, 2.4, E.inOutCubic);          // ¿qué más viaja con el agua?
  const wyFront = lerp(merc(0, 19.85)[1], merc(0, 20.75)[1], gr);
  const STY = [
    { c: COL.bone, a: 0.30 }, { c: COL.bone, a: 0.48 },
    { c: COL.green, a: 0.95 * (1 - diss * 0.7) }, { c: COL.green, a: 0.65 * (1 - diss * 0.7) },
    { c: MAIZ, a: 0.95 * (1 - diss * 0.7) }, { c: MAIZ, a: 0.65 * (1 - diss * 0.7) },
    { c: ALFALFA, a: 0.95 * (1 - diss * 0.7) }, { c: ALFALFA, a: 0.65 * (1 - diss * 0.7) },
  ];
  const PARC = 1.1e-5; // parcel patch (~400 m) — only a visual pattern, no proportions implied
  terrainBegin();
  drawTerrain(tctx, cam, grids, {
    styles: STY, spacing: 6.4, depthFade: [0.45, 0.75], widthByDepth: true,
    style(s) {
      const irrig = s.glow > 0.3 && s.h < 2150 && (s.bits & 2);
      if (irrig && s.wy > wyFront) {
        const pi = Math.floor(s.wx / PARC), pj = Math.floor(s.wy / PARC * 1.6), h = hash(pi * 73.1 + pj * 19.7);
        const sw = t > 69.3 && tw(t, 69.3 + hash(pi * 11.3 + pj * 5.9) * 0.9, 0.3) > 0.5;
        s.k = (sw ? (h < 0.5 ? 4 : 6) : 2) + (s.glow > 0.6 ? 0 : 1); return;
      }
      s.k = (s.bits & 2) ? 1 : 0;
    },
  });
  ctx.save(); ctx.globalAlpha = A;
  terrainEnd(ctx, 1, { cx: W * 0.6, cy: 520, r: W * 0.6, sy: 0.75, inner: 0.5 });
  // Río Tula (DEM-derived main stem)
  const R = WORLD.V.tula_river.map(p => [p[0], p[1]]);
  const rp = drape(cam, grids, densify(R, 0.00003), 25);
  ctx.save(); ctx.strokeStyle = rgba(COL.ochre, 0.9 * (1 - diss)); ctx.lineWidth = 2.6; strokePartial(ctx, rp, tw(t, 64.0, 2.0, E.inOutCubic)); ctx.restore();
  flowParticles(ctx, rp, t, { color: COL.ochreHi, speed: 120, gap: 15, size: 2.4, len: 8, spread: diss * 120, alpha: 1 - diss * 0.4 });
  const rl = screenOf(cam, grids, R[Math.floor(R.length * 0.46)], 40);
  marker(ctx, rl[0], rl[1], t, 65.0, 76.4, { label: 'Río Tula', dir: [1, 1], r: 4, color: COL.ochreHi, lead: 36 });
  const vm = screenOf(cam, grids, PT('mun_Ixmiquilpan'), 40);
  marker(ctx, vm[0], vm[1], t, 65.6, 76.4, { label: 'Ixmiquilpan', dir: [1, -1], r: 4, lead: 30, size: 15 });
  // unit chart: 900 cells × 100 ha
  const x0 = 96, y0 = 330, cs = 10, gap = 2.2;
  const v = 90000 * tw(t, 64.3, 3.6, E.outCubic);
  bigNumber(ctx, fmt(v), x0 - 6, 250, t, 64.1, 79.0, { size: 128, color: COL.bone });
  smallCaps(ctx, 'hectáreas regadas', x0, 292, t, 64.4, 79.0, { size: 16 });
  const filled = Math.round(900 * v / 90000);
  const gA = tw(t, 64.2, 0.6) * (1 - diss);
  ctx.save();
  for (let i = 0; i < 900; i++) {
    const [r, c] = GRID_ORDER[i];
    let x = x0 + c * (cs + gap), y = y0 + r * (cs + gap);
    if (diss > 0) { const h = hash(i * 1.7); y -= diss * diss * (60 + 260 * h); x += (h - 0.5) * 80 * diss; }
    ctx.fillStyle = i < filled ? rgba(COL.green, 0.92 * gA) : rgba(COL.bone, 0.08 * gA);
    ctx.fillRect(x, y, cs, cs);
  }
  ctx.restore();
  const ly = y0 + 30 * (cs + gap) + 30;
  ctx.save(); ctx.globalAlpha *= tw(t, 65.2, 0.6) * (1 - diss);
  ctx.fillStyle = rgba(COL.green, 0.92); ctx.fillRect(x0, ly - 11, cs, cs);
  font(ctx, 15, 500, 1); ctx.fillStyle = rgba(COL.bone, 0.8); ctx.textAlign = 'left'; ctx.fillText('= 100 ha', x0 + 20, ly - 1);
  ctx.restore();
  // 69.3 maíz y alfalfa
  [['maíz', MAIZ, 69.45, 0], ['alfalfa', ALFALFA, 69.65, 170]].forEach(([n, c, ti, dx]) => {
    const p = tw(t, ti, 0.8, E.outExpo), q = tw(t, 76.4, 0.5, E.inCubic);
    if (p <= 0 || q >= 1) return;
    ctx.save(); ctx.strokeStyle = rgba(c, 0.95 * (1 - q)); ctx.lineWidth = 2;
    for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.moveTo(x0 + dx, ly + 70 + k * 7); ctx.lineTo(x0 + dx + 30 * p, ly + 70 + k * 7); ctx.stroke(); }
    ctx.restore();
    revealText(ctx, n, x0 + dx + 44, ly + 90, { size: 36, weight: 300, p, q, color: c, shadow: 20 });
  });
  // 72.9 harvest returns to the city (south, toward the viewer)
  const hp = tw(t, 72.9, 1.8, E.inOutCubic);
  if (hp > 0) {
    const a = [vm[0] - 40, vm[1] + 40], b = [W * 0.70, H + 30];
    const pts = arcPts(a, b, -0.3, 80);
    const fade = 1 - tw(t, 76.8, 1.2);
    ctx.save(); ctx.strokeStyle = rgba(COL.green, 0.95 * fade); ctx.lineWidth = 3; ctx.shadowColor = rgba(COL.green, 0.6); ctx.shadowBlur = 10;
    strokePartial(ctx, pts, hp); ctx.restore();
    flowParticles(ctx, pts, t, { color: COL.green, speed: 180, gap: 18, size: 2.6, len: 10, head: hp, alpha: fade });
    const q = along(pts, Math.min(hp, 0.86));
    marker(ctx, q[0], q[1], t, 73.6, 76.6, { label: 'Ciudad de México', dir: [1, -1], r: 0, ring: false, lead: 26, size: 17, color: COL.green });
  }
  source(ctx, 'Redalyc (Valle del Mezquital, RAS); iAgua', t, 64.0, 72.7);
  source(ctx, 'N+, «La sucia ruta de nuestras aguas negras»', t, 72.9, 79.4);
  ctx.restore();
};

// ================================================================ 3 · El expediente
const S3 = { id: 's3', a: 87.6, b: 136.1 };
function soilLines(ctx, x0, x1, y0, y1, gap, t, a, seed = 0) {
  ctx.save(); ctx.lineWidth = 1;
  for (let y = y0, i = 0; y <= y1; y += gap, i++) {
    ctx.strokeStyle = rgba(COL.bone, a * (0.18 + 0.14 * hash(i + seed)));
    ctx.beginPath();
    for (let x = x0; x <= x1; x += 8) {
      const yy = y + Math.sin(x * 0.011 + i * 1.7 + seed) * 2.2 + Math.sin(x * 0.037 + i) * 1.1;
      if (x === x0) ctx.moveTo(x, yy); else ctx.lineTo(x, yy);
    }
    ctx.stroke();
  }
  ctx.restore();
}
function endhoCam(t, keys) { return camKeys(t, keys); }
function drawEndhoMap(ctx, cam, t, o) {
  const grids = [WORLD.endho, WORLD.region];
  const STY = [{ c: COL.bone, a: 0.42 }, { c: COL.ochre, a: 0.95 }, { c: COL.bone, a: 0.22 }];
  terrainBegin();
  drawTerrain(tctx, cam, grids, {
    styles: STY, spacing: 6.2, depthFade: [0.5, 0.78], widthByDepth: true,
    style(s) {
      if (s.grid === WORLD.endho && s.bits) { s.h = WORLD.endho_level; s.k = 1; return; }
      s.k = s.grid === WORLD.endho ? 0 : 2;
    },
  });
  terrainEnd(ctx, o.alpha ?? 1, o.v || { cx: W * 0.45, cy: 540, r: W * 0.55, sy: 0.8, inner: 0.5 });
  return grids;
}
S3.draw = function (ctx, t) {
  const A = env(t, S3.a, S3.b, 0.6, 0.5);
  ctx.save(); ctx.globalAlpha = A;
  // ---- A · 87.6–97.2: soil section with Pb / Cd
  if (t < 97.6) {
    const a = env(t, 87.6, 97.4, 0.8, 0.6);
    ctx.save(); ctx.globalAlpha *= a;
    const x0 = 300, x1 = 1180, ys = 430, slide = (1 - tw(t, 87.6, 1.2, E.outExpo)) * 60;
    ctx.translate(0, slide);
    // irrigation water on top
    ctx.strokeStyle = rgba(COL.ochre, 0.95); ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(x0, ys - 8); ctx.lineTo(x0 + (x1 - x0) * tw(t, 87.8, 1.4, E.inOutCubic), ys - 8); ctx.stroke();
    flowParticles(ctx, [[x0, ys - 8], [x1, ys - 8]], t, { color: COL.ochreHi, speed: 90, gap: 22, size: 2, len: 6 });
    soilLines(ctx, x0, x1, ys, ys + 92, 6, t, 1.6, 2);     // irrigated topsoil (denser)
    soilLines(ctx, x0, x1, ys + 100, ys + 380, 12, t, 0.9, 7);
    ctx.strokeStyle = rgba(COL.bone, 0.5); ctx.lineWidth = 1; ctx.setLineDash([2, 5]);
    ctx.beginPath(); ctx.moveTo(x0, ys + 96); ctx.lineTo(x1, ys + 96); ctx.stroke(); ctx.setLineDash([]);
    // metals settle and accumulate in the irrigated layer
    font(ctx, 13, 700, 0.5); ctx.textAlign = 'center';
    const n = Math.floor(120 * tw(t, 88.6, 7.5, E.lin));
    for (let i = 0; i < 120; i++) {
      const born = 88.6 + i * 0.062; if (t < born) continue;
      const u = E.outCubic(clamp((t - born) / 1.3));
      const x = x0 + 30 + hash(i * 4.1) * (x1 - x0 - 60), yEnd = ys + 12 + hash(i * 9.7) * 76;
      const y = lerp(ys - 40, yEnd, u);
      ctx.fillStyle = rgba(i % 3 === 2 ? COL.bone : COL.ochreHi, 0.95 * Math.min(1, u * 4));
      ctx.fillText(i % 2 ? 'Cd' : 'Pb', x, y);
    }
    smallCaps(ctx, 'suelo regado con agua residual', x0, ys - 40, t, 88.2, 96.9, { size: 15 });
    // element cards
    const cx = 1290;
    [['Pb', 'plomo', 88.9], ['Cd', 'cadmio', 89.3]].forEach(([sym, name, ti], k) => {
      const p = tw(t, ti, 0.9, E.outExpo), y = 400 + k * 150;
      ctx.save(); ctx.globalAlpha *= p;
      ctx.strokeStyle = rgba(COL.bone, 0.8); ctx.lineWidth = 1.4; ctx.strokeRect(cx + (1 - p) * 40, y, 124, 124);
      ctx.restore();
      revealText(ctx, sym, cx + 18, y + 78, { size: 58, weight: 300, p, q: tw(t, 96.6, 0.5, E.inCubic) });
      revealText(ctx, name, cx + 20, y + 108, { size: 15, weight: 600, ls: 2, p: tw(t, ti + 0.2, 0.8), q: tw(t, 96.6, 0.5, E.inCubic), alpha: 0.75 });
    });
    revealText(ctx, '+ otros metales', cx, 720, { size: 22, weight: 300, p: tw(t, 89.9, 0.9), q: tw(t, 96.6, 0.5, E.inCubic) });
    ctx.restore();
    source(ctx, 'Tesis UNAM, Instituto de Geología', t, 87.6, 96.9);
  }
  // ---- B · 97.2–109.6: Endhó and seven wells
  if (t > 96.9 && t < 110) {
    const a = env(t, 97.0, 109.7, 0.9, 0.6);
    const cam = camKeys(t, [
      { t: 97.0, c: [-99.36, 20.11], w: 0.00095, pitch: 0.7, yaw: -0.2, exag: 5, base: 2000, cy: 560 },
      { t: 109.7, c: [-99.37, 20.13], w: 0.00075, pitch: 0.82, yaw: -0.05, exag: 5, base: 2000, cy: 560, e: E.inOutSine },
    ]);
    ctx.save(); ctx.globalAlpha *= a;
    const grids = drawEndhoMap(ctx, cam, t, {});
    const e = screenOf(cam, grids, PT('endho'), 0, WORLD.endho_level + 30);
    marker(ctx, e[0], e[1], t, 97.6, 109.2, { label: 'Presa Endhó', dir: [-1, -1], r: 5, color: COL.ochreHi, size: 19 });
    // seven wells (count, not locations)
    const wx = 1360, wy0 = 300;
    smallCaps(ctx, 'Conagua, 2018', wx, wy0 - 40, t, 97.5, 109.2, { size: 15, alpha: 0.7 });
    smallCaps(ctx, 'pozos analizados', wx, wy0 - 14, t, 97.6, 109.2, { size: 15 });
    let reds = 0;
    for (let i = 0; i < 7; i++) {
      const ti = 97.9 + i * 0.12, tr = 103.9 + i * 0.55;
      const p = tw(t, ti, 0.7, E.outBack); if (p <= 0) continue;
      const red = tw(t, tr, 0.35, E.outCubic); if (t >= tr) reds = i + 1;
      const x = wx + 14 + (i % 4) * 74, y = wy0 + 40 + Math.floor(i / 4) * 86;
      const c = mix(COL.bone, COL.red, red);
      ctx.save();
      ctx.strokeStyle = rgba(c, 0.95); ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(x + 14, y + 14, 15 * p, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = rgba(c, 0.25 + 0.75 * red); ctx.beginPath(); ctx.arc(x + 14, y + 14, 6 * p + 3 * red, 0, Math.PI * 2); ctx.fill();
      if (red > 0 && red < 1) { ctx.strokeStyle = rgba(COL.red, 1 - red); ctx.beginPath(); ctx.arc(x + 14, y + 14, 15 + 22 * red, 0, Math.PI * 2); ctx.stroke(); }
      ctx.restore();
    }
    if (t > 103.7) {
      bigNumber(ctx, `${reds} de 7`, wx + 6, 590, t, 103.8, 109.2, { size: 112, color: COL.red });
      smallCaps(ctx, 'con metales pesados', wx + 12, 628, t, 104.1, 109.2, { size: 16 });
    }
    ctx.restore();
    source(ctx, 'N+, «Los olvidados de Hidalgo» (oficios de Conagua)', t, 97.2, 109.4);
  }
  // ---- C · 109.6–121.2: CNDH — portada (esquemática) de la Recomendación 159/2024
  if (t > 109.4 && t < 121.6) {
    const x = 150, q = tw(t, 120.6, 0.5, E.inCubic), fs = 46;
    smallCaps(ctx, 'Comisión Nacional de los Derechos Humanos · 2024', x, 360, t, 109.8, 120.6, { size: 15, alpha: 0.75 });
    revealLines(ctx, ['La contaminación de la presa', 'viola el derecho de sus vecinos'], x, 450, t, 110.1, 120.6, { size: fs, weight: 300, lh: 60, stagger: 0.12, shadow: 24 });
    revealText(ctx, 'a un medio ambiente sano', x, 570, { size: fs, weight: 500, p: tw(t, 110.5, 1.0), q, shadow: 24 });
    const ul = tw(t, 111.6, 1.4, E.inOutCubic) * (1 - q);
    const w3 = textW(ctx, 'a un medio ambiente sano', fs, 500, 0);
    const wD = textW(ctx, 'derecho', fs, 300, 0), wpre = textW(ctx, 'viola el ', fs, 300, 0);
    ctx.save(); ctx.strokeStyle = rgba(COL.bone, 0.95); ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(x + wpre, 524); ctx.lineTo(x + wpre + wD * clamp(ul * 2), 524); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x, 586); ctx.lineTo(x + w3 * clamp(ul * 2 - 1), 586); ctx.stroke();
    ctx.restore();
    // the document
    const dp = tw(t, 109.7, 1.3, E.outExpo), dw = 520, dh = 680;
    if (dp > 0) {
      ctx.save(); ctx.globalAlpha *= dp * (1 - q);
      ctx.translate(1290 + dw / 2, 140 + dh / 2 + (1 - dp) * 90 - q * 30); ctx.rotate(lerp(0.07, -0.02, dp) + 0.004 * Math.sin(t * 0.7)); ctx.translate(-dw / 2, -dh / 2);
      ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = 40; ctx.fillStyle = 'rgba(10,13,15,0.72)'; ctx.fillRect(0, 0, dw, dh); ctx.shadowBlur = 0;
      ctx.strokeStyle = rgba(COL.bone, 0.85); ctx.lineWidth = 1.5; ctx.strokeRect(0, 0, dw, dh);
      ctx.textAlign = 'left';
      font(ctx, 15, 600, 3.5); ctx.fillStyle = rgba(COL.bone, 0.75); ctx.fillText('CNDH', 44, 64);
      font(ctx, 13, 500, 2.6); ctx.fillText('RECOMENDACIÓN', 44, 132);
      font(ctx, 66, 200, -1); ctx.fillStyle = rgba(COL.bone, 1); ctx.fillText('159/2024', 40, 202);
      ctx.strokeStyle = rgba(COL.bone, 0.5); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(44, 236); ctx.lineTo(44 + (dw - 88) * tw(t, 110.0, 1.0), 236); ctx.stroke();
      for (let i = 0; i < 15; i++) {
        const p = tw(t, 110.1 + i * 0.05, 0.6, E.outCubic), y = 280 + i * 25;
        if (i === 8) {
          revealText(ctx, 'derecho a un medio ambiente sano', 44, y + 6, { size: 21, weight: 500, p: tw(t, 110.6, 0.8), shadow: 0 });
          const wl = textW(ctx, 'derecho a un medio ambiente sano', 21, 500, 0);
          ctx.strokeStyle = rgba(COL.bone, 0.95); ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(44, y + 14); ctx.lineTo(44 + wl * ul, y + 14); ctx.stroke();
          continue;
        }
        const wl = (dw - 88) * (i % 5 === 4 ? 0.55 : 0.82 + 0.18 * hash(i * 3.7));
        ctx.fillStyle = rgba(COL.bone, 0.2); ctx.fillRect(44, y, wl * p, 5);
      }
      ctx.restore();
    }
    rotulo(ctx, ['CNDH, Recomendación 159/2024'], t, 110.0, 121.1);
    source(ctx, 'CNDH, comunicado DGDDH/279/2024', t, 109.8, 121.0);
  }
  // ---- D · 121.2–136.1: health studies timeline
  if (t > 121.0) {
    const ax0 = 300, ax1 = 1620, ay = 600, yrs = [2018, 2019, 2020, 2021, 2022, 2023, 2024];
    const X = y => lerp(ax0, ax1, (y - 2018) / 6);
    const ap = tw(t, 121.3, 1.6, E.inOutCubic), q = tw(t, 135.5, 0.5, E.inCubic);
    smallCaps(ctx, 'Estudios de salud en la zona de la Endhó', ax0, 420, t, 121.4, 135.5, { size: 17 });
    ctx.save(); ctx.globalAlpha *= 1 - q;
    ctx.strokeStyle = rgba(COL.bone, 0.55); ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(ax0, ay); ctx.lineTo(lerp(ax0, ax1, ap), ay); ctx.stroke();
    yrs.forEach((y, i) => {
      const p = tw(t, 121.5 + i * 0.12, 0.6); if (p <= 0) return;
      ctx.strokeStyle = rgba(COL.bone, 0.5 * p); ctx.beginPath(); ctx.moveTo(X(y), ay - 8); ctx.lineTo(X(y), ay + 8); ctx.stroke();
      font(ctx, 15, 500, 1.5); ctx.textAlign = 'center'; ctx.fillStyle = rgba(COL.bone, 0.6 * p); ctx.fillText(String(y), X(y), ay + 40);
    });
    // 2019 anunciados (punto lleno) — 2023 sin hacerse (punto vacío)
    const p19 = tw(t, 126.0, 0.8, E.outBack), p23 = tw(t, 127.2, 0.8, E.outBack);
    if (p19 > 0) { ctx.fillStyle = rgba(COL.bone, 1); ctx.beginPath(); ctx.arc(X(2019), ay, 13 * p19, 0, Math.PI * 2); ctx.fill(); }
    if (p23 > 0) { ctx.strokeStyle = rgba(COL.bone, 1); ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(X(2023), ay, 13 * p23, 0, Math.PI * 2); ctx.stroke(); }
    const dp = tw(t, 126.6, 1.0, E.inOutCubic);
    if (dp > 0) { ctx.setLineDash([4, 8]); ctx.lineDashOffset = -t * 18; ctx.strokeStyle = rgba(COL.bone, 0.75); ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(X(2019) + 20, ay - 50); ctx.lineTo(X(2019) + 20 + (X(2023) - X(2019) - 40) * dp, ay - 50); ctx.stroke(); }
    ctx.restore();
    revealText(ctx, 'anunciados', X(2019), ay - 82, { size: 34, weight: 300, align: 'center', p: tw(t, 126.2, 0.9), q, shadow: 20 });
    smallCaps(ctx, 'Semarnat', X(2019), ay - 130, t, 126.4, 135.5, { size: 14, align: 'center', alpha: 0.65 });
    revealText(ctx, 'sin hacerse', X(2023), ay - 82, { size: 34, weight: 300, align: 'center', p: tw(t, 127.4, 0.9), q, shadow: 20 });
    smallCaps(ctx, 'denuncia de habitantes', X(2023), ay - 130, t, 127.6, 135.5, { size: 14, align: 'center', alpha: 0.65 });
    source(ctx, 'Nota de prensa, 2023 (archivo IIB-UNAM)', t, 125.9, 135.8);
  }
  ctx.restore();
};

// ================================================================ 4 · Tula, 2021
const S4 = { id: 's4', a: 146.7, b: 168.1 };
S4.draw = function (ctx, t) {
  const A = env(t, S4.a, S4.b, 0.7, 0.5);
  ctx.save(); ctx.globalAlpha = A;
  if (t < 161.4) {
    const a = 1 - tw(t, 160.4, 0.9, E.inCubic);
    const cam = camKeys(t, [
      { t: 146.5, c: [-99.38, 20.15], w: 0.00085, pitch: 0.8, yaw: 0.25, exag: 5, base: 2000, cy: 560 },
      { t: 153.4, c: [-99.37, 20.13], w: 0.00078, pitch: 0.86, yaw: 0.2, exag: 5, base: 2000, cy: 560, e: E.inOutSine },
      { t: 160.6, c: [-99.34, 20.06], w: 0.0016, pitch: 0.9, yaw: 0.05, exag: 5, base: 2000, cy: 580, e: E.inOutCubic },
    ]);
    ctx.save(); ctx.globalAlpha *= a;
    const grids = drawEndhoMap(ctx, cam, t, { v: { cx: W * 0.55, cy: 520, r: W * 0.58, sy: 0.8, inner: 0.5 } });
    const R = WORLD.V.tula_river.map(p => [p[0], p[1]]);
    const rp = drape(cam, grids, densify(R, 0.000012), 20);
    ctx.save(); ctx.strokeStyle = rgba(COL.bone, 0.85); ctx.lineWidth = 2; strokePartial(ctx, rp, tw(t, 147.0, 2.0, E.inOutCubic)); ctx.restore();
    flowParticles(ctx, rp, t, { color: COL.bone, speed: 90, gap: 16, size: 2, len: 7, alpha: 0.8 });
    const e = screenOf(cam, grids, PT('endho'), 0, WORLD.endho_level + 30);
    marker(ctx, e[0], e[1], t, 147.0, 153.4, { label: '≈ 15,000 personas', sub: 'viven en la ribera de la Endhó', dir: [1, -1], r: 7, size: 24, color: COL.bone, lead: 70 });
    const tu = screenOf(cam, grids, merc(-99.341, 20.054), 30);
    marker(ctx, tu[0], tu[1], t, 155.4, 160.2, { label: 'Tula', dir: [1, -1], r: 5, size: 19 });
    ctx.restore();
    source(ctx, 'N+, «Los olvidados de Hidalgo»', t, 146.7, 153.3);
    rotulo(ctx, ['Tula, 6 y 7 de septiembre de 2021'], t, 153.7, 160.6);
  }
  // ---- 160.8: the river as a band 500 m³/s wide; 164.0: 150 of them came from the tunnels
  if (t > 160.4) {
    const k = 0.62, hb = 500 * k, yc = 600, y0 = yc - hb / 2, x0 = 0, x1 = W;
    const p = tw(t, 160.7, 1.4, E.inOutCubic), sp = tw(t, 164.0, 1.3, E.inOutCubic);
    const hT = 150 * k;
    ctx.save();
    // flow lines inside the band (same line language as the terrain)
    const nL = 34;
    for (let i = 0; i < nL; i++) {
      const yy = y0 + (i + 0.5) * hb / nL;
      const inT = yy > y0 + hb - hT;
      const c = inT ? mix(COL.bone, COL.ochre, sp) : COL.bone;
      ctx.strokeStyle = rgba(c, (inT ? 0.5 + 0.45 * sp : 0.5) * p); ctx.lineWidth = inT ? 1.2 + sp : 1.2;
      ctx.beginPath();
      const xe = lerp(x0, x1, p);
      for (let x = x0; x <= xe; x += 10) {
        const w = Math.sin(x * 0.006 - t * 2.2 + i * 0.7) * 3 + Math.sin(x * 0.017 - t * 3.1 + i * 1.3) * 1.5;
        if (x === x0) ctx.moveTo(x, yy + w); else ctx.lineTo(x, yy + w);
      }
      ctx.stroke();
    }
    flowParticles(ctx, [[0, yc - hb * 0.3], [W, yc - hb * 0.3]], t, { color: COL.bone, speed: 260, gap: 8, spread: hb * 0.55, size: 1.8, len: 12, head: p, alpha: 0.7 });
    if (sp > 0) flowParticles(ctx, [[0, y0 + hb - hT / 2], [W, y0 + hb - hT / 2]], t, { color: COL.ochreHi, speed: 260, gap: 8, spread: hT * 0.8, size: 2.2, len: 12, alpha: sp, seed: 5 });
    // edges
    ctx.strokeStyle = rgba(COL.bone, 0.9 * p); ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(0, y0); ctx.lineTo(W * p, y0); ctx.moveTo(0, y0 + hb); ctx.lineTo(W * p, y0 + hb); ctx.stroke();
    // tunnels feeding the ochre layer (same dashed motif as sequence 1)
    if (sp > 0) {
      ctx.setLineDash([10, 7]); ctx.lineDashOffset = -t * 40; ctx.strokeStyle = rgba(COL.ochreHi, 0.95 * sp); ctx.lineWidth = 3; ctx.shadowColor = rgba(COL.ochre, 0.9); ctx.shadowBlur = 14;
      const yy = y0 + hb - hT / 2;
      ctx.beginPath(); ctx.moveTo(0, yy + 150); ctx.bezierCurveTo(140, yy + 150, 160, yy, 300 * sp + 10, yy); ctx.stroke();
      ctx.setLineDash([]); ctx.shadowBlur = 0;
      ctx.strokeStyle = rgba(COL.ochreHi, 0.9 * sp); ctx.lineWidth = 1.5;
      const bx = W - 420;
      ctx.beginPath(); ctx.moveTo(bx, y0 + hb - hT + 4); ctx.lineTo(bx - 14, y0 + hb - hT + 4); ctx.lineTo(bx - 14, y0 + hb - 4); ctx.lineTo(bx, y0 + hb - 4); ctx.stroke();
    }
    ctx.restore();
    const q = tw(t, 167.5, 0.5, E.inCubic);
    revealText(ctx, '500', 96, y0 - 60, { size: 150, weight: 200, ls: -3, p: tw(t, 160.9, 1.0), q, shadow: 30 });
    const w5 = textW(ctx, '500', 150, 200, -3);
    revealText(ctx, 'm³/s', 96 + w5 + 18, y0 - 60, { size: 40, weight: 300, p: tw(t, 161.1, 1.0), q, shadow: 20 });
    smallCaps(ctx, 'río Tula · 6 y 7 de septiembre de 2021', 100, y0 - 22, t, 161.3, 167.5, { size: 15, alpha: 0.7 });
    if (t > 163.8) {
      const bx = W - 400, by = y0 + hb + 70;
      revealText(ctx, '150', bx, by + 30, { size: 92, weight: 200, ls: -2, p: tw(t, 164.2, 1.0), q, color: COL.ochreHi, shadow: 24 });
      const w1 = textW(ctx, '150', 92, 200, -2);
      revealText(ctx, 'm³/s', bx + w1 + 12, by + 30, { size: 30, weight: 300, p: tw(t, 164.35, 1.0), q, color: COL.ochreHi });
      smallCaps(ctx, 'venían de los túneles que', bx, by + 70, t, 164.5, 167.5, { size: 14 });
      smallCaps(ctx, 'drenan la Ciudad de México', bx, by + 94, t, 164.6, 167.5, { size: 14 });
    }
    source(ctx, 'Forbes México, 2021, con datos de Conagua', t, 160.8, 167.9);
  }
  ctx.restore();
};

// ================================================================ 5 · Las dos funciones y Atotonilco
const S5 = { id: 's5', a: 172.3, b: 201.3 };
function ribbon(ctx, xa, ya0, ya1, xb, yb0, yb1, color, a) {
  const mx = (xa + xb) / 2;
  ctx.fillStyle = rgba(color, a);
  ctx.beginPath(); ctx.moveTo(xa, ya0); ctx.bezierCurveTo(mx, ya0, mx, yb0, xb, yb0); ctx.lineTo(xb, yb1); ctx.bezierCurveTo(mx, yb1, mx, ya1, xa, ya1); ctx.closePath(); ctx.fill();
}
S5.draw = function (ctx, t) {
  const A = env(t, S5.a, S5.b, 0.7, 0.5);
  ctx.save(); ctx.globalAlpha = A;
  // one flow, divided twice: what it brings / what it drags; what the plant treats / what it doesn't
  const hb = 300, y0 = 470, y1 = y0 + hb, yc = y0 + hb / 2;
  const xIn = tw(t, 172.4, 1.6, E.inOutCubic), xe = W * xIn;
  const gap = 56 * tw(t, 173.2, 1.4, E.inOutCubic) * (1 - tw(t, 186.2, 1.4, E.inOutCubic));
  const plant = tw(t, 187.9, 1.0, E.outExpo);
  const split = tw(t, 192.2, 2.0, E.inOutCubic);
  const ob = tw(t, 193.6, 1.8, E.inOutCubic);
  const xs = 860, px0 = 1130, px1 = 1360, h60 = hb * 0.6;     // width ∝ caudal (Sankey)
  const ry0 = y0 - 250, lift = y0 - ry0, py0 = ry0 - 14, py1 = ry0 + h60 + 14, rise = 70;
  const lay = (y) => y < yc ? y - gap / 2 : y + gap / 2;
  ctx.save();
  // trunk (two layers while gap > 0)
  const xt = split > 0 ? xs : xe;
  const g1 = ctx.createLinearGradient(0, 0, Math.max(xt, 10), 0); g1.addColorStop(0, rgba(COL.ochre, 0.04)); g1.addColorStop(0.22, rgba(COL.ochre, 0.5)); g1.addColorStop(1, rgba(COL.ochre, 0.55));
  ctx.fillStyle = g1;
  ctx.fillRect(0, y0 - gap / 2, xt, hb / 2); ctx.fillRect(0, yc + gap / 2, xt, hb / 2);
  if (split > 0) {
    ctx.fillStyle = rgba(COL.ochre, 0.55); ctx.fillRect(xs, y0 + h60, W - xs, hb - h60);           // the rest goes on
    if (split < 1) { ctx.fillStyle = rgba(COL.ochre, 0.55 * (1 - split)); ctx.fillRect(xs, y0, W - xs, h60); }
    ribbon(ctx, xs, y0, y0 + h60, px0, ry0, ry0 + h60, COL.ochre, 0.55 * split);                    // 60% into the plant
    if (ob > 0) { ctx.save(); ctx.beginPath(); ctx.rect(px1, 0, (W - px1) * ob, H); ctx.clip(); ribbon(ctx, px1, ry0, ry0 + h60, W, ry0 - rise, ry0 - rise + h60, COL.blue, 0.62); ctx.restore(); }
  }
  // band edges
  ctx.strokeStyle = rgba(COL.ochreHi, 0.9); ctx.lineWidth = 1.5; ctx.beginPath();
  ctx.moveTo(0, y0 - gap / 2); ctx.lineTo(split > 0 ? xs : xe, y0 - gap / 2);
  ctx.moveTo(0, y1 + gap / 2); ctx.lineTo(xe, y1 + gap / 2);
  if (gap > 0.5) { ctx.moveTo(0, yc - gap / 2); ctx.lineTo(xe, yc - gap / 2); ctx.moveTo(0, yc + gap / 2); ctx.lineTo(xe, yc + gap / 2); }
  ctx.stroke();
  ctx.restore();
  // particles: dots = nutrientes (upper layer), flecks = lo que la ciudad desecha (lower layer)
  const nA = tw(t, 173.0, 1.0);
  const dotOrFleck = (x, y, c, a, round) => {
    ctx.fillStyle = rgba(c, a); ctx.strokeStyle = rgba(c, a);
    if (round) { ctx.beginPath(); ctx.arc(x, y, 3, 0, Math.PI * 2); ctx.fill(); }
    else { ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x - 5, y + 3); ctx.lineTo(x + 4, y - 3); ctx.stroke(); }
  };
  ctx.save();
  for (let i = 0; i < 170; i++) {
    const sp = 110 + 80 * hash(i * 5.1);
    const x = fract(hash(i * 2.3) + t * sp / W) * W; if (x > xe) continue;
    const yb = y0 + 10 + hash(i * 7.7) * (hb - 20), round = yb < yc;
    const a = 0.9 * nA;
    if (split > 0 && x > xs && yb < y0 + h60) {
      // straight path fades out, ribbon path fades in
      if (split < 1) dotOrFleck(x, lay(yb), COL.ochreHi, a * (1 - split), round);
      if (x > px0 && x < px1) continue;
      if (x <= px0) { const u = E.inOutSine(clamp((x - xs) / (px0 - xs))); dotOrFleck(x, yb - lift * u, COL.ochreHi, a * split, round); }
      else { const v = clamp((x - px1) / (W - px1)); if (v > ob) continue; dotOrFleck(x, yb - lift - rise * E.inOutSine(v), COL.blue, a * split, true); }
      continue;
    }
    dotOrFleck(x, lay(yb), COL.ochreHi, a, round);
  }
  ctx.restore();
  smallCaps(ctx, 'agua residual', 96, y0 - 34 - gap / 2, t, 172.6, 200.8, { size: 16 });
  // layer labels
  const lq = tw(t, 186.0, 0.6, E.inCubic);
  revealText(ctx, 'nutrientes', 140, y0 + 62 - gap / 2, { size: 32, weight: 300, p: tw(t, 173.8, 0.9), q: lq, shadow: 20 });
  smallCaps(ctx, 'nitrógeno, fósforo', 142, y0 + 92 - gap / 2, t, 174.0, 186.0, { size: 14, alpha: 0.85 });
  revealText(ctx, 'lo que la ciudad desecha', 140, yc + 70 + gap / 2, { size: 32, weight: 300, p: tw(t, 174.4, 0.9), q: lq, shadow: 20 });
  ctx.save(); ctx.globalAlpha *= tw(t, 173.8, 0.6) * (1 - lq);
  dotOrFleck(116, y0 + 51 - gap / 2, COL.bone, 1, true); dotOrFleck(116, yc + 59 + gap / 2, COL.bone, 1, false);
  ctx.restore();
  // plant node over the flow
  if (plant > 0) {
    ctx.save();
    const h = (py1 - py0) * plant;
    ctx.fillStyle = 'rgba(10,13,15,0.6)'; ctx.fillRect(px0, py0, px1 - px0, h);
    ctx.strokeStyle = rgba(COL.bone, 0.95); ctx.lineWidth = 2; ctx.strokeRect(px0, py0, px1 - px0, h);
    for (let i = 1; i < 6; i++) { const xx = px0 + i * (px1 - px0) / 6; ctx.strokeStyle = rgba(COL.bone, 0.22); ctx.beginPath(); ctx.moveTo(xx, py0 + 12); ctx.lineTo(xx, py0 + Math.max(12, h - 12)); ctx.stroke(); }
    if (split > 0) { // treatment progress sweeping through the basins
      ctx.fillStyle = rgba(COL.blue, 0.22 * split); const w = (px1 - px0) * fract(t * 0.35); ctx.fillRect(px0 + 1, py0 + 1, w, h - 2);
    }
    ctx.restore();
    smallCaps(ctx, 'Planta de Atotonilco', px0, py0 - 58, t, 188.0, 200.8, { size: 16 });
    revealText(ctx, '2017', px0, py0 - 16, { size: 34, weight: 200, p: tw(t, 188.2, 0.9), q: tw(t, 200.8, 0.5, E.inCubic), shadow: 16 });
  }
  if (split > 0) {
    bigNumber(ctx, '≈ 60%', W - 96, ry0 - rise - 36, t, 192.6, 200.8, { size: 84, color: COL.blue, align: 'right' });
    smallCaps(ctx, 'tratada', W - 96, ry0 - rise - 8, t, 192.9, 200.8, { size: 14, color: COL.blue, align: 'right' });
  }
  if (t > 198.3) {
    smallCaps(ctx, 'sin tratar', W - 96, y1 + 44, t, 198.5, 200.8, { size: 16, color: COL.ochreHi, align: 'right' });
    smallCaps(ctx, 'hacia los campos  →', W - 96, y1 + 70, t, 198.7, 200.8, { size: 14, alpha: 0.75, align: 'right' });
  }
  source(ctx, 'Rev. Int. Contam. Ambie. 39, 2023', t, 172.3, 186.6);
  source(ctx, 'Proyectos México (Banobras/Fonadin); BID, 2019', t, 187.9, 201.0);
  rotulo(ctx, ['Atotonilco trata alrededor del 60%;', 'el resto llega sin tratar'], t, 198.6, 201.25, { size: 44 });
  ctx.restore();
};

// ================================================================ 6 · Lo que no se ve
const S6 = { id: 's6', a: 202.4, b: 229.4 };
S6.draw = function (ctx, t) {
  const A = env(t, S6.a, S6.b, 0.6, 0.5);
  ctx.save(); ctx.globalAlpha = A;
  // camera: descend from the surface into the section, then push into the well
  const dy = lerp(380, 0, tw(t, 202.4, 2.2, E.inOutCubic));
  const zoom = lerp(1, 1.9, tw(t, 223.7, 5.0, E.inOutCubic));
  const wellX = 1440, ys = 470, aqY0 = 840, aqY1 = 950;
  ctx.save();
  ctx.translate(wellX, 560); ctx.scale(zoom, zoom); ctx.translate(-wellX, -560 + dy);
  // ground surface with canal
  const cx0 = 520, cx1 = 700, cd = 46;
  ctx.strokeStyle = rgba(COL.bone, 0.9); ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(-200, ys); ctx.lineTo(cx0, ys); ctx.lineTo(cx0 + 30, ys + cd); ctx.lineTo(cx1 - 30, ys + cd); ctx.lineTo(cx1, ys); ctx.lineTo(W + 200, ys); ctx.stroke();
  ctx.fillStyle = rgba(COL.ochre, 0.8); ctx.beginPath(); ctx.moveTo(cx0 + 6, ys + 8); ctx.lineTo(cx0 + 30, ys + cd); ctx.lineTo(cx1 - 30, ys + cd); ctx.lineTo(cx1 - 6, ys + 8); ctx.closePath(); ctx.fill();
  // soil strata
  for (let y = ys + 22, i = 0; y < aqY0 - 8; y += 14, i++) {
    ctx.strokeStyle = rgba(COL.bone, 0.14 + 0.1 * hash(i)); ctx.lineWidth = 1; ctx.beginPath();
    for (let x = -200; x <= W + 200; x += 12) { const yy = y + Math.sin(x * 0.006 + i * 1.3) * 3 + Math.sin(x * 0.021 + i) * 1.2; if (x === -200) ctx.moveTo(x, yy); else ctx.lineTo(x, yy); }
    ctx.stroke();
  }
  // aquifer layer: fills with infiltrated water
  const inf = tw(t, 212.0, 4.5, E.inOutCubic);
  ctx.fillStyle = rgba(COL.ochre, 0.10 + 0.32 * inf); ctx.fillRect(-200, aqY0, W + 400, aqY1 - aqY0);
  for (let y = aqY0 + 8, i = 0; y < aqY1; y += 10, i++) {
    ctx.strokeStyle = rgba(mix(COL.bone, COL.ochreHi, inf), 0.25 + 0.3 * inf); ctx.beginPath();
    for (let x = -200; x <= W + 200; x += 12) { const yy = y + Math.sin(x * 0.008 - t * 0.8 + i) * 2; if (x === -200) ctx.moveTo(x, yy); else ctx.lineTo(x, yy); }
    ctx.stroke();
  }
  // infiltration: water seeps from the unlined canal bed down to the aquifer
  if (t > 211.8) {
    for (let i = 0; i < 90; i++) {
      const per = 2.6 + hash(i) * 1.6, ph = fract(hash(i * 3.3) + (t - 212) / per);
      if (t - 212 < ph * per) continue;
      const sx = cx0 + 34 + hash(i * 5.5) * (cx1 - cx0 - 68);
      const y = lerp(ys + cd, aqY0 + 10, ph), x = sx + Math.sin(ph * 6 + i) * 18 * ph + (hash(i * 9.1) - 0.5) * 260 * ph * ph;
      ctx.fillStyle = rgba(COL.ochreHi, 0.85 * Math.min(1, (1 - ph) * 6)); ctx.beginPath(); ctx.arc(x, y, 2.4, 0, Math.PI * 2); ctx.fill();
    }
  }
  // community well
  const wp = tw(t, 215.6, 1.6, E.inOutCubic);
  if (wp > 0) {
    ctx.strokeStyle = rgba(COL.bone, 0.95); ctx.lineWidth = 2;
    const yb = lerp(ys, aqY1 - 20, wp);
    ctx.beginPath(); ctx.moveTo(wellX - 12, ys - 30); ctx.lineTo(wellX - 12, yb); ctx.moveTo(wellX + 12, ys - 30); ctx.lineTo(wellX + 12, yb); ctx.stroke();
    ctx.strokeRect(wellX - 30, ys - 64, 60, 34);
    if (wp >= 1) {
      for (let i = 0; i < 26; i++) {
        const ph = fract(hash(i * 2.1) + (t - 217) / 2.2);
        const y = lerp(aqY1 - 24, ys - 40, ph);
        ctx.fillStyle = rgba(COL.ochreHi, 0.9 * Math.min(1, ph * 5, (1 - ph) * 5)); ctx.beginPath(); ctx.arc(wellX + (hash(i) - 0.5) * 12, y, 2.3, 0, Math.PI * 2); ctx.fill();
      }
    }
  }
  ctx.restore();
  const tq = tw(t, 228.8, 0.5, E.inCubic);
  // 81% / 19% — a hundred canal stretches
  const wf = tw(t, 205.4, 0.8);
  if (wf > 0) {
    const gx = 96, gy = 104, sw = 30, sh = 8, gxp = 8, gyp = 12;
    const shrink = tw(t, 211.6, 1.0, E.inOutCubic);
    ctx.save(); ctx.globalAlpha *= 1 - tq;
    for (let i = 0; i < 100; i++) {
      const r = Math.floor(i / 10), c = i % 10;
      const p = tw(t, 205.5 + (r + c) * 0.035, 0.6, E.outExpo); if (p <= 0) continue;
      const x = gx + c * (sw + gxp), y = gy + r * (sh + gyp);
      const unl = i < 81;
      if (unl) {
        ctx.strokeStyle = rgba(COL.ochreHi, 0.95); ctx.lineWidth = sh * 0.6; ctx.setLineDash([4, 3]);
        ctx.beginPath(); ctx.moveTo(x, y + sh / 2); ctx.lineTo(x + sw * p, y + sh / 2); ctx.stroke(); ctx.setLineDash([]);
      } else { ctx.fillStyle = rgba(COL.bone, 0.95); ctx.fillRect(x, y, sw * p, sh); }
    }
    ctx.restore();
    const lx = 96 + 10 * 38 + 40;
    revealText(ctx, '81%', lx, 205, { size: 84, weight: 200, ls: -2, p: tw(t, 205.9, 0.9), q: tq, color: COL.ochreHi, shadow: 24 });
    smallCaps(ctx, 'de los canales, sin revestir', lx + 4, 240, t, 206.2, 228.8, { size: 15 });
    revealText(ctx, '19%', lx, 318, { size: 48, weight: 200, p: tw(t, 206.5, 0.9), q: tq, shadow: 20 });
    smallCaps(ctx, 'revestidos', lx + 4, 346, t, 206.7, 228.8, { size: 14, alpha: 0.7 });
  }
  // labels inside the section (follow the camera transform)
  const toS = (x, y) => [wellX + (x - wellX) * zoom, 560 + (y + dy - 560) * zoom];
  const cl = toS(610, ys + 4);
  if (t < 224) marker(ctx, cl[0], cl[1] - 10, t, 203.4, 223.6, { label: 'canal de riego', dir: [-1, -1], r: 0, ring: false, lead: 40, size: 15 });
  const aq = toS(300, aqY0 + 60);
  smallCaps(ctx, 'acuífero', aq[0], aq[1], t, 212.4, 228.8, { size: 17 });
  revealText(ctx, 'la infiltración es la principal entrada', aq[0], aq[1] + 36, { size: 24, weight: 300, p: tw(t, 212.8, 0.9), q: tq, shadow: 16 });
  revealText(ctx, 'de agua al acuífero del valle', aq[0], aq[1] + 66, { size: 24, weight: 300, p: tw(t, 212.95, 0.9), q: tq, shadow: 16 });
  const wl = toS(wellX + 40, ys - 50);
  marker(ctx, wl[0], wl[1], t, 216.4, 228.8, { label: 'pozo comunitario', dir: [1, -1], r: 0, ring: false, lead: 30, size: 16 });
  source(ctx, 'Revista Mexicana de Ciencias Geológicas', t, 205.4, 229.1);
  ctx.restore();
};

// ================================================================ 7 · El ciclo
const S7 = { id: 's7', a: 250.4, b: 285.6 };
S7.draw = function (ctx, t) {
  const A = env(t, S7.a, S7.b, 0.6, 0.5);
  ctx.save(); ctx.globalAlpha = A;
  const cx = 1000, cy = 560, R = 300;
  const ang = d => d * Math.PI / 180;
  const at = d => [cx + Math.cos(ang(d)) * R, cy + Math.sin(ang(d)) * R];
  const nodes = [
    { d: -90, label: 'pozos de la ciudad', t: 252.7, dir: [-1, -1] },
    { d: -38, label: 'drenaje', t: 268.9, dir: [1, -1] },
    { d: 6, label: 'túneles', t: 271.2, dir: [1, -1] },
    { d: 46, label: 'río Tula', t: 272.2, dir: [1, 1] },
    { d: 92, label: 'valle', t: 277.5, dir: [1, 1] },
    { d: 136, label: 'acuífero', t: 277.75, dir: [-1, 1] },
    { d: 180, label: 'presa Endhó', t: 278.0, dir: [-1, 1] },
  ];
  // segments: [from deg, to deg, color, start time, duration]
  const segs = [
    [-90, -38, COL.ochre, 268.8, 1.0], [-38, 6, COL.ochre, 271.1, 0.7], [6, 46, COL.ochre, 271.7, 0.7],
    [46, 92, COL.ochre, 277.4, 0.5], [92, 136, COL.ochre, 277.6, 0.5], [136, 180, COL.ochre, 277.8, 0.5],
    [180, 270, COL.green, 282.8, 1.6],
  ];
  // empty ring
  const rp = tw(t, 250.5, 1.6, E.inOutCubic);
  ctx.save(); ctx.strokeStyle = rgba(COL.bone, 0.28); ctx.lineWidth = 1.2; ctx.setLineDash([2, 7]);
  ctx.beginPath(); ctx.arc(cx, cy, R, ang(-90), ang(-90 + 360 * rp)); ctx.stroke(); ctx.restore();
  // ticks around the ring
  ctx.save(); for (let i = 0; i < 72; i++) { const a = ang(i * 5 - 90); if (i / 72 > rp) break; ctx.strokeStyle = rgba(COL.bone, i % 6 ? 0.12 : 0.3); ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * (R + 18), cy + Math.sin(a) * (R + 18)); ctx.lineTo(cx + Math.cos(a) * (R + (i % 6 ? 24 : 30)), cy + Math.sin(a) * (R + (i % 6 ? 24 : 30))); ctx.stroke(); } ctx.restore();
  // drawn segments + particles
  segs.forEach(([d0, d1, c, ts, du], i) => {
    const p = tw(t, ts, du, E.inOutCubic); if (p <= 0) return;
    ctx.save(); ctx.strokeStyle = rgba(c, 0.95); ctx.lineWidth = 4; ctx.lineCap = 'round'; ctx.shadowColor = rgba(c, 0.7); ctx.shadowBlur = 12;
    ctx.beginPath(); ctx.arc(cx, cy, R, ang(d0 + 3), ang(d0 + 3 + (d1 - d0 - 6) * p)); ctx.stroke(); ctx.restore();
    const pts = []; for (let k = 0; k <= 40; k++) { const a = ang(d0 + (d1 - d0) * k / 40); pts.push([cx + Math.cos(a) * R, cy + Math.sin(a) * R]); }
    flowParticles(ctx, pts, t, { color: c === COL.green ? COL.green : COL.ochreHi, speed: 70, gap: 16, size: 2.4, len: 7, head: p, spread: 10, seed: i * 10 });
    if (i === segs.length - 1 && p > 0.97) { const e = at(268); arrowHead(ctx, e[0], e[1], ang(0), 12, COL.green); }
  });
  // nodes
  nodes.forEach(n => {
    const [x, y] = at(n.d);
    marker(ctx, x, y, t, n.t, null, { label: n.label, dir: n.dir, r: 8, size: 18, lead: 34, color: n.d === -90 ? COL.bone : n.d === 92 ? COL.green : COL.ochreHi, textColor: COL.bone });
  });
  // harvest label on the closing arc
  const hl = at(228);
  marker(ctx, hl[0], hl[1], t, 283.4, null, { label: 'cosecha', sub: 'regresa a la ciudad', dir: [-1, -1], r: 0, ring: false, size: 17, color: COL.green, textColor: COL.green, lead: 40 });
  // 252.6 subsidence: up to 40 cm per year
  if (t > 252.5) {
    const gx = 140, gy = 250, gw = 300;
    const sink = tw(t, 253.2, 2.6, E.inOutCubic);
    const a = tw(t, 252.7, 0.8) * (1 - 0.65 * tw(t, 268.6, 1.0));
    ctx.save(); ctx.globalAlpha *= a;
    ctx.strokeStyle = rgba(COL.bone, 0.35); ctx.setLineDash([4, 5]); ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(gx, gy); ctx.lineTo(gx + gw, gy); ctx.stroke(); ctx.setLineDash([]);
    ctx.strokeStyle = rgba(COL.bone, 0.95); ctx.lineWidth = 2.2;
    const d = 40 * sink;
    ctx.beginPath(); ctx.moveTo(gx, gy + d); ctx.lineTo(gx + gw, gy + d); ctx.stroke();
    for (let i = 0; i < 6; i++) { ctx.strokeStyle = rgba(COL.bone, 0.18); ctx.beginPath(); ctx.moveTo(gx, gy + d + 12 + i * 12); ctx.lineTo(gx + gw, gy + d + 12 + i * 12); ctx.stroke(); }
    ctx.strokeStyle = rgba(COL.ochreHi, 0.95); ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(gx + gw + 18, gy); ctx.lineTo(gx + gw + 18, gy + d); ctx.stroke();
    arrowHead(ctx, gx + gw + 18, gy + d, ang(90), 7, COL.ochreHi);
    ctx.restore();
    revealText(ctx, 'hasta 40 cm', gx, gy - 70, { size: 46, weight: 300, p: tw(t, 253.0, 0.9), q: 0, shadow: 20, alpha: a });
    smallCaps(ctx, 'al año se hunde en algunas zonas', gx + 2, gy - 34, t, 253.3, null, { size: 14, alpha: 0.8 * a });
  }
  // 268.8 drainage loses slope: capacity 280 → 165 m³/s
  if (t > 268.6) {
    const bx = 1370, by = 120, bw = 330;
    const a = tw(t, 268.8, 0.7) * (1 - 0.6 * tw(t, 277.2, 1.0));
    const p1 = tw(t, 269.0, 0.9, E.outExpo), p2 = tw(t, 269.6, 1.6, E.inOutCubic);
    ctx.save(); ctx.globalAlpha *= a;
    // pipe tilting toward flat
    const slope = lerp(0.16, 0.025, p2);
    ctx.strokeStyle = rgba(COL.bone, 0.9); ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(bx, by + 40); ctx.lineTo(bx + 200, by + 40 + 200 * slope); ctx.moveTo(bx, by + 56); ctx.lineTo(bx + 200, by + 56 + 200 * slope); ctx.stroke();
    // bars
    const sc = bw / 280;
    font(ctx, 14, 600, 1.6); ctx.textAlign = 'left';
    ctx.fillStyle = rgba(COL.bone, 0.75); ctx.fillRect(bx, by + 120, 280 * sc * p1, 14);
    ctx.fillStyle = rgba(COL.bone, 0.7); ctx.fillText('1975', bx, by + 110);
    ctx.fillStyle = rgba(COL.ochreHi, 0.95); ctx.fillRect(bx, by + 186, lerp(280, 165, p2) * sc * p1, 14);
    ctx.fillStyle = rgba(COL.bone, 0.7); ctx.fillText('MEDIADOS DE LOS 2000', bx, by + 176);
    ctx.restore();
    revealText(ctx, '280 m³/s', bx + 280 * sc + 12, by + 134, { size: 20, weight: 500, p: tw(t, 269.3, 0.8), alpha: a });
    revealText(ctx, `${Math.round(lerp(280, 165, p2))} m³/s`, bx + lerp(280, 165, p2) * sc + 12, by + 200, { size: 20, weight: 500, p: tw(t, 269.5, 0.8), alpha: a, color: COL.ochreHi });
    smallCaps(ctx, 'capacidad del drenaje', bx, by + 14, t, 269.0, null, { size: 14, alpha: 0.8 * a });
  }
  source(ctx, 'N+, con datos del Instituto de Geología, UNAM', t, 252.6, 268.6);
  source(ctx, 'R. Domínguez, Instituto de Ingeniería, UNAM', t, 268.8, 277.2);
  ctx.restore();
};

// ================================================================ 8 · La zona metropolitana
const S8 = { id: 's8', a: 312.4, b: 329.6 };
S8.draw = function (ctx, t) {
  const A = env(t, S8.a, S8.b, 0.8, 0.5);
  const cam = camKeys(t, [
    { t: 312.0, c: [-99.08, 19.66], w: 0.0096, pitch: 0.52, yaw: -0.05, exag: 6, base: 2240, cy: 560, cx: 1170 },
    { t: 319.0, c: [-99.12, 19.74], w: 0.0096, pitch: 0.58, yaw: -0.08, exag: 6, base: 2240, cy: 560, cx: 1180, e: E.inOutSine },
    { t: 329.6, c: [-99.15, 19.80], w: 0.0100, pitch: 0.62, yaw: -0.11, exag: 6, base: 2240, cy: 570, cx: 1190, e: E.inOutSine },
  ]);
  const grids = [WORLD.region, WORLD.mexico];
  const lit = [tw(t, 312.7, 0.8), tw(t, 313.1, 0.8), tw(t, 313.5, 0.8)];
  const join = tw(t, 319.0, 1.6, E.inOutCubic);
  const zm = tw(t, 312.4, 1.2, E.inOutCubic);
  const STY = [
    { c: COL.bone, a: 0.26 }, { c: COL.bone, a: 0.26 + 0.5 * zm },
    { c: COL.bone, a: 0.26 + 0.72 * lit[0] }, { c: COL.bone, a: 0.26 + 0.72 * lit[1] }, { c: COL.bone, a: 0.26 + 0.72 * lit[2] },
    { c: COL.ochre, a: 0.95 },
  ];
  terrainBegin();
  drawTerrain(tctx, cam, grids, {
    styles: STY, spacing: 6.4, depthFade: [0.5, 0.75], widthByDepth: true,
    style(s) {
      if (s.grid === WORLD.mexico) { s.k = (s.bits & 3) ? 0 : -1; return; }
      const b = s.bits;
      s.k = (b & 32) ? 2 : (b & 64) ? 3 : (b & 128) ? 4 : (b & 16) ? 1 : 0;
    },
  });
  ctx.save(); ctx.globalAlpha = A;
  terrainEnd(ctx, 1, { cx: 1160, cy: 600, r: W * 0.56, sy: 0.74, inner: 0.42 });
  const V = WORLD.V;
  strokeDraped(ctx, cam, grids, V.zmvm2020, { p: zm, a: 0.9 * (1 - join), w: 1.8, lift: 40, close: true });
  strokeDraped(ctx, cam, grids, V.zmvm2026, { p: join, a: 0.95, w: 2.4, glow: 12, lift: 40, close: true });
  // tunnel route (schematic) and Endhó for reference
  const tr = tunnelRoute();
  underground(ctx, cam, grids, tr.pts, 700, tw(t, 314.0, 1.6, E.inOutCubic), t, { a: 0.8 });
  const e = screenOf(cam, grids, PT('endho'), 30);
  marker(ctx, e[0], e[1], t, 314.6, null, { label: 'Presa Endhó', dir: [-1, -1], r: 5, color: COL.ochreHi, size: 15, lead: 40 });
  const names = [['Tula de Allende', 'mun_Tula de Allende', [-1, 1]], ['Atitalaquia', 'mun_Atitalaquia', [1, -1]], ['Atotonilco de Tula', 'mun_Atotonilco de Tula', [1, 1]]];
  names.forEach(([n, k, d], i) => { const p = screenOf(cam, grids, PT(k), 40); marker(ctx, p[0], p[1], t, 312.8 + i * 0.4, null, { label: n, dir: d, r: 5, size: 16, lead: 34 }); });
  const zl = screenOf(cam, grids, merc(-98.95, 19.40), 40);
  marker(ctx, zl[0], zl[1], t, 312.9, null, { label: 'Zona Metropolitana', sub: 'del Valle de México', dir: [1, 1], r: 0, ring: false, size: 17, lead: 30 });
  rotulo(ctx, ['2026: Tula, Atitalaquia y Atotonilco de Tula', 'entran a la Zona Metropolitana del Valle de México'], t, 319.2, 329.6, { size: 40 });
  source(ctx, 'Milenio', t, 312.4, 329.4);
  ctx.restore();
};

// ================================================================ Cierre (06:12.5) — texto simple sobre negro
const S9 = { id: 's9_cierre', a: 372.5, b: 380.96 };
S9.draw = function (ctx, t) {
  const q = tw(t, 379.6, 1.2, E.inOutSine);
  revealText(ctx, 'Valle del Mezquital, Hidalgo. 2026.', W / 2, H / 2 + 14, { size: 40, weight: 300, ls: 1, align: 'center', p: tw(t, 372.7, 1.6, E.outExpo), q: 0, alpha: 1 - q });
};

const SEQS = [S1, S2, S3, S4, S5, S6, S7, S8, S9];
