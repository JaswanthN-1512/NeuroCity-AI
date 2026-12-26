# Performance and storage

## Measurements

The build and tests ran on Linux with a two-CPU quota, an 8 GiB memory limit, Node 24.22.3, Python 3.12.14 and headless Chromium using SwiftShader. No Intel Iris Xe or Windows laptop was available. The 30–45 FPS target remains unverified.

The production browser acceptance run used a 1280 × 720 viewport with a 540p cap and dynamic scaling enabled. In the sandbox isometric view the on-screen monitor sampled **1.3 FPS**, **791 ms** per rendered frame and an internal height of **346 px**. That sample contained 75 draw calls, 96,258 triangles, 22 textures, 60 vehicles, 13 pedestrians, a 1.293 ms backend step, 460 ms application round trip and 55 MiB reported JavaScript heap. See [the captured panel](screenshots/performance.png). These are a short sample during automated testing. Software rendering here is too slow for smooth play. A browser using hardware acceleration is recommended. A frame rate on the target laptop cannot be inferred from this test.

The standalone CPU benchmark warmed up for 100 steps then measured 1,000 steps per density. It ran in the same shared environment with other tests active. Only Game.step is timed. JSON size is measured separately before transport compression. The benchmark excludes SQLite, network handling, agent scheduling and rendering.

| Target vehicles | Mean step | 95th percentile | Mean JSON bytes |
|---:|---:|---:|---:|
| 20 | 0.548 ms | 0.737 ms | 7,850 |
| 40 | 1.303 ms | 1.329 ms | 11,833 |
| 60 | 1.493 ms | 1.898 ms | 15,737 |

## Rendering choices

The default cap is 720p. The opening mission uses 60 vehicles and 13 pedestrians to create the traffic queue. Lowering the population changes the simulation. Low, Medium and High start at 20/5, 40/15 and 60/25 vehicles/pedestrians. Low disables the separate headlight reflection stamps and shadows. The wet material still represents rain. The optional scaling controller steps between 64% and 100% of the resolution cap. Static material batches are compacted by distance and view. Cars share instanced geometry by type. Distant cars drop wheels and light details. One light can cast shadows. The sky and water use shaders, with no real-time ray tracing or reflection passes. The Rapier chunk loads on a road closure.

Vite warned about the main game and optional physics chunk size. The production JS output was about 1.24 MB for the game and 2.26 MB for the lazy physics chunk before HTTP compression. The simulation publishes full compact snapshots at approximately 10 Hz. A further optimization would delta-encode the infrequently changing fields.

## Local storage audit

Approximate Linux disk use from du, excluding package caches and disposable test installations.

| Stage or component | Observed size |
|---|---:|
| Initial core Python environment | 57 MiB |
| Initial frontend dependencies | 323 MiB |
| First working 3D project | 432 MiB |
| Final Python environment including ML | 430 MiB |
| Final frontend dependencies including tooling caches | 361 MiB |
| Production client | 3.8 MiB |
| Local authored public assets | 172 KiB |
| Generated dataset | 472 KiB |
| Model directory | 668 KiB |
| Development tree before final packaging | About 802 MiB |

The project is smaller than the 6–10 GB budget because most content is constructed at runtime. The Python ML wheel selection differs on Windows. No local language model is included. Game databases and caches grow separately. The ZIP omits environments, databases and package caches.

## Reproduce on the laptop

```powershell
.\.venv\Scripts\python.exe scripts\benchmark.py
Get-ChildItem -Recurse -File -Force | Measure-Object -Property Length -Sum
```

With the laptop plugged in and browser hardware acceleration enabled, open Settings → Performance. Start with a fixed 720p cap, the default mission, and no shadows. After 30 seconds of warmup, record FPS, frame time, draw calls and memory for 60 seconds each in Aerial, Follow and Isometric views. Repeat with automatic scaling, each preset, rain, and a closed road. Record the actual internal height. Check both the lowest sustained rate and how quickly inputs register. Use browser performance traces to separate CPU submission from GPU cost. This target-device test remains pending.
