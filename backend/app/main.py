"""ASGI entry point. Run one Uvicorn worker for the local game."""

import asyncio
import logging
import time
from contextlib import asynccontextmanager, suppress
from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.middleware.gzip import GZipMiddleware
from .db import ROOT
from .api import install, Game
from . import agents, storage


class Host:
    clients = 0
    tick_ms = 0.0

    def __init__(self):
        self.game = Game()
        self.game.profile = storage.profile()

    def tick(self):
        g = self.game
        previous = g.status
        before = g.ticks
        g.step()
        if before == g.ticks:
            return
        if g.ticks // 20 != before // 20:
            count = g.version
            agents.coordinate(g)
            if g.version != count:
                storage.event("agent", g.logs[-1])
        if g.ticks // 100 != before // 100:
            storage.event(
                "traffic",
                dict(tick=g.ticks, seed=g.seed, policy=g.policy, **g.metrics()),
            )
        if previous == "running" and g.status in ["success", "failed"]:
            storage.record(g)
            g.profile = storage.profile()
            storage.save(g, "Auto")
        elif g.status != "ready" and g.ticks // 450 != before // 450:
            storage.save(g, "Auto")

    async def run(self):
        deadline = time.monotonic()
        while True:
            if self.clients:
                start = time.perf_counter()
                try:
                    self.tick()
                except Exception:
                    logging.exception("Simulation paused to protect state")
                    self.game.paused = True
                self.tick_ms = (time.perf_counter() - start) * 1000
            deadline = max(deadline + 0.1, time.monotonic())
            await asyncio.sleep(deadline - time.monotonic())


host = Host()


@asynccontextmanager
async def lifespan(app: FastAPI):
    task = asyncio.create_task(host.run())
    try:
        yield
    finally:
        task.cancel()
        with suppress(asyncio.CancelledError):
            await task


app = FastAPI(title="NeuroCity AI", lifespan=lifespan)
app.add_middleware(GZipMiddleware, minimum_size=2048, compresslevel=4)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_methods=["GET", "POST", "DELETE"],
    allow_headers=["Content-Type"],
)


@app.get("/api/health")
async def health():
    return {"status": "ok", "tickHz": 10}


@app.websocket("/ws/simulation")
async def stream(ws: WebSocket):
    await ws.accept()
    host.clients += 1
    try:
        while True:
            await ws.send_json(
                dict(host.game.snapshot(), tickMs=round(host.tick_ms, 3))
            )
            try:
                data = await asyncio.wait_for(ws.receive_json(), 0.1)
                if isinstance(data, dict) and isinstance(
                    data.get("ping"), (int, float)
                ):
                    await ws.send_json(dict(pong=data["ping"]))
            except asyncio.TimeoutError:
                pass
    except (WebSocketDisconnect, OSError):
        pass
    finally:
        host.clients -= 1


install(app, host)
dist = ROOT / "frontend" / "dist"
if dist.exists():
    app.mount("/", StaticFiles(directory=dist, html=True))
