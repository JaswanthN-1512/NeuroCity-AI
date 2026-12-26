# Verification report

## Reproduce

From the project root in PowerShell, install the selected environment per README. These steps keep the browser acceptance run separate from the player database.

```powershell
.\.venv\Scripts\python.exe -m pytest backend -q
Set-Location frontend
npm.cmd test
npm.cmd run build
Set-Location ..
.\.venv\Scripts\python.exe -m pip install playwright
.\.venv\Scripts\python.exe -m playwright install chromium
$env:CITY_DB = 'sqlite:///acceptance.db'
.\.venv\Scripts\python.exe -m uvicorn app.main:app --app-dir backend --port 8765
```

In a second PowerShell terminal run the browser test. This runner starts new games and writes Slot 1, so use the isolated server above.

```powershell
.\.venv\Scripts\python.exe scripts\playtest.py
```

The script uses an installed chromium executable if found or Playwright's browser otherwise. It sets a 540p internal cap with scaling, uses a 1280 × 720 viewport, and saves screenshots. Stop the test server before returning to the player profile. In that shell, clear the override with `Remove-Item Env:CITY_DB`.

## Results in the development environment

- Pytest exercises FastAPI health and OpenAPI, WebSocket state and pings, route equivalence and disconnection, left-hand offsets, emergency clearance, pause, timeout, duplicate actions, stale revisions, unsupported commands, agent overrides, snapshot round trips, corruption rejection, construction, undo/redo, spawn separation, model fallback and all ten scenarios. The complete scenario sweep uses fixed seeds and Beginner difficulty.
- Vitest with React Testing Library exercises identity, time formatting, the HUD and route card, the menu, saved preferences, angle interpolation, road sampling and the deadline screen.
- The production Chromium run passed. It opened Traffic, selected Adaptive, held a phase, restored automatic control, issued “Set the time to 6 PM”, saved and loaded a slot, dispatched at 4× speed, checked success, restarted and held D2 east–west to force a deadline failure. It also added and undid a sandbox road, read Performance, resized to 820 × 600, opened the map and cycled/reset the camera. Some setup operations use REST. The UI checks do not constitute an exhaustive camera or collision test.
- Verified a learned forecast response with the AI environment. Retrain with the pinned AI dependency set and compare the output with trained_models/metrics.json. The compact install uses the deterministic fallback.
- Earlier runs revealed a missing icon import, CPU-heavy backdrop filters, an incorrect dropdown selector, timing differences around undo, and truncation on the deadline screen. These were corrected before the passing production browser run. Upstream Starlette/AnyIO and optional LangGraph deprecation warnings remain.

## Additional checks to run

- Test Windows installation and graphics performance on the requested laptop. Compare all three presets and control latency during long sessions.
- Check audible mix and optional browser speech permissions. Verify the optional model adapter against the specific local model installed.
- Exercise arbitrary combinations of simultaneous fires and police calls, dense turns, build and load cycles, tab suspension, WebGL context loss and browser recovery. Cover every mission on the three harder difficulty levels. Verify vehicle body clearance using oriented collision shapes on more seeds.
- Test the flyover and roundabout in a browser with active traffic. The automated road-variant test checks graph topology and placement only. The browser test covers the ordinary road extension and undo.

Both the optional-library environment and a separately installed compact environment passed **24 backend tests**. The regular and clean npm installations built the production client and passed **six frontend tests** each. The centre-proximity check is a coarse regression on the default rescue, with no general guarantee of collision-free motion.
