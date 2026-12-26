# Local API

The service exposes Swagger at http://127.0.0.1:8765/docs and its OpenAPI schema at /openapi.json. HTTP and the WebSocket share port 8765. All paths below use /api except the socket.

| Area | GET | POST |
|---|---|---|
| System | health, config, performance | |
| City | city, city/districts, city/buildings, city/roads | city/generate, city/update |
| Traffic | traffic, traffic/congestion, traffic/signals | traffic/optimize, traffic/signals/update, traffic/road-closure |
| Paths | navigation/alternatives | navigation/route, navigation/alternatives, navigation/recalculate |
| Fleet | vehicles, vehicles/{vehicle_id} | vehicles/spawn, vehicles/remove |
| Response | emergencies | emergency/create, emergency/dispatch, emergency/resolve |
| Campaign | missions, missions/current, missions/results | missions/start, missions/restart |
| Session | game/saves | game/new, game/save, game/load, game/pause, game/resume, game/speed |
| Assistant | ai/agents, ai/history | ai/command, ai/autopilot, ai/recommendations |
| Forecast | ml/metrics | ml/predict-congestion, ml/predict-travel-time |
| Metrics | analytics/traffic, analytics/emergency, analytics/missions, analytics/performance | |
| General | | command |

Navigation accepts a start, end and optional algorithm of astar or dijkstra. The other commands share an envelope. Named routes supply the action. City/update uses an explicit action. The general handler accepts action, value, key, uid and revision. Pass a unique uid when retrying and the current version when the command must match a snapshot. The server answers with 404 for unknown resources or unreachable navigation, 409 for stale versions and 422 for invalid operations. Details are returned in the detail field.

```powershell
$base = 'http://127.0.0.1:8765/api'
Invoke-RestMethod "$base/health"
Invoke-RestMethod "$base/navigation/route" -Method Post -ContentType 'application/json' -Body '{"start":"D2","end":"H","algorithm":"astar"}'
Invoke-RestMethod "$base/traffic/signals/update" -Method Post -ContentType 'application/json' -Body '{"key":"D2","value":"Auto"}'
Invoke-RestMethod "$base/ai/command" -Method Post -ContentType 'application/json' -Body '{"value":"Show the most congested road"}'
Invoke-RestMethod "$base/ml/predict-congestion" -Method Post -ContentType 'application/json' -Body '{"key":"D2-D3"}'
Invoke-RestMethod "$base/game/save" -Method Post -ContentType 'application/json' -Body '{"key":"Slot 1"}'
```

The /ws/simulation socket publishes snapshots including ticks, version, mapVersion, metrics, cars, routes and signals. Send a numeric ping property for an echoed pong. An active socket is required to advance time. The buildings endpoint covers the hospital and player-built lots. Other facade and decorative building details are generated in the client. Traffic history and performance event queries return recent aggregates. Emergency and mission analytics share the results ledger.
