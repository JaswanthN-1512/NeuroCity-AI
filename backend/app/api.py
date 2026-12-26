"""One writer: routes and the simulation loop run on the same event loop."""

from typing import Any, Literal
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field, ConfigDict, ValidationError
from collections import OrderedDict
from .simulation import Game, WEATHER
from . import storage, missions, agents, predict, construction
from .traffic import spawn, NORMAL, EMERGENCY, new_car


class Command(BaseModel):
    model_config = ConfigDict(extra="forbid")
    action: str = Field("", max_length=32)
    value: Any = None
    key: str = Field("", max_length=32)
    revision: int | None = None
    uid: str = Field("", max_length=80)


class Journey(BaseModel):
    start: str
    end: str
    algorithm: Literal["astar", "dijkstra"] = "astar"


class Settings(BaseModel):
    mode: Literal[
        "Emergency",
        "Free Exploration",
        "City Management",
        "Traffic Management",
        "AI Autopilot",
        "Challenge",
        "Sandbox",
    ] = "Emergency"
    difficulty: Literal["Beginner", "Intermediate", "Advanced", "Expert"] = "Beginner"
    mission: int = Field(1, ge=1, le=10)
    seed: int = Field(42, ge=1, le=9999999)


def change_game(host, g):
    g.version = host.game.version
    g.map_version = host.game.map_version + int(
        g.seed != host.game.seed or g.additions != host.game.additions
    )
    g.profile = storage.profile()
    host.game = g


def apply(host, c: Command):
    g = host.game
    v, k = c.value, c.key
    if (
        c.action in ["pause", "closure", "autopilot", "priority", "transit", "economy"]
        and type(v) != bool
    ):
        raise ValueError("Expected a toggle value.")
    if c.action in ("policy", "priority", "signal", "economy") and g.autopilot:
        tool = {"policy": "optimize", "signal": "optimize"}.get(c.action, c.action)
        if tool not in g.overrides:
            g.overrides.append(tool)
    message = ""
    match c.action:
        case "dispatch" | "intervene":
            message = missions.intervene(g)
        case "start" if g.status == "ready":
            g.initial_crossings = g.crossings
            g.dispatch(False)
        case "priority":
            g.priority = v
        case "pause":
            g.paused = v
        case "resume":
            g.paused = False
        case "speed" if v in [1, 2, 4]:
            g.speed = int(v)
        case "time" if 0 <= float(v) < 1440:
            g.minute = float(v)
        case "weather" if v in WEATHER:
            g.weather = v
        case "policy" if v in ["Fixed", "Adaptive", "AI"]:
            g.policy = v
        case "signal" if k in g.signals and v in ["Auto", "NS", "EW"]:
            g.signals[k]["manual"] = v
        case "route":
            g.choose(int(v))
            g.decisions += 1
            message = "Updated response route"
        case "closure" if k in g.net.roads:
            if v:
                g.net.closed.add(k)
            else:
                g.net.closed.discard(k)
            message = "Closed to new traffic" if v else "Road reopened"
        case "restart":
            change_game(host, Game(g.seed, g.mission, g.mode, g.difficulty))
        case "new":
            cfg = Settings.model_validate(v or {})
            if cfg.mode == "Challenge" and cfg.mission > g.profile["unlocked"]:
                raise ValueError("Complete the previous challenge first.")
            change_game(host, Game(cfg.seed, cfg.mission, cfg.mode, cfg.difficulty))
        case "save":
            return storage.save(g, k)
        case "load":
            restored = storage.load(k)
            if k != "Recovery":
                storage.save(g, "Recovery")
            change_game(host, restored)
            message = f"Loaded {k}"
        case "delete" if v == "confirm":
            storage.remove(k)
            message = "Save deleted"
        case "autopilot":
            g.autopilot = v
            g.overrides = []
            message = "Autopilot active" if v else "Manual control restored"
        case "transit":
            g.transit = v
            g.fleet = NORMAL + ["Bus"] * 4 if v else [n for n in NORMAL if n != "Bus"]
            message = "Bus frequency increased" if v else "New bus departures suspended"
        case "economy":
            g.economy = v
        case "upgrade" if (
            k in g.net.roads and k not in g.net.upgrades and g.budget >= 300
        ):
            g.net.upgrades.add(k)
            g.budget -= 300
            message = "Road upgraded · +20% speed limit"
        case "build" | "remove" | "undo" | "redo":
            construction.edit(g, c.action, v)
            message = "Map updated"
        case "spawn" if v in NORMAL and len(g.cars) < 100:
            vehicle = spawn(g, v)
            if not vehicle:
                raise ValueError("No safe spawn available.")
            g.density = max(g.density, len(g.cars))
            message = f"{v} #{vehicle['id']} deployed"
        case "despawn":
            car = next(
                (car for car in g.cars if car["id"] == int(v) and not car["unit"]), None
            )
            if not car:
                raise ValueError("Select a civilian vehicle.")
            g.cars.remove(car)
            g.density = len(g.cars)
        case "density" if 10 <= int(v) <= 100:
            g.density = int(v)
            if g.density < len(g.cars):
                keep = sorted(
                    g.cars,
                    key=lambda car: (not car["unit"], car["x"] ** 2 + car["z"] ** 2),
                )
                g.cars = keep[: g.density]
        case "people" if 0 <= int(v) <= 40:
            g.people = int(v)
        case "incident" if (
            v in EMERGENCY
            and k in g.net.nodes
            and len(g.units()) < 5
            and len(g.cars) < 100
        ):
            if g.mode in ["Emergency", "Challenge"]:
                raise ValueError(
                    "Create new incidents in a management or sandbox session."
                )
            for a in ["C1", "B4", "A2", "D0", "A0", "C5"]:
                path = g.net.paths(a, k)
                if path and len(path[0]) > 1 and new_car(g, path[0], v, 14, unit=True):
                    break
            else:
                raise ValueError("No safe route from a depot.")
            g.status = "running"
            g.limit = 240
            g.elapsed = 0
            g.goal = "rescue"
            g.objective = "Respond to city incidents"
            g.title = "City response"
            g.priority = True
            message = f"{v} dispatched to {k}"
        case "resolve":
            if g.mode in ("Emergency", "Challenge") or any(
                not v["arrived"] for v in g.units()
            ):
                raise ValueError("Wait for all dispatched units to arrive.")
            g.cars = [v for v in g.cars if not v["unit"]]
            g.status = "free"
        case _:
            raise ValueError(
                "Unavailable action. Check the value, active mode and remaining funds."
            )
    return dict(ok=True, message=message)


