'use strict';
// Secuencias de motion graphics — tiempos de la "línea final" (con testimonios), en segundos.
// Cada secuencia: { id, a, b, draw(ctx, t) }. Sección «Motion graphics» del documento de testimonios.
// Solo la apertura (hasta 0:24) lleva mapa; el resto es gráfica pura sobre la imagen: números, barras, círculos.

const LAKE = [146, 200, 232];
const WARM = [238, 206, 158];
const MAIZ = [228, 216, 112], ALFALFA = [126, 198, 96];
const TAU = Math.PI * 2, DEG = Math.PI / 180;

// ---------------------------------------------------------------- terrain (only the opening, until 0:24)
function terrainBegin() { tctx.setTransform(DPR, 0, 0, DPR, 0, 0); tctx.clearRect(0, 0, W, H); return tctx; }
function terrainEnd(alpha, v = {}) {
  // soft elliptical mask so the map floats on the footage; drawn on the base layer (no halo)
  const cx = v.cx ?? W / 2, cy = v.cy ?? H / 2;
  const g = tctx.createRadialGradient(cx, cy, 0, cx, cy, v.r ?? W * 0.6);
  g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(v.inner ?? 0.62, 'rgba(0,0,0,1)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  tctx.save(); tctx.globalCompositeOperation = 'destination-in';
  tctx.translate(cx, cy); tctx.scale(1, v.sy ?? 0.78); tctx.translate(-cx, -cy);
  tctx.fillStyle = g; tctx.fillRect(-W, -H, W * 3, H * 3); tctx.restore();
  BASE.save(); BASE.setTransform(1, 0, 0, 1, 0, 0); BASE.globalAlpha = alpha; BASE.drawImage(tcv, 0, 0); BASE.restore();
}
// camera keyframes: {t, c:[lon,lat], w (world width on screen), pitch, yaw, exag, base, cy, e}
function camKeys(t, keys) {
  let i = 0; while (i < keys.length - 1 && t > keys[i + 1].t) i++;
  const k0 = keys[i], k1 = keys[Math.min(i + 1, keys.length - 1)];
  const u = k1 === k0 ? 0 : (k1.e || E.inOutCubic)(inv(k0.t, k1.t, t));
  const c0 = merc(...k0.c), c1 = merc(...k1.c);
  const w = Math.exp(lerp(Math.log(k0.w), Math.log(k1.w), u));
  const g = Math.abs(k0.w - k1.w) > 1e-9 ? (k0.w - w) / (k0.w - k1.w) : u;
  const L = (n, d) => lerp(k0[n] ?? d, k1[n] ?? d, u);
  return new Camera({ x: lerp(c0[0], c1[0], g), y: lerp(c0[1], c1[1], g), s: W / w, pitch: L('pitch', 0), yaw: L('yaw', 0), exag: L('exag', 1), base: L('base', 0), cy: L('cy', H / 2), cx: L('cx', W / 2) });
}
const PT = n => WORLD.P[n];
function screenOf(cam, grids, w, lift = 0, hFixed = null) { const p = [0, 0, 0]; cam.project(w[0], w[1], hFixed ?? (elevAt(grids, w[0], w[1]) + lift), p); return p; }
function strokeDraped(ctx, cam, grids, rings, o) {
  ctx.save();
  ctx.strokeStyle = rgba(o.c || COL.bone, o.a ?? 0.9); ctx.lineWidth = o.w || 2.4; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  if (o.dash) { ctx.setLineDash(o.dash); ctx.lineDashOffset = o.dashOffset || 0; }
  for (const r of rings) {
    const pts = drape(cam, grids, densify(r, o.densify || 0.00004), o.lift || 30, o.h);
    strokePartial(ctx, pts, o.p ?? 1, o.p0 || 0, o.close);
  }
  ctx.restore();
}

// ---------------------------------------------------------------- type + graphic helpers
function bigNumber(ctx, str, x, y, t, tin, tout, o = {}) {
  const size = o.size || 190;
  const p = tw(t, tin, 1.0, E.outExpo), q = tout != null ? tw(t, tout, 0.45, E.inCubic) : 0;
  return revealText(ctx, str, x, y, { size, weight: o.weight || 600, ls: -0.02 * size, align: o.align || 'left', p, q, color: o.color, alpha: o.alpha });
}
function smallCaps(ctx, str, x, y, t, tin, tout, o = {}) {
  const size = o.size || 22;
  return revealText(ctx, str.toUpperCase(), x, y, { size, weight: o.weight || 700, ls: size * 0.14, align: o.align || 'left', p: tw(t, tin, 0.8), q: tout != null ? tw(t, tout, 0.4, E.inCubic) : 0, color: o.color, alpha: o.alpha ?? 1 });
}
function label(ctx, str, x, y, t, tin, tout, o = {}) {
  return revealText(ctx, str, x, y, { size: o.size || 36, weight: o.weight || 600, ls: o.ls ?? 0, align: o.align || 'left', p: tw(t, tin, o.din || 0.9), q: tout != null ? tw(t, tout, 0.45, E.inCubic) : 0, color: o.color, alpha: o.alpha ?? 1 });
}
// big number + unit on the same baseline
function numUnit(ctx, num, unit, x, y, t, tin, tout, o = {}) {
  const size = o.size || 190, us = o.unitSize || Math.round(size * 0.3);
  bigNumber(ctx, num, x, y, t, tin, tout, { size, color: o.color });
  const w = textW(ctx, num, size, 600, -0.02 * size);
  label(ctx, unit, x + w + size * 0.08, y, t, tin + 0.15, tout, { size: us, weight: 500, color: o.color });
  return w;
}
function disc(ctx, x, y, r, c, a = 1) { if (r <= 0) return; ctx.fillStyle = rgba(c, a); ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); }
function ring(ctx, x, y, r, c, a = 1, w = 4) { if (r <= 0) return; ctx.strokeStyle = rgba(c, a); ctx.lineWidth = w; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke(); }
function quadPts(a, c, b, n = 40) { const o = []; for (let i = 0; i <= n; i++) { const u = i / n; o.push([(1 - u) * (1 - u) * a[0] + 2 * (1 - u) * u * c[0] + u * u * b[0], (1 - u) * (1 - u) * a[1] + 2 * (1 - u) * u * c[1] + u * u * b[1]]); } return o; }

