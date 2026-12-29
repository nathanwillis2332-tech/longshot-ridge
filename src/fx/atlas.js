// Loads the baked flipbooks (grey webp per channel) and packs them on the GPU into two RGBA8 texture arrays + a motion vector array.
// packA = light from right, left, top, bottom ; packB = light from front (viewer side), back, heat, alpha ; mv = motion in frame fractions.
import * as THREE from 'three';
import { assetUrl } from '../core/assets.js';
export const LAYERS = ['billow', 'dust', 'jet', 'flame']; export const L_BILLOW = 0, L_DUST = 1, L_JET = 2, L_FLAME = 3;
const CH = [['r', 'l', 't', 'b'], ['f', 'k', 'h', 'a']];
const bmp = async (p, flip = 'flipY') => { try { const r = await fetch(assetUrl(p)); if (!r.ok || !/image/.test(r.headers.get('content-type') || 'image')) return null; return await createImageBitmap(await r.blob(), { imageOrientation: flip, colorSpaceConversion: 'none', premultiplyAlpha: 'none' }); } catch { return null; } };
export async function loadAtlas(ctx) {
  const S = { high: 1536, medium: 1152, low: 768 }[ctx.settings.quality] || 1536, r = ctx.renderer, n = LAYERS.length;
  const metaP = fetch(assetUrl('fx/fx.json')).then((q) => q.json()).catch(() => ({}));
  const jobs = LAYERS.map((l) => Promise.all([...CH.flat().map((c) => (c === 'h' && l !== 'flame' ? null : bmp(`fx/${l}_${c}.webp`))), bmp(`fx/${l}_mv.png`)]));
  const mk = (size, linear) => { const t = new THREE.WebGLArrayRenderTarget(size, size, n, { type: THREE.UnsignedByteType, format: THREE.RGBAFormat, minFilter: linear ? THREE.LinearFilter : THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: !linear, depthBuffer: false }); t.texture.colorSpace = THREE.NoColorSpace; if (!linear) t.texture.anisotropy = 2; t.texture.mipmapsAutoUpdate = false; return t; };
  const A = mk(S), B = mk(S), M = mk(384, true), scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const m = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, blending: THREE.NoBlending, toneMapped: false, uniforms: { t0: { value: null }, t1: { value: null }, t2: { value: null }, t3: { value: null }, mv: { value: 0 } }, vertexShader: 'varying vec2 u; void main(){ u = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: 'varying vec2 u; uniform sampler2D t0, t1, t2, t3; uniform float mv; void main(){ gl_FragColor = mv > .5 ? texture2D(t0, u) : vec4(texture2D(t0, u).r, texture2D(t1, u).r, texture2D(t2, u).r, texture2D(t3, u).r); }' });
  const tri = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)), m); tri.frustumCulled = false; scene.add(tri);
  const black = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); black.needsUpdate = true;
  const tex = (b, fmt) => { if (!b) return black; const t = new THREE.Texture(b); t.format = fmt; t.flipY = false; t.generateMipmaps = false; t.minFilter = t.magFilter = THREE.LinearFilter; t.colorSpace = THREE.NoColorSpace; t.needsUpdate = true; return t; };
  const old = r.getRenderTarget(), oldAuto = r.autoClear; r.autoClear = false; const mvScale = [], meta = await metaP;
  for (let i = 0; i < n; i++) {
    const im = await jobs[i]; mvScale.push(meta[LAYERS[i]]?.mv || 0);
    for (let k = 0; k < 2; k++) { const T = [0, 1, 2, 3].map((c) => tex(im[k * 4 + c], THREE.RedFormat)); T.forEach((t, c) => (m.uniforms['t' + c].value = t)); m.uniforms.mv.value = 0; const tgt = k ? B : A; tgt.texture.mipmapsAutoUpdate = i === n - 1; r.setRenderTarget(tgt, i); r.render(scene, cam); for (const t of T) if (t !== black) t.dispose(); }
    const v = tex(im[8], THREE.RGBAFormat); m.uniforms.t0.value = v; m.uniforms.mv.value = 1; r.setRenderTarget(M, i); r.render(scene, cam); if (v !== black) v.dispose(); for (const b of im) b?.close?.();
  }
  r.setRenderTarget(old); r.autoClear = oldAuto; m.dispose(); tri.geometry.dispose();
  // 3D noise volume
  const nb = await bmp('fx/noise3d.png', 'from-image'), data = new Uint8Array(64 * 64 * 64 * 4).fill(128);
  if (nb) { const c = new OffscreenCanvas(512, 512), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(nb, 0, 0); const d = g.getImageData(0, 0, 512, 512).data; for (let z = 0; z < 64; z++) for (let y = 0; y < 64; y++) { const o = (((z >> 3) * 64 + y) * 512 + (z & 7) * 64) * 4; data.set(d.subarray(o, o + 256), (z * 4096 + y * 64) * 4); } }
  const noise = new THREE.Data3DTexture(data, 64, 64, 64); noise.format = THREE.RGBAFormat; noise.wrapS = noise.wrapT = noise.wrapR = THREE.RepeatWrapping; noise.minFilter = THREE.LinearMipmapLinearFilter; noise.magFilter = THREE.LinearFilter; noise.generateMipmaps = true; noise.unpackAlignment = 1; noise.needsUpdate = true;
  return { A: A.texture, B: B.texture, M: M.texture, mvScale: new Float32Array(mvScale), noise };
}
