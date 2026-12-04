// Infinity zoom, desktop: one WebGL2 pass, 33 square pictures, picture k holds picture k+1 in its exact middle.
(function(){
'use strict';
var N=RS.N, canvas=document.getElementById('gl');
var reduce=matchMedia('(prefers-reduced-motion:reduce)').matches;
var REC=/[?&]rec\b/.test(location.search);
var gl=canvas.getContext('webgl2',{antialias:false,alpha:false,depth:false,stencil:false,powerPreference:'high-performance',preserveDrawingBuffer:REC});
if(!gl){ // no WebGL2: fall back to the light phone version
  document.documentElement.className='ph';var s=document.createElement('script');s.src='phone.js';document.body.appendChild(s);return;
}
var SIZES=[512,1024,2048];

/* ---------------- shader ---------------- */
var VS='#version 300 es\nvoid main(){vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));gl_Position=vec4(p*2.-1.,0.,1.);}';
var FS=`#version 300 es
precision highp float;
uniform vec2 uRes; uniform float uBase, uF, uTime, uWater;
uniform sampler2D tA0,tB0,tA1,tB1,tA2,tB2;
uniform vec3 uMix, uSzA, uSzB;
uniform vec4 uW0,uW1,uW2;
out vec4 o;
vec3 samp(sampler2D t, vec2 uv, float side, float tsz){
  vec2 gx=vec2(.7071/side,0.), gy=vec2(0.,.7071/side); // mip bias -0.5
  vec3 c=textureGrad(t,uv,gx,gy).rgb;
  float st=1.4*smoothstep(.7,2.,side/tsz); // texel covers >0.7 px: firm up
  if(st>.001){
    float e=1./tsz;
    vec3 n1=textureGrad(t,uv+vec2(e,0.),gx,gy).rgb, n2=textureGrad(t,uv-vec2(e,0.),gx,gy).rgb,
         n3=textureGrad(t,uv+vec2(0.,e),gx,gy).rgb, n4=textureGrad(t,uv-vec2(0.,e),gx,gy).rgb;
    vec3 avg=(n1+n2+n3+n4)*.25, mn=min(min(n1,n2),min(n3,n4)), mx=max(max(n1,n2),max(n3,n4));
    c=clamp(c+(c-avg)*st,min(mn,c),max(mx,c));
  }
  return c;
}
vec2 water(vec2 uv, vec4 w, float side, out float glint){
  glint=0.;
  if(w.w<.5||uWater<.5) return uv;
  float dOut=min(min(uv.x,1.-uv.x),min(uv.y,1.-uv.y));
  float dIn=max(abs(uv.x-.5),abs(uv.y-.5))-.25;
  float ring=smoothstep(0.,.05,dOut)*smoothstep(0.,.05,dIn);
  float dy=uv.y-w.x;
  float hw=w.y+w.z*max(dy,0.);
  float reg=smoothstep(0.,.02,dy)*(1.-smoothstep(hw-.04,hw,abs(uv.x-.5)));
  float m=ring*reg;
  if(m<=0.) return uv;
  float ph=uv.y*(700.+900.*dy)+uTime*.7+sin(uv.x*17.+uTime*.35)*1.6;
  float wv=sin(ph);
  uv.x+=wv*m*.45/side;
  glint=pow(max(wv,0.),10.)*m*.05;
  return uv;
}
vec3 layer(sampler2D a, sampler2D b, float mx, float szA, float szB, vec2 uv, float side, vec4 w){
  float g; vec2 u=water(uv,w,side,g);
  vec3 c=samp(a,u,side,szA);
  if(mx<.999) c=mix(samp(b,u,side,szB),c,mx);
  return c+g*vec3(1.,.92,.78);
}
float edge(vec2 uv,float w){
  float d=min(min(uv.x,1.-uv.x),min(uv.y,1.-uv.y));
  return w<1e-4 ? step(0.,d) : smoothstep(0.,w,d);
}
void main(){
  vec2 p=gl_FragCoord.xy-.5*uRes;
  float s0=uBase*exp2(uF), s1=s0*.5, s2=s0*.25;
  vec2 uv0=vec2(p.x/s0+.5,.5-p.y/s0), uv1=vec2(p.x/s1+.5,.5-p.y/s1), uv2=vec2(p.x/s2+.5,.5-p.y/s2);
  float e1=.03*(1.-smoothstep(.72,1.,uF));
  float a1=edge(uv1,e1), a2=edge(uv2,.03);
  vec3 col=layer(tA0,tB0,uMix.x,uSzA.x,uSzB.x,uv0,s0,uW0);
  if(a1>0.){
    col=mix(col,layer(tA1,tB1,uMix.y,uSzA.y,uSzB.y,uv1,s1,uW1),a1);
    if(a2>0.) col=mix(col,layer(tA2,tB2,uMix.z,uSzA.z,uSzB.z,uv2,s2,uW2),a2);
  }
  o=vec4(col,1.);
}`;
function sh(type,src){var s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))console.error(gl.getShaderInfoLog(s));return s}
var prog=gl.createProgram();gl.attachShader(prog,sh(gl.VERTEX_SHADER,VS));gl.attachShader(prog,sh(gl.FRAGMENT_SHADER,FS));gl.linkProgram(prog);
if(!gl.getProgramParameter(prog,gl.LINK_STATUS))console.error(gl.getProgramInfoLog(prog));
gl.useProgram(prog);
var U={};['uRes','uBase','uF','uTime','uWater','uMix','uSzA','uSzB','uW0','uW1','uW2'].forEach(function(n){U[n]=gl.getUniformLocation(prog,n)});
['tA0','tB0','tA1','tB1','tA2','tB2'].forEach(function(n,i){gl.uniform1i(gl.getUniformLocation(prog,n),i)});
gl.bindVertexArray(gl.createVertexArray());
gl.clearColor(.051,.078,.125,1);

