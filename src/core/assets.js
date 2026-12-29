import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
// Files live in public/assets and are always addressed relative to the page.
export const assetUrl = (p) => new URL('assets/' + p, document.baseURI).href;
export class Assets {
  constructor(renderer) { this.renderer = renderer; this.gltf = new GLTFLoader(); this.gltf.setMeshoptDecoder(MeshoptDecoder); this.tex = new THREE.TextureLoader(); this.cache = new Map(); this.onProgress = null; this.done = 0; this.total = 0; }
  _t(key, f) { if (!this.cache.has(key)) { this.total++; const p = f(); p.then(() => { this.done++; this.onProgress?.(this.done, this.total); }, () => {}); this.cache.set(key, p); } return this.cache.get(key); }
  glb(path) { return this._t(path, () => this.gltf.loadAsync(assetUrl(path))); }
  texture(path, { srgb = false, repeat = true, aniso = 8 } = {}) {
    return this._t(path + srgb, async () => { const b = this.pack?.blobUrl(assetUrl(path)); const t = await this.tex.loadAsync(b || assetUrl(path)); if (b) URL.revokeObjectURL(b); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso; return t; });
  }
  buffer(path) { return this._t(path, async () => { const r = await fetch(assetUrl(path)); if (!r.ok) throw new Error(path + ' ' + r.status); return r.arrayBuffer(); }); }
}
