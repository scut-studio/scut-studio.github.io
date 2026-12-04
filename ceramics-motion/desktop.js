/* Sanat Ceramics, desktop engine: a recreation of the motionsites «Ceramics Shop» recipe
   (WebGL2 chroma-key vessel row, turntable frame cache, product reveal, room depth parallax). */
(() => {
'use strict';
const $ = s => document.querySelector(s);
const stage = $('#stage'), glc = $('#gl'), roomc = $('#room'), shadow = $('#shadow'), brand = $('#brand'), nav = $('#nav'),
  pdp = $('#pdp'), titleEl = $('#pdp-title'), titleSp = titleEl.firstElementChild, card = $('#card'), closeB = $('#close'), copyEl = $('#copy');
const gl = glc.getContext('webgl2', { premultipliedAlpha: true, alpha: true, antialias: false });
const rgl = roomc.getContext('webgl2', { alpha: false, antialias: false });
if (!gl || !rgl) { document.documentElement.className = 'ph'; const s = document.createElement('script'); s.src = 'phone.js'; document.body.appendChild(s); return; }

const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const cubicOut = x => 1 - Math.pow(1 - x, 3), cubicIO = x => x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2, sineIO = x => -(Math.cos(Math.PI * x) - 1) / 2;
const LAYERS = 48;

const V = window.__V.map(([key, name, h, copy], i) => ({ key, name, h, copy, off: [0, 367, 790, 1162][i], img: null, tex: null, box: [0, 0, 1, 1], aspect: 1, arr: null }));
const DUR = 2.6;

let W, H, dpr, S, BASE, scroll = 0, target = 0, vel = 0;
let mode = 'row', t = 0, act = -1, actK = 1, src = null, dst = null, introT = -1, introA = 0;
let spinOK = true;
const cur = { x: 0, y: 0 }, tgt = { x: 0, y: 0 };

/* ---------- GL helpers ---------- */
function prog(g, vs, fs) {
  const mk = (t, s) => { const o = g.createShader(t); g.shaderSource(o, s); g.compileShader(o); if (!g.getShaderParameter(o, g.COMPILE_STATUS)) console.error(g.getShaderInfoLog(o)); return o; };
  const p = g.createProgram(); g.attachShader(p, mk(g.VERTEX_SHADER, vs)); g.attachShader(p, mk(g.FRAGMENT_SHADER, fs)); g.linkProgram(p);
  if (!g.getProgramParameter(p, g.LINK_STATUS)) console.error(g.getProgramInfoLog(p)); return p;
}
/* vessel program */
const vP = prog(gl, `#version 300 es
in vec2 aPos; in vec2 aUV; uniform vec2 uRes; out vec2 vUV;
void main(){ vUV=aUV; gl_Position=vec4(aPos.x/uRes.x*2.-1., 1.-aPos.y/uRes.y*2., 0., 1.); }`,
`#version 300 es
precision highp float; precision highp sampler2DArray;
in vec2 vUV; uniform sampler2D uStill; uniform sampler2DArray uArr; uniform int uMode; uniform float uLA, uLB, uMix, uAlpha; out vec4 o;
vec4 key(vec4 c){ float d = c.g - max(c.r, c.b);
  float a = 1.0 - smoothstep(.10, .38, d);
  c.g = min(c.g, max(c.r, c.b) * .96);
  return vec4(c.rgb * a, a); }
void main(){ vec4 c; if(uMode==0) c=key(texture(uStill,vUV)); else c=mix(key(texture(uArr,vec3(vUV,uLA))), key(texture(uArr,vec3(vUV,uLB))), uMix); o=c*uAlpha; }`);
const vU = n => gl.getUniformLocation(vP, n);
const vbuf = gl.createBuffer(), vao = gl.createVertexArray();
gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, vbuf);
{ const a = gl.getAttribLocation(vP, 'aPos'), b = gl.getAttribLocation(vP, 'aUV');
  gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 16, 0); gl.enableVertexAttribArray(b); gl.vertexAttribPointer(b, 2, gl.FLOAT, false, 16, 8); }
gl.useProgram(vP); gl.uniform1i(vU('uStill'), 0); gl.uniform1i(vU('uArr'), 1);