/* ---------------- textures ---------------- */
var P=[];for(var i=0;i<N;i++)P.push({tex:[null,null,null],st:[0,0,0],shown:-1,prev:-1,t0:0,job:[null,null,null]});
var upQ=[];           // pending strip uploads
var loading2=0,loading1=0;
function mkTex(size){
  var t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);
  gl.texStorage2D(gl.TEXTURE_2D,Math.log2(size)+1,gl.RGBA8,size,size);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  return t;
}
function promote(p,lv){ // a better version just became complete: fade it in over the one shown
  if(p.shown>=0&&p.shown!==lv){p.prev=p.shown;p.t0=performance.now()}
  p.shown=lv;
}
function bestReady(p){for(var l=2;l>=0;l--)if(p.st[l]===3)return l;return -1}
function release(p,lv){
  if(p.st[lv]===0)return;
  if(p.job[lv])p.job[lv].cancel=true;
  if(p.tex[lv])gl.deleteTexture(p.tex[lv]);
  if(p.st[lv]===1||p.st[lv]===2){if(lv===2)loading2--;if(lv===1)loading1--}
  p.tex[lv]=null;p.st[lv]=0;p.job[lv]=null;
  if(p.shown===lv){p.shown=bestReady(p);p.prev=-1}
  if(p.prev===lv)p.prev=-1;
}
function load(i,lv,cb){
  var p=P[i];if(p.st[lv]!==0)return;
  p.st[lv]=1;if(lv===2)loading2++;if(lv===1)loading1++;
  var job={cancel:false};p.job[lv]=job;
  var img=new Image();img.decoding='async';
  img.onload=function(){
    if(job.cancel)return;
    var size=SIZES[lv];
    if(lv===0){ // 512: upload at once, the loader waits for these
      var t=mkTex(size);gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,size,size,gl.RGBA,gl.UNSIGNED_BYTE,img);gl.generateMipmap(gl.TEXTURE_2D);
      p.tex[0]=t;p.st[0]=3;promote(p,0);if(cb)cb();return;
    }
    createImageBitmap(img,{premultiplyAlpha:'none',colorSpaceConversion:'none'}).then(function(full){
      if(job.cancel){full.close();return}
      p.st[lv]=2;var t=mkTex(size);p.tex[lv]=t;
      var rows=lv===2?256:512,n=size/rows,left=n,crops=[];
      for(var k=0;k<n;k++)(function(k){
        crops.push(createImageBitmap(full,0,k*rows,size,rows,{premultiplyAlpha:'none',colorSpaceConversion:'none'}).then(function(b){
          upQ.push({job:job,p:p,lv:lv,tex:t,y:k*rows,w:size,h:rows,bmp:b,last:false,idx:k});
        }));
      })(k);
      Promise.all(crops).then(function(){full.close();upQ.push({job:job,p:p,lv:lv,tex:t,fin:true})});
    }).catch(function(){p.st[lv]=0;p.job[lv]=null;if(lv===2)loading2--;if(lv===1)loading1--});
  };
  img.onerror=function(){p.st[lv]=0;p.job[lv]=null;if(lv===2)loading2--;if(lv===1)loading1--;if(cb)cb()};
  img.src=RS.src(i,SIZES[lv]);
}
function pumpUploads(dt){
  var strips=dt>.0125?2:1;
  while(upQ.length&&strips>0){
    // keep strips of one picture in order: take the first non-cancelled
    var it=upQ.shift();
    if(it.job.cancel){if(it.bmp)it.bmp.close();continue}
    if(it.fin){
      gl.bindTexture(gl.TEXTURE_2D,it.tex);gl.generateMipmap(gl.TEXTURE_2D);
      it.p.st[it.lv]=3;if(it.lv===2)loading2--;if(it.lv===1)loading1--;
      promote(it.p,it.lv);continue;
    }
    gl.bindTexture(gl.TEXTURE_2D,it.tex);
    gl.texSubImage2D(gl.TEXTURE_2D,0,0,it.y,it.w,it.h,gl.RGBA,gl.UNSIGNED_BYTE,it.bmp);
    it.bmp.close();strips--;
  }
}
// a strip item for a texture can be queued out of order across pictures, but each strip carries its own y, so order inside a picture does not matter; "fin" is pushed after all strips resolved.
function cdist(a,b){var d=Math.abs(a-b)%N;return Math.min(d,N-d)}
function modN(i){return ((i%N)+N)%N}

