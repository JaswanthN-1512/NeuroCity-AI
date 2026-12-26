# Development log

0–1. Started from an empty workspace with Node 24.22.3, npm 11.19.1, Python 3.12.14 and Git 2.56.1. Initialized local Git, Vite, React, SQLAlchemy/SQLite, local CORS, FastAPI and WebSocket transport. Health and socket smoke test passed. Windows installation commands in README.

2–4. Added sky, ocean, shared sun, seeded city, left-side lane samples, curved boulevards, bilingual signs, hospital and instanced architecture. NetworkX route tests pass for connected, detour and no-path cases. Visual validation follows the first end-to-end mission.

5–7. Implemented in-memory traffic and timed emergency flow. Five pytest checks passed including priority phase sequence, pause, arrival (33.6 s in initial run), and a forced timeout at 180 s. Added typed command envelope. Client testing follows.

8–10. Animated commuters, crossing phase, rain, lamps, sound synthesis, WebSocket telemetry, versioned SQLite snapshots and results. Browser smoke run on Linux Chromium exercised success, restart and a forced deadline after a manually held cross street. Removed expensive CSS backdrop blurs after two slow software rendering runs.

11–14. Generated 3,627 simulation examples and evaluated independent seeds. Added LangGraph coordination with rule fallback, typed commands, optional local Ollama, budgets, scenarios, game modes and extension tools. Dashboard and management controls wired.

15–17. Delivered the mission HUD, responsive menus and dashboards, graphics controls, local Windows launcher, production Vite build, seeded model evaluation, browser screenshots and documentation. Git history records the foundation, city, mission, management and release stages. Use README.md for installation, TESTING.md for verification and PERFORMANCE.md for storage, system measurements and target-device checks.

## Current build

| Area | Verification |
|---|---|
| Core local game | Health, socket, REST errors, save and restore, 10 Hz loop, pause, interventions and player override exercised. Clean Python core and npm installs succeeded on Linux. |
| City | One procedural 3D map with eight named focus areas, one primary coastal response district, free orbit and multiple camera modes. Browser screenshots captured during actual play. |
| Emergency | The production browser run covered arrival, restart, manual hold and timeout. All ten Beginner scenarios completed in simulation tests. |
| Traffic | Tested route costs, detours, closures, left lane position, priorities, clearance ordering, initial separation and coarse centre separation in the rescue. |
| Construction | Browser built and undid a road. Tests validated graph connectivity, refusal of invalid lots, undo/redo, flyover length and roundabout membership. |
| Intelligence | Offline typed tools, optional LangGraph coordination, classifier, anomaly detector, regression comparison and local forecast endpoint implemented. Checked both compact and optional-library paths. |
| Quality | 24 backend and six frontend checks passed in the final full environment. Production Chromium acceptance passed. Build warning for large chunks remains. |

## Differences from the complete design brief

- The map represents a compact stylized interpretation of Chennai. The eight named zones are camera destinations in one scene. They share modular buildings and a traffic model. Further district-specific systems, dedicated interiors, full district streaming, richer landmarks and higher-fidelity vehicle and pedestrian assets remain open. Some building functions are labels on shared geometry.
- Sandbox editing is anchored to outward lots and the latest custom extension. It does not provide arbitrary freehand roads or demolition of the fixed city. The flyover and roundabout are extension variants. Traffic-free placement is recommended when editing an occupied path.
- The seven modes share mechanics and panels. Emergency and Challenge share scenarios. Infrastructure options and emergency types are available in sandbox without an unlock tree. The economy is a session budget with signal repairs, road upgrades, transit spawns and lamp control. Incident simulation uses route closures and unit dispatch. It lacks physical crashes, fire propagation, a utility grid, detailed transit timetables and collision-based score penalties.
- Traffic is kinematic. Lane changes focus on emergency yielding. Civilian traffic is recycled at endpoints and after excessive waiting. Signal reservations deliberately trade throughput for conservative junction admission. Crowding and occasional clipping remain possible. Pedestrians use short paths and a controlled crossing, with simple animated limbs and no general crowd avoidance planner. Some props and camera paths may clip. Weather effects and sound are approximations.
- The eight agent responsibilities share deterministic code. Some roles are advisory, including infrastructure. No independent general planning models or RAG index are bundled. Optional structured local generation, speech input/output and audible mix still need user-device testing. Congestion estimates have a ten-second horizon. Historical sample coverage and high forecast error limit their usefulness.
- Persistence consolidates entities into four tables and snapshots. The settings profile is browser-local. The socket sends compact snapshots, without per-field deltas. The frontend still has large WebGL and lazy physics bundles. A true top-down orthographic camera, full spatial audio, and comprehensive accessibility and hardware testing remain open.

## Storage and next work

The development tree used about 802 MiB before final packaging, including npm and Python environments. Software rendering was slow. The monitored Chromium sample was 1.3 FPS while the 60-car standalone CPU step averaged 1.493 ms. Windows, the i5-1335U, and Iris Xe remain unverified. No remote publication or deployment was performed.

**Next verification task.** Run the documented 720p fixed-resolution 60-second Aerial, Follow and Isometric performance sweeps on the specified laptop. Record frame percentiles and GPU traces before choosing additional geometry or shader reductions. Expand adversarial junction, crossing and sandbox placement tests afterward.
