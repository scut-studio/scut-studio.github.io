// Shared interface layer: chapter headline swap, "next" card, height readout and ruler, loader, scroll hint.
(function(){
  var N=RS.N,$=function(i){return document.getElementById(i)};
  var chapEl=$('chap'),chapWrap=document.querySelector('.chap'),l1=$('l1'),l2=$('l2'),ct=document.querySelector('.ct'),
      nthumb=$('nthumb'),nttl=$('nttl'),nsub=$('nsub'),hnum=$('hnum'),dot=$('dot'),ticks=$('ticks'),hint=$('hint'),lfill=$('lfill'),loader=$('loader');
  var chap=-1,nextIdx=-1,hShown=null,busy=false,pendingChap=-1;
  // ruler ticks every 10 m, 0..240 m, labels every 60
  for(var m=0;m<=240;m+=10){var t=document.createElement('div');t.className='t'+(m%60===0?' long':'');t.style.bottom=(m/240*100)+'%';if(m%60===0){var s=document.createElement('span');s.textContent=m+' м';t.appendChild(s)}ticks.appendChild(t)}
  function setChapter(c,instant){
    var ch=RS.chapters[c];
    if(instant||chap<0){chap=c;chapEl.textContent=ch.label;l1.textContent=ch.l1;l2.textContent=ch.l2;return}
    if(busy){pendingChap=c;return}
    busy=true;chap=c;
    chapWrap.classList.add('out');
    [l1,l2].forEach(function(el,i){el.classList.add('go');setTimeout(function(){el.classList.add('up')},i*60)});
    setTimeout(function(){
      chapEl.textContent=ch.label;l1.textContent=ch.l1;l2.textContent=ch.l2;
      [l1,l2].forEach(function(el){el.classList.remove('go','up');el.classList.add('below')});
      void l1.offsetWidth;
      [l1,l2].forEach(function(el,i){el.classList.add('go');setTimeout(function(){el.classList.remove('below')},i*60)});
      chapWrap.classList.remove('out');
      setTimeout(function(){busy=false;if(pendingChap>=0&&pendingChap!==chap){var p=pendingChap;pendingChap=-1;setChapter(p)}else pendingChap=-1},900);
    },820);
  }
  function setNext(i){
    nextIdx=i;var p=RS.pics[i];
    ct.classList.add('sw');
    setTimeout(function(){nttl.textContent=p[0];nsub.textContent=p[1];nthumb.src=RS.src(i,512);ct.classList.remove('sw')},110);
  }
  var UI={
    current:0,
    /** T = position in pictures (can be any real). dt seconds since last call (for the glide). */
    update:function(T,dt){
      var cur=((Math.round(T)%N)+N)%N,nxt=(cur+1)%N;
      UI.current=cur;
      var c=RS.chapterOf(cur);if(c!==chap)setChapter(c);
      if(nxt!==nextIdx)setNext(nxt);
      var target=RS.heightAt(T);
      if(hShown===null)hShown=target;else hShown+=(target-hShown)*(1-Math.exp(-6*(dt||.016)));
      var r=Math.round(hShown);if(hnum.textContent!==String(r))hnum.textContent=r;
      dot.style.bottom=(Math.max(0,Math.min(240,hShown))/240*100)+'%';
    },
    first:function(T){var cur=((Math.round(T)%N)+N)%N;setChapter(RS.chapterOf(cur),true);setNext((cur+1)%N);nthumb.src=RS.src((cur+1)%N,512);nttl.textContent=RS.pics[(cur+1)%N][0];nsub.textContent=RS.pics[(cur+1)%N][1];ct.classList.remove('sw');hShown=RS.heightAt(T);UI.update(T,1)},
    progress:function(p){lfill.style.width=(p*100)+'%'},
    ready:function(){loader.classList.add('off');setTimeout(function(){document.body.classList.add('ready')},350);setTimeout(function(){loader.style.display='none'},1100)},
    hideHint:function(){if(hint)hint.classList.add('gone')}
  };
  window.UI=UI;
})();
