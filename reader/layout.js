/* Turns the lines found on a page into sentences, in reading order, with the language. */
var LAYOUT = (() => {
  const low = 'abcdefghijklmnopqrstuvwxyz';
  function blocks(L, W, H) {
    const ts = L.map(l => l.t).sort((a, b) => a - b), t = ts[ts.length >> 1] || 0, c = Math.cos(t), s = Math.sin(t);
    let R = L.map(l => { const x = l.x * c + l.y * s, y = l.y * c - l.x * s; return {x0: x - l.w / 2, x1: x + l.w / 2, y0: y - l.h / 2, y1: y + l.h / 2, h: l.h, y, text: l.text}; }).sort((a, b) => a.x0 - b.x0);
    for (let i = 0; i < R.length; i++) for (let j = i + 1; j < R.length; j++) { // pieces of one printed line
      const a = R[i], b = R[j], m = Math.min(a.h, b.h);
      if (Math.abs(a.y - b.y) < m * .45 && b.x0 - a.x1 < m * 1.1 && b.x0 > a.x0 && Math.max(a.h, b.h) < m * 1.7) { a.text += ' ' + b.text; a.x1 = Math.max(a.x1, b.x1); a.y0 = Math.min(a.y0, b.y0); a.y1 = Math.max(a.y1, b.y1); R.splice(j, 1); j = i; }
    }
    R.sort((a, b) => a.y - b.y); const G = [];
    for (const r of R) { // lines stacked under each other make a block
      let best = null, gap = 1e9;
      for (const g of G) { const p = g.l.at(-1), m = Math.min(p.h, r.h), d = r.y0 - p.y1, o = Math.min(p.x1, r.x1) - Math.max(p.x0, r.x0); if (d < m * 1.1 && r.y - p.y > m * .4 && Math.max(p.h, r.h) < m * 1.6 && o > .3 * Math.min(p.x1 - p.x0, r.x1 - r.x0) && d < gap) { best = g; gap = d; } }
      if (!best) G.push(best = {l: []}); best.l.push(r);
    }
    for (const g of G) { g.x0 = Math.min(...g.l.map(r => r.x0)); g.x1 = Math.max(...g.l.map(r => r.x1)); g.y0 = Math.min(...g.l.map(r => r.y0)); g.y1 = Math.max(...g.l.map(r => r.y1)); }
    return order(G, W > H * 1.1 ? W : 0);
  }
  const cut = (G, a, b) => { const S = G.slice().sort((p, q) => p[a] - q[a]), out = []; let end = -1e9; for (const g of S) { if (g[a] >= end - 2) out.push([]); out.at(-1).push(g); end = Math.max(end, g[b]); } return out; };
  function order(G, wide) {
    if (G.length < 2) return G;
    if (wide) { // two facing pages: the whole left page first
      for (const m of [.5, .47, .53, .44, .56]) { const x = wide * m, l = G.filter(g => g.x1 <= x), r = G.filter(g => g.x0 >= x); if (l.length && r.length && l.length + r.length === G.length) return order(l, 0).concat(order(r, 0)); }
    }
    const rows = cut(G, 'y0', 'y1'); if (rows.length > 1) return rows.flatMap(r => order(r, 0));
    const cols = cut(G, 'x0', 'x1'); if (cols.length > 1) return cols.flatMap(r => order(r, 0));
    return G.sort((a, b) => a.y0 - b.y0 || a.x0 - b.x0);
  }
  const KEEP = /^(t-|elle|il|on|je|tu|nous|vous|moi|toi|le|la|les|lui|leur|là|ci|même|ce|y|en)(?=$|[^\p{L}])/iu;
  function join(ls) { return ls.reduce((a, b) => !a ? b : /\p{L}-$/u.test(a) && /^\p{Ll}/u.test(b) ? (KEEP.test(b) ? a : a.slice(0, -1)) + b : a + ' ' + b, ''); }
  const FR = new Set("le la les un une des du de et est il elle ils elles je tu nous vous on que qui dans sur sous avec pour pas ne ce cette ces son sa ses mon ma mes ton ta tes au aux en se était avait mais où très plus tout tous fait dit sont ont chez petit petite oui bonjour maman".split(' '));
  const EN = new Set("the and is was he she they it you we of to his her their with for not this that are were had have has my your in out up down little big said but what where when who can will all who's it's don't i'm yes hello then there them him".split(' '));
  function score(t) { // above zero: French, below zero: English
    let n = 0; for (const w of t.toLowerCase().replace(/’/g, "'").match(/[\p{L}']+/gu) || []) {
      if (FR.has(w)) n += 1; else if (EN.has(w)) n -= 1;
      if (/[éèêàçùûôîïœâë]/.test(w)) n += 1.5; if (/^(l|d|j|qu|n|s|c|m|t)'/.test(w)) n += 1.5; if (/^w|wh|sh|th(?!é)|ght|ing$|ck|ee|oo/.test(w)) n -= .7; if (/eau|ille|eux$|tion$|aient$|ait$|ez$/.test(w)) n += .7;
    } return n;
  }
  function sentences(L, W, H) {
    const B = blocks(L.filter(l => !/^[\d\s.\-–—]*$/.test(l.text)), W, H).map(g => join(g.l.map(r => r.text)));
    const T = []; for (const b of B) { const p = T.at(-1); if (p && !/[.!?…:»"”]$/.test(p) && /^\p{Ll}/u.test(b)) T[T.length - 1] = join([p, b]); else T.push(b); }
    const page = score(T.join(' ')), out = [];
    for (let t of T) {
      t = t.replace(/\s+/g, ' ').replace(/([.!?…]+(?:\s?[»”"])?)\s+(?=(?:[«“"—–-]\s?)?\p{Lu})/gu, '$1\n');
      for (let s of t.split('\n')) {
        s = s.trim(); if (!/\p{L}/u.test(s)) continue;
        const k = score(s), n = s.split(' ').length, lang = n > 4 && Math.abs(k) > 2.5 && k * page < 0 ? (k > 0 ? 'fr' : 'en') : page < 0 ? 'en' : 'fr';
        if (lang === 'fr') s = s.replace(/(^|[^\p{L}'’])([Jj])ai(?=$|[^\p{L}])/gu, "$1$2'ai").replace(/(^|[^\p{L}'’])([Cc])est(?=$|[^\p{L}])/gu, "$1$2'est").replace(/(^|[^\p{L}])I['’](?=\p{Ll})/gu, "$1l'");
        out.push({lang, text: s});
      }
    }
    return out;
  }
  return {sentences, score};
})();
if (typeof module !== 'undefined') module.exports = LAYOUT;
