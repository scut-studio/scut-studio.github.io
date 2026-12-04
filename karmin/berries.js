/* Berry flock (desktop only). Real Pexels berry photos, cut out locally (see ASSETS.md), drawn as flat sprites on one 2D canvas.
   Depth = size + blur + parallax + lag. The flock follows the scroll through the hero and sections 01, 02, 03 to the footer.
   Modes: normal | ?rec=1 (8 s phone loop, hook window.__rec) | ?snap=1 (transparent stills, hook window.__snap). */
const Q = new URLSearchParams(location.search), SNAP = Q.get('snap') === '1', REC = Q.get('rec') === '1' || SNAP;
const TAU = Math.PI * 2, LOOP = 8;
const w = c => REC ? Math.max(1, Math.round(c * LOOP / TAU)) * TAU / LOOP : c;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

const canvas = document.getElementById('flock'), ctx = canvas.getContext('2d');
const MOB = innerWidth < 760;
let DPR = Math.min(devicePixelRatio || 1, 1.5), W = 1, H = 1, U = 1;
function resize() { W = innerWidth; H = innerHeight; canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR); U = (MOB ? Math.min(H, W * 1.6) * .75 : H) / 100; }
addEventListener('resize', resize); resize();

/* seeded random, so every load (and the phone recorder) gets the same flock */
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

const FILES = ['strawA', 'strawB', 'strawC', 'strawPile', 'cherry', 'blackberry', 'raspberry', 'blue1', 'blue2', 'blue3', 'blue4'];
/* the flock: [sprite, depth z (1 = nearest), size (longest side, vh at z=1), hero x, hero y (viewport fractions, hand placed), rotation deg] */
const FLOCK = [
  ['strawB', .95, 40, .07, .82, -22], ['strawPile', .9, 42, .5, 1.04, 4], ['raspberry', .92, 27, .93, .2, 14], ['blackberry', .9, 30, .92, .93, -10],
  ['cherry', .88, 30, .035, .4, 24], ['strawA', .85, 30, .27, .93, 30], ['cherry', .7, 19, .73, .11, -30], ['strawC', .7, 16, .13, .1, 18],
  ['raspberry', .72, 18, .68, .98, -14], ['blue1', .75, 12, .9, .5, 0], ['blue2', .72, 11, .12, .6, 40], ['strawB', .66, 18, .37, .02, 160],
  ['blackberry', .6, 15, .56, .62, 8], ['blue3', .55, 9, .22, .5, 20], ['blue4', .45, 8, .97, .73, -20], ['strawC', .42, 10, .5, .06, -40],
  ['blue1', .4, 7.5, .17, .27, 0], ['raspberry', .36, 9, .965, .34, 30], ['blue2', .34, 7, .4, .74, 0], ['cherry', .3, 10, .63, .8, 10]
];
/* phone hero composition (portrait): text sits at the top and bottom of the screen, berries fill the middle band and the corners */
const HERO_M = [[.04, .78], [.52, 1.0], [.96, .08], [.94, .88], [.04, .5], [.2, .95], [.8, .03], [.12, .045], [.7, .96], [.88, .45], [.08, .66], [.4, .02], [.78, .58], [.3, .44], [.95, .68], [.62, .05], [.18, .33], [.84, .3], [.4, .8], [.64, .72]];

/* text rectangles (viewport fractions) the berries stay off, per stop: hero, 01, 02, 03, footer. Measured from the live DOM, so copy edits never break the layout. */
function measure() {
  return [...document.querySelectorAll('main>section')].map(sec => {
    const t = sec.getBoundingClientRect().top;
    return [...sec.querySelectorAll('h1,.num,.text,.hero__side,.cta,.brand,.cols,.demo')].map(e => { const r = e.getBoundingClientRect(); return [r.left / W, (r.top - t) / H, r.right / W, (r.bottom - t) / H]; });
  });
}
const STOPS = 5;
const inRect = (x, y, r, mx, my) => x > r[0] - mx && x < r[2] + mx && y > r[1] - my && y < r[3] + my;