var T=RS.START_T,v=RS.START_T?0.085:0,dirSign=1,paused=false,drift=reduce?0:.085,frozen=REC;
var sharpLv=2,lastPlan=0;
function plan(){
  var k=Math.floor(T),dir=dirSign;
  // 1024: ahead 9, behind 5, one at a time, nearest first
  if(loading1===0){
    var best=-1,bd=99;
    for(var d=-5;d<=9;d++){var idx=modN(k+dir*d),ad=Math.abs(d);if(P[idx].st[1]===0&&P[idx].st[0]===3&&ad<bd){bd=ad;best=idx}}
    if(best>=0)load(best,1);
  }
  for(var i=0;i<N;i++){if(P[i].st[1]!==0&&cdist(i,k)>13)release(P[i],1)}
  // sharp (2048 or 1024 when the canvas is small)
  if(sharpLv===2){
    var want=[k,k+dir,k+2*dir,k+3*dir,k-dir].map(modN);
    if(Math.abs(v)<=1.4||REC){
      for(var w=0;w<want.length&&loading2<3;w++){var pi=P[want[w]];if(pi.st[2]===0)load(want[w],2)}
    }
    for(var j=0;j<N;j++){if(P[j].st[2]!==0&&cdist(j,k)>6&&want.indexOf(j)<0)release(P[j],2)}
  }
}

/* ---------------- size ---------------- */
var W=0,H=0,DPR=1;
function resize(){
  var cw=innerWidth,ch=innerHeight,d=Math.min(window.devicePixelRatio||1,2);
  while(cw*ch*d*d>9.5e6&&d>.5)d-=.25;
  DPR=d;W=Math.round(cw*d);H=Math.round(ch*d);
  if(canvas.width!==W||canvas.height!==H){canvas.width=W;canvas.height=H}
  gl.viewport(0,0,W,H);
  sharpLv=W>560?2:1;
}
addEventListener('resize',resize);resize();

/* ---------------- input ---------------- */
var hinted=false;
function pushV(dv){
  v+=dv;if(v>3.2)v=3.2;if(v<-3.2)v=-3.2;
  if(dv!==0)dirSign=dv>0?1:-1;
  hinted=true
}
function onWheel(e){
  if(scrollY>2||e.ctrlKey)return; // page is scrolling: leave the wheel to the browser
  e.preventDefault();
  var dy=e.deltaY;if(e.deltaMode===1)dy*=16;else if(e.deltaMode===2)dy*=innerHeight;
  pushV(Math.max(-240,Math.min(240,dy))*.0022);
}
addEventListener('wheel',onWheel,{passive:false});
var drag=false,ly=0;
canvas.addEventListener('pointerdown',function(e){drag=true;ly=e.clientY;canvas.classList.add('drag');try{canvas.setPointerCapture(e.pointerId)}catch(_){}});
canvas.addEventListener('pointermove',function(e){if(!drag)return;var dy=e.clientY-ly;ly=e.clientY;if(dy)pushV(-dy*.008)});
function up(){drag=false;canvas.classList.remove('drag')}
canvas.addEventListener('pointerup',up);canvas.addEventListener('pointercancel',up);
addEventListener('keydown',function(e){
  if(scrollY>2)return;
  if(e.key==='ArrowDown'||e.key==='PageDown'){e.preventDefault();pushV(.9)}
  else if(e.key==='ArrowUp'||e.key==='PageUp'){e.preventDefault();pushV(-.9)}
  else if(e.key===' '||e.code==='Space'){e.preventDefault();paused=!paused;hinted=true}
});
document.getElementById('next').addEventListener('click',function(){pushV(1.5)});

