// Valle del Mezquital — motor de motion graphics (Canvas 2D, determinista por tiempo).
// Todo se dibuja en coordenadas lógicas 1920×1080; el lienzo real puede ser 2× (4K).
'use strict';
const W = 1920, H = 1080;
const COL = {
  bone: [238, 233, 223],
  ochre: [184, 132, 48],      // agua residual (ocre oscuro)
  ochreHi: [214, 160, 74],
  blue: [142, 208, 228],      // agua tratada (azul claro)
  green: [146, 184, 104],     // riego
  red: [226, 74, 62],         // solo los 7 pozos
  lake: [92, 128, 148],       // agua de los antiguos lagos
  ink: [10, 13, 15],
};
const rgba = (c, a = 1) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
const inv = (a, b, x) => clamp((x - a) / (b - a));
const fract = x => x - Math.floor(x);
const E = {
  lin: t => t,
  outExpo: t => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t)),
  inExpo: t => (t <= 0 ? 0 : Math.pow(2, 10 * t - 10)),
  inOutExpo: t => (t <= 0 ? 0 : t >= 1 ? 1 : t < 0.5 ? Math.pow(2, 20 * t - 10) / 2 : (2 - Math.pow(2, -20 * t + 10)) / 2),
  outCubic: t => 1 - Math.pow(1 - t, 3),
  inCubic: t => t * t * t,
  inOutCubic: t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  inOutSine: t => -(Math.cos(Math.PI * t) - 1) / 2,
  outQuint: t => 1 - Math.pow(1 - t, 5),
  outBack: t => { const c1 = 1.5, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); },
};
// progress of a tween that starts at time a and lasts d seconds
const tw = (t, a, d, ease = E.outExpo) => ease(inv(a, a + d, t));
// in/out envelope: 0 before a, rises over din, holds, falls over dout ending at b
const env = (t, a, b, din = 0.6, dout = 0.5, ein = E.outCubic, eout = E.inCubic) =>
  Math.min(ein(inv(a, a + din, t)), 1 - eout(inv(b - dout, b, t)));
// keyframes: [[time, value, easeIntoThisKey?], ...] — numbers or arrays of numbers
function kf(t, keys) {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    const [t1, v1, e = E.inOutCubic] = keys[i];
    const [t0, v0] = keys[i - 1];
    if (t <= t1) {
      const p = e(inv(t0, t1, t));
      return Array.isArray(v0) ? v0.map((x, j) => lerp(x, v1[j], p)) : lerp(v0, v1, p);
    }
  }
  return keys[keys.length - 1][1];
}
// deterministic hash noise
function hash(n) { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); }

// ---------------------------------------------------------------- geography
const merc = (lon, lat) => { const s = Math.sin(lat * Math.PI / 180); return [(lon + 180) / 360, 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)]; };
const latOf = wy => Math.atan(Math.sinh(Math.PI * (1 - 2 * wy))) * 180 / Math.PI;
const EARTH = 40075016.686;

class Grid {
  constructor(meta, elev, bits = null, glow = null) {
    Object.assign(this, meta); this.elev = elev; this.bits = bits; this.glow = glow;
  }
  inside(wx, wy) {
    const x = (wx - this.x0) / this.cell, y = (wy - this.y0) / this.cell;
    return x >= 1 && y >= 1 && x < this.w - 2 && y < this.h - 2;
  }
  // bilinear elevation; writes mask bits/glow (nearest) into out
  sample(wx, wy, out) {
    const x = (wx - this.x0) / this.cell - 0.5, y = (wy - this.y0) / this.cell - 0.5;
    const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
    const w = this.w, e = this.elev, i = iy * w + ix;
    const h = (e[i] * (1 - fx) + e[i + 1] * fx) * (1 - fy) + (e[i + w] * (1 - fx) + e[i + w + 1] * fx) * fy;
    if (out) {
      const j = Math.round(y) * w + Math.round(x);
      out.bits = this.bits ? this.bits[j] : 0;
      out.glow = this.glow ? this.glow[j] / 255 : 0;
    }
    return h;
  }
}