function tex2D(img) {
  const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img); gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return t;
}
/* object box: bbox of non-green pixels on a 160 px wide copy */
function measureBox(srcEl, sw, sh) {
  const w = 160, h = Math.max(1, Math.round(160 * sh / sw)), c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(srcEl, 0, 0, w, h); const d = x.getImageData(0, 0, w, h).data;
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const k = (j * w + i) * 4; if (d[k + 1] - Math.max(d[k], d[k + 2]) < 60) { if (i < x0) x0 = i; if (i > x1) x1 = i; if (j < y0) y0 = j; if (j > y1) y1 = j; } }
  if (x1 < 0) return [0, 0, 1, 1];
  return [x0 / w, y0 / h, (x1 + 1) / w, (y1 + 1) / h];
}
/* draw one quad so that the object box lands on rect (x,y = top-left of the box, w,h) */
const qd = new Float32Array(24);
function drawQuad(box, rect, alpha, texMode, la, lb, mix) {
  const [bx0, by0, bx1, by1] = box, wb = bx1 - bx0, hb = by1 - by0;
  const u0 = Math.max(0, bx0 - .5 * wb), u1 = Math.min(1, bx1 + .5 * wb), v0 = Math.max(0, by0 - .02), v1 = Math.min(1, by1 + .02);
  const sx = rect.w / wb, sy = rect.h / hb;
  const X0 = rect.x + (u0 - bx0) * sx, X1 = rect.x + (u1 - bx0) * sx, Y0 = rect.y + (v0 - by0) * sy, Y1 = rect.y + (v1 - by0) * sy;
  qd.set([X0, Y0, u0, v0, X1, Y0, u1, v0, X0, Y1, u0, v1, X0, Y1, u0, v1, X1, Y0, u1, v0, X1, Y1, u1, v1]);
  gl.bufferData(gl.ARRAY_BUFFER, qd, gl.DYNAMIC_DRAW);
  gl.uniform1i(vU('uMode'), texMode); gl.uniform1f(vU('uAlpha'), alpha); gl.uniform1f(vU('uLA'), la || 0); gl.uniform1f(vU('uLB'), lb || 0); gl.uniform1f(vU('uMix'), mix || 0);
  gl.drawArrays(gl.TRIANGLES, 0, 6);
}

/* ---------- room program ---------- */
const rP = prog(rgl, `#version 300 es
void main(){ vec2 p=vec2((gl_VertexID<<1)&2, gl_VertexID&2); gl_Position=vec4(p*2.-1.,0.,1.); }`,
`#version 300 es
precision highp float; uniform sampler2D uPlate, uDepth; uniform vec2 uRes, uOff, uShift; uniform float uSc; out vec4 o;
vec2 uv(vec2 p){ return (p-uOff)/uSc/vec2(1024.,688.); }
float depth(vec2 p){ return texture(uDepth, uv(p)).r; }
void main(){ vec2 px=vec2(gl_FragCoord.x, uRes.y-gl_FragCoord.y);
  float d=depth(px); d=depth(px-uShift*d); d=depth(px-uShift*d);
  o=vec4(texture(uPlate, uv(px-uShift*d)).rgb,1.); }`);
