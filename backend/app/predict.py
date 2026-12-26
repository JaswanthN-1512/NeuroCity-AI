"""No model code runs in the tick loop. Only load artifacts trained locally."""

from functools import lru_cache
import json
from .db import ROOT

DIR = ROOT / "trained_models"
FEATURES = [
    "minute",
    "length",
    "lanes",
    "density",
    "count",
    "mean_speed",
    "queue",
    "duration",
    "weather_code",
    "previous",
    "closed",
    "emergency",
    "free_flow",
]


def observe(g, key):
    r = g.net.roads[key]
    cars = [v for v in g.cars if g.net.road(*v["path"][:2])["id"] == key]
    count = len(cars)
    return dict(
        timestamp=g.ticks / 10,
        seed=g.seed,
        day="weekday" if g.seed % 7 < 5 else "weekend",
        minute=g.minute,
        road=key,
        length=r["length"],
        lanes=r["lanes"],
        density=count / r["capacity"],
        count=count,
        mean_speed=sum(v["speed"] for v in cars) / max(1, count),
        queue=sum(v["speed"] < 1 for v in cars),
        duration=g.signals[r["b"]]["duration"],
        weather=g.weather,
        weather_code=g.factor,
        previous=g.metrics()["congestion"],
        closed=int(key in g.net.closed),
        emergency=int(any(v["unit"] for v in cars)),
        free_flow=r["length"] / (r["speed"] * g.factor),
    )


def metrics():
    f = DIR / "metrics.json"
    return json.loads(f.read_text()) if f.exists() else {"available": False}


@lru_cache(maxsize=1)
def models():
    import joblib

    return joblib.load(DIR / "local.joblib")


def predict(g, key):
    values = observe(g, key)
    row = [[values[k] for k in FEATURES]]
    try:
        m = models()
        pct = float(m["congestion"].predict(row)[0])
        seconds = float(m["travel"].predict(row)[0])
        risk = bool(m["risk"].predict(row)[0])
        anomaly = bool(m["anomaly"].predict(row)[0] < 0)
        source = "Trained on simulation"
    except (ImportError, OSError, ValueError, KeyError):
        pct = 100 * values["queue"] / max(1, values["count"])
        seconds = values["free_flow"] * (1 + values["density"])
        risk = pct >= 50
        anomaly = None
        source = "Current conditions · train models for forecasts"
    return dict(
        road=key,
        congestion=round(min(100, max(0, pct)), 1),
        travelSeconds=round(max(0, seconds), 1),
        highRisk=risk,
        anomaly=anomaly,
        source=source,
        horizonSeconds=10,
        emergencySeconds=g.routes()[0]["seconds"] if g.routes() else None,
    )
