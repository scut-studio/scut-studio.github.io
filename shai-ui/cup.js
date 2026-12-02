
const stage=document.querySelector('.cup-stick'),canvas=document.getElementById('cupC');
const small=matchMedia('(max-width:900px)').matches;
const reduce=matchMedia('(prefers-reduced-motion:reduce)').matches;
let started=false;
const SEQ=small&&!/[?&]cup3d/.test(location.search);
const SEQN=150;
// v2: don't fight the hero for CPU/network. Boot the 1.2 MB cup when it is near AND the page is "warm":
// first scroll/touch/key, or 2.5 s after load, whichever comes first.
let warm=false;const warmUp=()=>{if(warm)return;warm=true;tryBoot()};
['scroll','pointerdown','keydown','wheel','touchstart'].forEach(e=>addEventListener(e,warmUp,{once:true,passive:true}));
(document.readyState==='complete'?Promise.resolve():new Promise(r=>addEventListener('load',r,{once:true}))).then(()=>setTimeout(warmUp,2500));
let near=false;function tryBoot(){if(near&&warm&&!started){started=true;io.disconnect();boot()}}
const io=new IntersectionObserver(es=>{near=es[0].isIntersecting;tryBoot()},{rootMargin:'1600px 0px'});
if(!SEQ)io.observe(document.querySelector('.cup'));else seqBoot();

/* ---------- phones: scroll-scrubbed pre-rendered turntable (cup/m/0001.webp…) ---------- */
function seqBoot(){
 const ctx=canvas.getContext('2d');let meta=null,imgs=[],ok=[],bm={},pend={},P=0,vis=false,dirty=true,raf=0,started2=false;
 const pad=n=>String(n).padStart(4,'0');
 function size(){const d=Math.min(devicePixelRatio||1,2),W=Math.round(stage.clientWidth*d),H=Math.round(stage.clientHeight*d);
  if(canvas.width!==W||canvas.height!==H){canvas.width=W;canvas.height=H;dirty=true}}
 function load(){if(started2)return;started2=true;
  fetch('cup/m/meta.json').then(r=>r.json()).then(m=>{meta=m;
   const order=[];for(let i=0;i<SEQN;i+=8)order.push(i);for(let i=0;i<SEQN;i++)if(i%8)order.push(i);
   let q=0;const next=()=>{if(q>=order.length)return;const i=order[q++];const im=new Image();im.decoding='async';
    im.onload=()=>{imgs[i]=im;ok[i]=1;if(!stage.classList.contains('cup-ready')){stage.classList.add('cup-ready')}dirty=true;req();next()};im.onerror=next;im.src='cup/m/'+pad(i+1)+'.webp'};
   next();next();next()})}
 function near(i,set){for(let d=0;d<SEQN;d++){if(set[i-d])return i-d;if(set[i+d])return i+d}return -1}
 function warm(c){if(typeof createImageBitmap!=='function')return;
  for(let d=0;d<=8;d++)[c+d,c-d].forEach(i=>{if(i<0||i>=SEQN||bm[i]||pend[i]||!ok[i])return;pend[i]=1;
   createImageBitmap(imgs[i]).then(b=>{delete pend[i];bm[i]=b;dirty=true;req()},()=>{delete pend[i]})});
  for(const k in bm)if(Math.abs(k-c)>18){bm[k].close&&bm[k].close();delete bm[k]}}
 function draw(src,a){
  const W=canvas.width,H=canvas.height,k=W/meta.w;      // frames were rendered on a meta.w x meta.h stage: scale by width, keep vertical centre
  const dw=meta.bw*k,dh=meta.bh*k,x=meta.bx*k,y=(meta.by+meta.bh/2)/meta.h*H-dh/2;
  ctx.globalAlpha=a;ctx.drawImage(src,x,y,dw,dh)}
 function tick(){raf=0;if(!meta)return;
  const tp=window.__cupP||0,d=tp-P;P=Math.abs(d)<.0005?tp:P+d*.18;
  const a=Math.round(P*(SEQN-1));warm(a);   // nearest frame, no cross-blend (a turning handle would ghost)
  const ia=near(a,bm);
  if(dirty||Math.abs(d)>.0005){ctx.clearRect(0,0,canvas.width,canvas.height);
   if(ia>=0)draw(bm[ia],1)
   else{const j=near(a,ok);if(j>=0)draw(imgs[j],1)}
   ctx.globalAlpha=1;dirty=false}
  if(Math.abs(tp-P)>.0005||dirty)req()}
 function req(){if(!raf&&vis)raf=requestAnimationFrame(tick)}
 new IntersectionObserver(es=>{const e=es[0];if(e.isIntersecting||e.boundingClientRect.top<innerHeight*3)load();},{rootMargin:'300% 0px'}).observe(document.querySelector('.cup'));
 new IntersectionObserver(es=>{vis=es[0].isIntersecting;if(vis){size();req()}}).observe(stage);
 addEventListener('scroll',req,{passive:true});addEventListener('resize',()=>{size();req()});size();
}