const rU = n => rgl.getUniformLocation(rP, n);
let roomTex = null, depthTex = null, roomReady = false;
function mkTex(g, src) {
  const t = g.createTexture(); g.bindTexture(g.TEXTURE_2D, t); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, src);
  g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, g.LINEAR);
  g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE); return t;
}
function depthMap() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 344; const x = c.getContext('2d', { willReadFrequently: true });
  const g = v => { const n = Math.round(v * 255); return `rgb(${n},${n},${n})`; };
  x.scale(.5, .5);
  x.fillStyle = g(.55); x.fillRect(0, 0, 1024, 688);
  x.fillStyle = g(1); x.beginPath(); x.moveTo(282, 575); x.lineTo(282, 95); x.quadraticCurveTo(285, 0, 400, -2); x.quadraticCurveTo(518, 0, 522, 95); x.lineTo(522, 575); x.closePath(); x.fill();
  const gr = x.createLinearGradient(0, 560, 0, 688); gr.addColorStop(0, g(.40)); gr.addColorStop(1, g(.14)); x.fillStyle = gr; x.fillRect(0, 560, 1024, 128);
  x.fillStyle = g(.36); x.fillRect(0, 80, 195, 300);
  x.fillStyle = g(.12); x.beginPath(); x.moveTo(0, 360); x.lineTo(285, 368); x.lineTo(345, 395); x.lineTo(345, 688); x.lineTo(0, 688); x.closePath(); x.fill();
  x.fillRect(452, 474, 376, 214);
  /* blur ~5 px: three box passes */
  const im = x.getImageData(0, 0, 512, 344), d = im.data, w = 512, h = 344, tmp = new Float32Array(w * h), a = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) a[i] = d[i * 4];
  const R = 4;
  const pass = (s, o, horiz) => { const n = horiz ? w : h, m = horiz ? h : w;
    for (let l = 0; l < m; l++) for (let i = 0; i < n; i++) { let sum = 0; for (let k = -R; k <= R; k++) { const j = Math.min(n - 1, Math.max(0, i + k)); sum += horiz ? s[l * w + j] : s[j * w + l]; } o[horiz ? l * w + i : i * w + l] = sum / (2 * R + 1); } };
  for (let p = 0; p < 3; p++) { pass(a, tmp, true); pass(tmp, a, false); }
  for (let i = 0; i < w * h; i++) { d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = a[i]; d[i * 4 + 3] = 255; }
  x.setTransform(1, 0, 0, 1, 0, 0); x.putImageData(im, 0, 0); return c;
}

/* ---------- loading ---------- */
const load = u => new Promise((res, rej) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => res(i); i.onerror = rej; i.src = u; });
Promise.all(V.map(v => load(`assets/${v.key}.webp`))).then(imgs => {
  imgs.forEach((im, i) => { const v = V[i]; v.img = im; v.tex = tex2D(im); v.box = measureBox(im, im.naturalWidth, im.naturalHeight);
    v.aspect = ((v.box[2] - v.box[0]) * im.naturalWidth) / ((v.box[3] - v.box[1]) * im.naturalHeight); });
  layout(); introT = 0; requestAnimationFrame(frame);
  load('assets/room.webp').then(im => { roomTex = mkTex(rgl, im); depthTex = mkTex(rgl, depthMap()); roomReady = true; });
  buildCaches();
}).catch(e => console.error('load failed', e));

/* turntable frame cache: one video at a time, requestVideoFrameCallback -> texSubImage3D into a 48-layer array */
async function buildCaches() {
  for (const v of V) {
    const vid = document.createElement('video'); vid.muted = true; vid.playsInline = true; vid.preload = 'auto'; vid.crossOrigin = 'anonymous'; vid.src = `assets/${v.key}-s.mp4`;
    await new Promise(r => { vid.onloadedmetadata = r; vid.onerror = r; });
    if (!vid.videoWidth) continue;
    const ar = vid.videoWidth / vid.videoHeight, cw = Math.min(1100, Math.round(640 * ar)), ch = Math.round(cw / ar);
    const cv = document.createElement('canvas'); cv.width = cw; cv.height = ch; const cx = cv.getContext('2d', { willReadFrequently: true });
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D_ARRAY, t); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.RGBA8, cw, ch, LAYERS);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const arr = { tex: t, filled: new Uint8Array(LAYERS), box: null, ready: false, w: cw, h: ch };
    for (let attempt = 1; attempt <= 5; attempt++) {
      let n = 0;
      await new Promise(res => {
        const done = () => { clearTimeout(to); vid.onended = null; res(); }, to = setTimeout(done, 20000);
        vid.onended = done; vid.currentTime = 0; vid.playbackRate = 1;
        const cb = (now, m) => {
          cx.drawImage(vid, 0, 0, cw, ch); const L = Math.round(m.mediaTime / vid.duration * LAYERS) % LAYERS;
          gl.bindTexture(gl.TEXTURE_2D_ARRAY, t); gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, L, cw, ch, 1, gl.RGBA, gl.UNSIGNED_BYTE, cv);
          if (!arr.filled[L]) n++; arr.filled[L] = 1; if (L === 0 && !arr.box) arr.box = measureBox(cv, cw, ch);
          if (!vid.ended) vid.requestVideoFrameCallback(cb);
        };
        vid.requestVideoFrameCallback(cb); vid.play().catch(done);
      });
      if (n >= 10) break;
      await new Promise(r => setTimeout(r, 1500 * attempt));
    }
    vid.pause(); vid.removeAttribute('src'); vid.load();
    if (arr.box) {
      /* empty layers point to the nearest filled neighbour (arr.map) */
      arr.map = [...Array(LAYERS).keys()].map(L => { if (arr.filled[L]) return L; for (let d = 1; d < LAYERS; d++) { if (arr.filled[(L + d) % LAYERS]) return (L + d) % LAYERS; if (arr.filled[(L - d + LAYERS) % LAYERS]) return (L - d + LAYERS) % LAYERS; } return 0; });
      arr.ready = true; v.arr = arr;
    }
  }
}