// ================================================================ 1 · La cuenca cerrada y la salida al norte
const S1 = { id: 's1', a: 1.9, b: 50.6 };
S1.draw = function (ctx, t) {
  const A = env(t, S1.a, S1.b, 0.8, 0.5);
  ctx.save(); ctx.globalAlpha = A;
  if (t < 24.2) s1Map(ctx, t, A);
  if (t > 24.0) s1Basin(ctx, t);
  rotulo(ctx, ['1607–2019: cuatro siglos', 'sacando el agua hacia el norte'], t, 47.6, 50.55);
  ctx.restore();
};
// 01.9–24: the map (the only terrain in the piece)
function s1Map(ctx, t, A) {
  const fade = 1 - tw(t, 22.2, 1.8, E.inOutCubic);
  if (fade <= 0) return;
  const cam = camKeys(t, [
    { t: 1.9, c: [-102.2, 23.2], w: 0.098, pitch: 0.42, exag: 26, base: 0, cy: 560 },
    { t: 6.2, c: [-99.15, 20.15], w: 0.0118, pitch: 0.24, exag: 4.2, base: 1800, cy: 540, e: E.inOutExpo },
    { t: 9.0, c: [-99.12, 19.98], w: 0.0108, pitch: 0.26, exag: 4.0, base: 2000, cy: 540 },
    { t: 21.6, c: [-99.10, 19.92], w: 0.0099, pitch: 0.30, yaw: 0.02, exag: 4.0, base: 2100, cy: 540, e: E.inOutSine },
    { t: 24.2, c: [-99.09, 19.88], w: 0.0090, pitch: 0.36, yaw: 0.04, exag: 4.0, base: 2100, cy: 540, e: E.inOutSine },
  ]);
  const wv = W / cam.s;
  const grids = wv > 0.026 ? [WORLD.mexico] : [WORLD.region, WORLD.mexico];
  const hid = 0.42 + 0.4 * tw(t, 3.3, 1.4, E.inOutCubic) - 0.25 * tw(t, 21.6, 2, E.inOutCubic);
  const cd = tw(t, 6.4, 0.9, E.inOutCubic) * (1 - 0.6 * tw(t, 21.6, 2));
  const glowOn = tw(t, 9.1, 1.6, E.inOutCubic) * (1 - tw(t, 20.6, 1.4, E.inOutCubic));
  const natF = 1 - 0.65 * tw(t, 20.8, 2.4, E.inOutCubic);
  const STY = [
    { c: COL.bone, a: 0.15 * natF },
    { c: COL.bone, a: 0.40 * natF },
    { c: COL.bone, a: hid },
    { c: COL.bone, a: 0.4 + 0.55 * cd },
    { c: mix(COL.bone, WARM, glowOn), a: 0.40 + 0.2 * glowOn },
    { c: mix(COL.bone, WARM, glowOn), a: 0.40 + 0.38 * glowOn },
    { c: mix(COL.bone, WARM, glowOn), a: 0.40 + 0.55 * glowOn },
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
      if (b & 8) { s.k = 3; return; }
      if (glowOn > 0.01 && s.glow > 0.12) { s.k = s.glow > 0.6 ? 6 : s.glow > 0.35 ? 5 : 4; return; }
      s.k = (b & 4) ? 2 : 1;
    },
  });
  terrainEnd(A * fade, { cy: 540, r: W * 0.62, sy: 0.8, inner: 0.55 });
  const V = WORLD.V;
  const planOut = tw(t, 20.9, 0.7, E.inCubic);
  if (t > 21.7) return;
  const oa = 1 - planOut;
  strokeDraped(ctx, cam, grids, V.hidalgo, { p: tw(t, 3.2, 1.8, E.inOutCubic), a: 0.9 * oa, w: 2.4, lift: 40, close: true });
  strokeDraped(ctx, cam, grids, V.cuenca_tula, { p: tw(t, 4.4, 2.0, E.inOutCubic), a: 0.95 * oa, w: 2.4, dash: [7, 8], dashOffset: -t * 10, lift: 40, close: true });
  strokeDraped(ctx, cam, grids, V.cdmx, { p: tw(t, 6.4, 1.2, E.inOutCubic), a: 1 * oa, w: 2.8, lift: 40, close: true });
  const hP = screenOf(cam, grids, merc(-98.62, 20.78));
  marker(ctx, hP[0], hP[1], t, 3.6, 20.9, { label: 'Hidalgo', dir: [1, -1], r: 0, ring: false, lead: 20, size: 34 });
  const tq = screenOf(cam, grids, merc(-99.75, 20.42));
  marker(ctx, tq[0], tq[1], t, 5.0, 20.9, { label: 'Cuenca del río Tula', dir: [-1, -1], r: 6, size: 30 });
  const vm = screenOf(cam, grids, PT('mezquital'));
  marker(ctx, vm[0], vm[1], t, 4.7, 20.9, { label: 'Valle del Mezquital', dir: [1, -1], r: 8, size: 34 });
  const cm = screenOf(cam, grids, PT('cdmx'));
  marker(ctx, cm[0], cm[1], t, 6.5, 20.9, { label: 'Ciudad de México', dir: [1, 1], r: 8, size: 34 });
  // the valley lies north of the city
  const ar = tw(t, 6.9, 1.4, E.inOutCubic) * oa;
  if (ar > 0 && t < 15.2) {
    const k = 1 - tw(t, 14.6, 0.6);
    const a = [cm[0] - 14, cm[1] - 22], b = [vm[0] - 12, vm[1] + 26];
    ctx.save(); ctx.strokeStyle = rgba(COL.bone, 0.9 * oa * k); ctx.lineWidth = 2.4; ctx.setLineDash([4, 8]);
    const pts = arcPts(a, b, -0.18); strokePartial(ctx, pts, ar);
    ctx.restore();
    if (ar > 0.98) { const q = along(pts, 0.995); arrowHead(ctx, q[0], q[1], q[2], 11, COL.bone, 0.9 * oa * k); }
  }
  const ix = screenOf(cam, grids, merc(-99.32, 20.62));
  marker(ctx, ix[0], ix[1], t, 9.5, 20.6, { label: 'Territorio hñähñu (otomí)', dir: [-1, -1], r: 0, ring: false, lead: 30, size: 32, textColor: WARM, color: WARM });
  // +100 años: ochre flow from the capital to the valley
  const fl = tw(t, 15.3, 1.8, E.inOutCubic);
  if (fl > 0) {
    const a = [cm[0] + 10, cm[1] - 18], b = [vm[0] + 16, vm[1] + 22];
    const pts = arcPts(a, b, 0.22, 80);
    ctx.save(); ctx.strokeStyle = rgba(COL.ochre, oa); ctx.lineWidth = 5; ctx.lineCap = 'round';
    strokePartial(ctx, pts, fl); ctx.restore();
    flowParticles(ctx, pts, t, { color: COL.ochreHi, speed: 150, gap: 16, size: 3.4, len: 10, head: fl, alpha: oa });
    if (fl > 0.98) { const q = along(pts, 0.995); arrowHead(ctx, q[0], q[1], q[2], 15, COL.ochre, oa); }
    const n = Math.round(100 * tw(t, 15.5, 2.6, E.outCubic));
    const x0 = 96, y0 = 820;
    revealText(ctx, '+' + n, x0, y0, { size: 200, weight: 600, ls: -4, p: tw(t, 15.4, 0.9), q: planOut, color: COL.ochreHi });
    const wn = textW(ctx, '+' + n, 200, 600, -4);
    revealText(ctx, 'años', x0 + wn + 20, y0, { size: 64, weight: 500, p: tw(t, 15.6, 0.9), q: planOut, color: COL.ochreHi });
  }
  source(ctx, 'Gaceta UAEH, con datos de INPI e INALI', t, 9.1, 15.0);
  source(ctx, 'García-Salazar, Estudios Sociales (CIAD), 2019', t, 15.2, 21.4);
}
// 24–50.6: the closed basin as a circle, the 1607 cut, the 2019 tunnel
function s1Basin(ctx, t) {
  const cx = 1240, cy = 520, R = 220;
  const ringP = tw(t, 24.3, 1.8, E.inOutCubic);
  if (ringP <= 0) return;
  const notchA = -170 * DEG, notch = tw(t, 29.1, 1.0, E.outCubic) * 9 * DEG;
  const level = tw(t, 25.0, 3.6, E.inOutSine) * 0.62;
  const ySurf = cy + R - 2 * R * level;
  // water filling the closed basin
  if (level > 0.002) {
    ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, R - 2, 0, TAU); ctx.clip();
    ctx.fillStyle = rgba(LAKE, 0.32); ctx.fillRect(cx - R, ySurf, 2 * R, cy + R - ySurf);
    ctx.strokeStyle = rgba(LAKE, 1); ctx.lineWidth = 4; ctx.beginPath();
    for (let x = cx - R; x <= cx + R; x += 6) { const y = ySurf + Math.sin(x * 0.03 - t * 2) * 2.5; if (x === cx - R) ctx.moveTo(x, y); else ctx.lineTo(x, y); }
    ctx.stroke(); ctx.restore();
  }
  // the rim; opens at 1607
  ctx.save(); ctx.lineCap = 'round'; ctx.strokeStyle = rgba(COL.bone, 1); ctx.lineWidth = 5;
  ctx.beginPath();
  if (notch > 0.001) ctx.arc(cx, cy, R, notchA + notch, notchA + TAU - notch);
  else ctx.arc(cx, cy, R, -90 * DEG, -90 * DEG + TAU * ringP);
  ctx.stroke();
  // ticks every 15°: a gauge, not a map
  for (let i = 0; i < 24; i++) {
    if (i / 24 > ringP) break;
    const a = -90 * DEG + i * 15 * DEG, r1 = R + 14, r2 = R + (i % 6 ? 24 : 34);
    ctx.strokeStyle = rgba(COL.bone, i % 6 ? 0.55 : 0.95); ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1); ctx.lineTo(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2); ctx.stroke();
  }
  ctx.restore();
  label(ctx, 'Cuenca de México', 96, 250, t, 25.4, 36.4, { size: 68 });
  label(ctx, 'sin salida natural al mar', 98, 310, t, 25.6, 36.4, { size: 38, weight: 500 });
  // 1607: the water leaves through the cut and runs north
  if (t > 29.0) {
    const nx = cx + Math.cos(notchA) * R, ny = cy + Math.sin(notchA) * R;
    const path = [[cx - R * 0.45, ySurf + 18], [nx + 8, ny + 2], ...quadPts([nx - 40, ny], [nx - 150, ny], [nx - 150, 110], 40)];
    const fp = tw(t, 29.6, 2.4, E.inOutCubic), off = 1 - tw(t, 40.5, 1.2);
    ctx.save(); ctx.strokeStyle = rgba(LAKE, off); ctx.lineWidth = 4; ctx.lineCap = 'round';
    strokePartial(ctx, path.slice(1), fp); ctx.restore();
    flowParticles(ctx, path, t, { color: LAKE, speed: 120, gap: 12, size: 4, len: 12, head: fp, alpha: off, seed: 3 });
    if (fp > 0.98) arrowHead(ctx, nx - 150, 104, -90 * DEG, 15, LAKE, off);
    source(ctx, 'Encyclopedia.com, «Desagüe»', t, 29.0, 36.7);
  }
  // 1607 → 2019 in the same place
  if (t > 28.9 && t < 47.5) {
    const yp = tw(t, 37.0, 3.4, E.inOutCubic);
    bigNumber(ctx, String(Math.round(lerp(1607, 2019, yp))), 92, 650, t, 29.1, 46.9, { size: 210 });
    smallCaps(ctx, 'Desagüe hacia el norte', 100, 706, t, 29.4, 36.7, { size: 26 });
    const bar = tw(t, 36.95, 0.8, E.outExpo) * (1 - tw(t, 46.9, 0.5, E.inCubic));
    if (bar > 0) {
      const bx = 100, bw = 560, by = 712;
      ctx.save(); ctx.globalAlpha *= bar; ctx.lineCap = 'round';
      ctx.strokeStyle = rgba(COL.bone, 0.5); ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx + bw, by); ctx.stroke();
      ctx.strokeStyle = rgba(COL.ochreHi, 1); ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx + bw * yp, by); ctx.stroke();
      disc(ctx, bx + bw * yp, by, 9, COL.ochreHi);
      font(ctx, 24, 700, 2); ctx.fillStyle = rgba(COL.bone, 1); ctx.textAlign = 'left'; ctx.fillText('1607', bx, by + 46);
      ctx.textAlign = 'right'; ctx.fillText('2019', bx + bw, by + 46);
      ctx.restore();
    }
  }
  // 2019: Túnel Emisor Oriente, 62 km
  if (t > 40.8) {
    const tp = tw(t, 41.1, 2.6, E.inOutCubic);
    const s = [cx + R * 0.1, cy + R * 0.35], e = [1690, 236];
    const pts = quadPts(s, [cx + R * 1.25, cy + R * 0.3], e, 80);
    ctx.save(); ctx.strokeStyle = rgba(COL.ochreHi, 1); ctx.lineWidth = 6; ctx.lineCap = 'round';
    ctx.setLineDash([16, 11]); ctx.lineDashOffset = -t * 40; strokePartial(ctx, pts, tp); ctx.restore();
    if (tp > 0) disc(ctx, s[0], s[1], 8 * tw(t, 41.1, 0.6, E.outBack), COL.ochreHi);
    if (tp > 0.98) arrowHead(ctx, e[0], e[1], along(pts, 0.995)[2], 17, COL.ochreHi);
    label(ctx, 'Túnel Emisor Oriente', W - 96, 132, t, 42.2, 47.3, { size: 44, color: COL.ochreHi, align: 'right' });
    label(ctx, '2019 · 62 km', W - 96, 186, t, 42.4, 47.3, { size: 38, weight: 500, align: 'right' });
    source(ctx, 'Presidencia de la República, comunicado 851-19', t, 41.0, 47.3);
    const fp = tw(t, 47.5, 1.6, E.inOutCubic);
    if (fp > 0) flowParticles(ctx, pts, t, { color: COL.ochreHi, speed: 170, gap: 14, size: 4, len: 12, head: fp, seed: 9 });
  }
}

