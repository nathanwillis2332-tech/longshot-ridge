// Blood on the glass: thrown there when one of them gets hold of you, runs down and dries away.
export class Splat {
  constructor(ctx, root) {
    this.ctx = ctx; this.cv = root.appendChild(document.createElement('canvas')); this.cv.className = 'splat'; this.cv.style.cssText = 'opacity:0;pointer-events:none'; this.g = this.cv.getContext('2d'); this.k = 0; this.drops = [];
    ctx.events.on('player:splat', (e) => this.hit(e.k)); for (const n of ['mission:reset', 'wave:start']) ctx.events.on(n, () => { this.k = 0; this.drops.length = 0; this.g.clearRect(0, 0, this.cv.width, this.cv.height); });
  }
  hit(k) {
    if (!this.ctx.settings.blood || typeof innerWidth === 'undefined') return; const W = (this.W = 960), H = (this.H = Math.round(960 * innerHeight / Math.max(1, innerWidth))), g = this.g, R = Math.random; if (this.cv.width !== W || this.cv.height !== H) { this.cv.width = W; this.cv.height = H; } else if (this.k < 0.05) g.clearRect(0, 0, W, H); this.k = Math.min(1, Math.max(this.k, 0.45 + 0.6 * k));
    const n = 2 + Math.round(3 * k); for (let i = 0; i < n; i++) { const a = R() * 6.28, d = 0.40 + 0.20 * R(), x = W * (0.5 + Math.cos(a) * d), y = H * (0.5 + Math.sin(a) * d), r = (9 + 34 * R() * R()) * (0.6 + 0.8 * k), da = R() * 6.28; this._blot(x, y, r); // a thrown splash: one torn patch, then a spray that thins out one way
      const m = 26 + R() * 40 * (0.5 + k); for (let j = 0; j < m; j++) { const q = R(), b = da + (R() - 0.5) * (0.5 + 1.1 * (1 - q)), l = r * (0.9 + 6.5 * q); this._drop(x + Math.cos(b) * l, y + Math.sin(b) * l, Math.max(0.35, r * 0.16 * R() * R() * (1.2 - q)), b, 1 + 2.6 * q * R()); } if (R() < 0.6 && r > 6) this.drops.push({ x: x + (R() - 0.5) * r, y: y + r * 0.5, v: 20 + 68 * R(), w: 0.9 + 1.6 * R(), l: H * (0.04 + 0.20 * R()) }); }
  }
  _drop(x, y, r, a, s) { const g = this.g; g.fillStyle = `rgba(${52 + 22 * Math.random() | 0},2,3,${0.55 + 0.3 * Math.random()})`; g.beginPath(); g.ellipse(x, y, r * s, r, a, 0, 6.3); g.fill(); }
  _blot(x, y, r) { const g = this.g, n = 34, R = Math.random, f = [R() * 6.3, R() * 6.3, R() * 6.3]; for (const [k, c] of [[1.12, 'rgba(66,3,4,.42)'], [0.92, 'rgba(48,1,2,.55)'], [0.62, 'rgba(26,0,1,.40)']]) { g.fillStyle = c; g.beginPath(); for (let i = 0; i < n; i++) { const a = i / n * 6.283, q = r * k * (0.78 + 0.22 * Math.sin(3 * a + f[0]) + 0.16 * Math.sin(5 * a + f[1]) + 0.13 * Math.sin(11 * a + f[2]) + 0.16 * R() + (R() < 0.12 ? 0.5 * R() : 0)); g[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * q, y + Math.sin(a) * q); } g.closePath(); g.fill(); } }
  update(dt, hide) {
    if (this.k <= 0) return; this.k -= dt * (this.ctx.player?.dead ? 0.02 : 0.26); for (let i = this.drops.length - 1; i >= 0; i--) { const d = this.drops[i]; d.y += d.v * dt; d.l -= d.v * dt; d.v *= 1 - 0.5 * dt; this.g.fillStyle = 'rgba(50,1,2,.40)'; this.g.beginPath(); this.g.arc(d.x + (Math.random() - 0.5) * 0.4, d.y, d.w, 0, 6.3); this.g.fill(); if (d.l < 0) this.drops.splice(i, 1); } const o = hide ? 0 : Math.max(0, Math.min(1, this.k * 1.6)); this.cv.style.opacity = o.toFixed(2);
  }
}
