// Desktop-only particle hero. Never loaded on phones (index.html decides). Config: <script id="hero-config" type="application/json">.
import * as THREE from './vendor/three/three.module.js';
import { shapeFromImage, procedural } from './shape-from-image.js';
const CFG = JSON.parse(document.getElementById('hero-config').textContent);
const REC = /[?&]rec=1/.test(location.search);               // phone-video recorder: deterministic frames, no scroll
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const P = CFG.particles || {};
const N = REC ? (P.countRec || 14000) : (P.count || 20000);

// brand colour = ONE CSS variable (--accent, plus --ink for highlights); the shader reads it, so retheming never touches this file
const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const col = v => new THREE.Color(v);

const canvas = document.createElement('canvas'); canvas.id = 'gl'; document.body.prepend(canvas);   // created here so phones have no canvas in the DOM at all
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: REC });
renderer.setPixelRatio(REC ? 1 : Math.min(devicePixelRatio, 2));
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, .1, 100); camera.position.set(0, 0, 9);

// ---- shapes from config: image -> shapeFromImage, procedural -> built-in
const defs = (CFG.shapes && CFG.shapes.length ? CFG.shapes : [{ type: 'procedural', name: 'sphere' }]).slice(0, 4);
const shapes = await Promise.all(defs.map(s => s.type === 'image'
  ? shapeFromImage(s.src, N, { size: s.size, height: s.height, depth: s.depth, thick: s.thick, alphaCut: s.alphaCut, seed: s.seed })
  : Promise.resolve((procedural[s.name] || procedural.sphere)(N))));
const K = shapes.length; while (shapes.length < 4) shapes.push(shapes[shapes.length - 1]);
const geo = new THREE.BufferGeometry();
geo.setAttribute('position', new THREE.BufferAttribute(shapes[0].pos, 3));
geo.setAttribute('aB', new THREE.BufferAttribute(shapes[1].pos, 3));
geo.setAttribute('aC', new THREE.BufferAttribute(shapes[2].pos, 3));
geo.setAttribute('aD', new THREE.BufferAttribute(shapes[3].pos, 3));
const tone = new Float32Array(N * 4); for (let i = 0; i < N; i++) for (let k = 0; k < 4; k++) tone[i * 4 + k] = shapes[k].tone[i];
geo.setAttribute('aT', new THREE.BufferAttribute(tone, 4));
const rnd = new Float32Array(N); for (let i = 0; i < N; i++) rnd[i] = Math.random();
geo.setAttribute('aR', new THREE.BufferAttribute(rnd, 1));

const uniforms = {
  uTime: { value: 0 }, uMorph: { value: 0 }, uMouse: { value: new THREE.Vector3(99, 99, 0) }, uW: { value: new THREE.Vector3(.7, .5, .6) },
  uSize: { value: (P.size || 2.3) * (REC ? 1.5 : 1) }, uPR: { value: renderer.getPixelRatio() },
  uColor: { value: col(css('--accent') || '#e2a15b') }, uColor2: { value: col(css('--ink') || '#f3e7d6') }, uAlpha: { value: P.alpha || .8 },
};
const light = P.blend === 'normal';
const mat = new THREE.ShaderMaterial({
  uniforms, transparent: true, depthWrite: false, blending: light ? THREE.NormalBlending : THREE.AdditiveBlending,
  vertexShader: `
    attribute vec3 aB; attribute vec3 aC; attribute vec3 aD; attribute vec4 aT; attribute float aR;
    uniform float uTime,uMorph,uSize,uPR; uniform vec3 uMouse,uW;
    varying float vR; varying float vGlow; varying float vTone;
    float stg(float m){ return smoothstep(aR*.35, aR*.35+.65, clamp(m,0.,1.)); }
    void main(){
      float m1=stg(uMorph), m2=stg(uMorph-1.), m3=stg(uMorph-2.);
      vec3 p = mix(position, aB, m1); p = mix(p, aC, m2); p = mix(p, aD, m3);
      float t = mix(aT.x, aT.y, m1); t = mix(t, aT.z, m2); t = mix(t, aT.w, m3);
      p += vec3(sin(uTime*uW.x+aR*40.), cos(uTime*uW.y+aR*30.), sin(uTime*uW.z+aR*20.))*.022;
      vec4 wp = modelMatrix*vec4(p,1.);
      vec3 d = wp.xyz-uMouse; float f = 1.-smoothstep(0.,1.4,length(d.xy));
      wp.xyz += normalize(d+1e-4)*f*.9; vGlow=f; vTone=t;
      vec4 mv = viewMatrix*wp; gl_Position = projectionMatrix*mv;
      gl_PointSize = uSize*uPR*(.6+aR*.8)*(9./-mv.z); vR=aR;
    }`,
  fragmentShader: `
    uniform vec3 uColor,uColor2; uniform float uAlpha; varying float vR; varying float vGlow; varying float vTone;
    void main(){
      float d=length(gl_PointCoord-.5); if(d>.5) discard;
      float a=1.-smoothstep(0.,.5,d);
      vec3 c = mix(uColor, uColor2, clamp(vTone*.85+vR*.15,0.,1.));
      c = mix(c, uColor2, vGlow*.6);
      gl_FragColor = vec4(c, a*uAlpha*(.35+.9*vTone));
    }`,
});
const points = new THREE.Points(geo, mat); scene.add(points);
const sc = REC ? .78 : 1;
function layout() {
  renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  if (REC) { points.position.set(0, .9, 0); points.scale.setScalar(sc); } else { points.position.set(2.2, .3, 0); points.scale.setScalar(1.05); }
}
layout(); addEventListener('resize', layout);

