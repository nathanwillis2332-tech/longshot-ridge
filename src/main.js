import * as THREE from 'three';
import { DESERT } from './core/map.js';
import { Events } from './core/events.js';
import { makeSettings, prefs } from './core/settings.js';
import { Wind } from './core/wind.js';
import { Input } from './core/input.js';
import { Hittables } from './core/hittables.js';
import { Assets } from './core/assets.js';
import { Solids } from './core/solids.js';
import { Nav } from './core/nav.js';
import { DynRes } from './core/dynres.js';
import { loadPacks } from './core/pack.js';
import { makeRng } from './core/noise.js';
import { warmUp } from './core/warm.js';
import { Score } from './core/score.js';
import { createPhysics } from './physics/physics.js';

const q = new URLSearchParams(location.search);
// Safari ignores user-scalable=no: two thumbs on the glass would zoom the page, cut the controls off and swallow their touches.
{ const stop = (e) => { if (e.cancelable) e.preventDefault(); }, o = { passive: false, capture: true }; for (const n of ['gesturestart', 'gesturechange', 'gestureend', 'dblclick']) document.addEventListener(n, stop, o); document.addEventListener('touchmove', stop2, o); let last = 0; document.addEventListener('touchend', (e) => { const ui = e.target?.closest?.('button,input,select,a,.sheet,.guns'); if (!ui && e.timeStamp - last < 400) stop(e); last = e.timeStamp; }, o); // already zoomed (a tab restored that way): asking for a fixed scale brings the page back
  const vv = window.visualViewport, meta = document.querySelector('meta[name=viewport]'), base = meta?.content; let busy = 0; const unzoom = () => { if (!vv || !meta || vv.scale < 1.02 || performance.now() < busy) return; busy = performance.now() + 700; meta.content = base + ',maximum-scale=1,minimum-scale=1'; setTimeout(() => { meta.content = base; scrollTo(0, 0); dispatchEvent(new Event('resize')); }, 320); }; vv?.addEventListener('resize', unzoom); vv?.addEventListener('scroll', unzoom); setInterval(unzoom, 1500);
  function stop2(e) { if (e.touches.length > 1 || !e.target?.closest?.('input,.sheet,.guns')) stop(e); } }
const canvas = document.getElementById('view');
const ctx = (window.game = {
  THREE, canvas, params: q, settings: makeSettings(q.get('q')), events: new Events(), rng: makeRng(+(q.get('seed') || 0) || (Date.now() & 0xffffff)),
  scene: new THREE.Scene(), fxScene: new THREE.Scene(), distortScene: new THREE.Scene(),
  camera: new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.08, 16000),
  time: 0, frame: 0, paused: false, freeCam: false, lodScale: 1, errors: [], mods: {},
});
addEventListener('error', (e) => ctx.errors.push(String(e.message))); addEventListener('unhandledrejection', (e) => ctx.errors.push(String(e.reason?.stack || e.reason)));

// Order matters: init and update run top to bottom. ?mods=world,trucks loads a subset; ?skip=enemies leaves some out.
const MODULES = [
  ['world', () => import('./world/index.js')],     // terrain, sky, sun, scatter, render pipeline (ctx.pipeline, ctx.sun)
  ['sites', () => import('./sites/index.js')],     // buildings, walls, wreck, tents, props to hide behind or enter (ctx.sites)
  ['fx', () => import('./fx/index.js')],           // particles, fire, smoke, haze, decals (ctx.fx)
  ['audio', () => import('./audio/index.js')],     // ctx.audio
  ['humans', () => import('./human/index.js')],    // character meshes + animator (ctx.humans)
  ['trucks', () => import('./trucks/index.js')],   // ctx.trucks
  ['animals', () => import('./animals/index.js')], // camels and donkeys (ctx.animals), some of them ridden by hostiles
  ['enemies', () => import('./enemies/index.js')], // ctx.enemies
  ['civilians', () => import('./civilians/index.js')], // people of the town (ctx.civilians), not hostile
  ['items', () => import('./weapons/index.js')],    // ammo caches, weapons lying in the world (ctx.items)
  ['player', () => import('./player/index.js')],   // player body, movement, rifle, third person camera (ctx.player)
  ['combat', () => import('./combat/index.js')],   // scope, ballistics, weapon state, HUD (ctx.combat)
];

