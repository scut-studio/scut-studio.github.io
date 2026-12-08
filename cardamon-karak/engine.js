// Desktop-only particle hero. Never loaded on phones (index.html decides). Config: <script id="hero-config" type="application/json">.
import * as THREE from './vendor/three/three.module.js';
import { shapeFromImage, procedural } from './shape-from-image.js';
const CFG = JSON.parse(document.getElementById('hero-config').textContent);
const REC = /[?&]rec=1/.test(location.search);               // phone-video recorder: deterministic frames, no scroll
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const P = CFG.particles || {};
const STEAM = !!P.steam && !reduce;                          // signature mode: idle = rising steam, cursor trail pulls it into the photo cup
const NS = 32, LIFE = 4.0;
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
  ? shapeFromImage(s.src, N, { size: s.size, height: s.height, depth: s.depth, thick: s.thick, maxSide: s.maxSide, alphaCut: s.alphaCut, edge: s.edge, seed: s.seed })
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
const aCol = new Float32Array(N * 3); if (shapes[0].col) aCol.set(shapes[0].col);
geo.setAttribute('aCol', new THREE.BufferAttribute(aCol, 3));
const aColB = new Float32Array(N * 3); if (shapes[1].col) aColB.set(shapes[1].col);
geo.setAttribute('aColB', new THREE.BufferAttribute(aColB, 3));
geo.setAttribute('aR', new THREE.BufferAttribute(rnd, 1));

const uniforms = {
  uTime: { value: 0 }, uMorph: { value: 0 }, uMouse: { value: new THREE.Vector3(99, 99, 0) }, uW: { value: new THREE.Vector3(.7, .5, .6) },
  uSize: { value: (P.size || 2.3) * (REC ? 1.5 : 1) }, uPR: { value: renderer.getPixelRatio() },
  uColor: { value: col(css('--accent') || '#e2a15b') }, uColor2: { value: col(css('--ink') || '#f3e7d6') }, uAlpha: { value: P.alpha || .8 },
  uMode: { value: STEAM ? 1 : 0 }, uPhoto: { value: P.photoColor ? 1 : 0 }, uNow: { value: 0 }, uSteam: { value: 0 },
  uStamp: { value: Array.from({ length: NS }, () => new THREE.Vector3(99, 99, -999)) }, uR: { value: P.brush || 1.15 },
};
const light = P.blend === 'normal';
const mat = new THREE.ShaderMaterial({
  uniforms, transparent: true, depthWrite: false, blending: light ? THREE.NormalBlending : THREE.AdditiveBlending,
  vertexShader: `
    attribute vec3 aB; attribute vec3 aC; attribute vec3 aD; attribute vec4 aT; attribute float aR; attribute vec3 aCol; attribute vec3 aColB;
    uniform float uTime,uMorph,uSize,uPR,uMode,uNow,uSteam,uR,uPhoto; uniform vec3 uMouse,uW; uniform vec3 uStamp[${NS}];
    varying float vR; varying float vGlow; varying float vTone; varying vec3 vCol; varying float vAsm; varying float vSteamA; varying float vPh;
    float stg(float m){ return smoothstep(aR*.35, aR*.35+.65, clamp(m,0.,1.)); }
    void main(){
      float m1=stg(uMorph), m2=stg(uMorph-1.), m3=stg(uMorph-2.);
      vec3 p0 = position; float asmb = 1.; vSteamA = 0.; float stt = 1.;
      if(uMode>.5){
        vec2 wxy = (modelMatrix*vec4(position,1.)).xy; float b = 0.;
        for(int i=0;i<${NS};i++){ vec3 s=uStamp[i]; float age=uNow-s.z; if(age<0.||age>${LIFE.toFixed(1)}) continue;
          float life = 1.-smoothstep(${LIFE.toFixed(1)}*.3, ${LIFE.toFixed(1)}, age); b = max(b, life*(1.-smoothstep(uR*.5, uR, length(wxy-s.xy)))); }
        asmb = smoothstep(aR*.28, aR*.28+.62, b); asmb = asmb*asmb*(3.-2.*asmb);
        float h1 = fract(sin(aR*127.1)*43758.5453), h2 = fract(sin(aR*311.7+1.3)*43758.5453), h3 = fract(sin(aR*74.7+2.9)*43758.5453);
        float k = 1.+floor(h1*2.); float ph = fract(aR*7.31+uSteam*k);
        vec3 sp = vec3((h2-.5)*(1.1+ph*2.4)+sin(ph*7.+h3*6.28)*.5*ph, .2+ph*4.4, (h3-.5)*1.5);
        p0 = mix(sp, position, asmb); vSteamA = (1.-asmb)*sin(ph*3.14159); stt = 1.-asmb*.45;
      }
      vAsm = max(asmb, m1); vCol = mix(aCol, aColB, m1); vPh = uPhoto*(1.-m2);
      vec3 p = mix(p0, aB, m1); p = mix(p, aC, m2); p = mix(p, aD, m3);
      float t = mix(aT.x, aT.y, m1); t = mix(t, aT.z, m2); t = mix(t, aT.w, m3);
      p += vec3(sin(uTime*uW.x+aR*40.), cos(uTime*uW.y+aR*30.), sin(uTime*uW.z+aR*20.))*.022;
      vec4 wp = modelMatrix*vec4(p,1.);
      vec3 d = wp.xyz-uMouse; float f = 1.-smoothstep(0.,1.4,length(d.xy));
      wp.xyz += normalize(d+1e-4)*f*(uMode>.5?.0:.9); vGlow=f; vTone=t;
      vec4 mv = viewMatrix*wp; gl_Position = projectionMatrix*mv;
      gl_PointSize = uSize*uPR*(.6+aR*.8)*(9./-mv.z)*(uMode>.5?mix(2.4,1.,vAsm):1.); vR=aR; vSteamA*=(1.-m1);
    }`,
  fragmentShader: `
    uniform vec3 uColor,uColor2; uniform float uAlpha,uMode; varying float vR; varying float vGlow; varying float vTone; varying vec3 vCol; varying float vAsm; varying float vSteamA; varying float vPh;
    void main(){
      float d=length(gl_PointCoord-.5); if(d>.5) discard;
      float a=1.-smoothstep(0.,.5,d);
      vec3 c = mix(uColor, uColor2, clamp(vTone*.85+vR*.15,0.,1.));
      c = mix(c, uColor2, vGlow*.6);
      float al = a*uAlpha*(.35+.9*vTone);
      if(vPh>0.){ float mx = max(vCol.r, max(vCol.g, vCol.b)); c = mix(c, vCol/max(mx,.02)*min(1.,.5+mx*.75), vPh); al = a*uAlpha*(.8+.3*vTone); }
      if(uMode>.5){ vec3 sc = mix(uColor2, uColor, .25); c = mix(sc, c, smoothstep(.0,.35,vAsm)); al = mix(a*vSteamA*.2, al, smoothstep(.0,.35,vAsm)); }
      gl_FragColor = vec4(c, al);
    }`,
});
const points = new THREE.Points(geo, mat); scene.add(points);
const sc = REC ? .78 : 1;
function layout() {
  renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  if (REC) { points.position.set(0, -.35, 0); points.scale.setScalar(sc); } else { points.position.set(2.2, .3, 0); points.scale.setScalar(1.05); }
}
layout(); addEventListener('resize', layout);

