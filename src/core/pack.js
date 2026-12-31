// Release builds ship public/assets as a few big files (tools/pack.mjs). Requests under assets/ are answered from them.
import { assetUrl } from './assets.js';
import { MAP_ID } from './map.js';
import { MODE_ID } from './mode.js';
const MIME = { webp: 'image/webp', png: 'image/png', jpg: 'image/jpeg', json: 'application/json', glb: 'model/gltf-binary' };
export async function loadPacks(onProgress) {
  let idx; try { const r = await fetch(assetUrl('pack.json')); if (!r.ok || !/json/.test(r.headers.get('content-type') || 'json')) return null; idx = await r.json(); if (!idx.packs) return null; } catch { return null; }
  const mine = (p) => (!p.map || p.map === MAP_ID) && (!p.modes || p.modes.includes(MODE_ID)), total = idx.packs.reduce((a, p) => a + (mine(p) ? p.size : 0), 0); let got = 0; const bufs = [];
  for (const p of idx.packs) {                                    // one after the other keeps peak memory low
    if (!mine(p)) { bufs.push(null); continue; }                    // belongs to another map or mode
    const r = await fetch(assetUrl(p.file)); if (!r.ok) throw new Error('Could not download ' + p.file + ' (' + r.status + ')');
    const out = new Uint8Array(p.size); let o = 0; const rd = r.body.getReader(); for (;;) { const { done, value } = await rd.read(); if (done) break; out.set(value, o); o += value.length; got += value.length; onProgress?.(got / total); }
    if (o !== p.size) throw new Error('Incomplete download: ' + p.file); bufs.push(out);
  }
  const base = assetUrl(''), real = window.fetch.bind(window), files = idx.files;
  const find = (u) => { if (!u.startsWith(base)) return null; const f = files[decodeURIComponent(u.slice(base.length).split(/[?#]/)[0])]; return f && bufs[f[0]] ? f : null; };
  const part = (f) => bufs[f[0]].subarray(f[1], f[1] + f[2]);
  window.fetch = (req, o) => { const u = typeof req === 'string' ? new URL(req, document.baseURI).href : req.url || String(req); const f = find(u); if (!f) return real(req, o); const ext = u.split(/[?#]/)[0].split('.').pop(); return Promise.resolve(new Response(part(f), { status: 200, headers: { 'content-type': MIME[ext] || 'application/octet-stream', 'content-length': String(f[2]) } })); };
  return { blobUrl(u) { const f = find(u); return f ? URL.createObjectURL(new Blob([part(f)], { type: MIME[u.split('.').pop()] })) : null; }, release() { window.fetch = real; bufs.length = 0; } };
}
