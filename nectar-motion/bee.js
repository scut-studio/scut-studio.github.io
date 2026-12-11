import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/RoomEnvironment.js';

/* Scroll-driven honeybee (desktop only). Assets: motionsites Honey Bee author assets, see ASSETS.md. */
const BEE_GLB = 'assets/bee.glb', WING_TEX = 'assets/wing.webp';
const Q = new URLSearchParams(location.search), SNAP = Q.get('snap') === '1', REC = Q.get('rec') === '1' || SNAP;
const DEG = Math.PI / 180, TAU = Math.PI * 2, LOOP = 6;
/* in recorder mode every sin() rate is snapped to a whole number of cycles per loop so the clip loops seamlessly */
const w = c => REC ? Math.max(1, Math.round(c * LOOP / TAU)) * TAU / LOOP : c;

const canvas = document.getElementById('bee');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: REC || /[?&]pdb=1/.test(location.search) });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
const scene = new THREE.Scene();
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), .04).texture;
const camera = new THREE.PerspectiveCamera(30, 1, .1, 100);
camera.position.set(0, 0, 10);
function resize() { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); }
addEventListener('resize', resize); resize();

scene.add(new THREE.HemisphereLight(0xfff3dc, 0xb07a2a, 1.3));
const d1 = new THREE.DirectionalLight(0xfff1d6, 2.6); d1.position.set(3, 5, 6); scene.add(d1);
const d2 = new THREE.DirectionalLight(0xffd9a0, 2.2); d2.position.set(-5, 2, -4); scene.add(d2);

const flight = new THREE.Group(); scene.add(flight);
const beeRoot = new THREE.Group(); flight.add(beeRoot);   // +X head, +Y up, +Z bee's right
const flaps = [];
let loaded = false;

/* wings */
function buildWings(anchor, tex) {
  const specs = [{ span: .72, sweep: -.42, phase: 0, lift: .02 }, { span: .52, sweep: -.95, phase: -.5, lift: -.01 }];
  for (const side of [1, -1]) {
    const g = new THREE.Group(); g.position.copy(anchor); g.scale.z = side; beeRoot.add(g);
    for (const s of specs) {
      const sw = new THREE.Group(); sw.rotation.y = s.sweep; sw.position.y = s.lift; g.add(sw);
      for (const [off, op] of [[0, .95], [.55, .28], [-.55, .28]]) {
        const geo = new THREE.PlaneGeometry(s.span, s.span * 9 / 16);
        geo.translate(s.span / 2 - s.span * .03, 0, 0); geo.rotateX(-Math.PI / 2); geo.rotateY(-Math.PI / 2);
        const m = new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: op, side: THREE.DoubleSide, depthWrite: false, color: 0xffffff, blending: THREE.NormalBlending });
        const f = new THREE.Group(); f.add(new THREE.Mesh(geo, m)); sw.add(f);
        flaps.push({ g: f, phase: s.phase + off });
      }
    }
  }
}
function wingTexture() {
  return new Promise(res => {
    const img = new Image(); img.onload = () => {
      const c = document.createElement('canvas'); c.width = 1024; c.height = 576;
      const x = c.getContext('2d'); x.drawImage(img, 0, 0, 1024, 576);
      const id = x.getImageData(0, 0, 1024, 576), d = id.data;
      for (let i = 0; i < d.length; i += 4) {
        const r = d[i], g = d[i + 1], b = d[i + 2], l = (r * .3 + g * .59 + b * .11) / 255;
        d[i + 3] = Math.min(1, Math.max(0, (l - .035) * 4.2)) * 255;
        d[i] = Math.min(255, r * 1.5 + 30); d[i + 1] = Math.min(255, g * 1.5 + 30); d[i + 2] = Math.min(255, b * 1.5 + 40);
      }
      x.putImageData(id, 0, 0);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; res(t);
    };
    img.onerror = () => res(null); img.crossOrigin = 'anonymous'; img.src = WING_TEX;
  });
}

/* model */
new GLTFLoader().load(BEE_GLB, async gltf => {
  const model = gltf.scene;
  model.traverse(o => { if (o.isMesh) { o.frustumCulled = false; if (o.material) o.material.envMapIntensity = .7; } });
  const holder = new THREE.Group(); holder.add(model); model.rotation.set(0, Math.PI / 2, 0);
  const box = new THREE.Box3().setFromObject(holder), size = box.getSize(new THREE.Vector3());
  model.scale.multiplyScalar(1 / Math.max(size.x, size.y, size.z));
  box.setFromObject(holder); model.position.sub(box.getCenter(new THREE.Vector3()));
  box.setFromObject(holder);
  beeRoot.add(holder);
  const anchor = new THREE.Vector3(box.min.x + (box.max.x - box.min.x) * .66, box.max.y * .86, (box.max.z - box.min.z) * .05);
  const tex = await wingTexture(); if (tex) buildWings(anchor, tex);
  loaded = true; window.__beeReady = true;
  if (!REC) window.__ready && window.__ready(true);
  if (REC) window.__recReady = true;
}, undefined, () => { window.__ready && window.__ready(false); });