// ---------------------------------------------------------------- camera
class Camera {
  constructor(o) { Object.assign(this, { x: 0.22, y: 0.44, s: 4e5, pitch: 0, yaw: 0, exag: 1, base: 0, dist: 2600, cx: W / 2, cy: H / 2 }, o); this.update(); }
  set(o) { Object.assign(this, o); this.update(); return this; }
  update() {
    this.cp = Math.cos(this.pitch); this.sp = Math.sin(this.pitch);
    this.cy_ = Math.cos(this.yaw); this.sy_ = Math.sin(this.yaw);
    this.hs = this.s / (EARTH * Math.cos(latOf(this.y) * Math.PI / 180)) * this.exag;
  }
  project(wx, wy, h, out) {
    const X = (wx - this.x) * this.s, Y = (wy - this.y) * this.s;
    const xr = X * this.cy_ - Y * this.sy_, yr = X * this.sy_ + Y * this.cy_;
    const Z = (h - this.base) * this.hs;
    const yp = yr * this.cp - Z * this.sp, zp = yr * this.sp + Z * this.cp;
    const f = this.dist / Math.max(60, this.dist - zp);
    out[0] = this.cx + xr * f; out[1] = this.cy + yp * f; out[2] = f;
    return out;
  }
  // ground point (h = base) under a screen point; null beyond the horizon
  unproject(sx, sy) {
    const u = sy - this.cy, d = this.dist;
    const den = d * this.cp + u * this.sp;
    if (den <= 1e-6) return null;
    const yr = u * d / den, f = d / (d - yr * this.sp), xr = (sx - this.cx) / f;
    const X = xr * this.cy_ + yr * this.sy_, Y = -xr * this.sy_ + yr * this.cy_;
    return [this.x + X / this.s, this.y + Y / this.s];
  }
}

// ---------------------------------------------------------------- terrain (ridgelines)
// Lines of constant latitude, anchored to the ground, LOD cross-faded by powers of two.
// opts.style(s) sets s.k (style index, -1 = gap) and may modify s.h (e.g. water surface).
function drawTerrain(ctx, cam, grids, opts) {
  const styles = opts.styles;
  const spacingPx = opts.spacing || 7;
  const P = [0, 0, 0];
  // ground bounds from screen corners (with margin)
  const pts = [];
  const m = 140;
  for (const sx of [-m, W / 2, W + m]) for (const sy of [opts.top ?? -m, H / 2, H + m]) {
    const g = cam.unproject(sx, sy); if (g) pts.push(g);
  }
  if (opts.horizonY != null || pts.length < 9) {
    // clamp the far edge when looking near the horizon
    const g = cam.unproject(W / 2, opts.horizonY ?? 40); if (g) for (const sx of [-m, W + m]) { const g2 = cam.unproject(sx, opts.horizonY ?? 40); if (g2) pts.push(g2); }
  }
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const [x, y] of pts) { minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y); }
  if (opts.bounds) { const b = opts.bounds; minX = Math.max(minX, b[0]); minY = Math.max(minY, b[1]); maxX = Math.min(maxX, b[2]); maxY = Math.min(maxY, b[3]); }
  // extra rows below the screen so tall terrain rising from below is drawn
  maxY += (maxY - minY) * 0.08;
  const stepW = spacingPx / (cam.s * Math.max(cam.cp, 0.3));
  const unit = 1 / 2 ** 26;
  const lg = Math.log2(stepW / unit), Lf = Math.floor(lg), frac = lg - Lf;
  const step = unit * 2 ** Lf;
  const sampleW = (opts.sampleSpacing || 3.2) / cam.s;
  const i0 = Math.floor(minY / step), i1 = Math.ceil(maxY / step);
  const s = { h: 0, bits: 0, glow: 0, wx: 0, wy: 0, k: -1 };
  const nx = Math.min(4000, Math.ceil((maxX - minX) / sampleW) + 1);
  const xs = new Float32Array(nx), ys = new Float32Array(nx), bs = new Float32Array(nx), ks = new Int8Array(nx), fs = new Float32Array(nx);
  const hBase = opts.hBase ?? cam.base;
  const lineW = opts.lineWidth || 1.15;
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  for (let i = i0; i <= i1; i++) {
    const wy = i * step;
    const odd = (i & 1) !== 0;
    const la = odd ? 1 - frac : 1;
    if (la < 0.02) continue;
    let any = false;
    for (let j = 0; j < nx; j++) {
      const wx = minX + j * sampleW;
      let g = null;
      for (const gr of grids) if (gr.inside(wx, wy)) { g = gr; break; }
      if (!g) { ks[j] = -1; continue; }
      s.wx = wx; s.wy = wy; s.h = g.sample(wx, wy, s); s.grid = g;
      opts.style(s);
      ks[j] = s.k;
      if (s.k < 0) continue;
      cam.project(wx, wy, s.h, P); xs[j] = P[0]; ys[j] = P[1]; fs[j] = P[2];
      cam.project(wx, wy, Math.min(s.h, hBase), P); bs[j] = P[1] + 2;
      any = true;
    }
    if (!any) continue;
    // depth fade for far rows
    const mid = Math.floor(nx / 2);
    const depthA = opts.depthFade ? clamp((fs[mid] - opts.depthFade[0]) / (opts.depthFade[1] - opts.depthFade[0])) : 1;
    const A = la * depthA * (opts.alpha ?? 1);
    if (A < 0.01) continue;
    // occlusion: erase what lies behind, run by run
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillStyle = `rgba(0,0,0,${Math.min(1, A * 1.2)})`;
    let j = 0;
    while (j < nx) {
      while (j < nx && ks[j] < 0) j++;
      if (j >= nx) break;
      const a = j; while (j < nx && ks[j] >= 0) j++;
      const b = j - 1; if (b - a < 1) continue;
      ctx.beginPath(); ctx.moveTo(xs[a], ys[a]);
      for (let q = a + 1; q <= b; q++) ctx.lineTo(xs[q], ys[q]);
      for (let q = b; q >= a; q--) ctx.lineTo(xs[q], bs[q]);
      ctx.closePath(); ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
    // strokes, one path per style run
    j = 0;
    while (j < nx) {
      while (j < nx && ks[j] < 0) j++;
      if (j >= nx) break;
      const k = ks[j], a = j;
      while (j < nx && ks[j] === k) j++;
      const b = Math.min(nx - 1, j < nx && ks[j] >= 0 ? j : j - 1);
      if (b - a < 1) continue;
      const st = styles[k];
      if (!st || st.a <= 0) continue;
      ctx.strokeStyle = rgba(st.c, st.a * A);
      ctx.lineWidth = (st.w || lineW) * (opts.widthByDepth ? clamp(fs[a], 0.6, 1.6) : 1);
      ctx.beginPath(); ctx.moveTo(xs[a], ys[a]);
      for (let q = a + 1; q <= b; q++) ctx.lineTo(xs[q], ys[q]);
      ctx.stroke();
    }
  }
  ctx.globalCompositeOperation = 'source-over';
}

