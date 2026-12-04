import * as THREE from './vendor/cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';
gsap.registerPlugin(ScrollTrigger);
const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches,mobile=innerWidth<800;
document.querySelectorAll('.rv').forEach(el=>{if(reduce)return;gsap.to(el,{opacity:1,y:0,duration:.9,ease:'power3.out',scrollTrigger:{trigger:el,start:'top 88%'}})});
document.querySelectorAll('[data-c]').forEach(el=>{const to=+el.dataset.c,d=+el.dataset.d,o={v:0};const set=()=>el.textContent=d?o.v.toFixed(d):Math.round(o.v).toLocaleString('ru-RU');
  if(reduce){o.v=to;set();return}ScrollTrigger.create({trigger:el,start:'top 90%',once:true,onEnter:()=>gsap.to(o,{v:to,duration:1.8,ease:'power2.out',onUpdate:set})})});
const mq=gsap.to('#trk',{xPercent:-50,duration:22,ease:'none',repeat:-1});if(reduce)mq.pause();
let r;try{r=new THREE.WebGLRenderer({canvas:document.getElementById('gl'),antialias:!mobile,alpha:true})}catch(e){}
if(r&&!reduce){
  r.setPixelRatio(Math.min(devicePixelRatio,mobile?1.5:2));const sc=new THREE.Scene(),cam=new THREE.PerspectiveCamera(45,1,.1,100);cam.position.z=9;
  const N=mobile?700:1600,p=new Float32Array(N*3);for(let i=0;i<N;i++){const a=Math.random()*6.283,b=Math.acos(2*Math.random()-1),rr=3+Math.random()*1.2;
    p[i*3]=rr*Math.sin(b)*Math.cos(a);p[i*3+1]=rr*Math.sin(b)*Math.sin(a)*.55;p[i*3+2]=rr*Math.cos(b)}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(p,3));
  const m=new THREE.PointsMaterial({color:new THREE.Color('#d9b26a'),size:.04,transparent:true,opacity:.7,depthWrite:false,blending:THREE.AdditiveBlending});
  const pts=new THREE.Points(g,m);sc.add(pts);
  const ring=new THREE.Mesh(new THREE.TorusGeometry(2.2,.025,16,160),new THREE.MeshBasicMaterial({color:new THREE.Color('#d63a2f'),transparent:true,opacity:.8}));sc.add(ring);
  const fit=()=>{cam.aspect=innerWidth/innerHeight;cam.updateProjectionMatrix();r.setSize(innerWidth,innerHeight);const x=innerWidth<800?0:3.4;pts.position.x=ring.position.x=x};fit();addEventListener('resize',fit);
  let mx=0,my=0,sp=0;addEventListener('pointermove',e=>{mx=e.clientX/innerWidth-.5;my=e.clientY/innerHeight-.5});
  ScrollTrigger.create({onUpdate:s=>sp=s.progress});
  (function f(t){t*=.001;pts.rotation.y=t*.08+mx;pts.rotation.x=my*.5+sp*2;ring.rotation.x=1.1+my*.4+sp*3;ring.rotation.y=t*.3+mx;m.opacity=Math.max(.12,.7-sp);r.render(sc,cam);requestAnimationFrame(f)})(0);
}
