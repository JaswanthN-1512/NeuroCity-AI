"""Train on observations from the actual traffic engine, split by simulation.
Run from the repository root. Does not touch the active player database."""

import sys, os
from pathlib import Path

os.environ.setdefault("OMP_NUM_THREADS", "1")
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))
import numpy as np
import pandas as pd
import joblib, json
from sklearn.ensemble import (
    RandomForestRegressor,
    IsolationForest,
    RandomForestClassifier,
)
from sklearn.linear_model import LinearRegression
from sklearn.metrics import (
    mean_absolute_error,
    root_mean_squared_error,
    accuracy_score,
    precision_score,
    recall_score,
    f1_score,
    confusion_matrix,
)
from sklearn.impute import SimpleImputer
from sklearn.pipeline import make_pipeline
from xgboost import XGBRegressor
from app.simulation import Game, WEATHER
from app.predict import DIR, ROOT, FEATURES, observe


def scenario(seed):
    g = Game(seed)
    g.weather = list(WEATHER)[seed % 5]
    g.minute = (seed * 87) % 1440
    g.policy = ["Fixed", "Adaptive", "AI"][seed % 3]
    g.density = 35 + seed % 6 * 8
    g.cars = g.cars[: g.density]
    g.dispatch()
    if seed % 2:
        g.net.closed.add("B2-C2")
    rows = []
    pending = {}
    for i in range(900):
        g.step()
        if g.status == "success":
            g.status = "free"
        if i % 100 == 0:
            for k in g.net.roads:
                r = observe(g, k)
                if k in pending:
                    old = pending.pop(k)
                    old["congestion"] = 100 * r["queue"] / max(1, r["count"])
                    rows.append(old)
                if r["count"]:
                    pending[k] = r
        for v in g.cars:
            if v["turn"] or v["arrived"]:
                continue
            road = g.net.road(*v["path"][:2])["id"]
            if v["d"] < 11 and "entry" not in v:
                v["entry"] = observe(g, road)
            if "entry" in v and v["entry"]["road"] != road:
                old = v.pop("entry")
                old["travel"] = g.ticks / 10 - old["timestamp"]
                rows.append(old)
                v["entry"] = observe(g, road)
            elif (
                "entry" in v
                and len(v["path"]) == 2
                and v["d"] > g.net.roads[road]["length"] - 3.4
            ):
                old = v.pop("entry")
                old["travel"] = g.ticks / 10 - old["timestamp"]
                rows.append(old)
    return rows


def train():
    rows = []
    for seed in range(12):
        rows.extend(scenario(seed))
        print("Seed", seed, len(rows), flush=True)
    df = pd.DataFrame(rows)
    assert not df[FEATURES].isna().all().any() and (df["length"] > 0).all()
    DIR.mkdir(exist_ok=True)
    (ROOT / "datasets").mkdir(exist_ok=True)
    df.to_csv(ROOT / "datasets" / "traces.csv", index=False)
    report = dict(
        available=True,
        version="1.0",
        rows=len(df),
        trainSeeds=list(range(9)),
        testSeeds=[9, 10, 11],
    )
    saved = {}
    for target in ("congestion", "travel"):
        data = df.dropna(subset=[target])
        train = data[data.seed < 9]
        test = data[data.seed >= 9]
        x = train[FEATURES].values
        xt = test[FEATURES].values
        y = train[target]
        yt = test[target]
        scores = {}

        def score(pred):
            return dict(
                mae=round(mean_absolute_error(yt, pred), 3),
                rmse=round(root_mean_squared_error(yt, pred), 3),
            )

        scores["Historical"] = score(np.full(len(yt), y.mean()))
        scores["Rule"] = score(
            100 * test.queue / test["count"].clip(lower=1)
            if target == "congestion"
            else test.free_flow * (1 + test.density)
        )
        for name, algo in [
            ("Linear", LinearRegression()),
            (
                "Forest",
                RandomForestRegressor(
                    n_estimators=60, max_depth=7, random_state=5, n_jobs=1
                ),
            ),
            (
                "XGBoost",
                XGBRegressor(n_estimators=60, max_depth=4, random_state=5, n_jobs=1),
            ),
        ]:
            model = make_pipeline(SimpleImputer(strategy="median"), algo).fit(x, y)
            scores[name] = score(model.predict(xt))
            if name == "Forest":
                saved[target] = model
        report[target] = dict(
            scores=scores, train=len(train), test=len(test), deployed="Forest"
        )
        if target == "congestion":
            clf = RandomForestClassifier(
                random_state=5, n_estimators=64, max_depth=7
            ).fit(x, y >= 50)
            saved["risk"] = clf
            saved["anomaly"] = IsolationForest(
                n_estimators=48, random_state=5, contamination=0.05
            ).fit(x)
            a, b = yt >= 50, clf.predict(xt)
            report["risk"] = dict(
                accuracy=accuracy_score(a, b),
                precision=precision_score(a, b, zero_division=0),
                recall=recall_score(a, b, zero_division=0),
                f1=f1_score(a, b, zero_division=0),
                matrix=confusion_matrix(a, b).tolist(),
            )
    joblib.dump(saved, DIR / "local.joblib", compress=3)
    (DIR / "metrics.json").write_text(json.dumps(report, indent=2))
    print(report)


if __name__ == "__main__":
    train()
