"""10 Hz traffic integrator. Longitudinal queues are indexed by directed
lane. Junctions use a conservative single conflict-zone reservation."""

import math
from collections import defaultdict
from .roads import at, measure

LENGTH = {
    "Bus": 9,
    "Truck": 7,
    "Ambulance": 5.6,
    "Fire engine": 7,
    "Motorcycle": 2.1,
    "Auto": 2.8,
    "Van": 5,
    "SUV": 4.6,
    "Police": 4.4,
    "Sedan": 4.3,
    "Hatchback": 3.8,
}
EMERGENCY = ["Ambulance", "Fire engine", "Police"]
NORMAL = [
    "Sedan",
    "Auto",
    "Hatchback",
    "Bus",
    "Motorcycle",
    "SUV",
    "Van",
    "Truck",
    "Sedan",
    "Hatchback",
    "SUV",
    "Auto",
]
DT = 0.1


def make_signal(i):
    return dict(
        axis="EW" if i % 2 else "NS",
        phase="green",
        elapsed=0,
        manual="Auto",
        duration=12,
        queues={"NS": 0, "EW": 0},
    )


def change(sig, priority, mode, occupied, dt=DT):
    """Every switch passes yellow, all red and (when scheduled) walk."""
    sig["elapsed"] += dt
    t = sig["elapsed"]
    axis = sig["axis"]
    cross = "NS" if axis == "EW" else "EW"
    manual = sig["manual"]
    q = sig["queues"]
    duration = 12 if mode == "Fixed" else max(5, min(24, 8 + q[axis] * 2 - q[cross]))
    if mode == "AI":
        duration = max(4, min(23, 6 + q[axis] * 2.4 - 1.7 * q[cross]))
    sig["duration"] = round(duration, 1)

    def phase(name):
        sig.update(phase=name, elapsed=0)

    requested = manual if manual != "Auto" else priority
    match sig["phase"]:
        case "green":
            if (requested == cross and t >= 2) or (not requested and t >= duration):
                phase("yellow")
        case "yellow":
            if t >= 2:
                phase("clear")
        case "clear":
            if t >= 1 and not occupied:
                if not requested and axis == "EW":
                    phase("walk")
                else:
                    sig["axis"] = requested or cross
                    phase("green")
        case "walk":
            if t >= 10:
                sig["side"] = -sig.get("side", 1)
                sig["axis"] = requested or cross
                phase("green")


def new_car(game, path, kind, distance, lane=0, unit=False):
    g = game.net
    a, b = path[:2]
    r = g.road(a, b)
    side = 1.85 + lane * 3.53
    x, z, yaw = at(g.points(a, b), distance, side)
    if any(
        math.hypot(x - v["x"], z - v["z"])
        < (LENGTH[kind] + LENGTH[v["type"]]) * 0.5 + 0.95
        for v in game.cars
    ):
        return
    game.serial += 1
    car = dict(
        id=game.serial,
        type=kind,
        path=path,
        lane=lane,
        d=distance,
        side=side,
        x=x,
        z=z,
        yaw=yaw,
        speed=0.0,
        top=r["speed"] + game.rng.uniform(-1, 3),
        wait=0.0,
        age=0.0,
        stuck=0.0,
        brake=True,
        unit=unit,
        state="Standby" if unit else "Moving",
        turn=None,
        travel=0.0,
        arrived=False,
    )
    game.cars.append(car)
    return car


def spawn(game, kind=None):
    n = game.net
    for _ in range(35):
        a, b = game.rng.choice(list(n.graph.edges))
        r = n.road(a, b)
        if "H" in (a, b) or r["id"] in n.closed or r["length"] < 32:
            continue
        dest = game.rng.choice(list(n.nodes))
        if dest in [a, b, "H"]:
            continue
        path = n.paths(b, dest)
        if not path or path[0][1] == a:
            continue
        car = new_car(
            game,
            [a] + path[0],
            kind or game.rng.choice(game.fleet),
            game.rng.uniform(12, r["length"] - 14),
            game.rng.randrange(r["lanes"]),
        )
        if car:
            return car


def junction_path(g, v, lane):
    a, b, c = v["path"][:3]
    p1 = g.nodes[b]
    x, z, yaw = at(g.points(a, b), g.road(a, b)["length"] - 10, v["side"])
    X, Z, angle = at(g.points(b, c), 10, 1.85 + 3.53 * lane)
    if b in g.circles:
        # Sweep clockwise around the central island (XZ is east/south).
        alpha = math.atan2(z - p1[1], x - p1[0])
        arc = (math.atan2(Z - p1[1], X - p1[0]) - alpha) % (2 * math.pi)
        pts = (
            [[x, z]]
            + [
                [
                    p1[0] + 6.2 * math.cos(alpha + arc * i / 24),
                    p1[1] + 6.2 * math.sin(alpha + arc * i / 24),
                ]
                for i in range(1, 24)
            ]
            + [[X, Z]]
        )
        return dict(pts=pts, length=measure(pts), d=0, lane=lane)
    pts = []
    for i in range(17):
        t = i / 16
        u = 1 - t
        pts.append(
            [
                u**3 * m
                + 3 * u * u * t * (m - 6 * trig(yaw))
                + 3 * u * t * t * (n + 6 * trig(angle))
                + t**3 * n
                for m, n, trig in [(x, X, math.sin), (z, Z, math.cos)]
            ]
        )
    return dict(pts=pts, length=measure(pts), d=0, lane=lane)


