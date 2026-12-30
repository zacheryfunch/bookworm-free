/* Big files are downloaded once, then kept on the phone. */
var keepFile = async (url, tell) => {
  let box; try { box = await caches.open('bookworm-files-1'); const hit = await box.match(url); if (hit) return await hit.arrayBuffer(); } catch {}
  const r = await fetch(url); if (!r.ok) throw new Error(url + ' ' + r.status);
  const parts = [], rd = r.body.getReader(); let n = 0;
  for (;;) { const {done, value} = await rd.read(); if (done) break; parts.push(value); n += value.length; tell(n); }
  const blob = new Blob(parts); try { await box?.put(url, new Response(blob)); } catch {}
  return blob.arrayBuffer();
};
