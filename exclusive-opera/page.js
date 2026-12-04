// Landing below the hero: reveal on view (IntersectionObserver toggles a CSS class), WhatsApp lead form, hero exit helpers. No scroll-scrub, no sticky.
(function(){
'use strict';
var d=document,de=d.documentElement,reduce=matchMedia('(prefers-reduced-motion:reduce)').matches;
var els=[].slice.call(d.querySelectorAll('.rv,.band'));
if(!reduce&&'IntersectionObserver' in window){
  de.classList.add('js');
  var io=new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting){e.target.classList.add('in');io.unobserve(e.target)}})},{threshold:.12,rootMargin:'0px 0px -6% 0px'});
  els.forEach(function(e){io.observe(e)});
}else els.forEach(function(e){e.classList.add('in')});
// past the hero: hide fixed canvas/UI (no work, no focus)
if(de.classList.contains('dk')){
  var past=false;addEventListener('scroll',function(){var p=scrollY>innerHeight*1.02;if(p!==past){past=p;d.body.classList.toggle('past',p)}},{passive:true});
}
var f=d.getElementById('lead');
if(f)f.addEventListener('submit',function(e){e.preventDefault();
  var n=f.elements.n.value.trim(),p=f.elements.p.value.trim();
  var t='Здравствуйте! Интересует ЖК Exclusive Opera.'+(n?' Меня зовут '+n+'.':'')+(p?' Мой телефон: '+p+'.':'');
  window.open('https://wa.me/77012506070?text='+encodeURIComponent(t),'_blank','noopener');
});
})();