// ================================================================ 2 · El riego y la cosecha que regresa
const S2 = { id: 's2', a: 64.0, b: 79.7 };
// fill order: irrigation spreads from the river (left edge of the grid) outward
const GRID_ORDER = (() => { const o = []; for (let r = 0; r < 30; r++) for (let c = 0; c < 30; c++) o.push([r, c, c + (29 - r) * 0.2 + hash(r * 31 + c) * 7]); o.sort((a, b) => a[2] - b[2]); return o; })();
S2.draw = function (ctx, t) {
  const A = env(t, S2.a, S2.b, 0.7, 0.6);
  ctx.save(); ctx.globalAlpha = A;
  const diss = tw(t, 76.6, 2.4, E.inOutCubic);          // ¿qué más viaja con el agua?
  const x0 = 1150, y0 = 236, cs = 17, step = 20;
  // Río Tula (flows north = up)
  const rx = x0 - 50, rp = tw(t, 64.0, 2.0, E.inOutCubic);
  const river = [[rx, 900], [rx, 200]];
  ctx.save(); ctx.strokeStyle = rgba(COL.ochre, 1 - diss); ctx.lineWidth = 6; ctx.lineCap = 'round';
  strokePartial(ctx, river, rp); ctx.restore();
  flowParticles(ctx, river, t, { color: COL.ochreHi, speed: 120, gap: 18, size: 4, len: 12, head: rp, spread: 4 + diss * 160, alpha: 1 - diss * 0.4 });
  label(ctx, 'Río Tula', rx - 28, 880, t, 65.0, 76.4, { size: 38, color: COL.ochreHi, align: 'right' });
  // 90,000 ha — 900 cells × 100 ha
  const v = 90000 * tw(t, 64.3, 3.6, E.outCubic);
  bigNumber(ctx, fmt(v), 92, 430, t, 64.1, 79.0, { size: 200 });
  smallCaps(ctx, 'hectáreas regadas', 100, 488, t, 64.4, 79.0, { size: 28 });
  const filled = Math.round(900 * v / 90000);
  const gA = tw(t, 64.2, 0.6) * (1 - diss);
  for (let i = 0; i < 900; i++) {
    const [r, c] = GRID_ORDER[i];
    let x = x0 + c * step, y = y0 + r * step;
    if (diss > 0) { const h = hash(i * 1.7); y -= diss * diss * (60 + 260 * h); x += (h - 0.5) * 80 * diss; }
    ctx.fillStyle = i < filled ? rgba(COL.green, 0.95 * gA) : rgba(COL.bone, 0.16 * gA);
    ctx.fillRect(x, y, cs, cs);
  }
  const ly = y0 + 30 * step + 40;
  ctx.save(); ctx.globalAlpha *= tw(t, 65.2, 0.6) * (1 - diss);
  ctx.fillStyle = rgba(COL.green, 0.95); ctx.fillRect(x0, ly - 18, cs, cs);
  font(ctx, 26, 600, 0.5); ctx.fillStyle = rgba(COL.bone, 1); ctx.textAlign = 'left'; ctx.fillText('= 100 ha', x0 + 30, ly - 2);
  ctx.restore();
  // 69.3 maíz y alfalfa
  [['maíz', MAIZ, 69.45, 0], ['alfalfa', ALFALFA, 69.65, 260]].forEach(([n, c, ti, dx]) => {
    const p = tw(t, ti, 0.8, E.outExpo), q = tw(t, 76.4, 0.5, E.inCubic);
    if (p <= 0 || q >= 1) return;
    ctx.save(); ctx.strokeStyle = rgba(c, 1 - q); ctx.lineWidth = 5; ctx.lineCap = 'round';
    for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.moveTo(100 + dx, 608 + k * 13); ctx.lineTo(100 + dx + 44 * p, 608 + k * 13); ctx.stroke(); }
    ctx.restore();
    revealText(ctx, n, 100 + dx + 62, 640, { size: 56, weight: 600, p, q, color: c });
  });
  // 72.9 the harvest returns to the city
  const hp = tw(t, 72.9, 1.8, E.inOutCubic);
  if (hp > 0) {
    const fade = 1 - tw(t, 76.8, 1.2);
    const a = [x0 + 130, y0 - 26], b = [700, 132];
    const pts = arcPts(a, b, 0.25, 80);
    ctx.save(); ctx.strokeStyle = rgba(COL.green, fade); ctx.lineWidth = 5; ctx.lineCap = 'round';
    strokePartial(ctx, pts, hp); ctx.restore();
    flowParticles(ctx, pts, t, { color: COL.green, speed: 180, gap: 18, size: 3.6, len: 12, head: hp, alpha: fade });
    if (hp > 0.98) { const q = along(pts, 0.995); arrowHead(ctx, q[0], q[1], q[2], 15, COL.green, fade); }
    label(ctx, 'Ciudad de México', b[0] - 30, b[1] + 14, t, 73.6, 76.6, { size: 40, color: COL.green, align: 'right' });
  }
  source(ctx, 'Redalyc (Valle del Mezquital, RAS); iAgua', t, 64.0, 72.7);
  source(ctx, 'N+, «La sucia ruta de nuestras aguas negras»', t, 72.9, 79.4);
  ctx.restore();
};

