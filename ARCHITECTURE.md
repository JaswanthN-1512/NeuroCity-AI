# Architecture

## One simulation, two clocks

A single Uvicorn worker owns an in-memory Game. An asyncio task steps it every 100 ms when at least one WebSocket client is connected. Each iteration applies one, two or four 0.1-second substeps. A slow renderer can skip frames without changing the braking model. A disconnected last tab stops the city. Manual pause also gates simulation time. Command handling and the clock run on the same event loop. The synchronous prediction endpoint is offloaded by FastAPI.

The socket publishes compact state with car positions, signal phases, current mission, short agent history and measured metrics. The client requests the static map only on connection and when its revision changes. Zustand owns UI settings and the latest snapshot. The frame loop interpolates mutable Three.js instance buffers between consecutive snapshots and wraps heading differences across ±π. React does not allocate a component per car per frame. The renderer uses one camera, bounded weather particles and a WebGL fence to limit submitted work.

## Data flow

```mermaid
flowchart LR
 UI[React controls] -->|typed request| API[FastAPI]
 API -->|validate and apply| City[Game state]
 Agents[Rules or LangGraph] --> City
 City -->|10 Hz| Socket[WebSocket]
 Socket --> Client[Zustand and interpolation]
 Client --> View[Three.js scene and HUD]
 City --> DB[(SQLite)]
 City -->|seeded runs| Train[Offline training]
 Train --> Models[Local estimators]
 Models --> API
```

## Street and signal model

The XZ plane is measured in metres, with north toward negative Z. A directed edge references a physical road ID. Two-way roads have two directed arcs. The same sampled centreline generates strips, minimap lines, turn approaches and the left-hand driving offset. Costs use length divided by effective speed, a non-negative occupancy penalty and an intersection allowance. The A* heuristic is Euclidean distance divided by the maximum upgraded speed of 24 m/s. This cannot exceed the cost of the fastest possible path. Dijkstra provides a reference check. NetworkX enumerates loop-free alternatives.

Lane groups use ordered distance along a directed approach. A square-root stopping bound, speed caps and finite acceleration constrain movement. At a junction, a vehicle reserves the conflict zone only with a clear exit lane and a permitted phase. A sampled cubic turns the vehicle onto the next lane. A single reservation intentionally limits throughput. Ordinary traffic uses kinematics. Only temporary work-zone barriers use Rapier. A new closure stops entry and allows vehicles already on that segment to finish. Queues with no progress for 65 seconds can retire civilian vehicles when automatic control is active. Recovery counts appear in Analytics.

Fixed control targets 12 seconds of green. Adaptive and AI timing weight the two approach queues differently. A priority request can shorten a phase after two seconds. Switches require yellow, an all-red interval, and an unoccupied conflict zone. A walk phase periodically holds both directions. Manual holds outrank priority. Unit arrival, time limits, circuit repairs, sustained queue targets and junction counts are evaluated in simulated time.

## Client modules

| Directory | Responsibilities |
|---|---|
| frontend/src/city | Seeded skyline, shops, hospital, crosswalks, street furniture, vegetation and signal lamps |
| frontend/src/engine | Scene lifecycle, camera, GLB and procedural bodies, pedestrians, weather shaders, route ribbon, barriers and synthesized effects |
| frontend/src/ui | HUD, minimap, settings, mission results, analytics, agent activity, management panels and assistant |
| frontend/src/store.js | WebSocket reconnection, round trips, REST commands, graphics preferences and frame data |
| backend/app | Simulation, traffic, roads, missions, construction, persistence, validation, commands, agents and estimators |
| scripts | Reproducible training, browser acceptance and tick benchmark |

## Agents and safety

Eight named responsibilities share one set of deterministic services. Traffic uses queue timing, Navigation uses graph search, Weather scales speed, Emergency requests priority, Energy dims lighting and supports repairs, Infrastructure identifies the busiest link, and Assistant invokes validated tools. The orchestrator resolves a short ordered action list with optional LangGraph validation every two simulated seconds. Infrastructure spending stays with the player. The execution log compares the stopped fraction before and five seconds after a decision. These comparisons are observational.

The offline parser covers bounded instructions. An optional loopback model proposes a Tool object for otherwise unrecognized text. Pydantic forbids unknown fields and checks tool names and typed parameters. No unrestricted code or SQL action exists. Player commands can supply an expected revision and a retry ID. A bounded 128-entry response cache suppresses duplicate IDs. Run locally only. The API intentionally has no public authentication or multi-tenant isolation.

## Storage choices

SQLAlchemy uses players, mission_results, game_saves and events. A versioned JSON snapshot contains the immutable seed, editable additions, saved RNG state, vehicle paths, turn state, manual holds and mission fields. A checksum detects corruption. Load validates before replacing the active world. Topology and runtime state are stored together to avoid inconsistent partial restores. This compact design consolidates the brief's longer relational table list. The recent profile query covers 500 results. Events retain up to 2,000 per category. Snapshot slots are bounded. The in-memory traffic chart retains 180 samples and the agent trace retains 50 entries.