/* keyframes per berry: stop 0 = hero composition, stops 1..4 = seeded spots outside the text rectangles; footer = one heap (desktop) */
const items = [];
/* phone: the 9:16 art is cover-cropped on narrower screens, so keep x off the outer 10% */
const sx = x => .5 + (x - .5) * .8;
/* phone text zones (real 390x844 layout; the 720x1280 recorder wraps text differently, so these are fixed, not measured) */
const AV_M = [[[0, .12, 1, .3], [.08, .6, .94, .88]], [[.5, .08, 1, .28], [0, .45, 1, .94]], [[0, .1, 1, .6]], [[0, .5, 1, .94]], [[0, .1, 1, .34], [0, .72, 1, 1]]];
function build() {
  const AV = MOB ? AV_M : measure();
  FLOCK.forEach((f, n) => {
    const [name, z, size, hx, hy, rot] = f;
    const it = { name, z, size: size * (MOB ? .8 : 1), rot, ph: rnd() * TAU, ph2: rnd() * TAU, spin: (rnd() - .5) * 8, arc: (rnd() - .5) * .5, flip: rnd() < .5 ? -1 : 1, pts: [], born: .25 + n * .06 + rnd() * .35 };
    it.pts.push(MOB ? { x: sx(HERO_M[n][0]), y: HERO_M[n][1] } : { x: hx, y: hy });
    for (let s = 1; s < STOPS; s++) {
      let x, y, tries = 0, ok;
      const near = z > .62;           // near berries hug the edges, far ones float anywhere
      do {
        x = near ? (rnd() < .5 ? rnd() * .3 : .7 + rnd() * .3) : rnd(); y = .05 + rnd() * .92;
        if (MOB) { x = sx(rnd()); y = near ? (rnd() < .5 ? rnd() * .28 : .72 + rnd() * .3) : rnd(); }
        const ext = it.size * U * (.82 + z * .2) * .5;          // half the sprite's longest side in px
        ok = !(AV[s] || []).some(r => inRect(x, y, r, ext / W * .8, ext / H * .8)); tries++;
      } while (!ok && tries < 400);
      it.pts.push({ x, y });
    }
    items.push(it);
  });
  if (!MOB) {
    const heap = [[.5, .7], [.43, .74], [.57, .74], [.37, .79], [.63, .79], [.5, .79], [.33, .7], [.67, .7], [.44, .62], [.56, .62], [.4, .84], [.6, .84], [.48, .55], [.53, .52], [.3, .62], [.7, .62], [.5, .86], [.28, .78], [.72, .78], [.36, .56]];
    items.forEach((it, n) => { it.pts[4] = { x: heap[n][0], y: heap[n][1] }; });
  }
}
build();

/* sprites: sharp bitmap + two pre-blurred copies for far layers (down/up-scale blur: works without ctx.filter) */
const bmp = {};
function blurred(img, k) {
  const pad = 6, sm = document.createElement('canvas');
  sm.width = Math.max(4, Math.round(img.width / k)) + pad * 2; sm.height = Math.max(4, Math.round(img.height / k)) + pad * 2;
  sm.getContext('2d').drawImage(img, pad, pad, sm.width - pad * 2, sm.height - pad * 2);
  const out = document.createElement('canvas'); out.width = img.width + pad * 2 * k; out.height = img.height + pad * 2 * k;
  const o = out.getContext('2d'); o.imageSmoothingQuality = 'high'; o.drawImage(sm, 0, 0, out.width, out.height);
  return out;
}
let loaded = 0;
FILES.forEach(n => { const im = new Image(); im.onload = () => { bmp[n] = { sharp: im, b1: blurred(im, 4), b2: blurred(im, 9) }; if (++loaded === FILES.length) go(); }; im.src = `assets/berries/${n}.webp`; });

const mouse = { x: 0, y: 0, sx: 0, sy: 0 };
addEventListener('pointermove', e => { mouse.x = e.clientX / W * 2 - 1; mouse.y = e.clientY / H * 2 - 1; });
const STAGGER = .22;
function target(it, p) {     // flock position (fractions) for scroll progress p
  p = clamp(isFinite(p) ? p : 0, 0, STOPS - 1);
  const i = Math.min(STOPS - 2, Math.floor(p)), f = p - i;
  const d = (1 - it.z) * STAGGER;                         // far berries leave a little later, so the flock streams
  const t = ease(clamp((f - .08 - d) / (.8 - STAGGER * .5), 0, 1));
  const a = it.pts[i], b = it.pts[i + 1], arc = Math.sin(t * Math.PI) * it.arc;
  return { x: lerp(a.x, b.x, t) + arc * (b.y - a.y) * -1, y: lerp(a.y, b.y, t) + arc * (b.x - a.x) };
}

const cur = items.map(it => ({ x: it.pts[0].x, y: it.pts[0].y, rr: 0, sz: 1, al: 1 }));
let t0 = 0, started = false, el = 0;

