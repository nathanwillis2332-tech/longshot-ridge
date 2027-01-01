"""python3 steps.py sand.wav dirt.wav leaves.wav [folder for listening] : public/assets/sound/steps.dat, single footsteps cut out of two takes of boots on dry sand, on hard dirt and on dry leaves.
Every step: found by its heel, cut to silence, the low thud held back and the grit lifted so that a phone speaker carries it too, all equally loud. 16 bit, 24 kHz, one channel.
Head (4 bytes length, JSON {rate, sounds:{name:[[start, count] ...]}}), then the samples; gzip."""
import sys, json, gzip, os, numpy as np, scipy.io.wavfile as wf, scipy.signal as ss
R = 24000; OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../public/assets/sound/steps.dat')
def take(f):
    sr, x = wf.read(f); k = np.iinfo(x.dtype).max if x.dtype.kind == 'i' else 1; x = x.astype(float) / k; x = x if x.ndim == 1 else x.mean(1); return ss.resample_poly(x, R, sr)
def cut(x, want, bass, grit, shelf=2.2, top=9000):
    env = ss.sosfiltfilt(ss.butter(2, 18, fs=R, output='sos'), abs(x)); pk, _ = ss.find_peaks(env, distance=int(.45 * R), height=env.max() * .12); o = []
    for p in pk:
        a = p
        while a > 0 and env[a] > env[p] * .04 and p - a < .12 * R: a -= 1
        y = x[a:a + int(.34 * R)].copy()
        if len(y) < .3 * R: continue
        lo = ss.sosfilt(ss.butter(2, [55, 260], 'band', fs=R, output='sos'), y); hi = ss.sosfilt(ss.butter(2, [480, top], 'band', fs=R, output='sos'), y)
        click = np.percentile(abs(hi), 99.95) / (np.sqrt((hi[:int(.15 * R)] ** 2).mean()) + 1e-12) # a lone crack is no step
        hi = hi + shelf * ss.sosfilt(ss.butter(1, 2200, 'high', fs=R, output='sos'), hi); q = np.percentile(abs(hi), 99.8) + 1e-12; hi = np.tanh(hi / q * .9) / .9; lo /= abs(lo).max() + 1e-12; z = bass * lo + grit * hi
        z *= np.minimum(1, np.arange(len(z)) / (.002 * R)); t = np.arange(len(z)) / R; z *= np.where(t < .16, 1, np.exp(-(t - .16) / .035)); z[-int(.02 * R):] *= np.linspace(1, 0, int(.02 * R))
        g = np.sqrt((ss.sosfilt(ss.butter(1, 300, 'high', fs=R, output='sos'), z)[:int(.15 * R)] ** 2).mean()); z *= .11 / g; z *= min(1, .97 / abs(z).max()); o.append((click, z))
    o.sort(key=lambda q: q[0]); return [z for _, z in o[:want]]
if __name__ == '__main__':
    sand, dirt, leaves = map(take, sys.argv[1:4]); S = {'stepSand': cut(sand, 7, .42, .60), 'stepGravel': cut(dirt, 9, .45, .75), 'stepLeaves': cut(leaves, 8, .45, .75, .2, 5200)}; at = 0; h = {}; B = []
    for n, L in S.items():
        h[n] = []
        for z in L: h[n].append([at, len(z)]); at += len(z); B.append(np.round(z * 32767).astype('<i2'))
    j = json.dumps(dict(rate=R, sounds=h), separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4); d = gzip.compress(np.uint32(len(j)).tobytes() + j + np.concatenate(B).tobytes(), 9); os.makedirs(os.path.dirname(OUT), exist_ok=True); open(OUT, 'wb').write(d); print({n: len(L) for n, L in S.items()}, len(d) // 1024, 'kB')
    if len(sys.argv) > 4:
        for n, L in S.items():
            for i, z in enumerate(L): wf.write(f'{sys.argv[4]}/{n}_{i}.wav', R, np.round(z * 32767).astype(np.int16))