def install(app, host):
    api = APIRouter(prefix="/api")
    cache = OrderedDict()

    @api.get("/config")
    async def config():
        return dict(
            weather=list(WEATHER),
            modes=missions.MODES,
            difficulties=missions.DIFFICULTY,
        )

    @api.get("/performance")
    async def performance():
        return dict(
            tickMs=host.tick_ms, clients=host.clients, vehicles=len(host.game.cars)
        )

    @api.get("/city")
    async def city():
        return host.game.city()

    @api.get("/city/districts")
    async def districts():
        return host.game.city()["districts"]

    @api.get("/city/buildings")
    async def buildings():
        return [dict(name="City General Hospital", end=[32, -167])] + [
            a for a in host.game.additions if a["kind"] == "building"
        ]

    @api.get("/city/roads")
    async def roads():
        g = host.game
        return [
            dict(
                **r,
                load=g.net.load.get(k, 0),
                closed=k in g.net.closed,
                travelTime=g.net.cost(r["a"], r["b"]),
            )
            for k, r in g.net.roads.items()
        ]

    @api.get("/navigation/alternatives")
    async def alternatives():
        return host.game.routes()

    @api.post("/navigation/alternatives")
    @api.post("/navigation/route")
    @api.post("/navigation/recalculate")
    async def calculate(j: Journey):
        n = host.game.net
        paths = n.paths(j.start, j.end, 1, j.algorithm)
        if not paths:
            raise HTTPException(404, "Destination unreachable")
        return dict(path=paths[0], alternatives=n.paths(j.start, j.end, 3)[1:])

    @api.get("/traffic")
    @api.get("/traffic/congestion")
    async def traffic():
        return dict(**host.game.metrics(), loads=host.game.net.load)

    @api.get("/traffic/signals")
    async def signals():
        return host.game.signals

    @api.get("/vehicles")
    async def vehicles():
        return host.game.cars

    @api.get("/vehicles/{vehicle_id}")
    async def vehicle(vehicle_id: int):
        for v in host.game.cars:
            if v["id"] == vehicle_id:
                return v
        raise HTTPException(404, "Vehicle not found")

    @api.get("/emergencies")
    async def emergencies():
        return host.game.units()

    @api.get("/missions")
    async def catalogue():
        return missions.catalogue()

    @api.get("/missions/current")
    async def current():
        return host.game.snapshot()

    @api.get("/missions/results")
    @api.get("/analytics/emergency")
    @api.get("/analytics/missions")
    async def results():
        return storage.results()

    @api.get("/game/saves")
    async def saves():
        return storage.slots()

    @api.get("/ai/agents")
    @api.post("/ai/recommendations")
    async def agents_status():
        return agents.proposals(host.game)

    @api.get("/ai/history")
    async def history():
        return storage.recent("agent")

    @api.get("/analytics/traffic")
    async def analytics():
        return host.game.history

    @api.get("/analytics/performance")
    async def analytics_history():
        return storage.recent("traffic")

    @api.get("/ml/metrics")
    async def scores():
        return predict.metrics()

    @api.post("/ml/predict-congestion")
    @api.post("/ml/predict-travel-time")
    def forecast(c: Command):
        g = host.game
        if c.key not in g.net.roads:
            raise HTTPException(404, "Unknown road.")
        data = predict.predict(g, c.key)
        storage.event("prediction", data)
        return data

    async def execute(c: Command):
        if c.uid and c.uid in cache:
            return cache[c.uid]
        if c.revision is not None and c.revision != host.game.version:
            raise HTTPException(409, "State changed. Refresh and retry.")
        try:
            if c.action == "assistant":
                revision = host.game.version
                proposal = (
                    await agents.interpret(c.value)
                    if isinstance(c.value, str)
                    else agents.Tool.model_validate(c.value)
                )
                if revision != host.game.version:
                    raise HTTPException(409, "City changed while interpreting command.")
                data = agents.execute(host.game, proposal)
                storage.event("agent", host.game.logs[-1])
            else:
                data = apply(host, c)
            host.game.version += 1
            if c.uid:
                cache[c.uid] = data
                if len(cache) > 128:
                    cache.popitem(last=False)
            return data
        except ValidationError as e:
            raise HTTPException(422, e.errors()[0]["msg"]) from e
        except (TypeError, ValueError, KeyError, IndexError, OverflowError) as e:
            raise HTTPException(422, str(e)) from e

    api.add_api_route("/command", execute, methods=["POST"])

    def bind(path, action):
        async def handle(c: Command = Command()):
            value = c.value
            if path == "game/pause":
                value = True
            if path == "traffic/optimize":
                value = "AI"
            return await execute(
                c.model_copy(update=dict(action=action or c.action, value=value))
            )

        api.add_api_route(
            "/" + path, handle, methods=["POST"], name=path.replace("/", "_")
        )

    for path, action in {
        "city/generate": "new",
        "city/update": "",
        "traffic/optimize": "policy",
        "traffic/signals/update": "signal",
        "traffic/road-closure": "closure",
        "vehicles/spawn": "spawn",
        "vehicles/remove": "despawn",
        "emergency/create": "incident",
        "emergency/dispatch": "dispatch",
        "emergency/resolve": "resolve",
        "missions/start": "new",
        "missions/restart": "restart",
        "game/new": "new",
        "game/save": "save",
        "game/load": "load",
        "game/pause": "pause",
        "game/resume": "resume",
        "game/speed": "speed",
        "ai/command": "assistant",
        "ai/autopilot": "autopilot",
    }.items():
        bind(path, action)
    app.include_router(api)
