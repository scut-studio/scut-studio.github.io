// shapeFromImage(src, N, opts) -> Promise<{pos:Float32Array(N*3), tone:Float32Array(N)}>
// Turns ANY PNG with alpha (a client's cup, bottle, logo, master's silhouette) into a target shape for the particle morph.
//  - samples N points uniformly over pixels with alpha > opts.alphaCut (a cutout = silhouette; no cutout = whole rectangle)
//  - brightness (luma) of the pixel becomes depth z (bright = toward the viewer) and `tone` (0..1) which the shader uses
//    to colour/dim the particle, so a dark pattern on porcelain, a gold rim, a label on a bottle stay readable as particles
//  - fitted into a size x height box (world units), centred, y up. Deterministic (seeded) so the phone poster == desktop.
// opts: edge (0..1: share of points placed on contour = alpha border + strong luma gradient, so a glass reads as a glass, not a cloud), size (max width, 4.2), height (max height, 3.2), depth (z range, .55), thick (random z jitter, .18), alphaCut (.5), maxSide (px, 480), seed
export function shapeFromImage(src, N, opts = {}) {
  const o = Object.assign({ size: 4.2, height: 3.2, depth: .55, thick: .18, alphaCut: .5, maxSide: 480, seed: 7, edge: 0 }, Object.fromEntries(Object.entries(opts).filter(([, v]) => v !== undefined)));
  return new Promise((res, rej) => {
    const img = new Image(); img.decoding = 'async';
    img.onload = () => {
      const k = Math.min(1, o.maxSide / Math.max(img.naturalWidth, img.naturalHeight));
      const w = Math.max(2, Math.round(img.naturalWidth * k)), h = Math.max(2, Math.round(img.naturalHeight * k));
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, w, h);
      const d = g.getImageData(0, 0, w, h).data, idx = [];
      for (let i = 0; i < w * h; i++) if (d[i * 4 + 3] >= o.alphaCut * 255) idx.push(i);
      if (!idx.length) return rej(new Error('shapeFromImage: no opaque pixels in ' + src));
      const scale = Math.min(o.size / w, o.height / h);               // world units per pixel
      let s = o.seed >>> 0; const rnd = () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
      // bounding box of the opaque area so the object (not the PNG margin) is centred
      let x0 = w, x1 = 0, y0 = h, y1 = 0; for (const i of idx) { const x = i % w, y = (i / w) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, fit = Math.min(o.size / (x1 - x0 + 1), o.height / (y1 - y0 + 1)) || scale;
      // contour pixels: alpha border + top luma gradients (Sobel); edge points get a lighter glass-rim tone
      const lum = i => .299 * d[i * 4] + .587 * d[i * 4 + 1] + .114 * d[i * 4 + 2], A = i => d[i * 4 + 3] >= o.alphaCut * 255, edgeIdx = [], isAlphaEdge = new Set();
      if (o.edge > 0) {
        const gs = []; for (const i of idx) { const x = i % w, y = (i / w) | 0; if (x < 1 || y < 1 || x >= w - 1 || y >= h - 1) { isAlphaEdge.add(i); edgeIdx.push(i); gs.push(0); continue; }
          if (!A(i - 1) || !A(i + 1) || !A(i - w) || !A(i + w)) { isAlphaEdge.add(i); edgeIdx.push(i); gs.push(0); continue; }
          const gx = lum(i + 1) - lum(i - 1), gy = lum(i + w) - lum(i - w); gs.push(Math.hypot(gx, gy)); }
        const sg = gs.filter(v => v > 0).sort((a, b) => a - b), thr = sg[(sg.length * .9) | 0] || 1e9;
        idx.forEach((i, n) => { if (gs[n] > thr) edgeIdx.push(i); });
      }
      const pos = new Float32Array(N * 3), tone = new Float32Array(N), col = new Float32Array(N * 3);
      for (let n = 0; n < N; n++) {
        const useEdge = edgeIdx.length && rnd() < o.edge, i = useEdge ? edgeIdx[(rnd() * edgeIdx.length) | 0] : idx[(rnd() * idx.length) | 0], x = i % w + rnd(), y = ((i / w) | 0) + rnd();
        const L = (.299 * d[i * 4] + .587 * d[i * 4 + 1] + .114 * d[i * 4 + 2]) / 255;
        pos[n * 3] = (x - cx) * fit; pos[n * 3 + 1] = -(y - cy) * fit;
        pos[n * 3 + 2] = (L - .5) * o.depth + (rnd() - .5) * o.thick; tone[n] = L; const rim = isAlphaEdge.has(i) ? .38 : 0; col[n * 3] = d[i * 4] / 255 * (1 - rim) + rim * .95; col[n * 3 + 1] = d[i * 4 + 1] / 255 * (1 - rim) + rim * .9; col[n * 3 + 2] = d[i * 4 + 2] / 255 * (1 - rim) + rim * .82; if (rim) tone[n] = Math.max(tone[n], .85);
      }
      // contrast stretch (2nd..98th percentile): pale porcelain with a faint pattern still reads as a pattern in particles
      const srt = Float32Array.from(tone).sort(), lo = srt[(N * .02) | 0], hi = srt[(N * .98) | 0] || 1;
      if (hi - lo > .02) for (let n = 0; n < N; n++) { tone[n] = Math.min(1, Math.max(0, (tone[n] - lo) / (hi - lo))); }
      res({ pos, tone, col });
    };
    img.onerror = () => rej(new Error('shapeFromImage: cannot load ' + src));
    img.src = src;
  });
}

