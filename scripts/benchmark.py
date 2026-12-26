"""Measure the real fixed step without rendering or database writes."""

import json, statistics, time, sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))
from app.simulation import Game

for density in [20, 40, 60]:
    g = Game(mode="Free Exploration")
    g.density = density
    g.cars = g.cars[:density]
    durations = []
    sizes = []
    for i in range(1100):
        start = time.perf_counter()
        g.step()
        tick = time.perf_counter() - start
        if i >= 100:
            durations.append(tick * 1000)
            sizes.append(len(json.dumps(g.snapshot(), separators=(",", ":"))))
    print(
        f"{density} cars, mean {statistics.mean(durations):.3f} ms, p95 {statistics.quantiles(durations, n=100)[94]:.3f} ms, {statistics.mean(sizes):.0f} bytes per JSON snapshot",
        flush=True,
    )
