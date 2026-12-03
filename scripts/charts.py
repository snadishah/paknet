"""Draws the charts of the report from docs/results/results.json.    python3 scripts/charts.py"""
import json, os
import matplotlib; matplotlib.use('Agg')
import matplotlib.pyplot as plt
D = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'docs', 'results'); R = json.load(open(os.path.join(D, 'results.json')))
INK, SOFT, GREEN, ORANGE, RED = '#12261d', '#4f6159', '#01411c', '#c4620a', '#b92a19'
plt.rcParams.update({'font.family': ['Helvetica Neue', 'Arial', 'DejaVu Sans'], 'font.size': 12, 'axes.edgecolor': '#9fb0a8', 'axes.labelcolor': SOFT, 'xtick.color': SOFT, 'ytick.color': SOFT, 'text.color': INK, 'axes.spines.top': False, 'axes.spines.right': False, 'axes.grid': True, 'grid.color': '#e3e9e6', 'axes.axisbelow': True, 'figure.dpi': 170})
def fig(w=6.6, h=3.5): f, a = plt.subplots(figsize=(w, h)); return f, a
def done(f, name): f.tight_layout(); f.savefig(os.path.join(D, name)); plt.close(f)
def two(a, rows, x, mark='measured in PAKNET', line='formula of the book', pos=None):
    X = [r[x] for r in rows]; a.plot(X, [r['formula'] for r in rows], color=ORANGE, lw=2.2, label=line); a.plot(X, [r['measured'] for r in rows], 'o', color=GREEN, ms=7, label=mark); a.legend(frameon=False, loc=pos or 'best')
f, a = fig(); two(a, R['queue'], 'load', line='M/D/1 formula'); a.set_xlabel('How busy the cable is (1 = full)'); a.set_ylabel('Average wait in the queue (ms)'); done(f, 'fig-queue.png')
f, a = fig(); two(a, R['tcp'], 'loss', line='formula of Mathis'); a.set_xscale('log'); a.set_yscale('log'); a.set_xticks([.0005, .001, .002, .005, .01, .02, .04], ['0.05%', '0.1%', '0.2%', '0.5%', '1%', '2%', '4%']); a.set_yticks([1, 2, 5, 10], ['1', '2', '5', '10']); a.minorticks_off(); a.set_xlabel('Packets lost'); a.set_ylabel('Speed of TCP Reno (Mbit/s)'); done(f, 'fig-tcp.png')
f, a = fig(); two(a, R['window'], 'window', pos='lower right'); a.set_xlabel('Window: packets sent before the first ACK'); a.set_ylabel('Share of the cable in use (%)'); a.set_ylim(0, 108); done(f, 'fig-window.png')
f, a = fig(); L = R['infinity'][1:]; X = [p[0] for p in L]; Y = [p[1] for p in L]; a.step([0] + X, [2] + Y, where='post', color=GREEN, lw=2.4); a.axhline(16, color=RED, lw=1.4, ls='--'); a.text(2, 16.3, '16 means: cannot be reached', color=RED); a.set_ylim(0, 18); a.set_xlabel('Seconds after the cable to Gilgit is cut'); a.set_ylabel("Islamabad's distance to Gilgit"); done(f, 'fig-infinity.png')
f, a = fig(); n = R['hijack']['of']; x = range(4); w = .36; a.bar([i - w / 2 for i in x], R['hijack']['without'], w, color=RED, label='as in 2008'); a.bar([i + w / 2 for i in x], [max(v, .04) for v in R['hijack']['with']], w, color=GREEN, label='with signed papers (RPKI)'); a.set_xticks(list(x), ['before', 'PTCL says\n"/24 is here"', 'YouTube says\nthe same /24', 'YouTube says\ntwo /25']); a.set_yticks(range(0, n + 1)); a.set_ylabel(f'Companies (of {n}) that send\nYouTube’s packets to Pakistan'); a.grid(axis='x', visible=False); a.legend(frameon=False); done(f, 'fig-hijack.png')
f, a = fig(6.6, 2.9); S = R['sea']; y = list(range(len(S)))[::-1]; a.barh(y, [v for _, v in S], color=[GREEN, GREEN, GREEN, RED], height=.6); a.set_yticks(y, [t for t, _ in S]); [a.text(v + 4, i, f'{v:.0f} ms', va='center') for i, (_, v) in zip(y, S)]; a.set_xlim(0, 390); a.set_xlabel('Ping from Karachi to Marseille (ms)'); a.grid(axis='y', visible=False); done(f, 'fig-sea.png')
print('6 charts in docs/results')
