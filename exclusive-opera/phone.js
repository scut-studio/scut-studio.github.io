// Phone / touch / small screens: NO WebGL, NO canvas, NO scroll-scrub. A pre-rendered 720x1280 loop of the same endless dive
// (one full lap of the ring, so it loops without a seam) plays only while visible; the interface text follows the video clock.
(function(){
'use strict';
var N=RS.N,T0=RS.START_T,v=document.getElementById('bgv');
var reduce=matchMedia('(prefers-reduced-motion:reduce)').matches;
var dur=0,visible=true,timer=0,lastT=0;
function T(){return dur?T0+(v.currentTime/dur)*N:T0}
function tick(){UI.update(T(),.1)}
function startClock(){
  if(v.requestVideoFrameCallback){
    var cb=function(){tick();if(!v.paused)v.requestVideoFrameCallback(cb)};v.requestVideoFrameCallback(cb);
  }else if(!timer)timer=setInterval(tick,120);
}
function play(){if(reduce||!visible||document.hidden)return;var p=v.play();if(p&&p.catch)p.catch(function(){});}
function pause(){v.pause()}
v.addEventListener('loadedmetadata',function(){dur=v.duration;UI.first(T0)});
v.addEventListener('playing',startClock);
v.addEventListener('click',play);
if('IntersectionObserver' in window){
  new IntersectionObserver(function(es){visible=es[0].isIntersecting;visible?play():pause()},{threshold:.15}).observe(v);
}
document.addEventListener('visibilitychange',function(){document.hidden?pause():play()});
UI.first(T0);
// poster is the LCP: let it paint first, then fetch the loop
var poster=new Image();var go=function(){
  UI.progress(1);setTimeout(UI.ready,150);
  v.src='phone/loop.mp4';v.load();
  if(!reduce){v.addEventListener('canplay',play,{once:true})}
};
poster.onload=poster.onerror=go;poster.src='phone/poster.jpg';
})();
