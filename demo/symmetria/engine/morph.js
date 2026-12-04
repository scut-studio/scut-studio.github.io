/*!
 * morph.js v1.0 - scroll-driven keyframe morph (WebGL) for the scroll-film kit.
 * 4-6 still images (AI keyframes) turn into one another while the visitor scrolls: a fragment shader
 * mixes image A and B with a noise mask + opposite UV displacement, adds a slow push-in, parallax,
 * drifting particles and a light that flares on the transition edge. No dependencies.
 *
 * Technique credit: the "two textures displaced in opposite directions, mixed by progress" idea is the one
 * used by Codrops slideshow/liquid-distortion demos (PIXI DisplacementFilter, codrops/LiquidDistortion,
 * Yannis Yannakopoulos / Codrops). Here it is re-implemented from scratch in raw WebGL with procedural
 * fbm noise (no displacement map image) and a scroll-scrubbed progress instead of a timed tween.
 *
 * Morph.init({
 *   root:'#film',
 *   slides:[{ d:'images/k1-d.webp', m:'images/k1-m.webp',      // desktop 16:9 / mobile 9:16 (optional, null = placeholder)
 *             colors:['#..','#..','#..'],                       // placeholder gradient + tint of light/particles
 *             mode:'liquid'|'flow'|'dissolve'|'iris' }, ...],   // how THIS slide arrives (ignored for slide 0)
 *   tint:'#ffd9a0', particles:2, hold:0.22, strength:1,
 *   scrollVh:{desktop:700,mobile:560}, lerp:0.12, mobileQuery:'(max-width: 820px)'
 * });
 * Scenes in the HTML: <div class="film-scene" data-from data-to>. Modes: webgl | cross (2D crossfade, no WebGL) | static.
 * Force with ?mode=webgl|cross|static.
 */