/* ---------- layout ---------- */
function layout() {
  W = innerWidth; H = innerHeight; dpr = Math.min(devicePixelRatio || 1, 2); S = Math.min(W / 1440, H / 900); BASE = H - 93 * S;
  glc.width = Math.round(W * dpr); glc.height = Math.round(H * dpr); roomc.width = Math.round(W * dpr); roomc.height = Math.round(H * dpr);
  if (mode === 'open') { setDst(); fitTitle(); }
}
addEventListener('resize', () => { if (mode === 'row' || mode === 'open') layout(); });

const rowRects = (i, sc) => { const v = V[i], hp = v.h * S, wp = hp * v.aspect, P = 1530 * S, cx = (((v.off + 138) * S + sc) % P + P) % P;
  return [0, 1, 2].map(k => ({ x: cx - P + k * P - wp / 2, y: BASE - hp, w: wp, h: hp, k })); };
function plate() { const sc = Math.max(W / 1024, H / 688) * 1.05; return { sc, ox: (W - 1024 * sc) * .5, oy: (H - 688 * sc) * .5 }; }
function setDst() { if (act < 0) return; const v = V[act], p = plate(), h = 213 * p.sc * (v.h / 377); dst = { cx: p.ox + 627 * p.sc, b: p.oy + 496 * p.sc, h }; }

/* ---------- interaction ---------- */
let drag = null, lastMove = 0;
const busy = () => mode === 'opening' || mode === 'closing';
function hit(x, y) { for (let i = 0; i < V.length; i++) for (const r of rowRects(i, scroll)) if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return { i, r }; return null; }
stage.addEventListener('pointerdown', e => {
  if (mode !== 'row' || e.target.closest('#nav')) return;
  drag = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: 0, last: e.clientX, lt: performance.now() }; vel = 0; target = scroll;
  stage.setPointerCapture(e.pointerId); stage.classList.add('drag');
});
stage.addEventListener('pointermove', e => {
  if (e.pointerType === 'mouse') { tgt.x = e.clientX - W / 2; tgt.y = e.clientY - H / 2; }
  if (drag && e.pointerId === drag.id) {
    const now = performance.now(), dx = e.clientX - drag.last, dt = Math.max(1, now - drag.lt) / 1000;
    scroll += dx; target = scroll; drag.moved += Math.abs(dx) + Math.abs(e.clientY - drag.y) * 0; drag.moved = Math.max(drag.moved, Math.hypot(e.clientX - drag.x, e.clientY - drag.y));
    vel = vel * .6 + (dx / dt) * .4; drag.last = e.clientX; drag.lt = now; lastMove = now;
  } else if (mode === 'row') stage.classList.toggle('hover', !!hit(e.clientX, e.clientY));
});
const endDrag = e => {
  if (!drag || e.pointerId !== drag.id) return;
  const wasClick = drag.moved < 6 && e.type === 'pointerup'; stage.classList.remove('drag'); if (performance.now() - lastMove > 80) vel = 0;
  const h = wasClick ? hit(e.clientX, e.clientY) : null; drag = null; if (h) { vel = 0; open(h.i, h.r); }
};
stage.addEventListener('pointerup', endDrag); stage.addEventListener('pointercancel', endDrag);
document.documentElement.addEventListener('mouseleave', () => { tgt.x = tgt.y = 0; });
stage.addEventListener('wheel', e => { if (mode !== 'row') return; e.preventDefault();
  const k = e.deltaMode === 1 ? 32 : 1, d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY; target -= d * k; vel = 0; }, { passive: false });
