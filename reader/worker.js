/* Reads the photo on the phone. The photo never leaves it. */
importScripts('../voice/ort.js', '../keep.js', 'ocr.js', 'layout.js');
const base = self.location.href.replace(/[^/]*$/, ''), SIZE = {'../voice/engine.bin': 11210254, 'find.bin': 9880512, 'read.bin': 21159378}, seen = {};
ort.env.wasm.numThreads = 1; ort.env.wasm.wasmPaths = {mjs: new URL('../voice/ort-loader.js', base).href};
const get = n => keepFile(new URL(n, base).href, b => { seen[n] = b; let h = 0, a = 0; for (const k in SIZE) { h += seen[k] || 0; a += SIZE[k]; } postMessage({pct: Math.min(100, Math.round(h / a * 100))}); });
let kit = null;
const ready = () => kit ??= (async () => {
  const [wasm, find, read, letters] = await Promise.all([get('../voice/engine.bin'), get('find.bin'), get('read.bin'), fetch(base + 'letters.txt').then(r => r.text())]);
  ort.env.wasm.wasmBinary = wasm; const o = {executionProviders: ['wasm']}, dict = letters.replace(/\r/g, '').split('\n'); if (dict.at(-1) === '') dict.pop();
  return {find: await ort.InferenceSession.create(new Uint8Array(find), o), read: await ort.InferenceSession.create(new Uint8Array(read), o), dict};
})().catch(e => { kit = null; throw e; });
function turn(px, w, h, q) { // quarter turns
  const a = new Uint32Array(px.buffer, px.byteOffset, w * h), b = new Uint32Array(w * h), W = q === 2 ? w : h, H = q === 2 ? h : w;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) b[q === 1 ? x * W + (W - 1 - y) : q === 2 ? (h - 1 - y) * W + (w - 1 - x) : (H - 1 - x) * W + y] = a[y * w + x];
  return [new Uint8ClampedArray(b.buffer), W, H];
}
async function read(px, w, h) {
  const k = await ready(), go = async (p, W, H) => { const all = await OCR.lines(ort, k.find, k.read, k.dict, p, W, H), good = all.filter(l => l.sure > .62 && l.text); const n = s => s.reduce((a, l) => a + l.text.length, 0); return {all, good, W, H, tall: all.filter(l => l.tall).length, rate: good.reduce((a, l) => a + l.sure * l.text.length, 0) / (n(good) || 1), n: n(good)}; };
  let r = await go(px, w, h);
  if (r.all.length && r.tall > r.all.length / 2) for (const q of [1, 3]) { const o = await go(...turn(px, w, h, q)); if (o.n * o.rate > r.n * r.rate) r = o; }
  else if (r.all.length && (r.rate < .8 || r.good.length < r.all.length / 2)) { const o = await go(...turn(px, w, h, 2)); if (o.n * o.rate ** 3 > r.n * r.rate ** 3 * 1.1) r = o; }
  const sentences = LAYOUT.sentences(r.good, r.W, r.H);
  if (!sentences.length || r.rate < .7) return {status: r.all.length > 1 ? 'blur' : 'none', sentences: []};
  return {status: 'ok', sentences, rate: r.rate};
}
let line = Promise.resolve();
onmessage = ({data: d}) => { if (d.warm) { ready().then(() => postMessage({ready: true}), () => {}); return; } line = line.then(() => read(d.px, d.w, d.h)).then(r => postMessage({id: d.id, ...r}), e => postMessage({id: d.id, error: String(e?.stack || e)})); };
