// shows the player shadow with cascades switched off one by one (0 = all on, 1 = without the near one, 6 = near one only)
export default async ({ ev, shot }) => {
  await ev(async () => { const { heightAt } = await import('/src/world/height.js'); const { shadowUniforms } = await import('/src/world/chunks.js'); window.SU = shadowUniforms; const g = game, c = g.camera; g.advance(0.3); g.freeCam = true; c.position.set(0.6, heightAt(0.6, 30) + 2.1, 30); c.fov = 22; c.lookAt(3, heightAt(3, 24) + 0.2, 24); c.updateProjectionMatrix(); const u = g.world.shadows.update.bind(g.world.shadows); g.world.shadows.update = (a, b) => { u(a, b); for (let i = 0; i < 3; i++) if (window.OFF & 1 << i) SU.lrShadowP.value[i].w = 0; }; window.OFF = 0; });
  for (const o of [0, 1, 6]) { await ev((o) => { window.OFF = o; }, o); await shot('world/casc' + o, { draw: false, canvas: true }); }
  await ev(() => { window.OFF = 0; game.pipeline.ao && (game.pipeline.mRes.uniforms.useAO.value = 0); game.fxScene.visible = false; }); await shot('world/casc9', { draw: false, canvas: true });
};