// ================================================================ 3 · El expediente
const S3 = { id: 's3', a: 87.6, b: 136.1 };
S3.draw = function (ctx, t) {
  const A = env(t, S3.a, S3.b, 0.6, 0.5);
  ctx.save(); ctx.globalAlpha = A;
  // ---- A · 87.6–97.4: plomo y cadmio se acumulan en el suelo regado
  if (t < 97.6) {
    const a = env(t, 87.6, 97.4, 0.8, 0.6), qq = tw(t, 96.6, 0.5, E.inCubic);
    ctx.save(); ctx.globalAlpha *= a;
    const x0 = 250, x1 = 1150, ys = 500, layer = 140;
    ctx.translate(0, (1 - tw(t, 87.6, 1.2, E.outExpo)) * 60);
    const wp = tw(t, 87.8, 1.4, E.inOutCubic);
    ctx.lineCap = 'round';
    ctx.strokeStyle = rgba(COL.ochre, 1); ctx.lineWidth = 8;
    ctx.beginPath(); ctx.moveTo(x0, ys - 12); ctx.lineTo(lerp(x0, x1, wp), ys - 12); ctx.stroke();
    ctx.strokeStyle = rgba(COL.bone, 1); ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(x0, ys + 2); ctx.lineTo(lerp(x0, x1, tw(t, 87.7, 1.4, E.inOutCubic)), ys + 2); ctx.stroke();
    ctx.strokeStyle = rgba(COL.bone, 0.8); ctx.lineWidth = 2; ctx.setLineDash([8, 10]);
    ctx.beginPath(); ctx.moveTo(x0, ys + layer); ctx.lineTo(lerp(x0, x1, tw(t, 88.1, 1.4, E.inOutCubic)), ys + layer); ctx.stroke(); ctx.setLineDash([]);
    font(ctx, 28, 700, 0.5); ctx.textAlign = 'center';
    for (let i = 0; i < 90; i++) {
      const born = 88.6 + i * 0.08; if (t < born) continue;
      const u = E.outCubic(clamp((t - born) / 1.3));
      const x = x0 + 40 + hash(i * 4.1) * (x1 - x0 - 80), yEnd = ys + 40 + hash(i * 9.7) * (layer - 52);
      ctx.fillStyle = rgba(i % 3 === 2 ? COL.bone : COL.ochreHi, Math.min(1, u * 4));
      ctx.fillText(i % 2 ? 'Cd' : 'Pb', x, lerp(ys - 60, yEnd, u));
    }
    ctx.restore();
    smallCaps(ctx, 'suelo regado con agua residual', x0, ys - 64, t, 88.2, 96.9, { size: 26 });
    // element cards
    const cx = 1320, s = 180;
    [['Pb', 'plomo', 88.9], ['Cd', 'cadmio', 89.3]].forEach(([sym, name, ti], k) => {
      const p = tw(t, ti, 0.9, E.outExpo), y = 290 + k * 214;
      ctx.save(); ctx.globalAlpha *= p * a * (1 - qq);
      ctx.strokeStyle = rgba(COL.bone, 1); ctx.lineWidth = 3; ctx.strokeRect(cx + (1 - p) * 40, y, s, s);
      ctx.restore();
      revealText(ctx, sym, cx + 26, y + 116, { size: 100, weight: 600, p, q: qq, alpha: a });
      revealText(ctx, name, cx + 30, y + 158, { size: 28, weight: 600, p: tw(t, ti + 0.2, 0.8), q: qq, alpha: a });
    });
    revealText(ctx, '+ otros metales', cx, 790, { size: 44, weight: 500, p: tw(t, 89.9, 0.9), q: qq, alpha: a });
    source(ctx, 'Tesis UNAM, Instituto de Geología', t, 87.6, 96.9);
  }
  // ---- B · 97–109.7: siete pozos junto a la Endhó
  if (t > 96.9 && t < 110) {
    const a = env(t, 97.0, 109.7, 0.9, 0.6);
    ctx.save(); ctx.globalAlpha *= a;
    ring(ctx, 118, 236, 20 * tw(t, 97.6, 0.8, E.outBack), COL.ochreHi, 1, 5);
    label(ctx, 'Presa Endhó', 158, 256, t, 97.6, 109.2, { size: 60, color: COL.ochreHi });
    smallCaps(ctx, 'Conagua, 2018 · pozos analizados', 100, 322, t, 97.8, 109.2, { size: 26 });
    let reds = 0;
    for (let i = 0; i < 7; i++) {
      const p = tw(t, 97.9 + i * 0.12, 0.7, E.outBack); if (p <= 0) continue;
      const tr = 103.9 + i * 0.55, red = tw(t, tr, 0.35, E.outCubic); if (t >= tr) reds = i + 1;
      const x = 360 + i * 200, y = 560, r = 56;
      const c = mix(COL.bone, COL.red, red);
      ring(ctx, x, y, r * p, c, 1, 5);
      disc(ctx, x, y, (r * 0.3 + r * 0.42 * red) * p, c, 0.5 + 0.5 * red);
      if (red > 0 && red < 1) ring(ctx, x, y, r + 34 * red, COL.red, 1 - red, 4);
    }
    ctx.restore();
    if (t > 103.7) {
      bigNumber(ctx, `${reds} de 7`, 92, 850, t, 103.8, 109.2, { size: 200, color: COL.red, alpha: a });
      smallCaps(ctx, 'con metales pesados', 100, 908, t, 104.1, 109.2, { size: 28, alpha: a });
    }
    source(ctx, 'N+, «Los olvidados de Hidalgo» (oficios de Conagua)', t, 97.2, 109.4);
  }
  // ---- C · 109.4–121.6: CNDH — Recomendación 159/2024
  if (t > 109.4 && t < 121.6) {
    const x = 110, q = tw(t, 120.6, 0.5, E.inCubic), fs = 60, lh = 76, yq = 440;
    smallCaps(ctx, 'Comisión Nacional de los Derechos Humanos · 2024', x, 340, t, 109.8, 120.6, { size: 24 });
    revealLines(ctx, ['La contaminación de la presa', 'viola el derecho de sus vecinos'], x, yq, t, 110.1, 120.6, { size: fs, weight: 500, lh, stagger: 0.12 });
    revealText(ctx, 'a un medio ambiente sano', x, yq + 2 * lh, { size: fs, weight: 700, p: tw(t, 110.5, 1.0), q });
    const ul = tw(t, 111.6, 1.4, E.inOutCubic) * (1 - q);
    const w3 = textW(ctx, 'a un medio ambiente sano', fs, 700, 0);
    const wD = textW(ctx, 'derecho', fs, 500, 0), wpre = textW(ctx, 'viola el ', fs, 500, 0);
    ctx.save(); ctx.strokeStyle = rgba(COL.bone, 1); ctx.lineWidth = 5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x + wpre, yq + lh + 16); ctx.lineTo(x + wpre + wD * clamp(ul * 2), yq + lh + 16); ctx.stroke();
    if (ul > 0.5) { ctx.beginPath(); ctx.moveTo(x, yq + 2 * lh + 16); ctx.lineTo(x + w3 * clamp(ul * 2 - 1), yq + 2 * lh + 16); ctx.stroke(); }
    ctx.restore();
    // the document (outline only)
    const dp = tw(t, 109.7, 1.3, E.outExpo), dw = 440, dh = 580;
    if (dp > 0) {
      ctx.save(); ctx.globalAlpha *= dp * (1 - q);
      ctx.translate(W - 96 - dw / 2, 170 + dh / 2 + (1 - dp) * 90 - q * 30); ctx.rotate(lerp(0.07, -0.02, dp) + 0.004 * Math.sin(t * 0.7)); ctx.translate(-dw / 2, -dh / 2);
      ctx.strokeStyle = rgba(COL.bone, 1); ctx.lineWidth = 3; ctx.strokeRect(0, 0, dw, dh);
      ctx.textAlign = 'left'; ctx.fillStyle = rgba(COL.bone, 1);
      font(ctx, 24, 700, 5); ctx.fillText('CNDH', 40, 66);
      font(ctx, 20, 600, 3.5); ctx.fillText('RECOMENDACIÓN', 40, 134);
      font(ctx, 72, 600, -1.5); ctx.fillText('159/2024', 36, 212);
      ctx.strokeStyle = rgba(COL.bone, 0.7); ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(40, 246); ctx.lineTo(40 + (dw - 80) * tw(t, 110.0, 1.0), 246); ctx.stroke();
      for (let i = 0; i < 11; i++) {
        const p = tw(t, 110.1 + i * 0.05, 0.6, E.outCubic), y = 286 + i * 24;
        if (i === 6 || i === 7) {
          const s = i === 6 ? 'derecho a un medio' : 'ambiente sano';
          revealText(ctx, s, 40, y + 10, { size: 24, weight: 700, p: tw(t, 110.6 + (i - 6) * 0.08, 0.8) });
          const wl = textW(ctx, s, 24, 700, 0);
          ctx.strokeStyle = rgba(COL.bone, 1); ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(40, y + 17); ctx.lineTo(40 + wl * clamp(ul * 2 - (i - 6)), y + 17); ctx.stroke();
          continue;
        }
        const wl = (dw - 80) * (i % 5 === 4 ? 0.55 : 0.82 + 0.18 * hash(i * 3.7));
        ctx.fillStyle = rgba(COL.bone, 0.4); ctx.fillRect(40, y, wl * p, 6);
      }
      ctx.restore();
    }
    rotulo(ctx, ['CNDH, Recomendación 159/2024'], t, 110.0, 121.1);
    source(ctx, 'CNDH, comunicado DGDDH/279/2024', t, 109.8, 121.0);
  }
  // ---- D · 121–136.1: estudios de salud, anunciados y sin hacerse
  if (t > 121.0) {
    const ax0 = 300, ax1 = 1620, ay = 660, yrs = [2018, 2019, 2020, 2021, 2022, 2023, 2024];
    const X = y => lerp(ax0, ax1, (y - 2018) / 6);
    const ap = tw(t, 121.3, 1.6, E.inOutCubic), q = tw(t, 135.5, 0.5, E.inCubic);
    smallCaps(ctx, 'Estudios de salud en la zona de la Endhó', ax0, 380, t, 121.4, 135.5, { size: 30 });
    ctx.save(); ctx.globalAlpha *= 1 - q; ctx.lineCap = 'round';
    ctx.strokeStyle = rgba(COL.bone, 0.9); ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(ax0, ay); ctx.lineTo(lerp(ax0, ax1, ap), ay); ctx.stroke();
    yrs.forEach((y, i) => {
      const p = tw(t, 121.5 + i * 0.12, 0.6); if (p <= 0) return;
      ctx.strokeStyle = rgba(COL.bone, 0.9 * p); ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(X(y), ay - 12); ctx.lineTo(X(y), ay + 12); ctx.stroke();
      font(ctx, 30, 600, 1); ctx.textAlign = 'center'; ctx.fillStyle = rgba(COL.bone, p); ctx.fillText(String(y), X(y), ay + 58);
    });
    const p19 = tw(t, 126.0, 0.8, E.outBack), p23 = tw(t, 127.2, 0.8, E.outBack);
    disc(ctx, X(2019), ay, 20 * p19, COL.bone);
    if (p23 > 0) { disc(ctx, X(2023), ay, 20 * p23, COL.ink, 0.0); ring(ctx, X(2023), ay, 20 * p23, COL.bone, 1, 5); }
    const dp = tw(t, 126.6, 1.0, E.inOutCubic);
    if (dp > 0) { ctx.setLineDash([6, 12]); ctx.lineDashOffset = -t * 18; ctx.strokeStyle = rgba(COL.bone, 0.95); ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(X(2019) + 34, ay - 56); ctx.lineTo(X(2019) + 34 + (X(2023) - X(2019) - 68) * dp, ay - 56); ctx.stroke(); }
    ctx.restore();
    revealText(ctx, 'anunciados', X(2019), ay - 104, { size: 58, weight: 600, align: 'center', p: tw(t, 126.2, 0.9), q });
    smallCaps(ctx, 'Semarnat', X(2019), ay - 182, t, 126.4, 135.5, { size: 24, align: 'center' });
    revealText(ctx, 'sin hacerse', X(2023), ay - 104, { size: 58, weight: 600, align: 'center', p: tw(t, 127.4, 0.9), q });
    smallCaps(ctx, 'denuncia de habitantes', X(2023), ay - 182, t, 127.6, 135.5, { size: 24, align: 'center' });
    source(ctx, 'Nota de prensa, 2023 (archivo IIB-UNAM)', t, 125.9, 135.8);
  }
  ctx.restore();
};

