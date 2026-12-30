/* Bookworm's voice: runs on the phone itself, nothing is sent anywhere.
   Voices: Piper "siwis" (French) and "alba" (English), CC BY 4.0. Pronunciation: espeak-ng, GPL-3.0. Engine: onnxruntime-web, MIT. */
importScripts('ort.js', 'speller.js', '../keep.js');
const base = self.location.href.replace(/[^/]*$/, ''), LANG = {fr: 'fr', en: 'en-gb-x-rp'};
const SIZE = {'engine.bin': 11210254, 'fr.bin': 18579698, 'en.bin': 18681734, 'speller-wasm.bin': 635212, 'speller-data.bin': 878473};
const got = {}, models = {}, heard = {};
ort.env.wasm.numThreads = 1;
ort.env.wasm.wasmPaths = {mjs: base + 'ort-loader.js'};

const file = name => keepFile(base + name, n => { heard[name] = n; let h = 0, all = 0; for (const k in heard) { h += heard[k]; all += SIZE[k]; } postMessage({pct: Math.min(100, Math.round(h / all * 100))}); });
const once = name => got[name] ??= file(name).catch(e => { delete got[name]; throw e; });
const model = l => models[l] ??= (async () => {
  ort.env.wasm.wasmBinary ??= await once('engine.bin');
  const [m] = await Promise.all([once(l + '.bin'), once('speller-wasm.bin'), once('speller-data.bin')]);
  return ort.InferenceSession.create(new Uint8Array(m), {executionProviders: ['wasm']});
})().catch(e => { delete models[l]; throw e; });

async function sounds(text, l) {
  const [wasmBinary, data] = await Promise.all([once('speller-wasm.bin'), once('speller-data.bin')]);
  let out = '';
  const m = await createPiperPhonemize({noInitialRun: true, wasmBinary, getPreloadedPackage: () => data, locateFile: f => base + f, print: s => { out += s + '\n'; }, printErr() {}});
  m.callMain(['-l', LANG[l], '--input', JSON.stringify([{text}]), '--espeak_data', '/espeak-ng-data']);
  return out.trim().split('\n').map(s => JSON.parse(s).phoneme_ids);
}
async function make({text, lang, slow, words}) {
  const s = await model(lang), ids = (await sounds(text, lang)).flat();
  const r = await s.run({input: new ort.Tensor('int64', BigInt64Array.from(ids, BigInt), [1, ids.length]),
    input_lengths: new ort.Tensor('int64', [BigInt(ids.length)], [1]), scales: new ort.Tensor('float32', [.6, slow, .7], [3])});
  const pcm = r.output.data.slice(), dur = r.dur.data, unit = pcm.length / dur.reduce((a, b) => a + b, 0) / 22050;
  // when each spoken word starts, in seconds
  const starts = [], times = []; let t = 0, open = true;
  ids.forEach((p, i) => { if (p > 3) { if (open) { starts.push(t); open = false; } times.push(t); } else if (p === 3) open = true; t += dur[i] * unit; });
  let marks = starts;
  if (words && starts.length !== words.length) { // sounds that run together: share the time out by word length
    const all = words.reduce((a, b) => a + b, 0) || 1; let c = 0;
    marks = words.map(w => { const at = times[Math.floor(c / all * times.length)] ?? 0; c += w; return at; });
  }
  let top = .01; for (const v of pcm) top = Math.max(top, Math.abs(v)); for (let i = 0; i < pcm.length; i++) pcm[i] *= .9 / top;
  return {pcm, marks, exact: marks === starts};
}
let line = Promise.resolve();
onmessage = ({data: d}) => {
  if (d.warm) { model(d.warm).then(() => postMessage({ready: d.warm}), e => postMessage({failed: d.warm, why: String(e)})); return; }
  line = line.then(() => make(d)).then(r => postMessage({id: d.id, ...r}, [r.pcm.buffer]), e => postMessage({id: d.id, error: String(e?.stack || e)}));
};
