/*!
 * scroll-film  v1.0  — scroll-scrubbed frame-sequence engine (Apple-style) with scene text.
 * No dependencies. One continuous video, sliced into frames, painted on <canvas> by scroll position.
 *
 * Film.init({
 *   root: '#film',
 *   desktop: { dir:'frames/d/', count:120, ext:'webp' },   // 1920px-class frames
 *   mobile:  { dir:'frames/m/', count:80,  ext:'webp' },   // 9:16, <=1080px frames
 *   poster: 'frames/poster.webp',                          // shown instantly (LCP), also the static fallback
 *   fallbackVideo: 'frames/fallback-m.mp4',                // optional: weak phones get a loop + scene text
 *   scrollVh: { desktop: 600, mobile: 450 },               // scroll distance of the film in viewport heights
 *   lerp: 0.14,                                            // 0.05 heavy inertia … 1 no smoothing
 *   focus: [0.5, 0.5],                                     // cover-fit focal point
 *   mobileQuery: '(max-width: 820px)',
 *   onProgress(p, frame) {}                                // optional hook (e.g. drive extra effects)
 * });
 * Scenes live in the HTML:  <div class="film-scene" data-from="0.1" data-to="0.35"> … </div>
 * Modes: scrub (default) | video (weak device: looping mp4, scenes still follow scroll) | static (reduced motion / 2G / error).
 * Force a mode for testing with ?mode=scrub|video|static.
 */
