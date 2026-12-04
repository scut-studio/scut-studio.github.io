import * as THREE from './vendor/cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';
gsap.registerPlugin(ScrollTrigger);
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- Particle shapes (procedural point clouds) ---------- */
const N = innerWidth < 720 ? 9000 : 16000;
const rand = (a,b)=>a+Math.random()*(b-a);

function cupShape(){ // cup + saucer + steam
  const p = new Float32Array(N*3);
  for(let i=0;i<N;i++){
    const r = Math.random(); let x,y,z;
    if(r<.55){ // cup body: tapered cylinder surface
      const h = rand(-1,1), rad = 1.05 - (1-h)*.12, a = rand(0,Math.PI*2);
      x = Math.cos(a)*rad; z = Math.sin(a)*rad; y = h*.95;
    } else if(r<.65){ // coffee surface
      const a=rand(0,Math.PI*2), rr=Math.sqrt(Math.random())*1.0;
      x=Math.cos(a)*rr; z=Math.sin(a)*rr; y=.8;
    } else if(r<.75){ // handle (torus segment)
      const a=rand(-Math.PI/2,Math.PI/2), b=rand(0,Math.PI*2), R=.45, t=.09;
      x=1.05+Math.cos(a)*(R+t*Math.cos(b)); y=Math.sin(a)*(R+t*Math.cos(b))+.05; z=t*Math.sin(b);
    } else if(r<.88){ // saucer
      const a=rand(0,Math.PI*2), rr=Math.sqrt(Math.random())*1.9;
      x=Math.cos(a)*rr; z=Math.sin(a)*rr; y=-1.0+rr*rr*.03;
    } else { // steam ribbons
      const s = Math.floor(rand(0,3)), t = Math.random();
      y = .9 + t*1.9; x = (s-1)*.38 + Math.sin(t*7+s*2)*.18; z = Math.cos(t*5+s)*.12 + rand(-.04,.04);
    }
    p[i*3]=x; p[i*3+1]=y-.2; p[i*3+2]=z;
  }
  return p;
}
function mountainShape(){ // Alatau ridge
  const p = new Float32Array(N*3);
  const peaks = [[-2.6,1.1,.9],[-1.2,1.9,1.1],[0.3,2.4,1.0],[1.6,1.6,.9],[2.9,1.0,1.0]];
  for(let i=0;i<N;i++){
    const x = rand(-4,4), z = rand(-1.2,1.2);
    let h = 0; for(const [px,ph,w] of peaks){ h = Math.max(h, ph*Math.exp(-((x-px)**2)/(w*w*.9)) ); }
    h *= (1 - Math.abs(z)/1.6);
    const y = Math.random()<.85 ? h*Math.pow(Math.random(),.35) : h;
    p[i*3]=x; p[i*3+1]=y-1.2; p[i*3+2]=z;
  }
  return p;
}
function beanShape(){ // coffee bean: ellipsoid with a groove
  const p = new Float32Array(N*3);
  for(let i=0;i<N;i++){
    const u=rand(0,Math.PI*2), v=Math.acos(rand(-1,1));
    let x=Math.sin(v)*Math.cos(u)*1.25, y=Math.sin(v)*Math.sin(u)*1.8, z=Math.cos(v)*.85;
    if(z>0){ const g=Math.exp(-(x*x)/0.03); z -= g*.45; x += Math.sin(y*2.2)*.08*g; }
    p[i*3]=x; p[i*3+1]=y; p[i*3+2]=z;
  }
  return p;
}

const canvas = document.getElementById('gl');
const renderer = new THREE.WebGLRenderer({canvas, antialias:true, alpha:true});
renderer.setPixelRatio(Math.min(devicePixelRatio,2));
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(40, innerWidth/innerHeight, .1, 100);
camera.position.set(0,0,9);

const geo = new THREE.BufferGeometry();
const A = cupShape(), B = mountainShape(), C = beanShape();
geo.setAttribute('position', new THREE.BufferAttribute(A,3));
geo.setAttribute('aB', new THREE.BufferAttribute(B,3));
geo.setAttribute('aC', new THREE.BufferAttribute(C,3));
const rnd = new Float32Array(N); for(let i=0;i<N;i++) rnd[i]=Math.random();
geo.setAttribute('aR', new THREE.BufferAttribute(rnd,1));

const uniforms = {
  uTime:{value:0}, uMorph:{value:0}, uMouse:{value:new THREE.Vector3(99,99,0)},
  uSize:{value: innerWidth<720? 2.2 : 2.6}, uPR:{value:renderer.getPixelRatio()}
};
const mat = new THREE.ShaderMaterial({
  uniforms, transparent:true, depthWrite:false, blending:THREE.AdditiveBlending,
  vertexShader:`
    attribute vec3 aB; attribute vec3 aC; attribute float aR;
    uniform float uTime,uMorph,uSize,uPR; uniform vec3 uMouse;
    varying float vR; varying float vGlow;
    void main(){
      float m1 = smoothstep(0.,1.,clamp(uMorph,0.,1.));
      float m2 = smoothstep(0.,1.,clamp(uMorph-1.,0.,1.));
      // stagger per particle so the morph feels like a swarm
      vec3 p = mix(position, aB, smoothstep(aR*.35, aR*.35+.65, m1));
      p = mix(p, aC, smoothstep(aR*.35, aR*.35+.65, m2));
      // idle drift
      p += vec3(sin(uTime*.7+aR*40.), cos(uTime*.5+aR*30.), sin(uTime*.6+aR*20.))*.025;
      vec4 wp = modelMatrix*vec4(p,1.);
      // mouse repel
      vec3 d = wp.xyz - uMouse; float dist = length(d.xy);
      float f = smoothstep(1.4,0.,dist);
      wp.xyz += normalize(d+1e-4)*f*.9;
      vGlow = f;
      vec4 mv = viewMatrix*wp;
      gl_Position = projectionMatrix*mv;
      gl_PointSize = uSize*uPR*(0.6+aR*.8)*(9./-mv.z);
      vR = aR;
    }`,
  fragmentShader:`
    varying float vR; varying float vGlow;
    void main(){
      float d = length(gl_PointCoord-.5); if(d>.5) discard;
      float a = smoothstep(.5,0.,d);
      vec3 c = mix(vec3(.89,.63,.36), vec3(.95,.9,.84), vR*.7);
      c = mix(c, vec3(1.,.55,.3), vGlow);
      gl_FragColor = vec4(c, a*.75);
    }`
});
const points = new THREE.Points(geo, mat);
scene.add(points);