// ================================================================ 4 · Tula, 2021
const S4 = { id: 's4', a: 146.7, b: 168.1 };
S4.draw = function (ctx, t) {
  const A = env(t, S4.a, S4.b, 0.7, 0.5);
  ctx.save(); ctx.globalAlpha = A;
  // ---- 146.7–153.4: ≈ 15,000 personas en la ribera de la Endhó
  if (t < 153.9) {
    const q = tw(t, 153.0, 0.5, E.inCubic);
    const n = 15000 * tw(t, 147.1, 2.6, E.outCubic);
    bigNumber(ctx, '≈ ' + fmt(Math.round(n / 100) * 100), 92, 470, t, 147.0, 153.0, { size: 190 });
    label(ctx, 'personas', 98, 552, t, 147.3, 153.0, { size: 60 });
    label(ctx, 'viven en la ribera de la Endhó', 98, 616, t, 147.5, 153.0, { size: 42, weight: 500 });
    const gx = 1190, gy = 290, sp = 44;   // 150 dots, 1 = 100 personas
    for (let i = 0; i < 150; i++) {
      const r = Math.floor(i / 15), c = i % 15;
      const p = tw(t, 147.2 + c * 0.13 + r * 0.04 + hash(i) * 0.25, 0.6, E.outBack) * (1 - q);
      disc(ctx, gx + c * sp, gy + r * sp, 12 * p, COL.bone, 0.95);
    }
    const lp = tw(t, 149.0, 0.6) * (1 - q);
    disc(ctx, gx, gy + 10 * sp + 28, 12 * lp, COL.bone);
    revealText(ctx, '= 100 personas', gx + 26, gy + 10 * sp + 38, { size: 28, weight: 600, p: tw(t, 149.1, 0.8), q });
    source(ctx, 'N+, «Los olvidados de Hidalgo»', t, 146.7, 153.3);
  }
  rotulo(ctx, ['Tula, 6 y 7 de septiembre de 2021'], t, 153.7, 160.6);
  // ---- 160.4: the river as a band 500 m³/s wide; 164.0: 150 of them came from the tunnels
  if (t > 160.4) {
    const k = 0.62, hb = 500 * k, yc = 610, y0 = yc - hb / 2;
    const p = tw(t, 160.7, 1.4, E.inOutCubic), sp = tw(t, 164.0, 1.3, E.inOutCubic);
    const hT = 150 * k;
    ctx.save();
    const nL = 12;
    for (let i = 0; i < nL; i++) {
      const yy = y0 + (i + 0.5) * hb / nL;
      const inT = yy > y0 + hb - hT;
      const c = inT ? mix(COL.bone, COL.ochre, sp) : COL.bone;
      ctx.strokeStyle = rgba(c, (inT ? 0.45 + 0.5 * sp : 0.45) * p); ctx.lineWidth = inT ? 2 + sp : 2;
      ctx.beginPath();
      const xe = W * p;
      for (let x = 0; x <= xe; x += 10) {
        const w = Math.sin(x * 0.006 - t * 2.2 + i * 0.7) * 3 + Math.sin(x * 0.017 - t * 3.1 + i * 1.3) * 1.5;
        if (x === 0) ctx.moveTo(x, yy + w); else ctx.lineTo(x, yy + w);
      }
      ctx.stroke();
    }
    flowParticles(ctx, [[0, yc - hb * 0.15], [W, yc - hb * 0.15]], t, { color: COL.bone, speed: 260, gap: 10, spread: hb * 0.6, size: 3, len: 14, head: p, alpha: 0.85 });
    if (sp > 0) flowParticles(ctx, [[0, y0 + hb - hT / 2], [W, y0 + hb - hT / 2]], t, { color: COL.ochreHi, speed: 260, gap: 9, spread: hT * 0.8, size: 3.4, len: 14, alpha: sp, seed: 5 });
    ctx.strokeStyle = rgba(COL.bone, p); ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(0, y0); ctx.lineTo(W * p, y0); ctx.moveTo(0, y0 + hb); ctx.lineTo(W * p, y0 + hb); ctx.stroke();
    if (sp > 0) {
      const yy = y0 + hb - hT / 2;
      ctx.setLineDash([16, 11]); ctx.lineDashOffset = -t * 40; ctx.strokeStyle = rgba(COL.ochreHi, sp); ctx.lineWidth = 6; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(0, yy + 160); ctx.bezierCurveTo(140, yy + 160, 160, yy, 300 * sp + 10, yy); ctx.stroke();
      ctx.setLineDash([]);
      const bx = W - 440;
      ctx.strokeStyle = rgba(COL.ochreHi, sp); ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(bx, y0 + hb - hT + 4); ctx.lineTo(bx - 18, y0 + hb - hT + 4); ctx.lineTo(bx - 18, y0 + hb - 4); ctx.lineTo(bx, y0 + hb - 4); ctx.stroke();
    }
    ctx.restore();
    numUnit(ctx, '500', 'm³/s', 92, y0 - 66, t, 160.9, 167.5, { size: 200, unitSize: 64 });
    smallCaps(ctx, 'río Tula · 6 y 7 de septiembre de 2021', 100, y0 - 22, t, 161.3, 167.5, { size: 24 });
    if (t > 163.8) {
      const bx = W - 530, by = y0 + hb + 128;
      numUnit(ctx, '150', 'm³/s', bx, by, t, 164.2, 167.5, { size: 120, unitSize: 44, color: COL.ochreHi });
      label(ctx, 'venían de los túneles que', bx + 4, by + 50, t, 164.5, 167.5, { size: 30, weight: 500 });
      label(ctx, 'drenan la Ciudad de México', bx + 4, by + 88, t, 164.6, 167.5, { size: 30, weight: 500 });
    }
    source(ctx, 'Forbes México, 2021, con datos de Conagua', t, 160.8, 167.9);
  }
  ctx.restore();
};

