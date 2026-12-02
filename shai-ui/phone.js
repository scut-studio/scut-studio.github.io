/* Phone layout (≤900px): no scroll-scrubbed canvas/WebGL. The film becomes three full-screen scenes with their own
   clips, the ceremony a looping turntable video + the four steps as plain text. Videos play only while on screen. */
(()=>{
if(!matchMedia('(max-width:900px)').matches)return;
document.documentElement.classList.add('is-phone');
const mk=(src,poster,loop,cls)=>{const v=document.createElement('video');v.className=cls;v.muted=true;v.loop=loop;v.playsInline=true;
 v.setAttribute('muted','');v.setAttribute('playsinline','');v.setAttribute('aria-hidden','true');v.preload='none';v.poster=poster;v.dataset.src=src;return v};
const vids=[];
const film=document.getElementById('film');
if(film){film.classList.add('film--phone');
 film.querySelectorAll('.film-scene').forEach((sc,i)=>{const v=mk(`phone/scene${i+1}.mp4`,`phone/scene${i+1}.webp`,false,'fs-v');sc.prepend(v);vids.push(v)})}
const cup=document.getElementById('ceremony');
if(cup){cup.classList.add('cup--phone');const st=cup.querySelector('.cup-stick'),v=mk('phone/cup-turn.mp4','phone/cup-turn.webp',true,'cup-v');
 st.insertBefore(v,st.querySelector('.cup-txt'));vids.push(v);const n=document.getElementById('stepNo');if(n)n.textContent='4 шага'}
// fetch a clip a screen ahead, play only while at least a third of it is visible
const pre=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){const v=e.target;if(!v.src){v.src=v.dataset.src;v.preload='auto'}pre.unobserve(v)}}),{rootMargin:'100% 0px'});
const play=new IntersectionObserver(es=>es.forEach(e=>{const v=e.target,box=v.closest('.film-scene')||v.closest('.cup-stick');
 if(e.isIntersecting){if(!v.src)v.src=v.dataset.src;if(v.ended)v.currentTime=0;const p=v.play();p&&p.catch(()=>{});box&&box.classList.add('in')}
 else v.pause()}),{threshold:.33});
vids.forEach(v=>{pre.observe(v);play.observe(v)});
// iOS low-power mode refuses autoplay until the first touch
addEventListener('touchstart',()=>vids.forEach(v=>{if(v.src&&v.paused){const r=v.getBoundingClientRect();if(r.bottom>0&&r.top<innerHeight){const p=v.play();p&&p.catch(()=>{})}}}),{once:true,passive:true});
})();