function layout(){
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth/innerHeight; camera.updateProjectionMatrix();
  const mobile = innerWidth < 720;
  points.position.set(mobile?0:2.2, mobile?1.3:.4, 0);
  points.scale.setScalar(mobile?.8:1);
}
layout(); addEventListener('resize', layout);

/* mouse -> world on z=0 plane */
const ndc = new THREE.Vector2(), ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0,0,1),0), hit = new THREE.Vector3();
let target = new THREE.Vector3(99,99,0);
addEventListener('pointermove', e=>{
  ndc.set(e.clientX/innerWidth*2-1, -(e.clientY/innerHeight)*2+1);
  ray.setFromCamera(ndc,camera); ray.ray.intersectPlane(plane,hit); target.copy(hit);
});
addEventListener('pointerleave', ()=>target.set(99,99,0));

/* dim particles behind dense content so text stays readable */
if(!reduce){
  gsap.fromTo('#gl',{opacity:1},{opacity:.3,ease:'none',scrollTrigger:{trigger:'.stats',start:'top 80%',end:'top 30%',scrub:true}});
  gsap.fromTo('#gl',{opacity:.3},{opacity:.9,ease:'none',immediateRender:false,scrollTrigger:{trigger:'#visit',start:'top 90%',end:'top 40%',scrub:true}});
}
/* scroll choreography: cup -> mountains -> bean */
const st = {morph:0, rotY:0, x:0};
if(!reduce){
  gsap.timeline({scrollTrigger:{trigger:'main', start:'top top', end:'bottom bottom', scrub:1.2}})
    .to(st,{morph:1, rotY:Math.PI*.15, duration:1})
    .to(st,{morph:1, duration:.6})
    .to(st,{morph:2, rotY:Math.PI*1.1, duration:1.2})
    .to(st,{duration:.6});
}

const clock = new THREE.Clock();
(function tick(){
  const t = clock.getElapsedTime();
  uniforms.uTime.value = t;
  uniforms.uMorph.value = st.morph;
  uniforms.uMouse.value.lerp(target, .12);
  points.rotation.y = st.rotY + (reduce?0:Math.sin(t*.3)*.25);
  points.rotation.x = .18;
  renderer.render(scene,camera);
  requestAnimationFrame(tick);
})();

/* ---------- DOM motion ---------- */
if(!reduce){

  // story: text lights up letter by letter on scroll
  const el = document.getElementById('storyText');
  el.innerHTML = el.textContent.split('').map(c=>c===' '?' ':`<span class="ch">${c}</span>`).join('');
  gsap.to('#storyText .ch',{opacity:1,stagger:.02,ease:'none',
    scrollTrigger:{trigger:'.story',start:'top 70%',end:'bottom 60%',scrub:true}});

  gsap.utils.toArray('.reveal').forEach(r=>gsap.to(r,{opacity:1,y:0,duration:1,ease:'power3.out',
    scrollTrigger:{trigger:r,start:'top 88%'}}));

  // marquee follows scroll velocity
  const track = document.getElementById('track');
  const loop = gsap.to(track,{xPercent:-50,ease:'none',duration:22,repeat:-1});
  ScrollTrigger.create({onUpdate:s=>{ gsap.to(loop,{timeScale:1+Math.min(Math.abs(s.getVelocity())/300,5),duration:.2,overwrite:true});
    gsap.to(loop,{timeScale:1,duration:1,delay:.2}); }});
}
// count-up stats
document.querySelectorAll('[data-count]').forEach(b=>{
  const end=+b.dataset.count, dec=+(b.dataset.dec||0), suf=b.dataset.suffix||'', o={v:0};
  const fmt=v=>v.toFixed(dec).replace('.',',')+suf;
  if(reduce){ b.textContent=fmt(end); return; }
  gsap.to(o,{v:end,duration:2,ease:'power2.out',scrollTrigger:{trigger:b,start:'top 90%'},onUpdate:()=>b.textContent=fmt(o.v)});
});
// menu panels: one open at a time
document.querySelectorAll('.panel').forEach(p=>p.addEventListener('mouseenter',()=>{
  document.querySelectorAll('.panel').forEach(q=>q.classList.toggle('open',q===p));
}));
// custom cursor
const cur = document.getElementById('cursor');
addEventListener('pointermove',e=>gsap.to(cur,{x:e.clientX,y:e.clientY,duration:.25,ease:'power3.out'}));
document.querySelectorAll('[data-hover]').forEach(a=>{
  a.addEventListener('mouseenter',()=>cur.classList.add('big'));
  a.addEventListener('mouseleave',()=>cur.classList.remove('big'));
});