addEventListener('keydown', e => {
  if (e.key === 'Escape') { if (mode === 'open' || mode === 'opening') close(); return; }
  if (mode !== 'row') return;
  if (e.key === 'ArrowLeft') target += 380 * S; else if (e.key === 'ArrowRight') target -= 380 * S;
  else if (e.key === 'Enter' && document.activeElement === document.body) openNearest();
});
function openNearest(i) {
  let best = null, bd = 1e9;
  for (let j = 0; j < V.length; j++) { if (i != null && j !== i) continue; for (const r of rowRects(j, scroll)) { const d = Math.abs(r.x + r.w / 2 - W / 2); if (d < bd) { bd = d; best = { i: j, r }; } } }
  if (best) open(best.i, best.r);
}
document.querySelectorAll('.vh-list button').forEach(b => b.addEventListener('click', () => { if (mode === 'row') openNearest(+b.dataset.i); }));
closeB.addEventListener('click', close);

/* ---------- open / close ---------- */
function open(i, r) {
  if (mode !== 'row') return;
  act = i; actK = r.k; const v = V[i];
  src = { cx: r.x + r.w / 2, b: r.y + r.h, h: r.h }; setDst();
  titleSp.textContent = v.name; copyEl.textContent = v.copy; $('#cta').href = 'https://wa.me/77072410888?text=' + encodeURIComponent('Здравствуйте! Хочу узнать о наличии: ' + v.name);
  stage.classList.add('open'); pdp.setAttribute('aria-hidden', 'false'); stage.classList.remove('hover');
  mode = 'opening'; spinOK = !reduce && v.arr && v.arr.ready; t = (reduce ? DUR : (spinOK ? 0 : .8)); fitTitle();
}
function close() { if (mode !== 'open' && mode !== 'opening') return; mode = 'closing'; stage.classList.remove('open'); pdp.setAttribute('aria-hidden', 'true'); if (reduce) t = .8; }
function fitTitle() {
  if (act < 0) return; titleEl.style.fontSize = ''; titleEl.style.visibility = 'hidden';
  const r = titleSp.getBoundingClientRect(), v = V[act], p = plate(), vh = dst.h, vw = vh * v.aspect, left = dst.cx - vw / 2 - 24 * S, avail = left - r.left;
  if (r.width > avail && avail > 0) titleEl.style.fontSize = `calc(222 * var(--u) * ${(avail / r.width).toFixed(4)})`; titleEl.style.visibility = '';
}