// ================================================================ 5 · Las dos funciones y Atotonilco
const S5 = { id: 's5', a: 172.3, b: 200.14 };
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
  const FA = 0.34;
  ctx.save();
  const xt = split > 0 ? xs : xe;
  const g1 = ctx.createLinearGradient(0, 0, Math.max(xt, 10), 0); g1.addColorStop(0, rgba(COL.ochre, 0.03)); g1.addColorStop(0.22, rgba(COL.ochre, FA)); g1.addColorStop(1, rgba(COL.ochre, FA));
  ctx.fillStyle = g1;
  ctx.fillRect(0, y0 - gap / 2, xt, hb / 2); ctx.fillRect(0, yc + gap / 2, xt, hb / 2);
  if (split > 0) {
    ctx.fillStyle = rgba(COL.ochre, FA); ctx.fillRect(xs, y0 + h60, W - xs, hb - h60);
    if (split < 1) { ctx.fillStyle = rgba(COL.ochre, FA * (1 - split)); ctx.fillRect(xs, y0, W - xs, h60); }
    ribbon(ctx, xs, y0, y0 + h60, px0, ry0, ry0 + h60, COL.ochre, FA * split);
    if (ob > 0) { ctx.save(); ctx.beginPath(); ctx.rect(px1, 0, (W - px1) * ob, H); ctx.clip(); ribbon(ctx, px1, ry0, ry0 + h60, W, ry0 - rise, ry0 - rise + h60, COL.blue, 0.42); ctx.restore(); }
  }
  ctx.strokeStyle = rgba(COL.ochreHi, 1); ctx.lineWidth = 3; ctx.beginPath();
  ctx.moveTo(0, y0 - gap / 2); ctx.lineTo(split > 0 ? xs : xe, y0 - gap / 2);
  ctx.moveTo(0, y1 + gap / 2); ctx.lineTo(xe, y1 + gap / 2);
  if (gap > 0.5) { ctx.moveTo(0, yc - gap / 2); ctx.lineTo(xe, yc - gap / 2); ctx.moveTo(0, yc + gap / 2); ctx.lineTo(xe, yc + gap / 2); }
  if (split > 0) { ctx.moveTo(xs, y0 + h60); ctx.lineTo(xe, y0 + h60); }
  ctx.stroke();
  ctx.restore();
  // particles: dots = nutrientes (upper layer), flecks = lo que la ciudad desecha (lower layer)
  const nA = tw(t, 173.0, 1.0);
  const dotOrFleck = (x, y, c, a, round) => {
    ctx.fillStyle = rgba(c, a); ctx.strokeStyle = rgba(c, a);
    if (round) { ctx.beginPath(); ctx.arc(x, y, 4, 0, TAU); ctx.fill(); }
    else { ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x - 6, y + 4); ctx.lineTo(x + 5, y - 4); ctx.stroke(); }
  };
  for (let i = 0; i < 170; i++) {
    const sp = 110 + 80 * hash(i * 5.1);
    const x = fract(hash(i * 2.3) + t * sp / W) * W; if (x > xe) continue;
    const yb = y0 + 12 + hash(i * 7.7) * (hb - 24), round = yb < yc;
    const a = nA;
    if (split > 0 && x > xs && yb < y0 + h60) {
      if (split < 1) dotOrFleck(x, lay(yb), COL.ochreHi, a * (1 - split), round);
      if (x > px0 && x < px1) continue;
      if (x <= px0) { const u = E.inOutSine(clamp((x - xs) / (px0 - xs))); dotOrFleck(x, yb - lift * u, COL.ochreHi, a * split, round); }
      else { const v = clamp((x - px1) / (W - px1)); if (v > ob) continue; dotOrFleck(x, yb - lift - rise * E.inOutSine(v), COL.blue, a * split, true); }
      continue;
    }
    dotOrFleck(x, lay(yb), COL.ochreHi, a, round);
  }
  smallCaps(ctx, 'agua residual', 96, y0 - 40 - gap / 2, t, 172.6, 199.6, { size: 26 });
  const lq = tw(t, 186.0, 0.6, E.inCubic);
  revealText(ctx, 'nutrientes', 150, y0 + 74 - gap / 2, { size: 48, weight: 600, p: tw(t, 173.8, 0.9), q: lq });
  smallCaps(ctx, 'nitrógeno, fósforo', 152, y0 + 114 - gap / 2, t, 174.0, 186.0, { size: 22 });
  revealText(ctx, 'lo que la ciudad desecha', 150, yc + 90 + gap / 2, { size: 48, weight: 600, p: tw(t, 174.4, 0.9), q: lq });
  ctx.save(); ctx.globalAlpha *= tw(t, 173.8, 0.6) * (1 - lq);
  dotOrFleck(118, y0 + 58 - gap / 2, COL.bone, 1, true); dotOrFleck(118, yc + 74 + gap / 2, COL.bone, 1, false);
  ctx.restore();
  // plant node over the flow (outline only)
  if (plant > 0) {
    ctx.save();
    const h = (py1 - py0) * plant;
    ctx.strokeStyle = rgba(COL.bone, 1); ctx.lineWidth = 3; ctx.strokeRect(px0, py0, px1 - px0, h);
    for (let i = 1; i < 6; i++) { const xx = px0 + i * (px1 - px0) / 6; ctx.strokeStyle = rgba(COL.bone, 0.5); ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(xx, py0 + 14); ctx.lineTo(xx, py0 + Math.max(14, h - 14)); ctx.stroke(); }
    if (split > 0) { ctx.fillStyle = rgba(COL.blue, 0.3 * split); const w = (px1 - px0) * fract(t * 0.35); ctx.fillRect(px0 + 2, py0 + 2, w, h - 4); }
    ctx.restore();
    smallCaps(ctx, 'Planta de Atotonilco', px0, py0 - 86, t, 188.0, 199.6, { size: 26 });
    revealText(ctx, '2017', px0, py0 - 22, { size: 54, weight: 600, p: tw(t, 188.2, 0.9), q: tw(t, 199.6, 0.5, E.inCubic) });
  }
  if (split > 0) {
    bigNumber(ctx, '≈ 60%', W - 96, 478, t, 193.6, 199.6, { size: 130, color: COL.blue, align: 'right' });
    smallCaps(ctx, 'tratada', W - 96, 522, t, 193.9, 199.6, { size: 26, color: COL.blue, align: 'right' });
  }
  if (t > 196.7) {
    smallCaps(ctx, 'sin tratar', W - 96, y1 + 56, t, 196.9, 199.6, { size: 28, color: COL.ochreHi, align: 'right' });
    smallCaps(ctx, 'hacia los campos  →', W - 96, y1 + 96, t, 197.1, 199.6, { size: 24, align: 'right' });
  }
  source(ctx, 'Rev. Int. Contam. Ambie. 39, 2023', t, 172.3, 186.6);
  source(ctx, 'Proyectos México (Banobras/Fonadin); BID, 2019', t, 187.9, 199.9);
  rotulo(ctx, ['Atotonilco trata alrededor del 60%;', 'el resto llega sin tratar'], t, 197.0, 200.1, { size: 50 });
  ctx.restore();
};

