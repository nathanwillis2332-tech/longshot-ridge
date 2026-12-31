// Rooms behind the closed windows of the city: no geometry, one read of one picture sheet (public/assets/city/rooms_c.webp the rooms by the light of their window, rooms_l.webp what a lamp in them would light up;
// made by tools/blender/city/rooms.py). Each room is photographed so that its front fills the picture and its back wall is half as wide; the shader follows the look through the glass to the wall, floor or ceiling it
// meets and finds that place in the picture, so the room moves behind its window as one walks by. Nobody is ever in them, and all of them have glass and bars before them: a window an enemy can use has neither.
// The glass itself knows its size (city/mesh.js puts it into the colour of the pane). Beyond some 40 m the plain dark pane is left, which looks the same from there.
import * as THREE from 'three';
import { assetUrl } from '../core/assets.js';
import { mode } from '../core/mode.js';
// The day (world/daylight.js: lit) lights more of the lamps towards dusk, one after the other.
const COLS = 4, ROWS = 3, K = { share: .10, lamp: .8, flicker: 0, day: 1.7, ...mode.look.rooms };   // share of rooms with a lamp, how bright it is, does it flicker, how much daylight the rooms get
export const roomUniforms = { tRooms: { value: null }, uRooms: { value: new THREE.Vector4(K.share, K.lamp, K.flicker, K.day) } };
export async function loadRooms(ctx) {
  const S = ctx.settings, w = S.phone || S.quality === 'low' ? 1024 : 2048, h = w * ROWS / COLS, cv = document.createElement('canvas'), g = cv.getContext('2d', { willReadFrequently: true }); cv.width = w; cv.height = h; g.imageSmoothingQuality = 'high';
  const get = async (f) => { const q = await fetch(assetUrl('city/' + f)); if (!q.ok) throw new Error(f + ' ' + q.status); const b = await createImageBitmap(await q.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }); g.drawImage(b, 0, 0, w, h); b.close(); return g.getImageData(0, 0, w, h).data; };
  const c = await get('rooms_c.webp'), l = await get('rooms_l.webp'), D = new Uint8Array(w * h * 4); for (let i = 0; i < D.length; i += 4) { D[i] = c[i]; D[i + 1] = c[i + 1]; D[i + 2] = c[i + 2]; D[i + 3] = l[i]; } cv.width = cv.height = 0;
  const t = new THREE.DataTexture(D, w, h, THREE.RGBAFormat); t.colorSpace = THREE.SRGBColorSpace; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true; t.onUpdate = () => { t.image.data = null; t.onUpdate = null; }; roomUniforms.tRooms.value = t; return t;
}
export const ROOM_DECL = 'uniform highp sampler2D tRooms; uniform vec4 uRooms; uniform float atLamp;';
/** In the glass branch of the surface shader: vSuv across the pane, sd = the chance of this window, foot = metres per pixel. Gives cu (where along the pane the look meets a curtain a hand behind it) and siGlow. */
export const ROOM_FRAG = /* glsl */`
        #ifdef SITE_LOW
        float kf = 1.0 - smoothstep(0.035, 0.055, foot);
        #else
        float kf = 1.0 - smoothstep(0.050, 0.085, foot);
        #endif
        if (kf > 0.0) {
          vec3 rd = (-vViewPosition) * normalMatrix, rv = vec3(rd.x * n.z - rd.z * n.x, rd.y, max(-dot(rd, n), 1e-3)); vec2 wh = vTint.b > 0.5 ? vec2(1.1, 1.6) : max(vTint.rg * 2.0, vec2(0.3)); vec3 bx = vec3(max(1.8, wh.x * 0.5 + 0.35), 1.4, 3.6);
          float r1 = fract(sd * 37.71), r2 = fract(sd * 91.37), r3 = fract(sd * 17.13 + 0.31); cu = clamp(vSuv.x + rv.x / rv.z * 0.09 / wh.x, 0.0, 1.0); fold = 0.5 + 0.5 * sin(cu * 74.0 + sd * 40.0); cu = abs(cu - 0.5) * 2.0;
          vec2 rq = (vSuv - 0.5) * wh; rq.x += (r1 - 0.5) * 1.5 * (bx.x - wh.x * 0.5); rq.y += (wh.y > 2.0 ? 0.12 : 0.85) + wh.y * 0.5 - 1.4; rq = clamp(rq / bx.xy, -0.99, 0.99); rv /= bx;
          vec2 rt = (1.0 - rq * sign(rv.xy)) / (abs(rv.xy) + 1e-4); float tt = min(min(rt.x, rt.y), 1.0 / rv.z), rz = rv.z * tt; vec2 rh = (rq + rv.xy * tt) / (1.0 + rz); if (r2 < 0.5) rh.x = -rh.x; rh = clamp(0.5 + 0.5 * vec2(rh.x, -rh.y), 0.004, 0.996);
          float ri = floor(fract(sd * 7.93 + 0.17) * ${(COLS * ROWS - .001).toFixed(3)}); vec4 rc = textureLod(tRooms, (vec2(mod(ri, ${COLS}.0), floor(ri / ${COLS}.0)) + rh) / vec2(${COLS}.0, ${ROWS}.0), max(0.0, log2(foot * float(textureSize(tRooms, 0).x) / ${COLS}.0 / (2.0 * bx.x))));
          float lit = uRooms.y * (0.55 + 0.9 * r1) * smoothstep(0.0, 0.012, uRooms.x * atLamp - r3) * (0.8 + 0.2 * atLamp); if (uRooms.z > 0.0 && lit > 0.0) { float ft = atTime * 8.0 + sd * 311.0, f0 = fract(sin(floor(ft) * 12.9898) * 43758.5453); lit *= f0 < 0.22 ? 0.06 : f0 < 0.75 ? 0.62 + 0.3 * f0 : 1.0; }
          float dl = r2 < 0.40 ? 0.13 : r2 < 0.75 ? 0.50 : 1.05; siGlow = (rc.rgb * max(atSH[0], vec3(0.0)) * uRooms.w * dl * (1.0 - 0.55 * rz) + lit * rc.a * rc.a * (0.25 + 2.2 * rc.rgb) * vec3(1.0, 0.60, 0.27)) * kf; alb *= 1.0 - kf * 0.9;
        }
`;
