"""Draw the write-throughput chart for the CORUS deck.

Usage: python3 plot_throughput.py  (from this folder)
Reads data/throughput_digitized.csv, writes images/throughput_write.svg (+ .png).
One line: typical write throughput versus sequential data written per file.
"""
import csv
import logging
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
logging.getLogger("matplotlib.font_manager").setLevel(logging.ERROR)
import matplotlib.pyplot as plt
from matplotlib.ticker import FixedLocator, NullLocator

HERE = Path(__file__).parent
INK, MUTED, LINE, BLUE = "#1c2a45", "#526070", "#d9dfe5", "#1c5fa8"


def load(path):
    rows = list(csv.reader(l for l in open(path) if not l.startswith("#")))
    head, body = rows[0], rows[1:]
    return {h: [float(r[i]) if r[i] else None for r in body] for i, h in enumerate(head)}


d = load(HERE / "data" / "throughput_digitized.csv")
pts = [(x, y) for x, y in zip(d["file_size_mb"], d["chunk2plus_typ"]) if y is not None]
xs, ys = zip(*pts)

plt.rcParams.update({"font.family": ["Arial", "Liberation Sans", "DejaVu Sans"], "svg.fonttype": "none"})
fig, ax = plt.subplots(figsize=(8.0, 4.6))
fig.patch.set_alpha(0)
ax.set_facecolor("none")

ax.fill_between(xs, ys, color=BLUE, alpha=0.08, linewidth=0, zorder=1)
ax.plot(xs, ys, color=BLUE, lw=3, marker="o", ms=8, mec="white", mew=1.5, zorder=3)

ax.annotate(f"≈ {ys[0]:.0f} GB/s", (xs[0], ys[0]), xytext=(-6, 40), textcoords="offset points",
            ha="left", fontsize=17, fontweight="bold", color=INK)
ax.annotate(f"≈ {ys[-1]:.1f} GB/s", (xs[-1], ys[-1]), xytext=(-12, 10), textcoords="offset points",
            ha="right", fontsize=17, fontweight="bold", color=INK)

ax.set_xscale("log", base=2)
ticks = [4, 16, 64, 256]
ax.xaxis.set_major_locator(FixedLocator(ticks + [1024]))
ax.xaxis.set_minor_locator(NullLocator())
ax.set_xticklabels([f"{t} MB" for t in ticks] + ["1 GB"])
ax.set_xlim(1.6, 1024 * 1.25)
ax.set_ylim(0, 11)
ax.set_yticks([0, 2, 4, 6, 8, 10])
ax.set_xlabel("Sequential data written per file", fontsize=16, color=MUTED, labelpad=8)
ax.set_ylabel("Write throughput (GB/s)", fontsize=16, color=MUTED, labelpad=8)

ax.grid(axis="y", color=LINE, lw=1)
ax.set_axisbelow(True)
for s in ("top", "right", "left"):
    ax.spines[s].set_visible(False)
ax.spines["bottom"].set_color(LINE)
ax.tick_params(colors=MUTED, labelsize=15, length=0, pad=6)

fig.tight_layout()
out = HERE / "images" / "throughput_write.svg"
fig.savefig(out, transparent=True)
fig.savefig(out.with_suffix(".png"), dpi=200, transparent=True)
print("wrote", out)
