"""numeric + visual check of the rendered WAVs: python3 analyze.py [names...] -> table and shots/fx-audio/spec_<page>.png"""
import sys, os, glob, numpy as np, scipy.io.wavfile as wf, scipy.signal as ss
import matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt
R = os.path.abspath(os.path.join(os.path.dirname(__file__), '../../../shots/fx-audio')); names = sys.argv[1:] or sorted({os.path.basename(f).rsplit('_', 1)[0] for f in glob.glob(R + '/wav/*_0.wav')})
print(f"{'name':14}{'dur':>6}{'peak':>6}{'rms':>7}{'crest':>6}{'dc':>8}  bands dB <100 | 100-400 | .4-1.5k | 1.5-5k | 5k+   t60ish  centroid@0/.1/.5/1/2s")
for n in names:
    sr, x = wf.read(f'{R}/wav/{n}_0.wav'); x = x.astype(float) / 32768; m = x if x.ndim == 1 else x.mean(1); pk = abs(x).max(); rms = np.sqrt((m**2).mean())
    F = np.abs(np.fft.rfft(m))**2; f = np.fft.rfftfreq(len(m), 1 / sr); tot = F.sum(); b = [10 * np.log10(F[(f >= a) & (f < c)].sum() / tot + 1e-9) for a, c in ((0, 100), (100, 400), (400, 1500), (1500, 5000), (5000, 22050))]
    e = np.convolve(m**2, np.ones(882) / 882, 'same'); p = e.argmax(); below = np.nonzero(e[p:] > e[p] * 1e-4)[0]; t40 = below[-1] / sr if len(below) else 0
    c = []
    for t in (0, .1, .5, 1, 2):
        s = m[int(t * sr):int(t * sr) + 2048]
        if len(s) < 2048: c.append('-'); continue
        q = np.abs(np.fft.rfft(s * np.hanning(2048)))**2; c.append(str(int((q * np.fft.rfftfreq(2048, 1 / sr)).sum() / (q.sum() + 1e-12))))
    print(f"{n:14}{len(m) / sr:6.2f}{pk:6.2f}{rms:7.3f}{pk / (rms + 1e-9):6.1f}{m.mean():8.4f}  " + ' '.join(f'{q:6.1f}' for q in b) + f"   -40dB {t40:5.2f}s  " + '/'.join(c))
for pg in range(0, len(names), 20):
    fig, ax = plt.subplots(4, 5, figsize=(20, 13)); ax = ax.ravel()
    for a in ax: a.axis('off')
    for a, n in zip(ax, names[pg:pg + 20]):
        sr, x = wf.read(f'{R}/wav/{n}_0.wav'); m = (x if x.ndim == 1 else x[:, 0]).astype(float) / 32768; f, t, S = ss.spectrogram(m, sr, nperseg=512, noverlap=384); a.axis('on'); a.pcolormesh(t, f / 1000, 10 * np.log10(S + 1e-10), vmin=-95, vmax=-30, cmap='magma', shading='auto'); a.set_yscale('symlog', linthresh=1); a.set_ylim(0, 20); b = a.twinx(); b.plot(np.arange(len(m)) / sr, m, color='w', lw=.3, alpha=.6); b.set_ylim(-1, 5); b.axis('off'); a.set_title(n, fontsize=10)
    plt.tight_layout(); plt.savefig(f'{R}/spec_{pg // 20}.png', dpi=55); plt.close()