/* ---------- frame ---------- */
let last = performance.now();
function frame(now) {
  const dt = Math.min(.05, (now - last) / 1000); last = now;
  /* intro */
  if (introT >= 0) { introT = Math.min(1, introT + dt / (reduce ? .01 : 1)); introA = cubicOut(introT); if (introT >= 1) introT = -2; } else if (introT === -2) introA = 1;
  /* row motion */
  if (mode === 'row') {
    if (!drag) {
      if (Math.abs(vel) > 0) { scroll += vel * dt; vel *= Math.exp(-dt / .38); if (Math.abs(vel) < 1) vel = 0; target = scroll; }
      else if (Math.abs(target - scroll) > .05) scroll += (target - scroll) * (1 - Math.exp(-dt / .16));
    }
  } else if (mode === 'opening') { t += dt; if (t >= DUR) { t = DUR; mode = 'open'; closeB.focus({ preventScroll: true }); } }
  else if (mode === 'closing') { t -= dt * 1.15; if (t <= .8) { t = .8; mode = 'row'; act = -1; } }
  const inP = mode !== 'row';
  /* parallax */
  cur.x += (tgt.x - cur.x) * (1 - Math.exp(-dt / .07)); cur.y += (tgt.y - cur.y) * (1 - Math.exp(-dt / .07));
  const tt = inP ? t : 0;
  const uiA = inP ? 1 - cubicOut(clamp((tt - .8) / .4)) : 1, roomA = inP ? sineIO(clamp((tt - 1) / .55)) : 0, titleA = cubicOut(clamp((tt - 1.8) / .4)), cardA = cubicOut(clamp((tt - 2.05) / .55));
  const shift = reduce ? { x: 0, y: 0 } : { x: -.040 * cur.x, y: -.028 * cur.y };
  brand.style.opacity = uiA * introA; nav.style.opacity = uiA * introA; nav.style.visibility = (uiA * introA < .02) ? 'hidden' : '';
  titleEl.style.opacity = inP ? titleA : 0; titleEl.style.transform = `translateY(${(1 - titleA) * 18 * S}px)`;
  card.style.opacity = inP ? cardA : 0; closeB.style.opacity = inP ? cardA : 0;
  /* room */
  roomc.style.opacity = roomA;
  if (roomA > 0 && roomReady) drawRoom(shift);
  /* vessels */
  gl.viewport(0, 0, glc.width, glc.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
  gl.useProgram(vP); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, vbuf); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.uniform2f(vU('uRes'), W, H);
  const rise = (1 - introA) * 40 * S;
  let actRect = null;
  for (let i = 0; i < V.length; i++) {
    const v = V[i]; if (!v.tex) continue; gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, v.tex);
    const rects = rowRects(i, scroll);
    for (const r of rects) {
      const isAct = inP && i === act && r.k === actK;
      if (isAct) { actRect = r; continue; }
      const a = (inP ? uiA : 1) * introA; if (a <= .001) continue;
      drawQuad(v.box, { x: r.x, y: r.y + rise, w: r.w, h: r.h }, a, 0);
    }
  }
  if (inP && act >= 0) {
    const v = V[act], f = clamp((tt - 1.05) / .75), px = cubicIO(clamp((tt - 1.05) / .70)), py = cubicIO(f), ps = cubicIO(clamp((tt - 1.09) / .71));
    const h = src.h + (dst.h - src.h) * ps, cx = src.cx + (dst.cx - src.cx) * px, b = src.b + (dst.b - src.b) * py - Math.pow(Math.sin(Math.PI * Math.pow(f, .8)), 1.4) * 62 * S;
    const w = h * v.aspect, sh = { x: shift.x * .12 * roomA, y: shift.y * .12 * roomA };
    const rect = { x: cx - w / 2 + sh.x, y: b - h + sh.y, w, h };
    if (tt < .8 && spinOK && v.arr && v.arr.ready) {
      const fr = sineIO(clamp(tt / .8)) * LAYERS, A = Math.floor(fr) % LAYERS, B = (A + 1) % LAYERS, m = fr - Math.floor(fr), mp = v.arr.map;
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D_ARRAY, v.arr.tex);
      drawQuad(v.arr.box, rect, 1, 1, mp[A], mp[B], m);
    } else { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, v.tex); drawQuad(v.box, rect, 1, 0); }
    /* contact shadow */
    const so = roomA * Math.pow(clamp((tt - 1.55) / .25), 2);
    shadow.style.opacity = so; shadow.style.width = w * .88 + 'px'; shadow.style.height = w * .10 + 'px';
    shadow.style.transform = `translate(${rect.x + w * .06}px, ${rect.y + h - w * .05}px)`;
  } else shadow.style.opacity = 0;
  requestAnimationFrame(frame);
}
function drawRoom(shift) {
  const g = rgl, p = plate(); g.viewport(0, 0, roomc.width, roomc.height); g.useProgram(rP);
  g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D, roomTex); g.uniform1i(rU('uPlate'), 0);
  g.activeTexture(g.TEXTURE1); g.bindTexture(g.TEXTURE_2D, depthTex); g.uniform1i(rU('uDepth'), 1);
  g.uniform2f(rU('uRes'), roomc.width, roomc.height); g.uniform2f(rU('uOff'), p.ox * dpr, p.oy * dpr); g.uniform1f(rU('uSc'), p.sc * dpr); g.uniform2f(rU('uShift'), shift.x * dpr, shift.y * dpr);
  g.drawArrays(g.TRIANGLES, 0, 3);
}
/* test hooks (used by the QA scripts) */
window.__ceramics = { open: i => openNearest(i), close, get mode() { return mode; }, get t() { return t; }, setT: x => { t = x; }, caches: () => V.map(v => !!(v.arr && v.arr.ready)) };
})();
