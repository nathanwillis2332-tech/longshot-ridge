// Everything that will ever be drawn is drawn once behind the loading screen, so the first shot, the first blast or the first face in the scope does not stop the game to build a shader.
import * as THREE from 'three';
export async function warmUp(ctx, step = () => {}) {
  const r = ctx.renderer, P = ctx.pipeline; if (!P) return; const cam = ctx.camera, scenes = [[ctx.scene, P.hdr], [ctx.fxScene, P.lit], [ctx.distortScene, P.dist]]; const t0 = performance.now(), fail = [];
  const rest = () => new Promise((f) => setTimeout(f)); P.syncCamera?.(cam); const auto = r.shadowMap.autoUpdate;
  for (const [scene, target] of scenes) {
    const saved = [], reps = [], seen = new Set();
    scene.traverse((o) => { if (o === scene) return; saved.push([o, o.visible, o.frustumCulled]); if (!o.isMesh && !o.isPoints && !o.isLine && !o.isSprite) return; const M = [].concat(o.material || []); let fresh = false; for (const m of M) { const k = m.uuid + (o.isInstancedMesh ? 'i' : o.isSkinnedMesh ? 's' : 'm') + (o.castShadow ? 'c' : '') + Object.keys(o.geometry?.attributes || {}).join(); if (!seen.has(k)) { seen.add(k); fresh = true; } } if (fresh) reps.push(o); });
    const on = new Set(reps); const layers = new Map(); for (const [o] of saved) { const mesh = o.isMesh || o.isPoints || o.isLine || o.isSprite; o.visible = !mesh; }
    // a mesh can be the parent of others: keep parents visible but without drawing them, by layer
    try { if (scene === ctx.scene) { r.setRenderTarget(target); r.shadowMap.autoUpdate = true; r.render(scene, cam); /* nothing in it yet, but from here on three knows the lights; shadows are drawn before it counts them, so the first things would get the shaders of a scene without light */ }
      for (let i = 0; i < reps.length; i += 6) { const part = reps.slice(i, i + 6), shown = [], hooks = part.map((o) => [o, Object.prototype.hasOwnProperty.call(o, 'onBeforeRender') ? o.onBeforeRender : null]); for (const [o, h] of hooks) if (h) o.onBeforeRender = () => {}; for (const o of part) { let q = o; while (q && q !== scene) { if (!q.visible) { q.visible = true; shown.push(q); } q = q.parent; } o.frustumCulled = false; } try { r.setRenderTarget(target); r.setScissorTest(false); r.shadowMap.autoUpdate = scene === ctx.scene; if (scene === ctx.scene) for (const l of ctx.world?.shadows?.lights || []) l.shadow.needsUpdate = true; /* else only the first few of them get their shadow shader here */ r.render(scene, cam); } catch (e) { fail.push(String(e).slice(0, 120)); } for (const q of shown) q.visible = false; for (const [o, h] of hooks) if (h) o.onBeforeRender = h; step((i + 6) / reps.length); await rest(); } } finally { for (const [o, v, f] of saved) { o.visible = v; o.frustumCulled = f; } void on; void layers; }
  }
  try { ctx.fx?.balls?.warm(r); } catch (e) { fail.push(String(e).slice(0, 120)); } await rest();
  r.shadowMap.autoUpdate = auto; r.setRenderTarget(null); if (fail.length) console.warn('warm-up', fail.length, fail[0]); ctx.warmed = { ms: Math.round(performance.now() - t0), programs: r.info.programs?.length };
}