const ndc = new THREE.Vector2(), ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0), hit = new THREE.Vector3(), target = new THREE.Vector3(99, 99, 0);
addEventListener('pointermove', e => { ndc.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1); ray.setFromCamera(ndc, camera); ray.ray.intersectPlane(plane, hit); target.copy(hit); });
addEventListener('pointerleave', () => target.set(99, 99, 0));

const st = { morph: 0, rotY: 0 };
const clock = new THREE.Clock();

if (REC) {
  // 6 s seamless loop: hold s0 -> every shape in turn -> back to s0. phase in [0,1)
  uniforms.uW.value.set(1, 1, 1);
  const ease = x => x * x * (3 - 2 * x), seg = (a, b, x) => ease(Math.min(1, Math.max(0, (x - a) / (b - a))));
  window.__rec = ph => {
    let m = 0;
    if (K > 1) {
      const fwd = .66 / (K - 1);                      // forward morphs share 12%..66%, return 78%..96%
      for (let k = 1; k < K; k++) { const a = .12 + (k - 1) * fwd, b = a + fwd * .62; m += seg(a, b, ph) * 1; }
      m = m * (1 - seg(.78, .96, ph)) ;
    }
    st.morph = m; uniforms.uMorph.value = m; uniforms.uTime.value = ph * Math.PI * 2; uniforms.uMouse.value.set(99, 99, 0);
    points.rotation.y = Math.sin(ph * Math.PI * 2) * .32 + st.rotY; points.rotation.x = .12;
    renderer.render(scene, camera);
  };
  window.__recReady = true;
} else {
  const gsap = window.gsap, ScrollTrigger = window.ScrollTrigger;
  gsap.registerPlugin(ScrollTrigger);
  if (!reduce) {
    gsap.fromTo('#gl', { opacity: 1 }, { opacity: .3, ease: 'none', scrollTrigger: { trigger: '.stats', start: 'top 80%', end: 'top 30%', scrub: true } });
    gsap.fromTo('#gl', { opacity: .3 }, { opacity: .9, ease: 'none', immediateRender: false, scrollTrigger: { trigger: '#visit', start: 'top 90%', end: 'top 40%', scrub: true } });
    const tl = gsap.timeline({ scrollTrigger: { trigger: 'main', start: 'top top', end: 'bottom bottom', scrub: 1.2 } });
    for (let k = 1; k < K; k++) tl.to(st, { morph: k, rotY: Math.PI * .22 * k, duration: 1 }).to(st, { duration: .6 });
  }
  window.__setMorph = m => { st.morph = m };               // QA hook: jump to any state
  (function tick() {
    const t = clock.getElapsedTime();
    uniforms.uTime.value = t; uniforms.uMorph.value = st.morph; uniforms.uMouse.value.lerp(target, .12);
    points.rotation.y = st.rotY + (reduce ? 0 : Math.sin(t * .3) * .25); points.rotation.x = .12;
    renderer.render(scene, camera); requestAnimationFrame(tick);
  })();
  // DOM motion that needs GSAP (desktop only)
  if (!reduce) {
    const el = document.getElementById('storyText');
    el.innerHTML = el.textContent.split('').map(c => c === ' ' ? ' ' : `<span class="ch">${c}</span>`).join('');
    gsap.to('#storyText .ch', { opacity: 1, stagger: .02, ease: 'none', scrollTrigger: { trigger: '.story', start: 'top 70%', end: 'bottom 60%', scrub: true } });
    const track = document.getElementById('track'), loop = gsap.to(track, { xPercent: -50, ease: 'none', duration: 22, repeat: -1 });
    ScrollTrigger.create({ onUpdate: s => { gsap.to(loop, { timeScale: 1 + Math.min(Math.abs(s.getVelocity()) / 300, 5), duration: .2, overwrite: true }); gsap.to(loop, { timeScale: 1, duration: 1, delay: .2 }); } });
  }
  const cur = document.getElementById('cursor');
  addEventListener('pointermove', e => gsap.to(cur, { x: e.clientX, y: e.clientY, duration: .25, ease: 'power3.out' }));
  document.querySelectorAll('[data-hover]').forEach(a => { a.addEventListener('mouseenter', () => cur.classList.add('big')); a.addEventListener('mouseleave', () => cur.classList.remove('big')); });
}
document.documentElement.classList.add('gl-ready');
