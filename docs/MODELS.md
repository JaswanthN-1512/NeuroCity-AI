# Model evaluation

Run `scripts/train.py` with the pinned AI dependencies. The script replays 12 seeds for 90 simulated seconds each, varying clock, weather, density, signal policy and an optional closure. It writes `datasets/traces.csv`, `trained_models/metrics.json` and `trained_models/local.joblib`. Version 1.0 contains 3,627 observations. Each target has its own population. A traversal ending near the scenario boundary can be censored.

Seeds 0–8 were used for fitting. Seeds 9–11 are an independent scenario split. No records from the held-out seeds are used to fit imputation, regressors, classifier or anomaly detector. Inputs include time, road geometry, occupancy, speed, queue, timing, weather factor, current system congestion, closure, emergency presence and free-flow time. Only subsequently observed values supply labels. Categorical identifiers are kept in the CSV for auditing. The numeric features exclude raw seed and road IDs.

| Estimator | Queue MAE, points | Queue RMSE, points | Travel MAE, seconds | Travel RMSE, seconds |
|---|---:|---:|---:|---:|
| Training mean | 40.869 | 44.025 | 8.876 | 11.563 |
| Current queue or density rule | 44.737 | 61.094 | 9.627 | 14.441 |
| Linear regression | 38.599 | 42.724 | 8.198 | 11.185 |
| Random forest | 36.969 | 41.539 | 7.928 | 11.094 |
| XGBoost | 37.599 | 44.100 | 8.751 | 12.811 |

The deployed forest uses 60 trees and depth 7. The stopped-share target uses 1,674 training and 704 test examples. It estimates the percentage of vehicles moving below 1 m/s on a road ten simulated seconds later, treating an empty link as zero. The traversal target uses 881 training and 368 test examples. It measures passage from entry into a link to the next link or the end of the journey. Route ETA separately sums graph costs and applies a weather correction.

High risk means at least 50% queued. The classifier achieved accuracy 0.645, precision 0.677, recall 0.780 and F1 0.725. With rows as actual low/high and columns as predicted low/high, the confusion matrix is [[125, 157], [93, 329]]. An Isolation Forest flags unusual inputs at 5% contamination. There were no labeled anomalies to measure its accuracy.

The forest improved mean absolute error over the historical mean by 3.90 percentage points and 0.95 seconds, respectively. Queue error remains large. This is a game diagnostic trained solely on simulated traffic. There is no validation against real traffic or a 15-minute forecast horizon. If dependencies or the artifact are missing, the UI reports the current-conditions fallback.
