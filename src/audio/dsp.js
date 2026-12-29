// Tiny offline DSP kit used by synth.js. Pure functions on Float32Array, no DOM, runs in a worker, the page or node.
export const SR = 44100;
export const TAU = Math.PI * 2;
export function rngOf(seed) { let a = seed >>> 0; const r = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; r.range = (a, b) => a + (b - a) * r(); return r; }
export const buf = (sec) => new Float32Array(Math.max(1, Math.round(sec * SR)));
export const white = (sec, r) => { const b = buf(sec); for (let i = 0; i < b.length; i++) b[i] = r() * 2 - 1; return b; };
export const pink = (sec, r) => { const b = buf(sec); let a0 = 0, a1 = 0, a2 = 0, a3 = 0; for (let i = 0; i < b.length; i++) { const w = r() * 2 - 1; a0 = 0.99765 * a0 + w * 0.099046; a1 = 0.963 * a1 + w * 0.2965164; a2 = 0.57 * a2 + w * 1.0526913; a3 = a0 + a1 + a2 + w * 0.1848; b[i] = a3 * 0.22; } return b; };
export const brown = (sec, r) => { const b = buf(sec); let y = 0; for (let i = 0; i < b.length; i++) { y = y * 0.996 + (r() * 2 - 1) * 0.09; b[i] = y; } return b; };
/** RBJ biquad in place. type lp|hp|bp|pk|ls|hs ; f may be a function of t for sweeps (updated every 32 samples). */
export function biquad(x, type, f, Q = 0.707, dB = 0) {
  let b0, b1, b2, a1, a2, x1 = 0, x2 = 0, y1 = 0, y2 = 0; const dyn = typeof f === 'function';
  const set = (fc) => {
    const w = TAU * Math.min(Math.max(fc, 5), SR * 0.47) / SR, c = Math.cos(w), s = Math.sin(w), al = s / (2 * Q), A = Math.pow(10, dB / 40); let a0;
    if (type === 'lp') { b1 = 1 - c; b0 = b2 = b1 / 2; a0 = 1 + al; a1 = -2 * c; a2 = 1 - al; } else if (type === 'hp') { b1 = -(1 + c); b0 = b2 = -b1 / 2; a0 = 1 + al; a1 = -2 * c; a2 = 1 - al; } else if (type === 'bp') { b0 = al; b1 = 0; b2 = -al; a0 = 1 + al; a1 = -2 * c; a2 = 1 - al; } else if (type === 'pk') { b0 = 1 + al * A; b1 = -2 * c; b2 = 1 - al * A; a0 = 1 + al / A; a1 = -2 * c; a2 = 1 - al / A; } else { const q = 2 * Math.sqrt(A) * al, h = type === 'hs' ? -1 : 1; b0 = A * (A + 1 - h * (A - 1) * c + q); b1 = h * 2 * A * (A - 1 - h * (A + 1) * c); b2 = A * (A + 1 - h * (A - 1) * c - q); a0 = A + 1 + h * (A - 1) * c + q; a1 = -h * 2 * (A - 1 + h * (A + 1) * c); a2 = A + 1 + h * (A - 1) * c - q; }
    b0 /= a0; b1 /= a0; b2 /= a0; a1 /= a0; a2 /= a0;
  };
  set(dyn ? f(0) : f);
  for (let i = 0; i < x.length; i++) { if (dyn && (i & 31) === 0) set(f(i / SR)); const v = x[i], y = b0 * v + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2 + 1e-20; x2 = x1; x1 = v; y2 = y1; y1 = y; x[i] = y; }
  return x;
}
export const lp = (x, f, Q) => biquad(x, 'lp', f, Q), hp = (x, f, Q) => biquad(x, 'hp', f, Q), bp = (x, f, Q = 1) => biquad(x, 'bp', f, Q);
export const env = (x, fn) => { for (let i = 0; i < x.length; i++) x[i] *= fn(i / SR); return x; };
/** attack / exponential decay (tau seconds) */
export const ad = (a, tau) => (t) => (t < a ? t / a : Math.exp(-(t - a) / tau));
export const gain = (x, g) => { for (let i = 0; i < x.length; i++) x[i] *= g; return x; };
export const mix = (dst, src, at = 0, g = 1) => { const o = Math.round(at * SR), n = Math.min(src.length, dst.length - o); for (let i = Math.max(0, -o); i < n; i++) dst[i + o] += src[i] * g; return dst; };
export const drive = (x, k) => { const n = 1 / Math.tanh(k); for (let i = 0; i < x.length; i++) x[i] = Math.tanh(x[i] * k) * n; return x; };
export const peak = (x) => { let m = 0; for (let i = 0; i < x.length; i++) { const a = Math.abs(x[i]); if (a > m) m = a; } return m; };
export const norm = (x, p = 0.95) => { const m = peak(x); return m > 1e-9 ? gain(x, p / m) : x; };
export const fade = (x, inS = 0, outS = 0.02) => { const a = Math.round(inS * SR), b = Math.min(x.length, Math.round(outS * SR)); for (let i = 0; i < a; i++) x[i] *= i / a; for (let i = 0; i < b; i++) x[x.length - 1 - i] *= i / b; return x; };
export const dc = (x) => { let y = 0, p = 0; for (let i = 0; i < x.length; i++) { y = x[i] - p + 0.9985 * y; p = x[i]; x[i] = y; } return x; };
/** sine with frequency function, amplitude function */
export const osc = (sec, f, a, ph = 0) => { const b = buf(sec); let p = ph; for (let i = 0; i < b.length; i++) { const t = i / SR; p += TAU * f(t) / SR; b[i] = Math.sin(p) * a(t); } return b; };
/** struck modal body: modes = [[freq, tau, amp],...]; excitation is a very short noise tick so it never sounds like a pure beep */
export function modal(sec, modes, r, { tick = 0.0012, bright = 1, spread = 0.01 } = {}) {
  const out = buf(sec), n = Math.round(tick * SR * 4), ex = new Float32Array(n); for (let i = 0; i < n; i++) ex[i] = (r() * 2 - 1) * Math.exp(-i / (tick * SR));
  for (const [f0, tau, a] of modes) { // two pole resonator per mode
    const f = f0 * (1 + (r() * 2 - 1) * spread), R = Math.exp(-1 / (tau * SR)), c = 2 * R * Math.cos(TAU * f / SR), g = a * Math.sin(TAU * f / SR) * bright; let y1 = 0, y2 = 0; const N = Math.min(out.length, n + Math.round(tau * 9 * SR));
    for (let i = 0; i < N; i++) { const y = (i < n ? ex[i] * g : 0) + c * y1 - R * R * y2; y2 = y1; y1 = y; out[i] += y; }
  }
  return out;
}
/** cloud of small grains (gravel, sand, glass, debris). dens(t) grains per second, make(r, t) -> {b, g} */
export function grains(sec, r, dens, make) { const out = buf(sec); let t = 0; while (t < sec) { const d = Math.max(0.5, dens(t)); t += -Math.log(1 - r()) / d; if (t >= sec) break; if (dens(t) < 0.6) continue; const m = make(r, t); mix(out, m.b, t, m.g); } return out; }
/** make a seamless loop by equal-power folding the tail into the head */
export function loopify(x, sec = 0.5) { const n = Math.round(sec * SR), L = x.length - n, o = x.slice(0, L); for (let i = 0; i < n; i++) { const k = i / n; o[i] = x[i] * Math.sin(k * Math.PI / 2) + x[L + i] * Math.cos(k * Math.PI / 2); } return o; }
/** smooth random curve 0..1-ish with the given rate (Hz) */
export function wander(r, rate, lo = 0, hi = 1) { const v = []; const g = (i) => (v[i] ??= r()); for (let i = 0; i < 512; i++) g(i); return (t) => { const p = t * rate, i = Math.floor(p) & 511, f = p - Math.floor(p), k = f * f * (3 - 2 * f); return lo + (hi - lo) * (v[i] * (1 - k) + v[(i + 1) & 511] * k); }; }