// Procedural fallback forms (no picture needed). All fit inside ~ +-2.5 x +-2.
const rand = (a, b) => a + Math.random() * (b - a), TAU = Math.PI * 2;
const mk = (N, f) => { const pos = new Float32Array(N * 3), tone = new Float32Array(N); for (let i = 0; i < N; i++) { const r = f(i); pos.set(r.slice(0, 3), i * 3); tone[i] = r[3] ?? .6 } return { pos, tone }; };
export const procedural = {
  mountain: N => mk(N, () => { const peaks = [[-1.8, .8, .7], [-.8, 1.4, .8], [.2, 1.8, .75], [1.2, 1.2, .7], [2.1, .75, .75]]; const x = rand(-2.6, 2.6), z = rand(-.9, .9); let h = 0; for (const [px, ph, w] of peaks) h = Math.max(h, ph * Math.exp(-((x - px) ** 2) / (w * w * .9))); h *= 1 - Math.abs(z) / 1.3; const y = Math.random() < .85 ? h * Math.pow(Math.random(), .35) : h; return [x, y - .9, z, .35 + .65 * (h / 1.8)]; }),
  bean: N => mk(N, () => { const u = rand(0, TAU), v = Math.acos(rand(-1, 1)); let x = Math.sin(v) * Math.cos(u) * 1.1, y = Math.sin(v) * Math.sin(u) * 1.6, z = Math.cos(v) * .75; if (z > 0) { const g = Math.exp(-(x * x) / .03); z -= g * .4; x += Math.sin(y * 2.2) * .07 * g } return [x, y, z, .5 + z * .3] }),
  sphere: N => mk(N, () => { const u = rand(0, TAU), v = Math.acos(rand(-1, 1)), r = 1.35; return [Math.sin(v) * Math.cos(u) * r, Math.cos(v) * r, Math.sin(v) * Math.sin(u) * r, .5 + .5 * Math.cos(v) * .6 + .3] }),
  wave: N => mk(N, () => { const x = rand(-2.6, 2.6), z = rand(-1.1, 1.1); const y = Math.sin(x * 1.7) * .35 * (1 - Math.abs(z) / 1.4) + Math.sin(z * 2.2 + x) * .12 - .3; return [x, y, z, .45 + .4 * Math.sin(x * 1.7 + z) * .5 + .25] }),
  pods: N => { const P = Array.from({ length: 9 }, (_, j) => ({ x: Math.cos(j * 2.4) * (.4 + j * .17), y: Math.sin(j * 2.4) * (.3 + j * .12) * .9, r: j * 1.9 })); return mk(N, () => { const p = P[(Math.random() * P.length) | 0], u = rand(0, TAU), v = Math.acos(rand(-1, 1)); let lx = Math.sin(v) * Math.cos(u) * .2 * (1 + .12 * Math.sin(u * 3)), ly = Math.cos(v) * .55, lz = Math.sin(v) * Math.sin(u) * .2; const c = Math.cos(p.r), s = Math.sin(p.r); return [p.x + lx * c - ly * s, p.y + lx * s + ly * c, lz, .5 + .45 * Math.abs(Math.cos(u * 3))]; }); },
  anise: N => mk(N, () => { const k = (Math.random() * 8) | 0, t = Math.pow(Math.random(), .8), a = k * TAU / 8, wdt = Math.sin(Math.PI * Math.min(1, t * 1.1 + .05)) * .36, off = rand(-1, 1) * wdt, R = .35 + t * 1.75; const rr = Math.hypot(R, off), an = a + Math.atan2(off, R); return [Math.cos(an) * rr, Math.sin(an) * rr, (1 - Math.abs(off) / (wdt + 1e-3)) * .22 * (Math.random() < .5 ? 1 : -1) + rand(-.03, .03), .45 + .5 * (1 - t)]; }),
  ring: N => mk(N, () => { const a = rand(0, TAU), b = rand(0, TAU), R = 1.5, t = .45; return [(R + t * Math.cos(b)) * Math.cos(a), (R + t * Math.cos(b)) * Math.sin(a) * .85, t * Math.sin(b), .5 + .4 * Math.cos(b)] }),
};