// elevation lookup through the grid stack (for draping)
function elevAt(grids, wx, wy) { for (const g of grids) if (g.inside(wx, wy)) return g.sample(wx, wy, null); return 0; }

// ---------------------------------------------------------------- vector helpers
// project a world polyline draped on the terrain; returns screen points
function drape(cam, grids, pts, lift = 0, hFixed = null) {
  const P = [0, 0, 0], out = [];
  for (const p of pts) {
    const h = hFixed != null ? hFixed : elevAt(grids, p[0], p[1]) + lift;
    cam.project(p[0], p[1], h, P); out.push([P[0], P[1], P[2]]);
  }
  return out;
}
function densify(pts, maxStep) {
  const out = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i];
    const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / maxStep));
    for (let k = 1; k <= n; k++) out.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n, ...(b.length > 2 ? [b[2]] : [])]);
  }
  return out;
}
function pathLen(pts) { let L = 0; for (let i = 1; i < pts.length; i++) L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); return L; }
// stroke a screen-space polyline up to fraction p (draw-on), optional start fraction p0
function strokePartial(ctx, pts, p, p0 = 0, close = false) {
  if (p <= 0 || pts.length < 2) return null;
  const L = pathLen(pts) + (close ? Math.hypot(pts[0][0] - pts.at(-1)[0], pts[0][1] - pts.at(-1)[1]) : 0);
  const a = L * p0, b = L * Math.min(1, p);
  const seq = close ? [...pts, pts[0]] : pts;
  let acc = 0, started = false, tip = null;
  ctx.beginPath();
  for (let i = 1; i < seq.length; i++) {
    const s0 = seq[i - 1], s1 = seq[i], l = Math.hypot(s1[0] - s0[0], s1[1] - s0[1]);
    if (acc + l >= a && acc <= b) {
      const ta = clamp((a - acc) / (l || 1)), tb = clamp((b - acc) / (l || 1));
      const pa = [lerp(s0[0], s1[0], ta), lerp(s0[1], s1[1], ta)], pb = [lerp(s0[0], s1[0], tb), lerp(s0[1], s1[1], tb)];
      if (!started) { ctx.moveTo(pa[0], pa[1]); started = true; }
      ctx.lineTo(pb[0], pb[1]); tip = pb;
    }
    acc += l;
    if (acc > b) break;
  }
  ctx.stroke();
  return tip;
}
// point at fraction u along a polyline (screen or world)
function along(pts, u, cum) {
  if (!cum) { cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); }
  const L = cum.at(-1), d = clamp(u) * L;
  let lo = 0, hi = cum.length - 1;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (cum[mid] < d) lo = mid; else hi = mid; }
  const l = cum[hi] - cum[lo] || 1, f = (d - cum[lo]) / l;
  return [lerp(pts[lo][0], pts[hi][0], f), lerp(pts[lo][1], pts[hi][1], f), Math.atan2(pts[hi][1] - pts[lo][1], pts[hi][0] - pts[lo][0])];
}
function cumLen(pts) { const c = [0]; for (let i = 1; i < pts.length; i++) c.push(c[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); return c; }

// particles streaming along a screen polyline
function flowParticles(ctx, pts, t, o) {
  const cum = cumLen(pts), L = cum.at(-1); if (L < 2) return;
  const n = o.n || Math.round(L / (o.gap || 14));
  const speed = o.speed || 120; // px/s
  for (let i = 0; i < n; i++) {
    const r = hash(i + (o.seed || 0));
    let u = fract(r + t * speed / L * (0.75 + 0.5 * hash(i * 7.3 + 1)));
    if (o.range) { if (u < o.range[0] || u > o.range[1]) continue; }
    if (o.head != null && u > o.head) continue;
    const [x, y, ang] = along(pts, u, cum);
    const off = (hash(i * 3.1 + 5) - 0.5) * (o.spread || 0);
    const px = x - Math.sin(ang) * off, py = y + Math.cos(ang) * off;
    const fade = Math.min(1, u * 8, (1 - u) * 8) * (o.alpha ?? 1);
    const len = o.len ?? 7;
    ctx.strokeStyle = rgba(o.color || COL.ochre, fade);
    ctx.lineWidth = o.size || 2.2; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(px - Math.cos(ang) * len, py - Math.sin(ang) * len); ctx.lineTo(px, py); ctx.stroke();
  }
}
function arrowHead(ctx, x, y, ang, size, color, a = 1) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
  ctx.fillStyle = rgba(color, a);
  ctx.beginPath(); ctx.moveTo(size, 0); ctx.lineTo(-size * 0.7, -size * 0.62); ctx.lineTo(-size * 0.35, 0); ctx.lineTo(-size * 0.7, size * 0.62); ctx.closePath(); ctx.fill();
  ctx.restore();
}
// quadratic arc between two screen points, bulging by k (fraction of length) to the left
function arcPts(a, b, k = 0.25, n = 64) {
  const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, dx = b[0] - a[0], dy = b[1] - a[1];
  const cx = mx - dy * k, cy = my + dx * k, out = [];
  for (let i = 0; i <= n; i++) { const u = i / n; out.push([(1 - u) * (1 - u) * a[0] + 2 * (1 - u) * u * cx + u * u * b[0], (1 - u) * (1 - u) * a[1] + 2 * (1 - u) * u * cy + u * u * b[1]]); }
  return out;
}