/* ---------------- loop ---------------- */
var last=performance.now(),ready=false;
var wv=new Float32Array(4);
function setLayer(i,pi,now){
  var p=P[pi],a=p.shown,b=p.prev,mx=1;
  if(a<0){a=0}
  if(b>=0){var q=(now-p.t0)/450;if(q>=1){p.prev=-1;b=-1}else mx=q*q*(3-2*q)}
  var ta=p.tex[a],tb=b>=0&&p.tex[b]?p.tex[b]:ta;
  if(!ta){ta=P[pi].tex[0]}
  gl.activeTexture(gl.TEXTURE0+i*2);gl.bindTexture(gl.TEXTURE_2D,ta);
  gl.activeTexture(gl.TEXTURE0+i*2+1);gl.bindTexture(gl.TEXTURE_2D,tb||ta);
  return {mx:b>=0?mx:1,sa:SIZES[a],sb:b>=0?SIZES[b]:SIZES[a]};
}
function waterOf(pi,out,o){var w=RS.water[pi];if(w){out[o]=w[0];out[o+1]=w[1];out[o+2]=w[2];out[o+3]=1}else{out[o]=out[o+1]=out[o+2]=out[o+3]=0}}
function frame(now){
  var dt=Math.min((now-last)/1000,.1);last=now;
  if(ready&&!frozen){
    var d=paused?0:dirSign*drift,rate=Math.abs(v)>Math.abs(d)?1.6:.8;
    v+=(d-v)*(1-Math.exp(-rate*dt));
    T+=v*dt;
  }
  if(now-lastPlan>90){lastPlan=now;plan()}
  pumpUploads(dt);
  var k=Math.floor(T),f=T-k;
  if(scrollY>innerHeight*1.02){requestAnimationFrame(frame);return}
  gl.clear(gl.COLOR_BUFFER_BIT);
  var i0=modN(k),i1=modN(k+1),i2=modN(k+2);
  var L0=setLayer(0,i0,now),L1=setLayer(1,i1,now),L2=setLayer(2,i2,now);
  gl.uniform2f(U.uRes,W,H);gl.uniform1f(U.uBase,Math.max(W,H));gl.uniform1f(U.uF,f);
  gl.uniform1f(U.uTime,REC?(window.__rsTime||0):now/1000);gl.uniform1f(U.uWater,reduce?0:1);
  gl.uniform3f(U.uMix,L0.mx,L1.mx,L2.mx);gl.uniform3f(U.uSzA,L0.sa,L1.sa,L2.sa);gl.uniform3f(U.uSzB,L0.sb,L1.sb,L2.sb);
  waterOf(i0,wv,0);gl.uniform4fv(U.uW0,wv);waterOf(i1,wv,0);gl.uniform4fv(U.uW1,wv);waterOf(i2,wv,0);gl.uniform4fv(U.uW2,wv);
  gl.drawArrays(gl.TRIANGLES,0,3);
  if(ready)UI.update(T,dt);
  requestAnimationFrame(frame);
}

/* ---------------- boot ---------------- */
var done=0;
function one(){done++;UI.progress(done/N);if(done>=N){ready=true;UI.first(T);setTimeout(UI.ready,200)}}
for(var i=0;i<N;i++)load(i,0,one);
requestAnimationFrame(frame);

window.__rs={
  get T(){return T},get v(){return v},
  setT:function(t){T=t;v=0},freeze:function(b){frozen=b},setTime:function(s){window.__rsTime=s},
  state:function(){var k=Math.floor(T);return [k,k+1,k+2].map(function(x){var p=P[modN(x)];return p.shown+(p.prev>=0?'~':'')})},
  sharpReady:function(){var k=Math.floor(T);return [k,k+1,k+2].every(function(x){var p=P[modN(x)];return p.shown===sharpLv&&p.prev<0})},
  need:function(){plan()},ready:function(){return ready}
};
})();
