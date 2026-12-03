'use strict';
const Q = new URLSearchParams(location.search);
const DPR = +(Q.get('dpr') || 1);
const BG = Q.get('bg');
const cv = document.getElementById('c');
cv.width = W * DPR; cv.height = H * DPR; cv.style.width = W + 'px'; cv.style.height = H + 'px';
const ctx = cv.getContext('2d');
// offscreen layer for terrain (needs its own alpha for occlusion + vignette)
const tcv = document.createElement('canvas'); tcv.width = cv.width; tcv.height = cv.height;
const tctx = tcv.getContext('2d');
window.READY = (async () => {
  await loadWorld();
  for (const w of [300, 400, 500, 600, 700]) await document.fonts.load(`${w} 40px Montserrat`, 'Aá0≈³ñ');
  return true;
})();
window.renderAt = function (t) {
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height);
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  if (BG) { ctx.fillStyle = '#0b0e10'; ctx.fillRect(0, 0, W, H); }
  for (const s of SEQS) if (t >= s.a - 0.001 && t <= s.b + 0.001) s.draw(ctx, t, s);
  return true;
};