// ================================================================ 6 · Lo que no se ve
const S6 = { id: 's6', a: 202.4, b: 229.4 };
S6.draw = function (ctx, t) {
  const A = env(t, S6.a, S6.b, 0.6, 0.5);
  ctx.save(); ctx.globalAlpha = A;
  // camera: descend into the section, then push into the well
  const dy = lerp(380, 0, tw(t, 202.4, 2.2, E.inOutCubic));
  const zoom = lerp(1, 1.9, tw(t, 223.7, 5.0, E.inOutCubic));
  const wellX = 1440, ys = 470, aqY0 = 790, aqY1 = 890;
  ctx.save();
  ctx.translate(wellX, 560); ctx.scale(zoom, zoom); ctx.translate(-wellX, -560 + dy);
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  // ground surface with canal
  const cx0 = 520, cx1 = 700, cd = 50;
  ctx.strokeStyle = rgba(COL.bone, 1); ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(-200, ys); ctx.lineTo(cx0, ys); ctx.lineTo(cx0 + 30, ys + cd); ctx.lineTo(cx1 - 30, ys + cd); ctx.lineTo(cx1, ys); ctx.lineTo(W + 200, ys); ctx.stroke();
  ctx.fillStyle = rgba(COL.ochre, 0.9); ctx.beginPath(); ctx.moveTo(cx0 + 7, ys + 9); ctx.lineTo(cx0 + 30, ys + cd - 2); ctx.lineTo(cx1 - 30, ys + cd - 2); ctx.lineTo(cx1 - 7, ys + 9); ctx.closePath(); ctx.fill();
  // aquifer: a band that fills with infiltrated water
  const inf = tw(t, 212.0, 4.5, E.inOutCubic);
  const ap = tw(t, 203.2, 1.6, E.inOutCubic);
  ctx.fillStyle = rgba(COL.ochre, (0.05 + 0.26 * inf) * ap); ctx.fillRect(-200, aqY0, W + 400, aqY1 - aqY0);
  ctx.strokeStyle = rgba(COL.bone, 0.85 * ap); ctx.lineWidth = 2; ctx.setLineDash([10, 10]);
  ctx.beginPath(); ctx.moveTo(-200, aqY0); ctx.lineTo(W + 200, aqY0); ctx.moveTo(-200, aqY1); ctx.lineTo(W + 200, aqY1); ctx.stroke(); ctx.setLineDash([]);
  for (let i = 0; i < 2; i++) {
    const y = aqY0 + 34 + i * 32;
    ctx.strokeStyle = rgba(mix(COL.bone, COL.ochreHi, inf), (0.3 + 0.45 * inf) * ap); ctx.lineWidth = 2; ctx.beginPath();
    for (let x = -200; x <= W + 200; x += 12) { const yy = y + Math.sin(x * 0.008 - t * 0.8 + i * 2) * 3; if (x === -200) ctx.moveTo(x, yy); else ctx.lineTo(x, yy); }
    ctx.stroke();
  }
  // infiltration: water seeps from the unlined canal bed down to the aquifer
  if (t > 211.8) {
    for (let i = 0; i < 90; i++) {
      const per = 2.6 + hash(i) * 1.6, ph = fract(hash(i * 3.3) + (t - 212) / per);
      if (t - 212 < ph * per) continue;
      const sx = cx0 + 34 + hash(i * 5.5) * (cx1 - cx0 - 68);
      const y = lerp(ys + cd, aqY0 + 10, ph), x = sx + Math.sin(ph * 6 + i) * 18 * ph + (hash(i * 9.1) - 0.5) * 260 * ph * ph;
      disc(ctx, x, y, 3.4, COL.ochreHi, Math.min(1, (1 - ph) * 6));
    }
  }
  // community well
  const wp = tw(t, 215.6, 1.6, E.inOutCubic);
  if (wp > 0) {
    ctx.strokeStyle = rgba(COL.bone, 1); ctx.lineWidth = 3;
    const yb = lerp(ys, aqY1 - 20, wp);
    ctx.beginPath(); ctx.moveTo(wellX - 14, ys - 30); ctx.lineTo(wellX - 14, yb); ctx.moveTo(wellX + 14, ys - 30); ctx.lineTo(wellX + 14, yb); ctx.stroke();
    ctx.strokeRect(wellX - 34, ys - 68, 68, 38);
    if (wp >= 1) {
      for (let i = 0; i < 26; i++) {
        const ph = fract(hash(i * 2.1) + (t - 217) / 2.2);
        disc(ctx, wellX + (hash(i) - 0.5) * 14, lerp(aqY1 - 24, ys - 40, ph), 3.2, COL.ochreHi, Math.min(1, ph * 5, (1 - ph) * 5));
      }
    }
  }
  ctx.restore();
  const tq = tw(t, 228.8, 0.5, E.inCubic);
  // 81% / 19% — a hundred canal stretches
  if (t > 205.3) {
    const gx = 96, gy = 110, sw = 40, sh = 10, gxp = 10, gyp = 16;
    ctx.save(); ctx.globalAlpha *= 1 - tq; ctx.lineCap = 'butt';
    for (let i = 0; i < 100; i++) {
      const r = Math.floor(i / 10), c = i % 10;
      const p = tw(t, 205.5 + (r + c) * 0.035, 0.6, E.outExpo); if (p <= 0) continue;
      const x = gx + c * (sw + gxp), y = gy + r * (sh + gyp);
      if (i < 81) {
        ctx.strokeStyle = rgba(COL.ochreHi, 1); ctx.lineWidth = sh * 0.7; ctx.setLineDash([6, 4]);
        ctx.beginPath(); ctx.moveTo(x, y + sh / 2); ctx.lineTo(x + sw * p, y + sh / 2); ctx.stroke(); ctx.setLineDash([]);
      } else { ctx.fillStyle = rgba(COL.bone, 1); ctx.fillRect(x, y, sw * p, sh); }
    }
    ctx.restore();
    const lx = gx + 10 * (sw + gxp) + 36;
    revealText(ctx, '81%', lx, 250, { size: 150, weight: 600, ls: -3, p: tw(t, 205.9, 0.9), q: tq, color: COL.ochreHi });
    smallCaps(ctx, 'de los canales, sin revestir', lx + 6, 296, t, 206.2, 228.8, { size: 26 });
    revealText(ctx, '19%', lx, 392, { size: 84, weight: 600, ls: -1.5, p: tw(t, 206.5, 0.9), q: tq });
    smallCaps(ctx, 'revestidos', lx + 6, 430, t, 206.7, 228.8, { size: 24 });
  }
  // labels inside the section (follow the camera transform)
  const toS = (x, y) => [wellX + (x - wellX) * zoom, 560 + (y + dy - 560) * zoom];
  const cl = toS(610, ys + 4);
  if (t < 224) marker(ctx, cl[0], cl[1] - 10, t, 203.4, 223.6, { label: 'canal de riego', dir: [-1, -1], r: 0, ring: false, lead: 46, size: 32 });
  const aq = toS(110, aqY0 + 52);
  const aqq = tw(t, 223.2, 0.5, E.inCubic);
  smallCaps(ctx, 'acuífero', aq[0], aq[1], t, 212.4, 223.2, { size: 28 });
  revealText(ctx, 'la infiltración es la principal entrada', aq[0], aq[1] + 46, { size: 36, weight: 500, p: tw(t, 212.8, 0.9), q: aqq });
  revealText(ctx, 'de agua al acuífero del valle', aq[0], aq[1] + 90, { size: 36, weight: 500, p: tw(t, 212.95, 0.9), q: aqq });
  const wl = toS(wellX + 44, ys - 52);
  marker(ctx, wl[0], wl[1], t, 216.4, 228.8, { label: 'pozo comunitario', dir: [1, -1], r: 0, ring: false, lead: 34, size: 32 });
  source(ctx, 'Revista Mexicana de Ciencias Geológicas', t, 205.4, 229.1);
  ctx.restore();
};

