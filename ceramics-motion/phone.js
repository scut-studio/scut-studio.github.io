/* Sanat Ceramics, phone/touch version: native scroll only, no WebGL, no canvas.
   Keyed turntable frames (24 webp per vessel) are swapped under the finger; one intro turn when a section is seen. */
(() => {
'use strict';
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const N = 24, vessels = [];
const row = document.getElementById('p-row');
const st0 = document.getElementById('stage'); if (st0) st0.remove();
/* one h1: the desktop #brand left with #stage, so the phone brand becomes the h1 */
const pb = document.getElementById('p-brand'); if (pb) { const h1 = document.createElement('h1'); h1.className = pb.className; h1.innerHTML = pb.innerHTML; pb.replaceWith(h1); }
/* row stills */
let pending = $$('img[data-src]', row).length;
row.classList.add('in');

/* product sections: room plate laid out like object-fit:cover with 1.05 overscan, centred at 61% */
function placeVessel(v) {
  const h = parseFloat(v.style.height), w = h * (v.naturalWidth / (v.naturalHeight || 1));
  v.style.width = w + 'px'; v.style.left = (+v.dataset.cx - w / 2) + 'px';
}
function layoutSection(sec) {
  const st = $$('.p-stage', sec)[0], W = st.clientWidth, Hs = st.clientHeight, h = +sec.dataset.h;
  const sc = Math.max(W / 1024, Hs / 688) * 1.05, ox = (W - 1024 * sc) * .61, oy = (Hs - 688 * sc) * .5;
  const room = $$('.room', sec)[0]; room.style.width = 1024 * sc + 'px'; room.style.height = 688 * sc + 'px'; room.style.left = ox + 'px'; room.style.top = oy + 'px';
  const v = $$('.vessel', sec)[0], vh = 213 * sc * (h / 377), cx = ox + 627 * sc, b = oy + 496 * sc;
  v.style.height = vh + 'px'; v.dataset.cx = cx; v.style.top = (b - vh) + 'px';
  if (v.naturalWidth) placeVessel(v);
  const sh = $$('.shadow', sec)[0], w = vh * (v.naturalWidth / (v.naturalHeight || 1));
  sh.style.width = w * .88 + 'px'; sh.style.height = w * .1 + 'px'; sh.style.left = cx - w * .44 + 'px'; sh.style.top = b - w * .05 + 'px';
}

$$('.p-prod').forEach(sec => {
  const v = $$('.vessel', sec)[0], key = v.dataset.k, state = { f: 0, imgs: [], loaded: false, el: v, sec, key, cur: 0 };
  vessels.push(state);
  const room = $$('.room', sec)[0];
  v.addEventListener('load', () => { layoutSection(sec); });
  room.addEventListener('load', () => layoutSection(sec));
  state.init = () => { if (state.inited) return; state.inited = true; room.src = room.dataset.src; v.src = v.dataset.src; };
  state.set = f => { f = ((Math.round(f) % N) + N) % N; if (f !== state.cur) { state.cur = f; v.src = `phone/${key}-${String(f).padStart(2, '0')}.webp`; } };
  state.preload = () => { if (state.loaded) return; state.loaded = true; for (let i = 0; i < N; i++) { const im = new Image(); im.src = `phone/${key}-${String(i).padStart(2, '0')}.webp`; state.imgs.push(im); } };
  /* swipe to spin */
  let down = null;
  v.addEventListener('pointerdown', e => { state.userTouched = true; state.preload(); down = { x: e.clientX, f: state.f }; v.setPointerCapture(e.pointerId); });
  v.addEventListener('pointermove', e => { if (!down) return; state.f = down.f - (e.clientX - down.x) / 14; state.set(state.f); });
  const up = () => { down = null; }; v.addEventListener('pointerup', up); v.addEventListener('pointercancel', up);
  v.addEventListener('contextmenu', e => e.preventDefault());
});
addEventListener('resize', () => $$('.p-prod').forEach(layoutSection));

/* one intro turn per vessel when it comes into view */
const spin = s => {
  if (reduce || s.spun) return; s.spun = true; s.preload();
  const t0 = performance.now() + 500, D = 1800;
  const step = now => {
    if (s.userTouched) return;
    const k = Math.min(1, (now - t0) / D);
    if (k > 0) { const e = -(Math.cos(Math.PI * k) - 1) / 2; s.f = e * N; s.set(s.f); }
    if (k < 1) requestAnimationFrame(step); else { s.f = 0; s.set(0); }
  };
  requestAnimationFrame(step);
};
const near = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { const s = vessels.find(s => s.sec === e.target); s.init(); s.preload(); } }), { rootMargin: '60% 0px' });
const seen = new IntersectionObserver(es => es.forEach(e => {
  if (e.isIntersecting) { e.target.classList.add('in'); const s = vessels.find(x => x.sec === e.target); setTimeout(() => spin(s), 200); seen.unobserve(e.target); }
}), { threshold: .45 });
vessels.forEach(s => { near.observe(s.sec); seen.observe(s.sec); });
if (reduce) $$('.p-prod').forEach(s => s.classList.add('in'));
})();
