'use strict';
const Q = new URLSearchParams(location.search);
const DPR = +(Q.get('dpr') || 1);
const BG = Q.get('bg');
const cv = document.getElementById('c');
cv.width = W * DPR; cv.height = H * DPR; cv.style.width = W + 'px'; cv.style.height = H + 'px';
const ctx = cv.getContext('2d');
const BASE = ctx;   // terrain goes straight here (no halo)
// offscreen layer for terrain (needs its own alpha for occlusion + vignette)
const tcv = document.createElement('canvas'); tcv.width = cv.width; tcv.height = cv.height;
const tctx = tcv.getContext('2d');
// graphics layer: everything is drawn here, then composited with a soft dark halo for contrast over footage
const gcv = document.createElement('canvas'); gcv.width = cv.width; gcv.height = cv.height;
const gctx = gcv.getContext('2d');
const HALO = Q.get('halo') !== '0';
window.READY = (async () => {
  await loadWorld();
  for (const w of [400, 500, 600, 700, 800]) await document.fonts.load(`${w} 40px Montserrat`, 'Aá0≈³ñ');
  return true;
})();
window.renderAt = function (t) {
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height);
  if (BG) { ctx.fillStyle = BG === '1' ? '#0b0e10' : '#' + BG; ctx.fillRect(0, 0, cv.width, cv.height); }
  gctx.setTransform(1, 0, 0, 1, 0, 0); gctx.clearRect(0, 0, gcv.width, gcv.height);
  gctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  for (const s of SEQS) if (t >= s.a - 0.001 && t <= s.b + 0.001) s.draw(gctx, t, s);
  // shadow-only passes (image drawn off-canvas, shadow offset back into place), then the graphics
  if (HALO) {
    const off = cv.width * 2;
    for (const [blur, a] of [[2 * DPR, 0.6], [9 * DPR, 0.45], [34 * DPR, 0.32]]) {
      ctx.save(); ctx.shadowColor = `rgba(0,0,0,${a})`; ctx.shadowBlur = blur; ctx.shadowOffsetX = off;
      ctx.drawImage(gcv, -off, 0); ctx.restore();
    }
  }
  ctx.drawImage(gcv, 0, 0);
  return true;
};