/* flight path */
const KD = [
  { x: -.03, y: -.12, s: 1.00, yaw: 150, pitch: 6, roll: -4 },
  { x: -.30, y: -.04, s: 1.00, yaw: 125, pitch: 10, roll: 6 },
  { x: .22, y: -.30, s: 1.00, yaw: 40, pitch: -6, roll: -8 },
  { x: -.22, y: .02, s: .96, yaw: 160, pitch: 8, roll: 4 },
  { x: .02, y: -.16, s: .92, yaw: 105, pitch: 4, roll: 0 }   // y -.08 -> -.16 so the bee sits below the footer CTA
];
const KM = [
  { x: .05, y: -.02, s: .75, yaw: 150, pitch: 6, roll: -4 },
  { x: .10, y: .12, s: .8, yaw: 125, pitch: 10, roll: 6 },
  { x: .15, y: -.32, s: .75, yaw: 40, pitch: -6, roll: -8 },
  { x: .25, y: .20, s: .72, yaw: 160, pitch: 8, roll: 4 },
  { x: 0, y: -.06, s: .7, yaw: 105, pitch: 4, roll: 0 }
];
const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const lerp = (a, b, t) => a + (b - a) * t;
const lerpAngle = (a, b, t) => { const d = ((b - a + 540) % 360) - 180; return a + d * t; };
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
function targetAt(p) {
  const K = innerWidth < 760 ? KM : KD;
  if (!isFinite(p)) p = 0;
  p = clamp(p, 0, K.length - 1);
  const i = Math.min(K.length - 2, Math.floor(p)), f = p - i;
  const t = ease(clamp((f - .12) / .76, 0, 1)), a = K[i], b = K[i + 1], dive = Math.sin(t * Math.PI) * -.22;
  return { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t) + dive, s: lerp(a.s, b.s, t) * (1 + Math.sin(t * Math.PI) * .12),
    yaw: lerpAngle(a.yaw, b.yaw, t), pitch: lerp(a.pitch, b.pitch, t), roll: lerp(a.roll, b.roll, t), moving: Math.sin(t * Math.PI) };
}

/* state */
const cur = { ...targetAt(0) }, mouse = { x: 0, y: 0, sx: 0, sy: 0 };
let vx = 0, vy = 0;
addEventListener('pointermove', e => { mouse.x = e.clientX / innerWidth * 2 - 1; mouse.y = -(e.clientY / innerHeight * 2 - 1); });

function pose(t, moving) {
  const halfH = Math.tan(camera.fov * DEG / 2) * camera.position.z, halfW = halfH * camera.aspect;
  const hover = Math.sin(t * w(2.1)) * .045 + Math.sin(t * w(3.7)) * .015;
  flight.position.set(cur.x * halfW + Math.sin(t * w(1.3)) * .04 + mouse.sx * .12, cur.y * halfH + hover * halfH * .5 + mouse.sy * .08, Math.sin(t * w(.9)) * .15);
  flight.scale.setScalar(halfH * 2 * .30 * cur.s);
  flight.rotation.set(0, -(cur.yaw + mouse.sx * 12) * DEG, 0);
  const pitch = cur.pitch - clamp(vy * 22, -28, 28) + Math.sin(t * w(2.1) + 1) * 3 + mouse.sy * 6;
  const roll = cur.roll + clamp(vx * 18, -30, 30) + Math.sin(t * w(1.7)) * 4;
  beeRoot.rotation.set(roll * DEG, 0, pitch * DEG, 'YZX');
  const freq = TAU * (REC ? 7 : 17 + moving * 5);
  for (const f of flaps) { const a = Math.sin(t * freq + f.phase); f.g.rotation.x = -.25 + a * .95; f.g.rotation.y = a * .18; }
}

/* recorder hooks (phone assets are rendered from this same desktop scene) */
window.__posterPh = 0;
window.__rec = ph => {   // seamless 6 s idle loop at the hero pose (mobile keyframes since the viewport is 720 wide)
  const a = KM[0], k = TAU * ph;
  Object.assign(cur, { x: a.x + .06 * Math.sin(k), y: a.y + .035 * Math.sin(2 * k + .6), s: a.s, yaw: a.yaw + 14 * Math.sin(k + 1), pitch: a.pitch, roll: a.roll + 5 * Math.sin(k) });
  vx = vy = 0; mouse.sx = mouse.sy = 0; pose(ph * LOOP, 0); renderer.render(scene, camera);
};
window.__snap = i => {   // still bee at keyframe i (mobile values), no loop offsets
  Object.assign(cur, KM[i]); vx = vy = 0; mouse.sx = mouse.sy = 0; pose(1.1, 0); renderer.render(scene, camera);
};

if (!REC) {
  const clock = new THREE.Clock(); let px = cur.x, py = cur.y;
  const tick = () => {
    requestAnimationFrame(tick);
    const dt = Math.min(clock.getDelta(), .05), t = clock.elapsedTime;
    const tg = targetAt(scrollY / innerHeight);
    const k = 1 - Math.exp(-dt * 3.2);
    cur.x += (tg.x - cur.x) * k; cur.y += (tg.y - cur.y) * k; cur.s += (tg.s - cur.s) * k;
    cur.pitch += (tg.pitch - cur.pitch) * k; cur.roll += (tg.roll - cur.roll) * k;
    cur.yaw = lerpAngle(cur.yaw, tg.yaw, 1 - Math.exp(-dt * 2.6));
    vx = dt > 0 ? (cur.x - px) / dt : 0; vy = dt > 0 ? (cur.y - py) / dt : 0; px = cur.x; py = cur.y;
    const mk = 1 - Math.exp(-dt * 2); mouse.sx += (mouse.x - mouse.sx) * mk; mouse.sy += (mouse.y - mouse.sy) * mk;
    pose(t, tg.moving);
    if (loaded) renderer.render(scene, camera);
  };
  tick();
}