// ================================================================ 7 · El ciclo
const S7 = { id: 's7', a: 250.4, b: 285.6 };
S7.draw = function (ctx, t) {
  const A = env(t, S7.a, S7.b, 0.6, 0.5);
  ctx.save(); ctx.globalAlpha = A;
  const cx = 1040, cy = 560, R = 300;
  const ang = d => d * DEG;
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
  const segs = [
    [-90, -38, COL.ochre, 268.8, 1.0], [-38, 6, COL.ochre, 271.1, 0.7], [6, 46, COL.ochre, 271.7, 0.7],
    [46, 92, COL.ochre, 277.4, 0.5], [92, 136, COL.ochre, 277.6, 0.5], [136, 180, COL.ochre, 277.8, 0.5],
    [180, 270, COL.green, 282.8, 1.6],
  ];
  // empty ring + ticks
  const rp = tw(t, 250.5, 1.6, E.inOutCubic);
  ctx.save(); ctx.strokeStyle = rgba(COL.bone, 0.55); ctx.lineWidth = 2.4; ctx.setLineDash([3, 9]);
  ctx.beginPath(); ctx.arc(cx, cy, R, ang(-90), ang(-90 + 360 * rp)); ctx.stroke(); ctx.restore();
  ctx.save(); ctx.lineWidth = 2;
  for (let i = 0; i < 72; i++) { const a = ang(i * 5 - 90); if (i / 72 > rp) break; const r2 = R + (i % 6 ? 26 : 36); ctx.strokeStyle = rgba(COL.bone, i % 6 ? 0.3 : 0.7); ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * (R + 18), cy + Math.sin(a) * (R + 18)); ctx.lineTo(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2); ctx.stroke(); }
  ctx.restore();
  segs.forEach(([d0, d1, c, ts, du], i) => {
    const p = tw(t, ts, du, E.inOutCubic); if (p <= 0) return;
    ctx.save(); ctx.strokeStyle = rgba(c === COL.green ? COL.green : COL.ochreHi, 1); ctx.lineWidth = 7; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(cx, cy, R, ang(d0 + 3), ang(d0 + 3 + (d1 - d0 - 6) * p)); ctx.stroke(); ctx.restore();
    const pts = []; for (let k = 0; k <= 40; k++) { const a = ang(d0 + (d1 - d0) * k / 40); pts.push([cx + Math.cos(a) * R, cy + Math.sin(a) * R]); }
    flowParticles(ctx, pts, t, { color: c === COL.green ? COL.green : COL.ochreHi, speed: 70, gap: 16, size: 3.4, len: 9, head: p, spread: 14, seed: i * 10 });
    if (i === segs.length - 1 && p > 0.97) { const e = at(268); arrowHead(ctx, e[0], e[1], ang(0), 16, COL.green); }
  });
  nodes.forEach(n => {
    const [x, y] = at(n.d);
    marker(ctx, x, y, t, n.t, null, { label: n.label, dir: n.dir, r: 10, size: 32, lead: 38, color: n.d === -90 ? COL.bone : n.d === 92 ? COL.green : COL.ochreHi, textColor: COL.bone });
  });
  const hl = at(228);
  marker(ctx, hl[0], hl[1], t, 283.4, null, { label: 'cosecha', sub: 'regresa a la ciudad', subSize: 28, dir: [-1, -1], r: 0, ring: false, size: 32, color: COL.green, textColor: COL.green, lead: 44 });
  // 252.6 subsidence: up to 40 cm per year (gone before the cycle closes)
  if (t > 252.5 && t < 268.6) {
    const gx = 110, gy = 340, gw = 330;
    const sink = tw(t, 253.2, 2.6, E.inOutCubic);
    const a = tw(t, 252.7, 0.8) * (1 - tw(t, 267.6, 0.8));
    ctx.save(); ctx.globalAlpha *= a; ctx.lineCap = 'round';
    ctx.strokeStyle = rgba(COL.bone, 0.7); ctx.setLineDash([6, 8]); ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(gx, gy); ctx.lineTo(gx + gw, gy); ctx.stroke(); ctx.setLineDash([]);
    const d = 40 * sink;
    ctx.strokeStyle = rgba(COL.bone, 1); ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(gx, gy + d); ctx.lineTo(gx + gw, gy + d); ctx.stroke();
    for (let i = 0; i < 4; i++) { ctx.strokeStyle = rgba(COL.bone, 0.35); ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(gx, gy + d + 16 + i * 16); ctx.lineTo(gx + gw, gy + d + 16 + i * 16); ctx.stroke(); }
    ctx.strokeStyle = rgba(COL.ochreHi, 1); ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(gx + gw + 24, gy); ctx.lineTo(gx + gw + 24, gy + d - 6); ctx.stroke();
    if (d > 8) arrowHead(ctx, gx + gw + 24, gy + d, ang(90), 10, COL.ochreHi);
    ctx.restore();
    revealText(ctx, 'hasta 40 cm', gx, gy - 92, { size: 62, weight: 600, p: tw(t, 253.0, 0.9), alpha: a });
    smallCaps(ctx, 'al año se hunde en algunas zonas', gx + 2, gy - 46, t, 253.3, null, { size: 22, alpha: a });
  }
  // 268.8 the drainage loses slope: capacity 280 → 165 m³/s
  if (t > 268.6) {
    const bx = 1400, by = 84, bw = 300;
    const a = tw(t, 268.8, 0.7) * (1 - 0.55 * tw(t, 277.2, 1.0));
    const p1 = tw(t, 269.0, 0.9, E.outExpo), p2 = tw(t, 269.6, 1.6, E.inOutCubic);
    const sc = bw / 280, v2 = lerp(280, 165, p2);
    ctx.save(); ctx.globalAlpha *= a;
    font(ctx, 20, 700, 2.4); ctx.textAlign = 'left'; ctx.fillStyle = rgba(COL.bone, 1);
    ctx.fillText('1975', bx, by + 84);
    ctx.fillStyle = rgba(COL.bone, 0.9); ctx.fillRect(bx, by + 96, 280 * sc * p1, 22);
    ctx.fillStyle = rgba(COL.bone, 1); ctx.fillText('MEDIADOS DE LOS 2000', bx, by + 158);
    ctx.fillStyle = rgba(COL.ochreHi, 1); ctx.fillRect(bx, by + 170, v2 * sc * p1, 22);
    ctx.restore();
    smallCaps(ctx, 'capacidad del drenaje', bx, by + 24, t, 269.0, null, { size: 24, alpha: a });
    revealText(ctx, '280 m³/s', bx + 280 * sc + 16, by + 118, { size: 28, weight: 600, p: tw(t, 269.3, 0.8), alpha: a });
    revealText(ctx, `${Math.round(v2)} m³/s`, bx + v2 * sc + 16, by + 192, { size: 28, weight: 600, p: tw(t, 269.5, 0.8), alpha: a, color: COL.ochreHi });
  }
  source(ctx, 'N+, con datos del Instituto de Geología, UNAM', t, 252.6, 268.4);
  source(ctx, 'R. Domínguez, Instituto de Ingeniería, UNAM', t, 268.8, 277.2);
  ctx.restore();
};

// ================================================================ 8 · La zona metropolitana
const S8 = { id: 's8', a: 312.4, b: 329.6 };
function hullOf(circles, n = 48) {
  const pts = [];
  for (const [x, y, r] of circles) for (let i = 0; i < n; i++) { const a = i / n * TAU; pts.push([x + Math.cos(a) * r, y + Math.sin(a) * r]); }
  pts.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [], up = [];
  for (const p of pts) { while (lo.length >= 2 && cross(lo.at(-2), lo.at(-1), p) <= 0) lo.pop(); lo.push(p); }
  for (let i = pts.length - 1; i >= 0; i--) { const p = pts[i]; while (up.length >= 2 && cross(up.at(-2), up.at(-1), p) <= 0) up.pop(); up.push(p); }
  up.pop(); lo.pop(); return lo.concat(up);
}
function rayHull(hull, cx, cy, a) {
  const dx = Math.cos(a), dy = Math.sin(a); let best = 0;
  for (let i = 0; i < hull.length; i++) {
    const p = hull[i], q = hull[(i + 1) % hull.length], ex = q[0] - p[0], ey = q[1] - p[1];
    const D = dx * ey - dy * ex; if (Math.abs(D) < 1e-9) continue;
    const s = ((p[0] - cx) * ey - (p[1] - cy) * ex) / D, u = ((p[0] - cx) * dy - (p[1] - cy) * dx) / D;
    if (s > 0 && u >= -1e-6 && u <= 1 + 1e-6) best = Math.max(best, s);
  }
  return best;
}
const S8_GEO = (() => {
  const C = [1200, 585], R0 = 214;
  const M = [['Tula de Allende', [1010, 230], 900], ['Atitalaquia', [1262, 196], 1362], ['Atotonilco de Tula', [1250, 330], 1412]];
  const hull = hullOf([[C[0], C[1], R0], ...M.map(m => [m[1][0], m[1][1], 62])]);
  return { C, R0, M, hull };
})();
S8.draw = function (ctx, t) {
  const A = env(t, S8.a, S8.b, 0.8, 0.5);
  ctx.save(); ctx.globalAlpha = A;
  const { C, R0, M, hull } = S8_GEO;
  const zm = tw(t, 312.4, 1.4, E.inOutCubic), join = tw(t, 319.0, 1.8, E.inOutCubic);
  // the metropolitan zone: a circle that, in 2026, stretches to take in the three municipalities
  ctx.save(); ctx.strokeStyle = rgba(COL.bone, 1); ctx.lineWidth = 5; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.beginPath();
  if (join <= 0) ctx.arc(C[0], C[1], R0, -90 * DEG, -90 * DEG + TAU * zm);
  else {
    for (let i = 0; i <= 180; i++) {
      const a = -90 * DEG + i / 180 * TAU, r = lerp(R0, rayHull(hull, C[0], C[1], a), join);
      const x = C[0] + Math.cos(a) * r, y = C[1] + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath();
  }
  ctx.stroke(); ctx.restore();
  label(ctx, 'Zona Metropolitana', C[0], C[1] - 4, t, 312.9, null, { size: 32, align: 'center' });
  label(ctx, 'del Valle de México', C[0], C[1] + 40, t, 313.05, null, { size: 32, weight: 500, align: 'center' });
  // the three municipalities (labels sit outside the 2026 outline)
  M.forEach(([n, p, tx], i) => {
    const ti = 312.8 + i * 0.4, sc = tw(t, ti, 0.7, E.outBack), lp = tw(t, ti + 0.15, 0.7, E.outExpo);
    const c = mix(COL.bone, COL.ochreHi, join), right = tx > p[0];
    ring(ctx, p[0], p[1], 24 * sc, c, 1, 4);
    disc(ctx, p[0], p[1], 8 * sc, c);
    if (lp > 0) {
      const x0 = p[0] + (right ? 32 : -32), x1 = tx + (right ? -14 : 14);
      ctx.strokeStyle = rgba(COL.bone, 0.9); ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(x0, p[1]); ctx.lineTo(lerp(x0, x1, lp), p[1]); ctx.stroke();
    }
    label(ctx, n, tx, p[1] + 12, t, ti + 0.3, null, { size: 34, align: right ? 'left' : 'right' });
  });
  rotulo(ctx, ['2026: Tula, Atitalaquia y Atotonilco de Tula', 'entran a la Zona Metropolitana del Valle de México'], t, 319.2, 329.6, { size: 48 });
  source(ctx, 'Milenio', t, 312.4, 329.4);
  ctx.restore();
};

// ================================================================ Cierre (06:12.5) — texto simple
const S9 = { id: 's9_cierre', a: 372.5, b: 380.96 };
S9.draw = function (ctx, t) {
  const q = tw(t, 379.6, 1.2, E.inOutSine);
  revealText(ctx, 'Valle del Mezquital, Hidalgo. 2026.', W / 2, H / 2 + 20, { size: 58, weight: 500, ls: 1, align: 'center', p: tw(t, 372.7, 1.6, E.outExpo), q: 0, alpha: 1 - q });
};

const SEQS = [S1, S2, S3, S4, S5, S6, S7, S8, S9];