function draw(t) {
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  const order = items.map((_, i) => i).sort((a, b) => items[a].z - items[b].z);       // far to near
  for (const i of order) {
    const it = items[i], c = cur[i], bm = bmp[it.name]; if (!bm || c.al <= 0) continue;
    const z = it.z, par = z * z;
    const x = c.x * W + Math.sin(t * w(.7 + z * .5) + it.ph) * 9 * z + mouse.sx * par * -34;
    const y = c.y * H + Math.sin(t * w(.9 + z * .4) + it.ph2) * 11 * z + mouse.sy * par * -22;
    const sp = bm.sharp, k = it.size * U * (.82 + z * .2) * c.sz / Math.max(sp.width, sp.height);
    const rot = (it.rot + Math.sin(t * w(.8) + it.ph) * 7 + (REC ? 0 : t * it.spin * .6) + c.rr + mouse.sx * 9 * z) * Math.PI / 180;
    const yaw = Math.cos(t * w(.6) + it.ph2) * .13 + mouse.sx * .1 * z;      // fake 3D turn
    const src = z < .5 ? bm.b2 : z < .66 ? bm.b1 : sp;                        // far layers use the pre-blurred copy
    ctx.save();
    ctx.globalAlpha = c.al * (z < .5 ? .88 : 1);
    ctx.translate(x, y); ctx.rotate(rot); ctx.scale(it.flip * (1 - Math.abs(yaw) * .5), 1);
    const sw = src.width * k, sh = src.height * k;
    ctx.drawImage(src, -sw / 2, -sh / 2, sw, sh);
    ctx.restore();
  }
}

function go() {
  window.__flockReady = true;
  if (REC) { window.__recReady = true; return; }
  let last = performance.now();
  window.__flockStart = () => { if (started) return; started = true; t0 = el; canvas.classList.add('ready'); };
  const loop = now => {
    requestAnimationFrame(loop);
    const dt = Math.min((now - last) / 1000, .05); last = now; el += dt;
    const p = scrollY / H, k0 = 1 - Math.exp(-dt * 3.0), mk = 1 - Math.exp(-dt * 2);
    mouse.sx += (mouse.x - mouse.sx) * mk; mouse.sy += (mouse.y - mouse.sy) * mk;
    items.forEach((it, i) => {
      const tg = target(it, p), c = cur[i];
      const born = started ? clamp((el - t0 - it.born) / 1.6, 0, 1) : 0;       // fly-in: from outside the screen to the hero composition
      if (born <= 0) { c.x = it.pts[0].x + (it.pts[0].x - .5) * 1.6; c.y = it.pts[0].y + (it.pts[0].y - .5) * 1.6; c.al = 0; return; }
      c.al = Math.min(1, born * 2.5);
      const kk = born < 1 ? 1 - Math.exp(-dt * 3.2) : 1 - Math.exp(-dt * (1.5 + it.z * 2.2));
      c.x += (tg.x - c.x) * kk; c.y += (tg.y - c.y) * kk;
      c.rr += ((tg.x - c.x) * -60 - c.rr) * k0;       // bank into the turn
    });
    draw(el);
  };
  requestAnimationFrame(loop);
  if (window.__loaded) window.__flockStart();
}

/* phone recorder: stop `stop` composition with a swirl factor s (0 assembled, 1 swirled around the centre, still on screen) */
function place(s, stop) {
  items.forEach((it, i) => {
    const a = it.pts[stop], c = cur[i], d = 1 - it.z;
    const dx = a.x - .5, dy = a.y - .5, ang = s * (1.1 + d) * (it.arc > 0 ? 1 : -1);
    const rx = dx * Math.cos(ang) - dy * Math.sin(ang), ry = dx * Math.sin(ang) + dy * Math.cos(ang), k = 1 + s * (.18 + d * .35);
    Object.assign(c, { x: .5 + rx * k, y: .5 + ry * k, rr: s * (it.spin * 14), sz: 1 - s * .12, al: 1 });
  });
}
window.__rec = ph => {       // ph 0..1 = one 8 s loop: assembled -> swirled -> gathered -> assembled (frame 0 equals the end)
  const e = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
  const s = ph < .22 ? 0 : ph < .5 ? e((ph - .22) / .28) : ph < .56 ? 1 : ph < .88 ? 1 - e((ph - .56) / .32) : 0;
  place(s, 0); draw(ph * LOOP);
};
window.__snap = k => { place(0, k); draw(1.1); };