// The system takes the graphics memory away when it runs short; the picture would freeze for good. Start again one level lower instead.
canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); ctx.lost = true; const next = { high: 'medium', medium: 'low' }[ctx.settings.quality]; let n = 0; try { n = +(sessionStorage.getItem('lr.lost') || 0); sessionStorage.setItem('lr.lost', String(n + 1)); if (next) localStorage.setItem('lr.quality', next); } catch {} const d = document.createElement('div'); d.style.cssText = 'position:fixed;inset:0;z-index:99;display:grid;place-content:center;text-align:center;padding:24px;background:#0b0e12;color:#eef2f6;font:15px/1.5 Helvetica Neue,Arial,sans-serif'; d.textContent = n < 3 ? 'The graphics memory ran out. Starting again with lighter graphics.' : 'This device ran out of graphics memory. Close other tabs and apps, then reload.'; document.body.append(d); if (n < 3) setTimeout(() => { const u = new URL(location.href); u.searchParams.delete('q'); location.replace(u.href); }, 1400); });

/** The picture stood still for a while: remember the longest time and what was going on, for the settings page. */
function stopped(ctx, ms) { const old = ctx.stop; if (old && old.ms >= ms) return; ctx.stop = { ms: Math.round(ms), at: Math.round(ctx.time), fires: ctx.fx?.balls?.list.filter((f) => f.on).length || 0, q: ctx.settings.quality, size: ctx.pipeline ? `${ctx.pipeline.size.x} x ${ctx.pipeline.size.y}` : '' }; prefs.set('stop', ctx.stop); }
async function boot() {
  ctx.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
  ctx.renderer.debug.onShaderError = (gl, prog, vs, fs) => { const e = [vs, fs].map((x) => gl.getShaderInfoLog(x) || '').join(' ').trim() || gl.getProgramInfoLog(prog); ctx.errors.push('shader: ' + String(e).slice(0, 300)); console.error('shader', e); };   // a surface that does not compile is simply not drawn; the checks must see it
  ctx.assets = new Assets(ctx.renderer); const bar = document.querySelector('#load i'), prog = (k) => { if (bar) bar.style.transform = `scaleX(${k})`; };
  ctx.assets.pack = await loadPacks((k) => prog(k * 0.6)); let nMod = 0; ctx.input = new Input(canvas); ctx.wind = new Wind(ctx.rng); ctx.hit = new Hittables();
  ctx.score = new Score(ctx); ctx.physics = await createPhysics(ctx); ctx.solids = new Solids(ctx); ctx.nav = new Nav(ctx);
  const only = q.get('mods')?.split(','), skip = q.get('skip')?.split(',') || [];
  for (const [name, load] of MODULES) {
    if ((only && !only.includes(name)) || skip.includes(name) || ((!DESERT || q.has('duo')) && name === 'animals')) continue;
    const t0 = performance.now(); const m = await load(); ctx.mods[name] = await m.default(ctx); ctx[name] ??= ctx.mods[name]; ctx.events.emit('boot:progress', { name }); prog(0.6 + 0.4 * ++nMod / MODULES.length); await new Promise((r) => setTimeout(r)); if (q.has('log')) console.log('init', name, (performance.now() - t0) | 0, 'ms');
  }
  if (!ctx.pipeline) { ctx.scene.add(new THREE.HemisphereLight(0xbfd4ff, 0xb59a70, 2), new THREE.DirectionalLight(0xffffff, 3)); ctx.scene.background = new THREE.Color(0x9db7d8); }
  const resize = () => { const w = innerWidth, h = innerHeight; ctx.camera.aspect = w / h; ctx.camera.updateProjectionMatrix(); ctx.renderer.setPixelRatio(1); if (ctx.pipeline) ctx.pipeline.resize(w, h); else ctx.renderer.setSize(w, h, false); ctx.events.emit('resize', { w, h }); };
  addEventListener('resize', resize); addEventListener('orientationchange', () => { setTimeout(resize, 120); setTimeout(resize, 450); }); resize();   // phones report the new size a moment after they are turned

  /** Advance the simulation. The same path is used by the live loop and by headless tests. */
/* In the live game a part that fails is noted once and the rest goes on: an error must never stop the picture. Tests see it at once. */
  const seen = new Set(), part = (n, f) => { if (!ctx.live) return f(); try { f(); } catch (e) { const k = n + ': ' + e?.message; if (!seen.has(k)) { seen.add(k); console.error(k, e); ctx.errors.push(k + ' ' + String(e?.stack || '').slice(0, 500)); } } };
  ctx.update = (dt) => {
    ctx.dt = dt; ctx.time += dt; ctx.wind.update(dt); part('score', () => ctx.score.update(dt)); part('duo', () => ctx.duo?.update(dt));
    for (const [n] of MODULES) part(n, () => ctx.mods[n]?.update?.(dt));       // decide / integrate
    part('physics', () => ctx.physics.update(dt));
    for (const [n] of MODULES) part(n, () => ctx.mods[n]?.lateUpdate?.(dt));   // pose bones, cameras, attach things
    part('duo', () => ctx.duo?.lateUpdate(dt));
    ctx.input.endFrame();
  };
  ctx.draw = (dt = 1 / 60) => { ctx.lodScale = Math.tan(25 * Math.PI / 180) / Math.tan(ctx.camera.fov * Math.PI / 360) * (ctx.shed >= 3 ? 0.7 : ctx.shed >= 2 ? 0.85 : 1); for (const [n] of MODULES) ctx.mods[n]?.preRender?.(dt); ctx.frame++; if (ctx.pipeline) ctx.pipeline.render(dt); else { ctx.renderer.render(ctx.scene, ctx.camera); } };
  /** Headless helper: run n seconds at 60 Hz without drawing. */
  ctx.advance = (sec, step = 1 / 60) => { const n = Math.round(sec / step); for (let i = 0; i < n; i++) ctx.update(step); };
  ctx.update(1 / 60); if (!q.has('nowarm')) { const p = document.querySelector('#load p'); if (p) p.textContent = 'Getting ready'; try { await warmUp(ctx); } catch (e) { console.warn('warm-up failed', e); } } ctx.assets.pack?.release(); document.getElementById('load')?.remove();
  ctx.ready = true; ctx.events.emit('boot:done', {}); ctx.combat?.hud?.overlay?.duo?.open(); setInterval(() => { if (document.hidden) ctx.duo?.tick(); }, 1000);
  /** One turn of the live game; gap = milliseconds since the last one. */
  ctx.frameOnce = (gap) => {
    ctx.live = true; const dt = Math.min(0.05, Math.max(0.0005, gap / 1000)), D = ctx.duo, run = D ? !D.frozen && (D.live || !ctx.paused) : !ctx.paused; if (run) ctx.dyn?.frame(gap); if (run) ctx.update(dt); part('duo', () => D?.tick()); part('picture', () => ctx.draw(dt)); ctx.live = false;
  };
  if (q.get('auto') !== '0') { let last = performance.now(); const dyn = (ctx.dyn = new DynRes(ctx)); const loop = (now) => { requestAnimationFrame(loop); const gap = now - last; last = now; if (gap > 700 && !document.hidden && !ctx.paused && ctx.frame > 60) stopped(ctx, gap); ctx.frameOnce(gap); }; requestAnimationFrame(loop); }
  else ctx.draw();
}
boot().catch((e) => { console.error(e); ctx.errors.push(String(e.stack || e)); ctx.failed = true; const l = document.getElementById('load'); if (l) l.querySelector('p').textContent = /webgl/i.test(String(e)) ? 'This browser or graphics driver does not support WebGL 2.' : /\(40[13]\)/.test(String(e)) ? 'This page is not allowed to load the game files. Ask for the public link.' : 'The game could not start: ' + (e.message || e); });