(function (g) {
  'use strict';
  var clamp = function (v, a, b) { return v < a ? a : v > b ? b : v; };
  var smooth = function (t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
  var pad = function (n, w) { n = String(n); while (n.length < w) n = '0' + n; return n; };
  var MODES = { liquid: 0, flow: 1, dissolve: 2, iris: 3 };

  var VERT = 'attribute vec2 p;varying vec2 vUv;void main(){vUv=p*.5+.5;gl_Position=vec4(p,0.,1.);}';
  var FRAG = [
    'precision highp float;varying vec2 vUv;',
    'uniform sampler2D uA,uB;uniform vec2 uRes,uPar,uPtr;uniform float uIA,uIB,uT,uMode,uTime,uZA,uZB,uVel,uPos,uPart,uStr;uniform vec3 uTint;',
    'float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}',
    'float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);',
    ' return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.,1.)),f.x),f.y);}',
    'float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<4;i++){v+=a*noise(p);p=p*2.03+17.1;a*=.5;}return v;}',
    'vec3 samp(sampler2D t,vec2 uv,float ia,float z,vec2 off){',
    ' float sa=uRes.x/uRes.y;vec2 s=sa>ia?vec2(1.,ia/sa):vec2(sa/ia,1.);',
    ' vec2 c=(uv-.5)*s/z+.5+off*s;c=1.-abs(1.-mod(c,2.));return texture2D(t,c).rgb;}',
    'void main(){',
    ' vec2 uv=vUv;float asp=uRes.x/uRes.y;vec2 q=vec2(uv.x*asp,uv.y);float t=uT;',
    ' float n=fbm(q*1.6+vec2(uTime*.03,uTime*.02));',
    ' vec2 disp;float k;float edgeGain=.55;',
    ' if(uMode<.5){vec2 w=vec2(fbm(q*2.2+3.1+uTime*.05),fbm(q*2.2-7.7-uTime*.04))-.5;disp=w*.6;k=n;}',
    ' else if(uMode<1.5){disp=vec2(sin(uv.y*7.+uTime*.3)*.025+(n-.5)*.12,.34);k=clamp(uv.y,0.,1.)*.72+n*.28;}',
    ' else if(uMode<2.5){disp=(vec2(fbm(q*4.),fbm(q*4.+9.))-.5)*.14;k=fbm(q*5.5+1.7);edgeGain=1.2;}',
    ' else{vec2 c=vec2(.5,.52);vec2 dv=uv-c;float d=length(dv*vec2(asp,1.))/(length(vec2(asp,1.))*.5);k=clamp(d*.78+n*.26,0.,1.);disp=normalize(dv+1e-4)*.22*(.6+n);edgeGain=.9;}',
    ' disp*=uStr;',
    ' float h=.16;float x=t*(1.+2.*h)-h;float m=smoothstep(k-h,k+h,x);',
    ' vec2 vw=(vec2(noise(q*3.+uTime*.2),noise(q*3.-uTime*.2+5.))-.5)*uVel*.05;',
    ' vec3 a=samp(uA,uv+disp*t+vw,uIA,uZA,uPar*.6);',
    ' vec3 b=samp(uB,uv-disp*(1.-t)+vw,uIB,uZB,uPar);',
    ' vec3 col=mix(a,b,m);',
    ' float e=m*(1.-m)*4.;col+=uTint*e*edgeGain*.6*(.35+.65*sin(3.14159*t));',
    ' float gl=exp(-length((uv-uPtr)*vec2(asp,1.))*2.4);col+=uTint*gl*(.07+.10*e);',
    ' float top=pow(max(0.,1.-length((uv-vec2(.12,1.))*vec2(asp*.7,1.))),2.);col+=uTint*top*(.10+.22*e);',
    ' float ps=0.;for(int L=0;L<2;L++){if(float(L)>=uPart)break;float fl=float(L);',
    '  vec2 gp=vec2(uv.x*asp,uv.y)*(8.+fl*7.)+vec2(0.,-uTime*.05*(1.+fl)-uPos*.7*(1.+fl));',
    '  vec2 cell=floor(gp),f=fract(gp)-.5;float r=hash(cell);',
    '  vec2 o=(vec2(hash(cell+1.7),hash(cell+4.1))-.5)*.6;o.x+=sin(uTime*.4+r*6.28)*.1;',
    '  float d=length(f-o);float sz=.03+.05*r;float on=step(.6,hash(cell+9.3));',
    '  ps+=smoothstep(sz,0.,d)*on*(.5+.5*sin(uTime*.8+r*20.));}',
    ' col+=mix(vec3(1.),uTint,.45)*ps*.65;',
    ' col*=1.-.38*pow(length(uv-.5)*1.25,2.);',
    ' col+=(hash(uv*uRes+fract(uTime))-.5)*.035;',
    ' gl_FragColor=vec4(col,1.);}'
  ].join('\n');

  function hex(c) {
    c = (c || '#ffffff').replace('#', ''); if (c.length === 3) c = c.replace(/(.)/g, '$1$1');
    return [parseInt(c.substr(0, 2), 16) / 255, parseInt(c.substr(2, 2), 16) / 255, parseInt(c.substr(4, 2), 16) / 255];
  }
  function rng(seed) { var s = seed * 9301 + 49297; return function () { s = (s * 9301 + 49297) % 233280; return s / 233280; }; }

  /* gradient placeholder: used until (or instead of) the real keyframe */
  function placeholder(colors, seed, w, h) {
    var c = document.createElement('canvas'); c.width = w; c.height = h; var x = c.getContext('2d'), R = rng(seed + 3);
    var gr = x.createLinearGradient(0, 0, w * (.3 + R() * .4), h); gr.addColorStop(0, colors[0]); gr.addColorStop(1, colors[1] || colors[0]);
    x.fillStyle = gr; x.fillRect(0, 0, w, h);
    for (var i = 0; i < 7; i++) {
      var cx = R() * w, cy = R() * h, r = (.25 + R() * .45) * Math.max(w, h), col = colors[i % colors.length];
      var rg = x.createRadialGradient(cx, cy, 0, cx, cy, r);
      rg.addColorStop(0, col + 'cc'); rg.addColorStop(1, col + '00'); x.fillStyle = rg; x.fillRect(0, 0, w, h);
    }
    x.globalCompositeOperation = 'soft-light';           // a soft arc = "form" so the displacement has structure to bend
    x.strokeStyle = 'rgba(255,255,255,.55)'; x.lineWidth = Math.max(w, h) * .02;
    x.beginPath(); x.ellipse(w * (.3 + R() * .4), h * (.5 + R() * .3), w * (.25 + R() * .2), h * (.18 + R() * .2), R() * 3, 0, 6.2832); x.stroke();
    x.globalCompositeOperation = 'source-over';
    return c;
  }

  function init(cfg) {
    var root = typeof cfg.root === 'string' ? document.querySelector(cfg.root) : cfg.root; if (!root) return null;
    cfg = Object.assign({ lerp: .12, hold: .22, strength: 1, particles: 2, tint: '#ffd9a0', mobileQuery: '(max-width: 820px)', phoneQuery: '(max-width: 820px), (pointer: coarse)',
      scrollVh: { desktop: 700, mobile: 560 } }, cfg);
    var stage = root.querySelector('.film__stage'), canvas = root.querySelector('.film__canvas');
    var bar = root.querySelector('.film__bar i'), counter = root.querySelector('.film__count'), loadEl = root.querySelector('.film__load i');
    var slides = cfg.slides, N = slides.length;
    var scenes = [].slice.call(root.querySelectorAll('.film-scene')).map(function (el) {
      [].forEach.call(el.querySelectorAll('[data-split]'), function (hd) {
        if (hd.__s) return; hd.__s = 1; var txt = hd.textContent.trim(); hd.setAttribute('aria-label', txt); hd.textContent = '';
        txt.split(/\s+/).forEach(function (w, i) {
          var o = document.createElement('span'); o.className = 'w'; o.setAttribute('aria-hidden', 'true');
          var s = document.createElement('span'); s.style.setProperty('--i', i); s.textContent = w; o.appendChild(s); hd.appendChild(o); hd.appendChild(document.createTextNode(' '));
        });
      });
      return { el: el, from: +el.dataset.from, to: +el.dataset.to, o: -1, name: el.dataset.name || '' };
    });

    var q = /[?&]mode=(webgl|cross|static)/.exec(location.search), mode;
    var rm = g.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    var conn = navigator.connection || {};
    // phone-first: narrow screens and touch devices never get WebGL / sticky scrub; they get a plain stacked gallery (mode 'static' + .film--phone)
    var phone = !!(g.matchMedia && matchMedia(cfg.phoneQuery).matches) && !q;
    mode = q ? q[1] : (phone || rm || conn.saveData || /(^|-)2g$/.test(conn.effectiveType || '')) ? 'static' : 'webgl';
    var mq = g.matchMedia(cfg.mobileQuery), mobile = mq.matches;
    var S = { mode: mode, pos: 0, cur: 0, target: 0, progress: 0, loaded: 0, total: N, fps: 0, gl: false };
    g.__morph = S;

    var gl = null, prog, U = {}, tex = [], ctx2d = null;
    var TW = 1024, TH = 1024;                                           // placeholder texture size (cheap)
    var imgs = [], asp = [];                                            // per slide drawable (canvas or Image) + aspect

    function setPlaceholderFor(i) {
      var sl = slides[i], w = mobile ? 576 : 1024, h = mobile ? 1024 : 576;
      var cv = placeholder(sl.colors || ['#222', '#555', '#888'], i + 1, w, h); imgs[i] = cv; asp[i] = w / h; upload(i);
    }
    function upload(i) {
      if (!gl) return; var t = tex[i] || (tex[i] = gl.createTexture());
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, imgs[i]);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      dirty = true;
    }
    function loadImages() {
      S.loaded = 0; var gen = ++loadGen;
      slides.forEach(function (sl, i) {
        setPlaceholderFor(i);
        var url = mobile ? (sl.m || sl.d) : (sl.d || sl.m);
        if (!url) return;
        var im = new Image(); im.decoding = 'async';
        im.onload = function () {
          if (gen !== loadGen) return; imgs[i] = im; asp[i] = im.naturalWidth / im.naturalHeight; upload(i);
          S.loaded++; if (loadEl) loadEl.style.transform = 'scaleX(' + S.loaded / N + ')'; if (S.loaded === N) root.classList.add('film--ready');
          if (i === 0) root.classList.add('film--first');
        };
        im.onerror = function () { S.loaded++; };                      // keep the placeholder
        im.src = url;
      });
    }
    var loadGen = 0;

    /* ---------- GL setup ---------- */
    function sh(type, src) { var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; }
    function initGL() {
      gl = canvas.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: /[?&]qa=1/.test(location.search) });
      if (!gl) throw new Error('no webgl');
      prog = gl.createProgram(); gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG));
      gl.linkProgram(prog); if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
      gl.useProgram(prog);
      var b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);   // one big triangle
      var loc = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      'uA uB uRes uPar uPtr uIA uIB uT uMode uTime uZA uZB uVel uPos uPart uStr uTint'.split(' ').forEach(function (n) { U[n] = gl.getUniformLocation(prog, n); });
      gl.uniform1i(U.uA, 0); gl.uniform1i(U.uB, 1); S.gl = true;
      canvas.addEventListener('webglcontextlost', function (e) { e.preventDefault(); toCross(); });
    }
    function toCross() {                                                // no WebGL: 2D crossfade, still scrubbed
      if (mode === 'cross') return; mode = S.mode = 'cross'; S.gl = false;
      var c2 = canvas.cloneNode(false); canvas.parentNode.replaceChild(c2, canvas); canvas = c2; gl = null;
      ctx2d = canvas.getContext('2d', { alpha: false }); resize(); root.classList.remove('film--webgl'); root.classList.add('film--cross'); dirty = true; request();
    }

    /* ---------- sizing ---------- */
    var vh = g.innerHeight, W = 0, H = 0;
    function setHeight() { var v = mobile ? cfg.scrollVh.mobile : cfg.scrollVh.desktop; root.style.setProperty('--film-h', mode === 'static' ? 'auto' : v + 'vh'); }
    function resize() {
      var r = stage.getBoundingClientRect(), dpr = Math.min(g.devicePixelRatio || 1, mobile ? 1.5 : 2);
      W = Math.round(r.width * dpr); H = Math.round(r.height * dpr);
      var max = mobile ? 1080 : 1920, big = Math.max(W, H); if (big > max) { W = Math.round(W * max / big); H = Math.round(H * max / big); }
      canvas.width = W; canvas.height = H; if (gl) gl.viewport(0, 0, W, H); vh = g.innerHeight; dirty = true;
    }

    /* ---------- scenes ---------- */
    function layoutScenes(p) {
      var active = -1;
      scenes.forEach(function (s, k) {
        var t = (p - s.from) / (s.to - s.from), o = 0, y = 0;
        if (t >= 0 && t <= 1) {
          var fin = k === 0 && s.from <= 0 ? 1 : smooth(t / .22), fout = k === scenes.length - 1 && s.to >= 1 ? 1 : smooth((1 - t) / .22);
          o = Math.min(fin, fout); y = (1 - fin) - (1 - fout); active = k;
        }
        o = Math.round(o * 1000) / 1000;
        if (o !== s.o) { s.o = o; s.el.style.setProperty('--o', o); s.el.style.setProperty('--y', y.toFixed(3)); s.el.inert = o < .05 && mode !== 'static'; }
      });
      if (counter && active >= 0) counter.textContent = pad(active + 1, 2) + ' / ' + pad(scenes.length, 2) + (scenes[active].name ? '  ' + scenes[active].name : '');
    }
    function readProgress() { var r = root.getBoundingClientRect(), total = r.height - vh; S.target = total > 0 ? clamp(-r.top / total, 0, 1) : 0; }

    /* ---------- render ---------- */
    var dirty = true, ptr = [.3, .7], ptrT = [.3, .7], par = [0, 0], parT = [0, 0], vel = 0, last = 0, t0 = performance.now(), prevPos = 0;
    var tint = hex(cfg.tint);
    function trans(pos) {                                              // which pair + eased 0..1 with a rest plateau
      var i = clamp(Math.floor(pos), 0, N - 2), f = pos - i, hd = cfg.hold;
      if (pos >= N - 1) { i = N - 2; f = 1; }
      var t = clamp((f - hd) / (1 - 2 * hd), 0, 1); t = t * t * t * (t * (t * 6 - 15) + 10);   // smootherstep
      return { i: i, t: t };
    }
    function drawGL(time) {
      var T = trans(S.cur), i = T.i, sB = slides[i + 1];
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex[i]); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, tex[i + 1]);
      gl.uniform2f(U.uRes, W, H); gl.uniform2f(U.uPar, par[0], par[1]); gl.uniform2f(U.uPtr, ptr[0], ptr[1]);
      gl.uniform1f(U.uIA, asp[i]); gl.uniform1f(U.uIB, asp[i + 1]); gl.uniform1f(U.uT, T.t);
      gl.uniform1f(U.uMode, MODES[sB.mode] != null ? MODES[sB.mode] : 0); gl.uniform1f(U.uTime, time);
      gl.uniform1f(U.uZA, 1.05 + .12 * clamp((S.cur - (i - 1)) / 2, 0, 1)); gl.uniform1f(U.uZB, 1.05 + .12 * clamp((S.cur - i) / 2, 0, 1));
      gl.uniform1f(U.uVel, vel); gl.uniform1f(U.uPos, S.cur); gl.uniform1f(U.uPart, mobile ? Math.min(1, cfg.particles) : cfg.particles);
      gl.uniform1f(U.uStr, cfg.strength); gl.uniform3f(U.uTint, tint[0], tint[1], tint[2]);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    function draw2D() {
      var T = trans(S.cur), i = T.i; ctx2d.globalAlpha = 1; paint2(i, 1, 1.05 + .12 * clamp((S.cur - (i - 1)) / 2, 0, 1));
      if (T.t > .004) paint2(i + 1, T.t, 1.05 + .12 * clamp((S.cur - i) / 2, 0, 1)); ctx2d.globalAlpha = 1;
    }
    function paint2(i, a, z) {
      var im = imgs[i], iw = im.naturalWidth || im.width, ih = im.naturalHeight || im.height, s = Math.max(W / iw, H / ih) * z, dw = iw * s, dh = ih * s;
      ctx2d.globalAlpha = a; ctx2d.drawImage(im, (W - dw) / 2 + par[0] * W * .5, (H - dh) / 2 + par[1] * H * .5, dw, dh);
    }
    var raf = 0, visible = true;
    function tick(now) {
      raf = 0;
      var dt = Math.min(.05, (now - (last || now)) / 1000); last = now;
      var tf = S.target * (N - 1), d = tf - S.cur; S.cur = Math.abs(d) < .0008 ? tf : S.cur + d * (1 - Math.pow(1 - cfg.lerp, dt * 60));
      var v = Math.abs(S.cur - prevPos) / Math.max(dt, .001); prevPos = S.cur; vel += (clamp(v * .35, 0, 1.5) - vel) * .12;
      ptr[0] += (ptrT[0] - ptr[0]) * .06; ptr[1] += (ptrT[1] - ptr[1]) * .06; par[0] += (parT[0] - par[0]) * .05; par[1] += (parT[1] - par[1]) * .05;
      S.pos = S.cur; S.progress = S.target;
      if (bar) bar.style.transform = 'scaleY(' + S.target + ')';
      layoutScenes(S.target);
      if (mode === 'webgl' && gl) drawGL((now - t0) / 1000); else if (mode === 'cross') draw2D();
      dirty = false; root.classList.toggle('film--started', S.target > .015);
      fpsAcc(now);
      if (mode !== 'static' && visible) request();                    // idle loop keeps particles/light alive, only while on screen
    }
    var fN = 0, fT = 0; function fpsAcc(now) { fN++; if (now - fT > 1000) { S.fps = Math.round(fN * 1000 / (now - fT)); fN = 0; fT = now; } }
    function request() { if (!raf && visible) raf = requestAnimationFrame(tick); }
    g.addEventListener('scroll', function () { readProgress(); request(); }, { passive: true });
    g.addEventListener('resize', function () { resize(); readProgress(); request(); });
    g.addEventListener('pointermove', function (e) {
      if (e.pointerType === 'touch') return;
      ptrT = [e.clientX / g.innerWidth, 1 - e.clientY / g.innerHeight]; parT = [(e.clientX / g.innerWidth - .5) * .03, (e.clientY / g.innerHeight - .5) * -.02];
    }, { passive: true });
    mq.addEventListener && mq.addEventListener('change', function () { if (mode === 'static') return; mobile = mq.matches; setHeight(); resize(); loadImages(); readProgress(); request(); });
    if ('IntersectionObserver' in g) new IntersectionObserver(function (e) { visible = e[0].isIntersecting; if (visible) { last = 0; readProgress(); request(); } }, { rootMargin: '100px' }).observe(root);

    function phoneGallery() {
      root.classList.add('film--phone'); canvas.parentNode.removeChild(canvas); stage.style.setProperty('--poster', 'none');
      [].forEach.call(root.querySelectorAll('.film__bar,.film__count,.film__hint,.film__load,.film__shade'), function (n) { n.parentNode.removeChild(n); });
      var io = 'IntersectionObserver' in g ? new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); } }); }, { rootMargin: '0px 0px -8% 0px' }) : null;
      scenes.forEach(function (s, i) {
        s.el.style.setProperty('--o', 1); s.el.style.setProperty('--y', 0); s.el.inert = false;
        var sl = slides[Math.min(i, N - 1)], url = sl && (sl.m || sl.d); if (!url) return;
        var im = new Image(); im.className = 'film-img'; im.alt = ''; im.decoding = 'async'; im.src = url;
        if (i === 0) { im.fetchPriority = 'high'; } else { im.loading = 'lazy'; }
        s.el.insertBefore(im, s.el.firstChild);
        if (i > 0) { if (io) io.observe(im); else im.classList.add('is-in'); }
      });
    }
    function boot() {
      root.classList.add('film--' + mode); setHeight();
      var c0 = (slides[0].colors || ['#222'])[0]; var pu = mobile ? (slides[0].m || slides[0].d) : (slides[0].d || slides[0].m);
      stage.style.setProperty('--poster', pu ? 'url("' + new URL(pu, location.href).href + '")' : 'none'); stage.style.setProperty('--c0', c0);
      if (mode === 'static' && phone) return phoneGallery();
      if (mode === 'static') { canvas.style.display = 'none'; scenes.forEach(function (s) { s.el.style.setProperty('--o', 1); s.el.style.setProperty('--y', 0); }); return; }
      if (mode === 'webgl') { try { initGL(); } catch (e) { console.warn('morph: ' + e.message); mode = S.mode = 'cross'; root.classList.remove('film--webgl'); root.classList.add('film--cross'); } }
      if (mode === 'cross') ctx2d = canvas.getContext('2d', { alpha: false });
      resize(); readProgress(); S.cur = S.target * (N - 1); loadImages(); layoutScenes(S.target); request();
    }
    boot(); return S;
  }
  g.Morph = { init: init };
})(window);
