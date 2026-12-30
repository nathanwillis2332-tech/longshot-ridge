import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { mode, MODE_ID } from './mode.js';
// Files live in public/assets and are always addressed relative to the page. A mode may have its own version of a file, or files nobody else needs: public/assets/modes/<mode>/, listed in src/modes/<mode>/files.json.
export const assetUrl = (p) => new URL('assets/' + (mode.files?.has(p) ? `modes/${MODE_ID}/${p}` : p), document.baseURI).href;
export class Assets {
  constructor(renderer) { this.renderer = renderer; this.gltf = new GLTFLoader(); this.gltf.setMeshoptDecoder(MeshoptDecoder); this.tex = new THREE.TextureLoader(); this.cache = new Map(); this.onProgress = null; this.done = 0; this.total = 0; }
  _t(key, f) { if (!this.cache.has(key)) { this.total++; const p = f(); p.then(() => { this.done++; this.onProgress?.(this.done, this.total); }, () => {}); this.cache.set(key, p); } return this.cache.get(key); }
  glb(path) { return this._t(path, () => this.gltf.loadAsync(assetUrl(path))); }
  /** max: shrink to this many pixels wide (phones). flip false: first row stays first. */
  texture(path, { srgb = false, repeat = true, aniso = 8, max = 0, flip = true } = {}) {
    return this._t(path + srgb, async () => { const b = this.pack?.blobUrl(assetUrl(path)); let t = await this.tex.loadAsync(b || assetUrl(path)); if (b) URL.revokeObjectURL(b); const im = t.image; if (max && im.width > max) try { const o = { premultiplyAlpha: 'none', colorSpaceConversion: 'none', imageOrientation: flip ? 'flipY' : 'from-image', resizeWidth: max, resizeHeight: Math.max(1, Math.round(im.height * max / im.width)), resizeQuality: 'high' }, s = await createImageBitmap(im, o); if (s.width === max) { t = new THREE.Texture(s); t.flipY = false; t.needsUpdate = true; t.onUpdate = () => { s.close?.(); t.onUpdate = null; }; } } catch {} t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso; return t; });
  }
  buffer(path) { return this._t(path, async () => { const r = await fetch(assetUrl(path)); if (!r.ok) throw new Error(path + ' ' + r.status); return r.arrayBuffer(); }); }
}