// ---------------------------------------------------------------- typography
const FONT = 'Montserrat';
function font(ctx, size, weight = 400, ls = 0) {
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.letterSpacing = `${ls}px`;
  ctx.fontKerning = 'normal';
  ctx.fontVariantNumeric = 'tabular-nums';
}
function textW(ctx, str, size, weight, ls) { font(ctx, size, weight, ls); return ctx.measureText(str).width; }
// mask reveal: the line rises from behind a hard edge. p in [0,1] = entrance, q in [0,1] = exit
function revealText(ctx, str, x, y, o) {
  const size = o.size || 24, weight = o.weight || 400, ls = o.ls ?? 0;
  const p = o.p ?? 1, q = o.q ?? 0;
  if (p <= 0 || q >= 1) return 0;
  font(ctx, size, weight, ls);
  ctx.textAlign = o.align || 'left'; ctx.textBaseline = 'alphabetic';
  const w = ctx.measureText(str).width;
  const lh = size * 1.25;
  const x0 = o.align === 'center' ? x - w / 2 : o.align === 'right' ? x - w : x;
  ctx.save();
  ctx.beginPath(); ctx.rect(x0 - size, y - size * 1.05, w + size * 2, size * 1.42); ctx.clip();
  const dy = (1 - p) * lh - q * lh * 0.9;
  if (o.shadow) { ctx.shadowColor = 'rgba(0,0,0,0.55)'; ctx.shadowBlur = o.shadow; }
  ctx.fillStyle = rgba(o.color || COL.bone, (o.alpha ?? 1) * (1 - q * 0.6));
  ctx.fillText(str, x, y + dy);
  ctx.restore();
  return w;
}
// several lines with stagger
function revealLines(ctx, lines, x, y, t, tin, tout, o) {
  const lh = o.lh || (o.size || 24) * 1.3, st = o.stagger ?? 0.09, din = o.din || 0.9, dout = o.dout || 0.45;
  lines.forEach((ln, i) => {
    const p = tw(t, tin + i * st, din, E.outExpo);
    const q = tout != null ? tw(t, tout + i * st * 0.5, dout, E.inCubic) : 0;
    const spec = typeof ln === 'string' ? { s: ln } : ln;
    revealText(ctx, spec.s, x, y + i * lh, { ...o, ...spec.o, p, q });
  });
}
const fmt = n => Math.round(n).toLocaleString('en-US');