const ndc = new THREE.Vector2(), ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0), hit = new THREE.Vector3(), target = new THREE.Vector3(99, 99, 0);
addEventListener('pointermove', e => { lastMove = performance.now(); ndc.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1); ray.setFromCamera(ndc, camera); ray.ray.intersectPlane(plane, hit); target.copy(hit); if (STEAM && !REC && lastS.distanceTo(hit) > .28) { stamp(hit.x, hit.y, clock.getElapsedTime()); lastS.set(hit.x, hit.y); } });
addEventListener('pointerleave', () => target.set(99, 99, 0));

const st = { morph: 0, rotY: 0 };
const clock = new THREE.Clock();
// ---- brush trail (steam mode): ring buffer of cursor stamps {x,y,birth}; shader pulls steam into the cup near fresh stamps
let sHead = 0, lastS = new THREE.Vector2(99, 99), lastMove = 0;
const stamp = (x, y, birth) => { uniforms.uStamp.value[sHead].set(x, y, birth); sHead = (sHead + 1) % NS; };
const sweep = (t0, cx, cy, wx, wy, n = 30, gap = .05) => { for (let j = 0; j < n; j++) { const u = j / (n - 1); stamp(cx + Math.sin(u * Math.PI * 2.6) * wx, cy + (.9 - 1.8 * u) * wy, t0 + j * gap); } };

if (REC) {
  // 6 s seamless loop: hold s0 -> every shape in turn -> back to s0. phase in [0,1)
  uniforms.uW.value.set(1, 1, 1);
  if (STEAM) { sweep(.55, 0, -.35, 1.15, 1.2, 30, .05); window.__posterPh = .4; }
  const ease = x => x * x * (3 - 2 * x), seg = (a, b, x) => ease(Math.min(1, Math.max(0, (x - a) / (b - a))));
  window.__rec = ph => {
    let m = 0;
    if (STEAM) { uniforms.uNow.value = ph * 6; uniforms.uSteam.value = ph; }
    if (K > 1 && !STEAM) {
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
  let lureT = -99; if (STEAM) { lureT = .6; sweep(.7, points.position.x, points.position.y, 1.5, 1.3); }
  (function tick() {
    const t = clock.getElapsedTime();
    uniforms.uTime.value = t; uniforms.uNow.value = t; uniforms.uSteam.value = t / 6; uniforms.uMorph.value = st.morph;
    if (STEAM && t - lureT > 9 && performance.now() - lastMove > 7000) { lureT = t; sweep(t + .1, points.position.x, points.position.y, 1.5, 1.3); }   // idle lure: the cup assembles by itself now and then uniforms.uMouse.value.lerp(target, .12);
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
