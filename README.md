# NeuroCity AI

Coordinate a hospital run on a rain-slicked, Chennai-inspired coast. Watch the queue at Marina Drive, choose a detour, or request a priority corridor. The simulation runs locally and the city is drawn with WebGL 2.

![In-engine view of the coastal mission](screenshots/golden-hour.png)

## Play on Windows

Extract the whole release ZIP to a writable folder. Install **64-bit Python 3.12**, including the Windows Python launcher. Double-click **Play.cmd** and wait for the server to start. Visit **http://127.0.0.1:8765** in a WebGL 2 capable Edge or Chrome window. Keep the terminal open. Press Ctrl+C there to stop. The first setup needs internet for Python packages. The prebuilt release includes the frontend, so Node is only needed for development.

**Press E** to request emergency priority and start the 180-second clock. **Escape** opens the game menu. **T** controls traffic, **M** expands the map, and **V** opens the assistant. The initial dispatch waits for input while regular traffic runs. The objective card also offers manual dispatch and alternate routes. Use Space to pause before opening a panel if you need time to think.

The compact installation has offline commands, graph routing, automatic signals and all missions. Install the analytics extras below for trained forecasts and LangGraph. Browser speech recognition is optional and may require network access or microphone permission.

## Source installation in PowerShell

Use Node 22.12 or newer with npm and Python 3.12. From the project directory in VS Code, run the following commands.

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r backend\core.lock
Set-Location frontend
npm.cmd ci
npm.cmd run build
Set-Location ..
.\.venv\Scripts\python.exe -m uvicorn app.main:app --app-dir backend --host 127.0.0.1 --port 8765
```

For live editing, leave that server running and open another PowerShell terminal.

```powershell
Set-Location frontend
npm.cmd run dev
```

Open http://localhost:5173 for the Vite client. Vite proxies HTTP and WebSocket requests to port 8765. Use one backend worker and one game tab. All tabs on the same server share a session.

## Train or enable predictions

Stop the server before installing extras or replacing a model. The ZIP contains the evaluated local artifact. A Git checkout regenerates it using the final command. Training writes a CSV and a compressed joblib file. Load only trusted files you have generated or verified.

```powershell
.\.venv\Scripts\python.exe -m pip install -r backend\ai.lock
.\.venv\Scripts\python.exe scripts\train.py
```

Restart the server. Open **Analytics**, choose a road, and select **Estimate road conditions**. The model predicts the stopped share ten simulated seconds ahead and traversal time for a road. It has substantial error, detailed in [Model evaluation](docs/MODELS.md). Emergency ETA uses the route planner.

Voice and the local model are opt-in. For a locally installed Ollama-compatible model supporting JSON schema, set `$env:NEUROCITY_OLLAMA` to its installed name before starting the server. Unknown commands can then be sent to the loopback model. No model download is included. The optional adapter has not been verified with a live model.

## Local data and recovery

Use **Menu → Saves** to create or restore a slot. Opening a new mode replaces the current world. Save first if you plan to return. The profile and save slots live in `neurocity.db` at the project root. Copy it with the server stopped for backup. Preferences live in browser storage. If a save fails validation, the current game stays intact. Try another slot or the Recovery copy made before the last successful load. The server starts with a fresh dispatch and the local profile, so load your slot explicitly.

If the page stays on Connecting, check http://127.0.0.1:8765/api/health. If it cannot create a 3D view, enable hardware acceleration and check WebGL 2 support. Try Low graphics, automatic scaling, or the 540p cap for slow machines. Training, graphics targets and audio should be evaluated independently on the intended laptop.

## Project guide

- [Player guide and demonstration](docs/PLAYER.md)
- [Architecture](ARCHITECTURE.md) and [API reference](docs/API.md)
- [Model evaluation](docs/MODELS.md) and [interview notes](docs/PORTFOLIO.md)
- [Tests](TESTING.md), [performance and storage](PERFORMANCE.md), and [assets](ASSET_CREDITS.md)
- [Phase log, limitations and verification checklist](DEVELOPMENT_PROGRESS.md)

The project is a playable local build. The city is a compact fictional district with eight named zones. The artwork is procedural and stylized. See the phase log for the remaining differences from the larger design brief.