const sm=(a,b,x)=>{x=Math.min(1,Math.max(0,(x-a)/(b-a)));return x*x*(3-2*x)};
const lerp=(a,b,t)=>a+(b-a)*t;

async function boot(){
 const [THREE,{GLTFLoader},{MeshoptDecoder},{RoomEnvironment}]=await Promise.all([import('three'),import('three/addons/loaders/GLTFLoader.js'),import('three/addons/libs/meshopt_decoder.module.js'),import('three/addons/environments/RoomEnvironment.js')]);
 const renderer=new THREE.WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:'high-performance',preserveDrawingBuffer:false});
 renderer.setPixelRatio(Math.min(devicePixelRatio,small?1.35:2));
 renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.05;renderer.outputColorSpace=THREE.SRGBColorSpace;
 const scene=new THREE.Scene();
 const pm=new THREE.PMREMGenerator(renderer);scene.environment=pm.fromScene(new RoomEnvironment(),.04).texture;scene.environmentIntensity=.55;
 const camera=new THREE.PerspectiveCamera(30,1,.01,50);
 const key=new THREE.DirectionalLight(0xffc27a,3.2);key.position.set(2.5,4,2.5);scene.add(key);
 const rim=new THREE.DirectionalLight(0xffa24a,3.4);rim.position.set(-3,1.5,-3);scene.add(rim);
 const fill=new THREE.DirectionalLight(0xbfd2ff,.5);fill.position.set(-2,1,3);scene.add(fill);

 const group=new THREE.Group();scene.add(group);
 let cupMesh=null,liquid=null,R=1,center=new THREE.Vector3(),ready=false;
 const liqMat=new THREE.MeshPhysicalMaterial({color:0xd9b76a,roughness:.06,metalness:0,clearcoat:1,clearcoatRoughness:.05,side:THREE.DoubleSide,emissive:0x4a1c04,emissiveIntensity:.25});
 const prof=[[-.30,0],[-.28,.25],[-.2,.45],[-.1,.55],[0,.60],[.2,.67],[.5,.75]];
 const rAt=y=>{for(let i=1;i<prof.length;i++){if(y<=prof[i][0]){const a=prof[i-1],b=prof[i],t=(y-a[0])/(b[0]-a[0]);return lerp(a[1],b[1],t)}}return prof[prof.length-1][1]};
 const Y0=-.285,Y1=.40;let lastLevel=-1;
 function setLevel(L){
  if(Math.abs(L-lastLevel)<.002)return;lastLevel=L;
  if(liquid){liquid.geometry.dispose();liquid.visible=L>.01}if(L<=.01||!liquid)return;
  const top=lerp(Y0,Y1,L),pts=[new THREE.Vector2(0,Y0)];
  for(let i=0;i<=9;i++){const y=lerp(Y0,top,i/9);pts.push(new THREE.Vector2(Math.max(.01,rAt(y)*.965),y))}
  pts.push(new THREE.Vector2(0,top));
  liquid.geometry=new THREE.LatheGeometry(pts,48);
 }

 // steam
 const N=small?40:64,sp=new Float32Array(N*3),sc=new Float32Array(N*3),life=new Float32Array(N),vel=[];
 for(let i=0;i<N;i++){life[i]=Math.random();vel.push({x:(Math.random()-.5)*.02,z:(Math.random()-.5)*.012,y:.03+Math.random()*.03,ph:Math.random()*6.28})}
 const tx=document.createElement('canvas');tx.width=tx.height=64;const cx=tx.getContext('2d'),gr=cx.createRadialGradient(32,32,0,32,32,32);gr.addColorStop(0,'rgba(255,255,255,1)');gr.addColorStop(1,'rgba(255,255,255,0)');cx.fillStyle=gr;cx.fillRect(0,0,64,64);
 const sg=new THREE.BufferGeometry();sg.setAttribute('position',new THREE.BufferAttribute(sp,3));sg.setAttribute('color',new THREE.BufferAttribute(sc,3));
 const steam=new THREE.Points(sg,new THREE.PointsMaterial({size:.04,map:new THREE.CanvasTexture(tx),vertexColors:true,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,sizeAttenuation:true}));
 steam.frustumCulled=false;scene.add(steam);

 const loader=new GLTFLoader();loader.setMeshoptDecoder(MeshoptDecoder);
 loader.load('assets/teacup.glb',g=>{
  const m=g.scene;group.add(m);
  m.traverse(o=>{if(o.isMesh){o.frustumCulled=false;if(o.name==='tea_cup')cupMesh=o;if(o.material){o.material.envMapIntensity=1}}});
  const box=new THREE.Box3().setFromObject(m);box.getCenter(center);R=box.getSize(new THREE.Vector3()).length()/2;
  liquid=new THREE.Mesh(new THREE.BufferGeometry(),liqMat);liquid.visible=false;liquid.position.z=.2;cupMesh.add(liquid);
  ready=true;stage.classList.add('cup-ready');resize();
 });

 let w=0,h=0;
 function resize(){
  const nw=stage.clientWidth,nh=stage.clientHeight;if(nw===w&&nh===h)return;   // iOS toolbar: no realloc
  w=nw;h=nh;renderer.setSize(w,h,false);camera.aspect=w/h;
  if(small)camera.setViewOffset(w,h,0,h*.15,w,h);else camera.setViewOffset(w,h,-w*.2,0,w,h);
  camera.updateProjectionMatrix();
 }
 addEventListener('resize',resize);resize();

 // drag
 let drag=0,vx=0,down=false,lx=0;
 canvas.addEventListener('pointerdown',e=>{down=true;lx=e.clientX;canvas.setPointerCapture(e.pointerId)});
 canvas.addEventListener('pointermove',e=>{if(!down)return;const dx=e.clientX-lx;lx=e.clientX;vx=dx*.008;drag+=vx});
 const up=()=>{down=false};canvas.addEventListener('pointerup',up);canvas.addEventListener('pointercancel',up);

 const K=[[0,58,1.12,20],[.25,44,1.0,95],[.5,28,.78,200],[.75,20,.9,300],[1,12,1.08,410]];
 const key4=(p)=>{for(let i=1;i<K.length;i++){if(p<=K[i][0]){const a=K[i-1],b=K[i],t=sm(0,1,(p-a[0])/(b[0]-a[0]));return [lerp(a[1],b[1],t),lerp(a[2],b[2],t),lerp(a[3],b[3],t)]}}return K[K.length-1].slice(1)};

 let P=0,vis=true,t0=performance.now(),prev=t0,bake=false;
 new IntersectionObserver(es=>{vis=es[0].isIntersecting}).observe(stage);
 const col0=new THREE.Color(0xc07e24),col1=new THREE.Color(0x5a2205);
 function frame(now){
  requestAnimationFrame(frame);if(!vis||!ready||bake)return;
  if(small&&now-prev<30)return;                       // phones: ~30 fps is plenty for a slow turntable, halves GPU load
  const dt=Math.min(.05,(now-prev)/1000);prev=now;
  const tp=window.__cupP||0;P+=(tp-P)*Math.min(1,dt*5);
  if(!down){drag+=vx;vx*=.94}
  step(now,dt)}
 function step(now,dt){
  const [el,dm,az]=key4(P);
  const dist=R*3.7*dm*(small?.88/Math.min(1,camera.aspect):1);
  const a=THREE.MathUtils.degToRad(az)+drag+(reduce?0:now*.00008),e=THREE.MathUtils.degToRad(el);
  camera.position.set(center.x+dist*Math.cos(e)*Math.sin(a),center.y+dist*Math.sin(e),center.z+dist*Math.cos(e)*Math.cos(a));
  camera.lookAt(center.x,center.y-R*.02,center.z);
  // liquid
  const L=sm(.2,.5,P);setLevel(L);
  const tcol=sm(.45,.75,P);liqMat.color.copy(col0).lerp(col1,tcol);liqMat.emissiveIntensity=.2+.5*tcol;
  // steam
  const sl=L>.9?.25+.75*sm(.6,.85,P):0;
  if(cupMesh&&liquid&&liquid.visible){const top=new THREE.Vector3(0,lerp(Y0,Y1,L),.2);cupMesh.localToWorld(top);
   for(let i=0;i<N;i++){
    life[i]-=dt*.32;if(life[i]<=0){life[i]=1;sp[i*3]=top.x+(Math.random()-.5)*.03;sp[i*3+1]=top.y;sp[i*3+2]=top.z+(Math.random()-.5)*.03}
    const v=vel[i];sp[i*3]+=Math.sin(now*.001+v.ph)*.0004+v.x*dt;sp[i*3+1]+=v.y*dt;sp[i*3+2]+=v.z*dt;
    const f=Math.sin(Math.PI*(1-life[i]))*sl*.05;sc[i*3]=f;sc[i*3+1]=f*.95;sc[i*3+2]=f*.88}
   sg.attributes.position.needsUpdate=true;sg.attributes.color.needsUpdate=true;
   steam.material.size=.05*(R/.12)}
  else steam.visible=true;
  renderer.render(scene,camera);
 }
 requestAnimationFrame(frame);
 window.__cup={renderer,get ready(){return ready},
  bakeAt(p,n){bake=true;steam.visible=false;P=p;drag=0;vx=0;for(let k=0;k<(n||3);k++)step(0,1/30);return canvas.toDataURL('image/webp',.82)}};
}