// small source line, bottom-left (regla 2 del guion)
function source(ctx, str, t, tin, tout) {
  const a = env(t, tin, tout, 0.5, 0.4);
  if (a <= 0) return;
  const p = tw(t, tin, 0.9);
  ctx.save();
  ctx.globalAlpha = a;
  ctx.strokeStyle = rgba(COL.bone, 0.55); ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(96, H - 66); ctx.lineTo(96 + 18 * p, H - 66); ctx.stroke();
  font(ctx, 15, 500, 1.6); ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillStyle = rgba(COL.bone, 0.5); ctx.fillText('FUENTE', 124, H - 66);
  const fw = ctx.measureText('FUENTE').width;
  font(ctx, 16, 400, 0.2); ctx.fillStyle = rgba(COL.bone, 0.78);
  ctx.fillText(str, 124 + fw + 12 + (1 - p) * 10, H - 66);
  ctx.restore();
}
// movement title (one per movement), lower-left, big and light
function rotulo(ctx, lines, t, tin, tout, o = {}) {
  const size = o.size || 50, x = o.x ?? 96, y0 = o.y ?? (H - 150 - (lines.length - 1) * size * 1.22);
  const a = env(t, tin, tout, 0.3, 0.5);
  if (a <= 0) return;
  ctx.save();
  // hairline that sweeps in above the text
  const p = tw(t, tin, 1.1, E.outExpo), q = tw(t, tout - 0.6, 0.5, E.inCubic);
  ctx.strokeStyle = rgba(o.accent || COL.bone, 0.85 * (1 - q)); ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(x, y0 - size * 1.15); ctx.lineTo(x + 72 * p, y0 - size * 1.15); ctx.stroke();
  revealLines(ctx, lines, x, y0, t, tin + 0.12, tout - 0.55, { size, weight: o.weight || 300, ls: -0.5, lh: size * 1.22, stagger: 0.1, shadow: 24 });
  ctx.restore();
}
// labelled marker anchored to a screen point
function marker(ctx, x, y, t, tin, tout, o = {}) {
  const p = tw(t, tin, 0.7, E.outBack), q = tout != null ? tw(t, tout, 0.4, E.inCubic) : 0;
  if (p <= 0 || q >= 1) return;
  const c = o.color || COL.bone, r = (o.r || 5) * p * (1 - q);
  ctx.save();
  ctx.fillStyle = rgba(c, 1 - q);
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  if (o.ring !== false) {
    const rp = tw(t, tin, 1.6, E.outCubic);
    ctx.strokeStyle = rgba(c, (1 - rp) * 0.8 * (1 - q)); ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(x, y, (o.r || 5) + 26 * rp, 0, Math.PI * 2); ctx.stroke();
  }
  if (o.label) {
    const dir = o.dir || [1, -1];
    const lp = tw(t, tin + 0.15, 0.7, E.outExpo);
    const lx = x + dir[0] * (o.lead || 46) * lp, ly = y + dir[1] * (o.lead || 46) * lp;
    ctx.strokeStyle = rgba(c, 0.7 * (1 - q)); ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(x + dir[0] * r * 1.6, y + dir[1] * r * 1.6); ctx.lineTo(lx, ly); ctx.lineTo(lx + dir[0] * 14 * lp, ly); ctx.stroke();
    const tx = lx + dir[0] * 24, align = dir[0] > 0 ? 'left' : 'right';
    revealText(ctx, o.label, tx, ly + (o.size || 17) * 0.36, { size: o.size || 17, weight: 600, ls: (o.size || 17) * 0.16, align, p: tw(t, tin + 0.3, 0.8), q, shadow: 14, color: o.textColor || COL.bone });
    if (o.sub) revealText(ctx, o.sub, tx, ly + (o.size || 17) * 0.36 + 26, { size: 16, weight: 400, ls: 0.4, align, p: tw(t, tin + 0.42, 0.8), q, shadow: 14, alpha: 0.78 });
  }
  ctx.restore();
}
// generic fade wrapper for a whole sequence (entrance/exit of the layer)
function withAlpha(ctx, a, fn) { if (a <= 0) return; ctx.save(); ctx.globalAlpha = a; fn(); ctx.restore(); }
