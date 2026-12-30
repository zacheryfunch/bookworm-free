/* Reads printed words from a photo, on the phone itself. Models: PaddleOCR PP-OCRv6 (Apache-2.0). Plain functions on pixel arrays. */
var OCR = (() => {
  // bilinear sample of the photo into dst through an affine map; averages when shrinking
  function warp(src, W, H, w, h, ax, ay, bx, by, ox, oy, put) {
    const sx = Math.max(1, Math.min(4, Math.round(Math.hypot(ax, ay)))), sy = Math.max(1, Math.min(4, Math.round(Math.hypot(bx, by)))), n = sx * sy;
    for (let y = 0, k = 0; y < h; y++) for (let x = 0; x < w; x++, k++) {
      let r = 0, g = 0, b = 0;
      for (let j = 0; j < sy; j++) for (let i = 0; i < sx; i++) {
        const u = x + (i + .5) / sx, v = y + (j + .5) / sy;
        const px = Math.max(0, Math.min(W - 1.001, ox + u * ax + v * bx - .5)), py = Math.max(0, Math.min(H - 1.001, oy + u * ay + v * by - .5));
        const X = px | 0, Y = py | 0, fx = px - X, fy = py - Y, p = (Y * W + X) * 4, q = p + W * 4;
        const A = (1 - fx) * (1 - fy), B = fx * (1 - fy), C = (1 - fx) * fy, D = fx * fy;
        r += src[p] * A + src[p + 4] * B + src[q] * C + src[q + 4] * D;
        g += src[p + 1] * A + src[p + 5] * B + src[q + 1] * C + src[q + 5] * D;
        b += src[p + 2] * A + src[p + 6] * B + src[q + 2] * C + src[q + 6] * D;
      }
      put(k, r / n / 255, g / n / 255, b / n / 255);
    }
  }
  function hull(p) {
    p.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const half = q => { const o = []; for (const c of q) { while (o.length > 1 && (o.at(-1)[0] - o.at(-2)[0]) * (c[1] - o.at(-2)[1]) - (o.at(-1)[1] - o.at(-2)[1]) * (c[0] - o.at(-2)[0]) <= 0) o.pop(); o.push(c); } o.pop(); return o; };
    return half(p).concat(half(p.slice().reverse()));
  }
  // tightest tilted box round some points: centre, half sizes, direction (kept within 45 degrees of level)
  function box(pts) {
    const h = hull(pts); let best = null;
    for (let i = 0; i < h.length; i++) {
      const a = h[i], b = h[(i + 1) % h.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (!L) continue;
      const c = (b[0] - a[0]) / L, s = (b[1] - a[1]) / L; let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9;
      for (const p of h) { const u = p[0] * c + p[1] * s, v = p[1] * c - p[0] * s; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
      const area = (u1 - u0 + 1) * (v1 - v0 + 1);
      if (!best || area < best.area) { const u = (u0 + u1) / 2, v = (v0 + v1) / 2; best = {area, x: u * c - v * s, y: u * s + v * c, w: u1 - u0 + 1, h: v1 - v0 + 1, t: Math.atan2(s, c)}; }
    }
    if (!best) return null;
    while (best.t > Math.PI / 4) { best.t -= Math.PI / 2; [best.w, best.h] = [best.h, best.w]; }
    while (best.t <= -Math.PI / 4) { best.t += Math.PI / 2; [best.w, best.h] = [best.h, best.w]; }
    return best;
  }
  async function find(ort, det, src, W, H, side) {
    const k = Math.min(1, side / Math.max(W, H)), w = Math.max(32, Math.round(W * k / 32) * 32), h = Math.max(32, Math.round(H * k / 32) * 32), n = w * h, t = new Float32Array(n * 3);
    warp(src, W, H, w, h, W / w, 0, 0, H / h, 0, 0, (i, r, g, b) => { t[i] = (b - .485) / .229; t[i + n] = (g - .456) / .224; t[i + 2 * n] = (r - .406) / .225; });
    const p = Object.values(await det.run({[det.inputNames[0]]: new ort.Tensor('float32', t, [1, 3, h, w])}))[0].data;
    const seen = new Uint8Array(n), out = [], st = [];
    for (let s = 0; s < n; s++) {
      if (seen[s] || p[s] < .3) continue;
      st.push(s); seen[s] = 1; const edge = []; let c = 0, sum = 0;
      while (st.length) {
        const i = st.pop(), x = i % w, y = i / w | 0; c++; sum += p[i]; let rim = false;
        for (let dy = -1; dy < 2; dy++) for (let dx = -1; dx < 2; dx++) {
          const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= w || Y >= h) { rim = true; continue; }
          const j = Y * w + X; if (p[j] < .3) { rim = true; continue; } if (!seen[j]) { seen[j] = 1; st.push(j); }
        }
        if (rim) edge.push([x, y]);
      }
      if (c < 12 || sum / c < .55) continue;
      const b = box(edge); if (!b || Math.min(b.w, b.h) < 3) continue;
      const grow = b.w * b.h * 1.7 / (2 * (b.w + b.h));
      const fx = W / w, fy = H / h;
      out.push({x: (b.x + .5) * fx, y: (b.y + .5) * fy, w: (b.w + 2 * grow) * fx, h: (b.h + 2 * grow) * fy, t: Math.atan2(Math.sin(b.t) * fy, Math.cos(b.t) * fx)});
    }
    return out;
  }
  async function readLine(ort, rec, dict, src, W, H, b) {
    const h = 48, w = Math.max(48, Math.min(2400, Math.round(b.w / b.h * h))), n = w * h, t = new Float32Array(n * 3), c = Math.cos(b.t), s = Math.sin(b.t), k = b.w / w, l = b.h / h;
    warp(src, W, H, w, h, c * k, s * k, -s * l, c * l, b.x - c * b.w / 2 + s * b.h / 2, b.y - s * b.w / 2 - c * b.h / 2, (i, r, g, bl) => { t[i] = bl * 2 - 1; t[i + n] = g * 2 - 1; t[i + 2 * n] = r * 2 - 1; });
    const o = Object.values(await rec.run({[rec.inputNames[0]]: new ort.Tensor('float32', t, [1, 3, h, w])}))[0], [, T, C] = o.dims, d = o.data;
    let text = '', sum = 0, m = 0, last = 0;
    for (let i = 0; i < T; i++) { let a = 0, v = -1; for (let j = 0; j < C; j++) if (d[i * C + j] > v) { v = d[i * C + j]; a = j; } if (a && a !== last) { text += dict[a] ?? ' '; sum += v; m++; } last = a; }
    return {...b, text: text.trim(), sure: m ? sum / m : 0};
  }
  async function lines(ort, det, rec, dict, src, W, H, side = 960) {
    const out = [];
    for (const b of await find(ort, det, src, W, H, side)) { if (b.h > b.w * 2.2) { out.push({...b, text: '', sure: 0, tall: true}); continue; } out.push(await readLine(ort, rec, dict, src, W, H, b)); }
    return out;
  }
  return {lines, find, readLine};
})();
if (typeof module !== 'undefined') module.exports = OCR;