(function (global) {
  'use strict';
  var clamp = function (v, a, b) { return v < a ? a : v > b ? b : v; };
  var smooth = function (t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
  var pad = function (n, w) { n = String(n); while (n.length < w) n = '0' + n; return n; };

  function pickMode(cfg) {
    var q = /[?&]mode=(scrub|video|static)/.exec(location.search);
    if (q) return q[1];
    var rm = global.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (rm) return 'static';
    var c = navigator.connection || {};
    if (c.saveData || /(^|-)2g$/.test(c.effectiveType || '')) return 'static';
    var weak = c.effectiveType === '3g' || (navigator.deviceMemory && navigator.deviceMemory <= 2) ||
               (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 2);
    if (weak) return cfg.fallbackVideo ? 'video' : 'static';
    return 'scrub';
  }

  function init(cfg) {
    var root = typeof cfg.root === 'string' ? document.querySelector(cfg.root) : cfg.root;
    if (!root) return null;
    cfg = Object.assign({ lerp: 0.14, focus: [0.5, 0.5], mobileQuery: '(max-width: 820px)',
      scrollVh: { desktop: 600, mobile: 450 } }, cfg);

    var stage = root.querySelector('.film__stage');
    var canvas = root.querySelector('.film__canvas');
    var ctx = canvas.getContext('2d', { alpha: false });
    var bar = root.querySelector('.film__bar i');
    var counter = root.querySelector('.film__count');
    var loadEl = root.querySelector('.film__load i');
    var scenes = [].slice.call(root.querySelectorAll('.film-scene')).map(function (el) {
      // split headings into words for the mask reveal
      [].forEach.call(el.querySelectorAll('[data-split]'), function (h) {
        if (h.__split) return; h.__split = 1;
        var txt = h.textContent.trim(); h.setAttribute('aria-label', txt); h.textContent = '';
        txt.split(/\s+/).forEach(function (w, i) {
          var o = document.createElement('span'); o.className = 'w'; o.setAttribute('aria-hidden', 'true');
          var s = document.createElement('span'); s.style.setProperty('--i', i); s.textContent = w;
          o.appendChild(s); h.appendChild(o); h.appendChild(document.createTextNode(' '));
        });
      });
      return { el: el, from: +el.dataset.from, to: +el.dataset.to, o: -1, name: el.dataset.name || '' };
    });

    var mode = pickMode(cfg);
    var mq = global.matchMedia(cfg.mobileQuery);
    var setName = mq.matches ? 'mobile' : 'desktop';
    var S = { mode: mode, set: setName, frame: 0, loaded: 0, total: 0, progress: 0, target: 0, cur: 0 };
    global.__film = S;                                   // debug/QA handle
    root.classList.add('film--' + mode);
    if (cfg.poster) stage.style.setProperty('--poster', 'url("' + cfg.poster + '")');

    var video = null;
    if (mode === 'video') {
      video = document.createElement('video');
      video.className = 'film__video'; video.muted = true; video.loop = true; video.playsInline = true;
      video.setAttribute('muted', ''); video.setAttribute('playsinline', ''); video.setAttribute('aria-hidden', 'true');
      video.preload = 'auto'; video.src = cfg.fallbackVideo; video.poster = cfg.poster || '';
      stage.insertBefore(video, canvas); canvas.style.display = 'none';
      var tryPlay = function () { var p = video.play(); if (p && p.catch) p.catch(function () {}); };
      tryPlay(); document.addEventListener('touchstart', tryPlay, { once: true, passive: true });
      new IntersectionObserver(function (e) { e[0].isIntersecting ? tryPlay() : video.pause(); }).observe(root);
    }
    if (mode === 'static') canvas.style.display = 'none';

    /* ---------- sizing ---------- */
    var vh = global.innerHeight, W = 0, H = 0;
    function setHeight() {
      var vhs = (setName === 'mobile' ? cfg.scrollVh.mobile : cfg.scrollVh.desktop);
      root.style.setProperty('--film-h', mode === 'static' ? 'auto' : vhs + 'vh');
    }
    function resize() {
      var dpr = Math.min(global.devicePixelRatio || 1, 2);
      var r = stage.getBoundingClientRect();
      W = Math.round(r.width * dpr); H = Math.round(r.height * dpr);
      var max = setName === 'mobile' ? (cfg.mobile.maxW || 640) : 1920;   // never paint more pixels than frames carry
      if (W > max) { H = Math.round(H * max / W); W = max; }
      vh = global.innerHeight;
      if (canvas.width === W && canvas.height === H) return;  // iOS toolbar show/hide: keep the canvas, no realloc
      canvas.width = W; canvas.height = H; dirty = true;
    }

    /* ---------- frame loader ---------- */
    var frames = [], loadedFlag = [], queue = [], inflight = 0, gen = 0, MAXC = 4, dirty = true;
    function src(i) { var s = cfg[setName]; return s.dir + pad(i + 1, s.pad || 4) + '.' + (s.ext || 'webp'); }
    function startLoading() {
      gen++; var my = gen; frames = []; loadedFlag = []; S.loaded = 0; bmpReset();
      var n = cfg[setName].count; S.total = n; queue = [];
      if (mode !== 'scrub') return;
      var coarse = Math.max(2, Math.round(n / 12)), seen = {};
      for (var i = 0; i < n; i += coarse) { queue.push(i); seen[i] = 1; }       // coarse pass: whole film at low density first
      queue.push(n - 1); seen[n - 1] = 1;
      for (var j = 0; j < n; j++) if (!seen[j]) queue.push(j);                    // then everything else
      MAXC = setName === 'mobile' ? 3 : 5;
      pump(my);
    }
    function nextIndex() {                                  // after the coarse pass, favour frames near the playhead
      var n = cfg[setName].count, coarseEnd = Math.min(queue.length, Math.round(n / Math.max(2, Math.round(n / 12))) + 2);
      if (S.loaded + inflight < coarseEnd) return queue.shift();
      var best = -1, bd = 1e9, c = Math.round(S.cur);
      for (var k = 0; k < queue.length; k++) { var d = Math.abs(queue[k] - c); if (d < bd) { bd = d; best = k; } }
      return best < 0 ? undefined : queue.splice(best, 1)[0];
    }
    function pump(my) {
      while (inflight < MAXC && queue.length && my === gen) {
        var i = nextIndex(); if (i === undefined) break;
        (function (i) {
          inflight++;
          var img = new Image(); img.decoding = 'async';
          img.onload = function () {
            if (my !== gen) return; inflight--; frames[i] = img; loadedFlag[i] = 1; S.loaded++;
            if (loadEl) loadEl.style.transform = 'scaleX(' + (S.loaded / S.total) + ')';
            if (S.loaded === S.total) root.classList.add('film--ready');
            if (S.loaded === 1) root.classList.add('film--first');
            dirty = true; request(); pump(my);
          };
          img.onerror = function () {
            if (my !== gen) return; inflight--;
            if (S.loaded === 0 && ++errs > 3) return degrade();   // the sequence is missing: do not leave a dead page
            pump(my);
          };
          img.src = src(i);
        })(i);
      }
    }
    var errs = 0;
    function degrade() {
      gen++; mode = S.mode = 'static'; root.classList.remove('film--scrub'); root.classList.add('film--static');
      canvas.style.display = 'none'; setHeight(); scenes.forEach(function (s) { s.el.style.cssText = ''; s.el.inert = false; });
    }
    /* mobile: keep a small window of pre-decoded bitmaps around the playhead, so painting never decodes */
    var useBmp = false, bmps = {}, pend = {}, BW = 10, KEEP = 22;
    function bmpReset() { for (var k in bmps) if (bmps[k].close) bmps[k].close(); bmps = {}; pend = {};
      useBmp = setName === 'mobile' && typeof global.createImageBitmap === 'function'; }
    function warm(c) {
      if (!useBmp) return; var n = cfg[setName].count, my = gen;
      for (var d = 0; d <= BW; d++) [c + d, c - d].forEach(function (i) {
        if (i < 0 || i >= n || bmps[i] || pend[i] || !loadedFlag[i]) return; pend[i] = 1;
        global.createImageBitmap(frames[i]).then(function (b) {
          delete pend[i]; if (my !== gen) { b.close && b.close(); return; }
          bmps[i] = b; dirty = true; request();
        }, function () { delete pend[i]; });
      });
      for (var k in bmps) if (Math.abs(k - c) > KEEP) { bmps[k].close && bmps[k].close(); delete bmps[k]; }
    }
    function nearestBmp(i) {
      var n = cfg[setName].count;
      for (var d = 0; d < n; d++) { if (bmps[i - d]) return i - d; if (bmps[i + d]) return i + d; }
      return -1;
    }
    function nearest(i) {                                    // closest loaded frame (scrub works while still loading)
      var n = frames.length ? cfg[setName].count : 0;
      for (var d = 0; d < n; d++) {
        if (loadedFlag[i - d]) return i - d;
        if (loadedFlag[i + d]) return i + d;
      }
      return -1;
    }

    /* ---------- painting ---------- */
    function drawImg(img, alpha) {
      var iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height; if (!iw) return;
      var s = Math.max(W / iw, H / ih), dw = iw * s, dh = ih * s;
      var fx = cfg.focus[0], fy = cfg.focus[1];
      ctx.globalAlpha = alpha;
      ctx.drawImage(img, (W - dw) * fx, (H - dh) * fy, dw, dh);
    }
    function paint(f) {
      var n = cfg[setName].count, a = clamp(Math.floor(f), 0, n - 1), t = f - a, b = Math.min(a + 1, n - 1);
      if (useBmp) {
        var ja = nearestBmp(a);
        if (ja >= 0) {
          drawImg(bmps[ja], 1);
          if (t > 0.02 && b !== a && bmps[b] && b !== ja) drawImg(bmps[b], t);
          ctx.globalAlpha = 1; return;
        }
      }
      var ia = nearest(a); if (ia < 0) return;
      drawImg(frames[ia], 1);
      if (t > 0.02 && b !== a) {                              // cross-blend with the next frame: 120 frames feel like 24 fps
        var ib = nearest(b); if (ib >= 0 && ib !== ia) drawImg(frames[ib], t);
      }
      ctx.globalAlpha = 1;
    }

    /* ---------- scenes + HUD ---------- */
    function layoutScenes(p) {
      var active = -1;
      scenes.forEach(function (s, k) {
        var t = (p - s.from) / (s.to - s.from), o = 0, y = 0;
        if (t >= 0 && t <= 1) {
          var fin = k === 0 && s.from <= 0 ? 1 : smooth(t / 0.22);
          var fout = k === scenes.length - 1 && s.to >= 1 ? 1 : smooth((1 - t) / 0.22);
          o = Math.min(fin, fout); y = (1 - fin) * 1 + (1 - fout) * -1; active = k;
        }
        o = Math.round(o * 1000) / 1000;
        if (o !== s.o) {
          s.o = o; s.el.style.setProperty('--o', o); s.el.style.setProperty('--y', y.toFixed(3));
          s.el.inert = o < 0.05 && mode !== 'static';
        }
      });
      if (counter && active >= 0) counter.textContent = pad(active + 1, 2) + ' / ' + pad(scenes.length, 2) + (scenes[active].name ? '  ' + scenes[active].name : '');
    }
    function readProgress() {
      var r = root.getBoundingClientRect(), total = r.height - vh;
      S.target = total > 0 ? clamp(-r.top / total, 0, 1) : 0;
    }

    /* ---------- loop ---------- */
    var raf = 0, visible = true;
    function tick() {
      raf = 0;
      var n = cfg[setName].count, tf = S.target * (n - 1);
      var d = tf - S.cur;
      S.cur = Math.abs(d) < 0.003 ? tf : S.cur + d * cfg.lerp;
      S.progress = S.target; S.frame = S.cur;
      if (bar) bar.style.transform = 'scaleY(' + S.target + ')';
      layoutScenes(S.target);
      if (mode === 'scrub') warm(Math.round(S.cur));
      if (mode === 'scrub' && (dirty || Math.abs(d) > 0.003)) { paint(S.cur); dirty = false; }
      if (cfg.onProgress) cfg.onProgress(S.target, S.cur);
      root.classList.toggle('film--started', S.target > 0.015);
      if (Math.abs(tf - S.cur) > 0.003 || dirty) request();
    }
    function request() { if (!raf && visible) raf = requestAnimationFrame(tick); }
    function onScroll() { readProgress(); request(); }

    function boot() {
      setHeight(); resize(); readProgress();
      S.cur = S.target * (cfg[setName].count - 1);
      layoutScenes(S.target);
      if (mode === 'static') scenes.forEach(function (s) { s.el.style.setProperty('--o', 1); s.el.style.setProperty('--y', 0); });
      startLoading(); request();
    }
    global.addEventListener('scroll', onScroll, { passive: true });
    global.addEventListener('resize', function () { resize(); readProgress(); request(); });
    mq.addEventListener && mq.addEventListener('change', function () {   // rotate phone / resize across breakpoint
      setName = S.set = mq.matches ? 'mobile' : 'desktop'; setHeight(); resize(); readProgress();
      S.cur = S.target * (cfg[setName].count - 1); startLoading(); request();
    });
    if ('IntersectionObserver' in global) new IntersectionObserver(function (e) {
      visible = e[0].isIntersecting; if (visible) { readProgress(); request(); }
    }, { rootMargin: '200px' }).observe(root);
    boot();
    return S;
  }
  global.Film = { init: init };
})(window);
