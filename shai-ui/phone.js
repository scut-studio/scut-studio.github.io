/* Phone layout (≤900px): no scroll-scrubbed canvas/WebGL. The film becomes three full-screen scenes with their own
   clips, the ceremony a swipe-to-spin cup (pre-rendered frames) + the four steps as plain text. Videos play only while on screen. */
(()=>{
if(!matchMedia('(max-width:900px)').matches)return;
document.documentElement.classList.add('is-phone');
const reduce=matchMedia('(prefers-reduced-motion:reduce)').matches;   // reduced motion: stills only
const mk=(src,poster,loop,cls)=>{const v=document.createElement('video');v.className=cls;v.muted=true;v.loop=loop;v.playsInline=true;
 v.setAttribute('muted','');v.setAttribute('playsinline','');v.setAttribute('aria-hidden','true');v.preload='none';v.poster=poster;v.dataset.src=src;return v};
const vids=[];
// canvases and the desktop cup poster are dead weight on a phone: remove them, nothing WebGL/canvas ever starts
document.querySelectorAll('.film__canvas,#cupC,.cup-poster,.film__load').forEach(e=>e.remove());
const film=document.getElementById('film');
if(film){film.classList.add('film--phone');
 film.querySelectorAll('.film-scene').forEach((sc,i)=>{const v=mk(`phone/scene${i+1}.mp4`,`phone/scene${i+1}.webp`,false,'fs-v');sc.prepend(v);vids.push(v)})}
const cup=document.getElementById('ceremony');
if(cup){cup.classList.add('cup--phone');const st=cup.querySelector('.cup-stick');const n=document.getElementById('stepNo');if(n)n.textContent='4 шага';
 // swipe-spinner: 36 pre-rendered frames (10deg each) of our teacup; a finger turns it, inertia ~0.6s. No video, no canvas.
 const N=36,STEP=360/N,box=document.createElement('div');box.className='spin';box.tabIndex=0;box.setAttribute('role','group');
 box.setAttribute('aria-label','Фарфоровая чашка. Проведите пальцем влево или вправо, чтобы повернуть');
 const stage=document.createElement('div');stage.className='spin__stage';
 const imgs=[];const frame=i=>`phone/spin/${String(i+1).padStart(2,'0')}.webp`;
 const mkImg=i=>{const im=new Image();im.className='cup-v';im.alt='';im.draggable=false;im.decoding='async';im.width=640;im.height=492;im.src=frame(i);return im};
 imgs[0]=mkImg(0);imgs[0].alt='Фарфоровая чашка с чаем';stage.appendChild(imgs[0]);
 const hint=document.createElement('p');hint.className='spin__hint';hint.setAttribute('aria-hidden','true');hint.innerHTML='<span>←</span> проведи пальцем <span>→</span>';
 const mkBtn=(d,t,l)=>{const b=document.createElement('button');b.type='button';b.className='spin__btn spin__btn--'+(d<0?'l':'r');b.textContent=t;b.setAttribute('aria-label',l);return b};
 const bl=mkBtn(-1,'←','Повернуть чашку влево'),br=mkBtn(1,'→','Повернуть чашку вправо');
 box.append(stage,bl,br,hint);st.insertBefore(box,st.querySelector('.cup-txt'));
 let ang=0,vel=0,touched=false,drag=false,lastX=0,lastT=0,shown=0,vis=false,raf=0,lastV=0,loaded=false,sway=0,t0=0;
 const load=()=>{if(loaded)return;loaded=true;for(let i=1;i<N;i++){const im=mkImg(i);im.hidden=true;im.setAttribute('aria-hidden','true');imgs[i]=im;stage.appendChild(im)}};
 const show=i=>{if(i===shown)return;const im=imgs[i];if(!im||!im.complete||!im.naturalWidth)return;imgs[shown].hidden=true;im.hidden=false;shown=i};
 const buzz=a=>{const k=Math.floor(a/90);if(k!==lastV){lastV=k;navigator.vibrate&&navigator.vibrate(5)}};
 const render=(t)=>{raf=0;if(!vis)return;
  const dt=Math.min(.05,(t-(render.l||t))/1000||.016);render.l=t;
  if(!drag&&Math.abs(vel)>.5){ang+=vel*dt;vel*=Math.exp(-dt/.2);buzz(ang)}else if(!drag)vel=0;
  let a=ang;
  if(!touched&&!reduce){if(!t0)t0=t;sway=15*Math.sin((t-t0)/1000*1.1)}else sway=0;
  a+=sway;
  show(((Math.round(a/STEP)%N)+N)%N);
  if(drag||Math.abs(vel)>.5||(!touched&&!reduce))raf=requestAnimationFrame(render)};
 const kick=()=>{if(vis&&!raf){render.l=0;raf=requestAnimationFrame(render)}};
 const touch=()=>{if(touched)return;touched=true;ang+=sway;sway=0;hint.classList.add('off')};
 box.addEventListener('pointerdown',e=>{if(e.target.closest('button'))return;touch();drag=true;vel=0;lastX=e.clientX;lastT=e.timeStamp;lastV=Math.floor(ang/90);try{box.setPointerCapture(e.pointerId)}catch(_){}kick()});
 box.addEventListener('pointermove',e=>{if(!drag)return;const dx=e.clientX-lastX,dtm=Math.max(1,e.timeStamp-lastT);lastX=e.clientX;lastT=e.timeStamp;
  const d=dx*360/(innerWidth*1.5);ang+=d;vel=.6*vel+.4*(d/dtm*1000);buzz(ang);kick()});
 const end=()=>{if(!drag)return;drag=false;if(Math.abs(vel)>900)vel=Math.sign(vel)*900;kick()};
 box.addEventListener('pointerup',end);box.addEventListener('pointercancel',end);box.addEventListener('lostpointercapture',end);
 const nudge=d=>{touch();vel=d*150;lastV=Math.floor(ang/90);kick()};
 bl.addEventListener('click',()=>nudge(-1));br.addEventListener('click',()=>nudge(1));
 box.addEventListener('keydown',e=>{if(e.key==='ArrowLeft'){nudge(-1);e.preventDefault()}else if(e.key==='ArrowRight'){nudge(1);e.preventDefault()}});
 // fetch the other 35 frames a screen ahead; animate only while the spinner is on screen
 new IntersectionObserver((es,o)=>es.forEach(e=>{if(e.isIntersecting){load();o.disconnect()}}),{rootMargin:'100% 0px'}).observe(box);
 new IntersectionObserver(es=>es.forEach(e=>{vis=e.isIntersecting;if(vis){load();kick()}}),{threshold:.2}).observe(box);
 box.__spin={get frame(){return shown},get loaded(){return loaded}};window.__spin=box.__spin}
// fetch a clip a screen ahead, play only while at least a third of it is visible
const pre=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){const v=e.target;if(!v.src){v.src=v.dataset.src;v.preload='auto'}pre.unobserve(v)}}),{rootMargin:'100% 0px'});
const play=new IntersectionObserver(es=>es.forEach(e=>{const v=e.target,box=v.closest('.film-scene')||v.closest('.cup-stick');
 if(e.isIntersecting){if(!v.src)v.src=v.dataset.src;if(v.ended)v.currentTime=0;const p=v.play();p&&p.catch(()=>{});box&&box.classList.add('in')}
 else v.pause()}),{threshold:.33});
if(!reduce)vids.forEach(v=>{pre.observe(v);play.observe(v)});else document.querySelectorAll('.film-scene').forEach(b=>b.classList.add('in'));
// iOS low-power mode refuses autoplay until the first touch
addEventListener('touchstart',()=>vids.forEach(v=>{if(v.src&&v.paused){const r=v.getBoundingClientRect();if(r.bottom>0&&r.top<innerHeight){const p=v.play();p&&p.catch(()=>{})}}}),{once:true,passive:true});
})();
