// shapeFromImage(src, N, opts) -> Promise<{pos:Float32Array(N*3), tone:Float32Array(N)}>
// Turns ANY PNG with alpha (a client's cup, bottle, logo, master's silhouette) into a target shape for the particle morph.
//  - samples N points uniformly over pixels with alpha > opts.alphaCut (a cutout = silhouette; no cutout = whole rectangle)
//  - brightness (luma) of the pixel becomes depth z (bright = toward the viewer) and `tone` (0..1) which the shader uses
//    to colour/dim the particle, so a dark pattern on porcelain, a gold rim, a label on a bottle stay readable as particles
//  - fitted into a size x height box (world units), centred, y up. Deterministic (seeded) so the phone poster == desktop.
// opts: size (max width, 4.2), height (max height, 3.2), depth (z range, .55), thick (random z jitter, .18), alphaCut (.5), maxSide (px, 480), seed
export function shapeFromImage(src, N, opts = {}) {
  const o = Object.assign({ size: 4.2, height: 3.2, depth: .55, thick: .18, alphaCut: .5, maxSide: 480, seed: 7 }, Object.fromEntries(Object.entries(opts).filter(([, v]) => v !== undefined)));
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
      const pos = new Float32Array(N * 3), tone = new Float32Array(N);
      for (let n = 0; n < N; n++) {
        const i = idx[(rnd() * idx.length) | 0], x = i % w + rnd(), y = ((i / w) | 0) + rnd();
        const L = (.299 * d[i * 4] + .587 * d[i * 4 + 1] + .114 * d[i * 4 + 2]) / 255;
        pos[n * 3] = (x - cx) * fit; pos[n * 3 + 1] = -(y - cy) * fit;
        pos[n * 3 + 2] = (L - .5) * o.depth + (rnd() - .5) * o.thick; tone[n] = L;
      }
      // contrast stretch (2nd..98th percentile): pale porcelain with a faint pattern still reads as a pattern in particles
      const srt = Float32Array.from(tone).sort(), lo = srt[(N * .02) | 0], hi = srt[(N * .98) | 0] || 1;
      if (hi - lo > .02) for (let n = 0; n < N; n++) { tone[n] = Math.min(1, Math.max(0, (tone[n] - lo) / (hi - lo))); }
      res({ pos, tone });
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
  ring: N => mk(N, () => { const a = rand(0, TAU), b = rand(0, TAU), R = 1.5, t = .45; return [(R + t * Math.cos(b)) * Math.cos(a), (R + t * Math.cos(b)) * Math.sin(a) * .85, t * Math.sin(b), .5 + .4 * Math.cos(b)] }),
};