def update_traffic(game):
    n = game.net
    lanes = defaultdict(list)
    reserved = set()
    request = {}
    loads = defaultdict(int)
    for s in game.signals.values():
        s["queues"] = {"NS": 0, "EW": 0}
    for v in game.cars:
        if v["arrived"]:
            continue
        a, b = v["path"][:2]
        r = n.road(a, b)
        loads[r["id"]] += 1
        if v["turn"]:
            reserved.add(b)
            continue
        lanes[(a, b, v["lane"])].append(v)
        if v["speed"] < 1:
            game.signals[b]["queues"][r["axis"]] += 1
        if v["unit"] and game.priority and r["length"] - v["d"] < 55:
            request.setdefault(b, r["axis"])
    n.load = {k: cnt / n.roads[k]["capacity"] for k, cnt in loads.items()}
    for key, s in game.signals.items():
        change(s, request.get(key), game.policy, key in reserved)
    lead = {}
    for group in lanes.values():
        group.sort(key=lambda v: -v["d"])
        for front, back in zip(group, group[1:]):
            lead[back["id"]] = front
    done = []
    for v in game.cars:
        if v["arrived"] or (v["unit"] and game.status != "running"):
            continue
        v["age"] += DT
        path = v["path"]
        a, b = path[:2]
        r = n.road(a, b)
        s = game.signals[b]
        size = LENGTH[v["type"]]
        speed = (
            min(v["top"], r["speed"])
            * (1.2 if r["id"] in n.upgrades else 1)
            * game.factor
        )
        if v["unit"]:
            speed = (13 if game.priority else 8) * game.factor
        if v["turn"]:
            tr = v["turn"]
            v["speed"] = min(7.2, v["speed"] + 0.34)
            delta = min(tr["length"] - tr["d"], v["speed"] * DT)
            tr["d"] += delta
            v["travel"] += delta
            v["x"], v["z"], v["yaw"] = at(tr["pts"], tr["d"])
            v["state"] = "Crossing"
            v["brake"] = False
            if tr["d"] >= tr["length"] - 0.0001:
                v.update(
                    path=path[1:],
                    lane=tr["lane"],
                    d=10,
                    side=1.85 + 3.53 * tr["lane"],
                    turn=None,
                )
                game.crossings += 1
            continue
        if len(path) > 2 and n.road(b, path[2])["id"] in n.closed:
            reroute = n.paths(b, path[-1])
            if reroute:
                path = v["path"] = [a] + reroute[0]
                if v["unit"]:
                    game.route_version += 1
        obstacle = 999
        front = lead.get(v["id"])
        # If an ambulance approaches, reserve an empty outer lane before
        # changing the visual lateral offset progressively.
        if not v["unit"] and game.priority and v["lane"] == 0 and r["lanes"] == 2:
            for u in game.units():
                if (
                    u["path"][:2] == [a, b]
                    and 0 < v["d"] - u["d"] < 34
                    and r["length"] - v["d"] > 18
                ):
                    if all(abs(o["d"] - v["d"]) > 13 for o in lanes[a, b, 1]):
                        lanes[a, b, 1].append(v)
                        v["lane"] = 1
                        break
        v["side"] += max(-0.19, min(0.19, 1.85 + 3.53 * v["lane"] - v["side"]))
        if front:
            obstacle = max(
                0, front["d"] - v["d"] - (size + LENGTH[front["type"]]) / 2 - 1.35
            )
        distance = r["length"] - v["d"]
        final = len(path) == 2
        stop = distance - (3 if final else 10)
        if not final:
            c = path[2]
            out = n.road(b, c)
            lane = min(out["lanes"] - 1, v["lane"])
            allowed = (
                s["phase"] == "green" and s["axis"] == r["axis"] and b not in reserved
            )
            free = all(
                u["d"] > 12 + (size + LENGTH[u["type"]]) / 2 for u in lanes[b, c, lane]
            )
            if (
                allowed
                and free
                and out["id"] not in n.closed
                and stop <= 0.08
                and obstacle > 0.1
            ):
                v["turn"] = junction_path(n, v, lane)
                reserved.add(b)
                continue
        gap = max(0, min(obstacle, stop))
        target = min(speed, math.sqrt(8 * gap), gap * 3.2)
        v["brake"] = target < v["speed"] - 0.1 or target < 0.8
        v["speed"] = max(0, v["speed"] + max(-0.68, min(0.32, target - v["speed"])))
        delta = min(gap, v["speed"] * DT)
        v["d"] += delta
        v["travel"] += delta
        if delta < 0.05:
            v["wait"] += DT
            v["stuck"] += DT
            v["state"] = "Queued"
        else:
            v["stuck"] = 0
            v["state"] = "Moving"
        v["x"], v["z"], v["yaw"] = at(n.points(a, b), v["d"], v["side"])
        if final and stop < 0.09:
            if v["unit"]:
                v.update(arrived=True, speed=0, state="Arrived")
            else:
                done.append(v)
                game.journeys += 1
                game.travel_time += v["age"]
        elif v["stuck"] > 65 and not v["unit"] and s["manual"] == "Auto":
            done.append(v)
            game.recovered += 1
    for v in done:
        game.cars.remove(v)
    if len(game.cars) < game.density and game.ticks % 7 == 0:
        spawn(game)
