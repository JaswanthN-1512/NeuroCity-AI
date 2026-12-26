# Demonstration and interview notes

## Resume description

Built a local 3D traffic and emergency-response game with React Three Fiber, FastAPI, SQLite and WebSockets. Implemented a deterministic 10 Hz traffic simulation, time-weighted A* routing, signal priority with clearance phases, and ten data-driven missions. Trained and compared forecasting models on 3,627 simulation observations with independent scenario splits.

## Talking points

**Why keep the simulation in Python?** One writer owns reservations, deadlines and saves. A browser can skip visual frames while the service continues fixed simulation steps. The tradeoff is that a local server must be running. Multiple workers would otherwise create independent cities.

**How does a dispatch change movement?** A vehicle requests the phase for its approaching edge. A manual hold wins over the request. A change passes through yellow and clearance before admitting the next movement. The lead car must have a free receiving lane. Following vehicles use a stopping distance based on available longitudinal gap.

**What does the model add?** The game can compare an observed queue with its simulated ten-second forecast. The forest reduced mean absolute error versus the historical mean, but large errors remain. The graph planner stays deterministic. Future work should examine the effect of small road counts on the variance of queue percentages and evaluation across entirely different layouts.

**Why use an agent graph?** Its job is limited to ordering competing city actions and validating the selection. It does not decide individual vehicle motion. The same deterministic resolver can run without the package. An optional local model can suggest only a bounded, typed game command.

**What would you investigate next?** Measure on the target laptop, capture GPU timings and frame percentiles in each camera, compare the material and geometry costs of shadows, and test dense unscripted intersections for overlap. Measure different signal policies with identical seeds, initial traffic, weather and observation windows. The live policy chart alone does not control those factors.

Use the [demo sequence](PLAYER.md) alongside the screenshots. Avoid attributing real-world traffic accuracy, metropolitan scale or laptop frame rates to these results.
