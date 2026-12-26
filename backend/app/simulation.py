"""In-memory single-writer game. All durations are simulated seconds."""

import random, math
from . import missions
from .roads import Network, measure, DISTRICTS
from .traffic import NORMAL, DT, make_signal, update_traffic, new_car, spawn

WEATHER = {
    "Clear": 1.0,
    "Cloudy": 0.96,
    "Light rain": 0.83,
    "Heavy rain": 0.61,
    "Fog": 0.65,
}


class Game:
    def __init__(self, seed=42, mission=1, mode="Emergency", difficulty="Beginner"):
        self.seed = seed
        self.rng = random.Random(seed)
        self.net = Network()
        self.signals = {k: make_signal(i) for i, k in enumerate(self.net.nodes)}
        self.signals["D2"].update(axis="EW", elapsed=0)
        self.minute = 1065
        self.weather = "Light rain"
        self.policy = "Fixed"
        self.ticks = 0
        self.paused = False
        self.speed = 1
        self.serial = 0
        self.priority = False
        self.fleet = NORMAL.copy()
        self.density = 60
        self.people = 13
        self.journeys = self.crossings = self.travel_time = self.recovered = 0
        self.elapsed = 0
        self.limit = 180
        self.status = "ready"
        self.score = 0
        self.mode = mode
        self.mission = mission
        self.route_version = 1
        self.difficulty = difficulty
        self.profile = dict(xp=0, unlocked=1, badges=[])
        self.undo = []
        self.redo = []
        self.logs = []
        self.version = 0
        self.map_version = 0
        self.overrides = []
        self.economy = False
        self.transit = True
        self.advisory = []
        self.cars = []
        self.additions = []
        self.history = []
        self.autopilot = False
        self.setup()
        missions.init(self)

    @property
    def factor(self):
        return WEATHER[self.weather]

    def units(self):
        return [v for v in self.cars if v["unit"]]

    def setup(self):
        new_car(self, ["D1"] + self.net.paths("D2", "H")[0], "Ambulance", 56, unit=True)
        # Seed queues on all four approaches without overlapping spawns.
        for a, b, c, lane, types in [
            ("D1", "D2", "D3", 1, ["Auto", "SUV", "Bus", "Sedan", "Hatchback"]),
            ("D1", "D2", "D3", 0, ["Sedan", "Hatchback", "Van", "SUV"]),
            ("D3", "D2", "D1", 0, ["Hatchback", "Auto", "Sedan", "Van"]),
            ("D3", "D2", "D1", 1, ["Bus", "SUV", "Motorcycle", "Sedan"]),
            ("C2", "D2", "E2", 0, ["Auto", "SUV", "Bus", "Van", "Auto"]),
            ("C2", "D2", "E2", 1, ["Hatchback", "Sedan", "SUV", "Sedan"]),
            ("E2", "D2", "C2", 0, ["Auto", "Sedan", "Bus"]),
            ("E2", "D2", "C2", 1, ["SUV", "Hatchback", "Van"]),
            ("D2", "D3", "D4", 1, ["Bus", "Auto", "Sedan", "SUV"]),
            ("D2", "D3", "D4", 0, ["SUV", "Hatchback", "Sedan"]),
            ("D2", "D1", "D0", 1, ["Bus", "Sedan", "Auto"]),
            ("D2", "D1", "D0", 0, ["Sedan", "Auto", "SUV"]),
        ]:
            d = (
                self.net.road(a, b)["length"]
                - 12
                - (10 if a == "D1" and not lane else 0)
            )
            for kind in types:
                new_car(self, [a, b, c], kind, d, lane)
                d -= 9 if kind == "Bus" else 6.6
        for _ in range(self.density - len(self.cars)):
            spawn(self)

    def routes(self):
        units = [v for v in self.units() if not v["arrived"]]
        if not units:
            return []
        v = units[0]
        a, b, *_ = v["path"]
        options = self.net.paths(b, v["path"][-1], 3)
        return [
            dict(
                path=[a] + p,
                seconds=round(
                    (
                        sum(self.net.cost(x, y) for x, y in zip(p, p[1:]))
                        + (self.net.road(a, b)["length"] - v["d"]) / 13
                    )
                    / self.factor,
                    1,
                ),
            )
            for p in options
        ]

    def choose(self, index):
        v = next((u for u in self.units() if not u["arrived"]), None)
        choices = self.routes()
        if not v or not 0 <= index < len(choices) or v["turn"]:
            raise ValueError("No available route at this point.")
        v["path"] = choices[index]["path"]
        self.route_version += 1

    def dispatch(self, priority=True):
        if self.status == "ready":
            self.status = "running"
        self.priority = priority

    def metrics(self):
        cars = [v for v in self.cars if not v["unit"]]
        total = max(1, len(cars))
        q = sum(v["speed"] < 1 for v in cars)
        return dict(
            speed=round(sum(v["speed"] for v in cars) / total * 3.6, 1),
            waiting=round(sum(v["wait"] for v in cars) / total, 1),
            stopped=q,
            congestion=round(100 * q / total),
            journeys=self.journeys,
            throughput=self.crossings,
            travel=round(self.travel_time / max(1, self.journeys), 1),
            recovered=self.recovered,
        )

    def step(self):
        if self.paused or self.status in ["success", "failed"]:
            return
        for _ in range(self.speed):
            self.ticks += 1
            if self.status != "ready":
                self.minute = (self.minute + 0.006) % 1440
            update_traffic(self)
            if self.ticks % 20 == 0:
                self.history = (
                    self.history
                    + [dict(t=self.ticks / 10, policy=self.policy, **self.metrics())]
                )[-180:]
            if self.status == "running":
                self.elapsed += DT
                missions.evaluate(self)
                if self.status != "running":
                    break

    def city(self):
        return dict(
            seed=self.seed,
            roads=list(self.net.roads.values()),
            nodes=self.net.nodes,
            additions=self.additions,
            districts=DISTRICTS,
        )

    def snapshot(self):
        units = self.units()
        routes = []
        for v in units:
            pts = self.net.guidance(v["path"])
            if pts and not v["arrived"]:
                # Clip guidance to the ambulance's actual progress along its first edge.
                n = 0
                d = v["d"]
                while n + 1 < len(pts) and d > math.dist(pts[n], pts[n + 1]):
                    d -= math.dist(pts[n], pts[n + 1])
                    n += 1
                routes.append([[v["x"], v["z"]]] + pts[n + 1 :])
        return dict(
            **self.profile,
            version=self.version,
            mapVersion=self.map_version,
            goal=self.goal,
            title=self.title,
            objective=self.objective,
            prompt=self.prompt,
            progress=self.progress,
            stars=self.stars,
            outcome=self.outcome,
            difficulty=self.difficulty,
            budget=self.budget,
            faults=self.faults,
            upgrades=list(self.net.upgrades),
            transit=self.transit,
            economy=self.economy,
            logs=self.logs[-8:],
            canUndo=bool(self.undo),
            canRedo=bool(self.redo),
            ticks=self.ticks,
            minute=self.minute,
            weather=self.weather,
            mode=self.mode,
            status=self.status,
            priority=self.priority,
            speed=self.speed,
            paused=self.paused,
            mission=self.mission,
            score=self.score,
            elapsed=self.elapsed,
            limit=self.limit,
            cars=[
                {
                    k: round(v[k], 3) if type(v[k]) == float else v[k]
                    for k in (
                        "id",
                        "type",
                        "x",
                        "z",
                        "yaw",
                        "d",
                        "speed",
                        "state",
                        "brake",
                        "unit",
                        "travel",
                        "path",
                        "arrived",
                    )
                }
                for v in self.cars
            ],
            signals={
                k: dict(
                    {
                        a: s[a]
                        for a in ("axis", "phase", "manual", "duration", "queues")
                    },
                    walk=round(s["elapsed"], 2) if s["phase"] == "walk" else 0,
                    side=s.get("side", 1),
                )
                for k, s in self.signals.items()
            },
            routes=routes,
            metrics=self.metrics(),
            policy=self.policy,
            autopilot=self.autopilot,
            people=self.people,
            density=self.density,
            closed=list(self.net.closed),
            loads=self.net.load,
            remaining=round(sum(map(measure, routes))),
        )
