"""Scenario rules shared by manual play, challenges and autopilot."""

from .traffic import new_car, spawn

DIFFICULTY = {"Beginner": 1.0, "Intermediate": 0.8, "Advanced": 0.58, "Expert": 0.4}
MODES = [
    "Emergency",
    "Free Exploration",
    "City Management",
    "Traffic Management",
    "AI Autopilot",
    "Challenge",
    "Sandbox",
]
MISSIONS = [
    (
        "Save the Golden Hour",
        "Clear the hospital route",
        "rescue",
        "Reroute Traffic",
        180,
        1065,
        "Light rain",
    ),
    (
        "Rush Hour Rescue",
        "Keep queues below 58% for 6 s",
        "flow",
        "Optimize Signals",
        120,
        515,
        "Clear",
    ),
    (
        "Fire Emergency",
        "Reach the seafront fire",
        "rescue",
        "Dispatch Fire Engine",
        155,
        1190,
        "Cloudy",
    ),
    (
        "Road Accident",
        "Clear the crash on Marina Drive",
        "crash",
        "Dispatch Police",
        145,
        790,
        "Clear",
    ),
    (
        "City Power Failure",
        "Restore three signal circuits",
        "power",
        "Restore Power",
        90,
        1260,
        "Cloudy",
    ),
    (
        "Monsoon Challenge",
        "Keep queues below 58% for 12 s",
        "flow",
        "Optimize Signals",
        165,
        995,
        "Heavy rain",
    ),
    (
        "Highway Blockage",
        "Bypass the closed highway",
        "bypass",
        "Find Detour",
        140,
        640,
        "Fog",
    ),
    (
        "Multiple Emergencies",
        "Coordinate two rescue units",
        "rescue",
        "Dispatch Both",
        190,
        1030,
        "Light rain",
    ),
    (
        "Festival Traffic",
        "Move 38 vehicles across junctions",
        "festival",
        "Optimize Signals",
        120,
        1150,
        "Clear",
    ),
    (
        "Citywide Crisis",
        "Repair power and dispatch three units",
        "crisis",
        "Restore Power",
        210,
        1120,
        "Heavy rain",
    ),
]


def catalogue():
    return [
        dict(
            id=i + 1,
            title=m[0],
            objective=m[1],
            goal=m[2],
            prompt=m[3],
            seconds=m[4],
            weather=m[6],
        )
        for i, m in enumerate(MISSIONS)
    ]


def init(g):
    title, obj, goal, prompt, secs, g.minute, g.weather = MISSIONS[g.mission - 1]
    g.title = title
    g.objective = obj
    g.goal = goal
    g.prompt = prompt
    g.limit = round(secs * DIFFICULTY[g.difficulty])
    g.stars = g.progress = g.decisions = g.flow_seconds = g.initial_crossings = 0
    g.faults = []
    g.outcome = ""
    g.budget = 1200 if g.mode != "Sandbox" else 10000
    if g.mode not in ("Challenge", "Emergency"):
        g.status = "free"
        g.cars = [v for v in g.cars if not v["unit"]]
        g.autopilot = g.mode == "AI Autopilot"
        if g.autopilot:
            g.policy = "Adaptive"
        return
    i = g.mission
    if i in [2, 5, 6, 9]:
        g.cars = g.cars[1:]
    if i in [3, 4, 7]:
        unit = g.cars[0]
        unit["type"] = "Fire engine" if i == 3 else "Police"
        dest = {3: "E3", 4: "D3", 7: "A5"}[i]
        if i == 4:
            g.net.closed.add("D3-D4")
        if i == 7:
            g.net.closed.add("A3-A4")
        unit["path"] = ["D1"] + g.net.paths("D2", dest)[0]
    if i in [5, 10]:
        g.faults = ["D2", "D3", "D4"]
        for node in g.faults:
            g.signals[node]["phase"] = "off"
    if i in [8, 10]:
        for start, end, kind in [("B1", "C4", "Fire engine"), ("A2", "C3", "Police")][
            : 1 if i == 8 else 2
        ]:
            path = g.net.paths(start, end)[0]
            g.cars = [v for v in g.cars if v["path"][:2] != path[:2]]
            if not new_car(g, path, kind, 15, unit=True):
                raise ValueError("No free emergency bay")
    if i in [2, 6, 9]:
        g.density = 74 if i != 9 else 90
        g.people = 38 if i == 9 else 18
        for _ in range(g.density - len(g.cars)):
            spawn(g)


def intervene(g):
    if g.status not in ("ready", "running"):
        raise ValueError("Start a mission first.")
    if g.status == "ready":
        g.initial_crossings = g.crossings
        g.status = "running"
    g.decisions += 1
    if g.faults:
        if g.budget < 100:
            raise ValueError("Insufficient repair funds.")
        g.budget -= 100
        node = g.faults.pop(0)
        g.signals[node].update(phase="clear", elapsed=0)
        if not g.faults and g.goal == "crisis":
            g.prompt = "Dispatch Units"
        return f"{node} restored · {len(g.faults)} offline"
    if g.goal in ("flow", "festival"):
        g.policy = "AI"
        return "Queue-based signal timing enabled"
    if g.goal == "bypass" and not g.units()[0]["turn"]:
        g.choose(0)
    g.priority = True
    return "Emergency corridor requested"


def evaluate(g):
    if g.goal == "flow":
        threshold, need = (58, 6) if g.mission == 2 else (58, 12)
        g.flow_seconds = (
            g.flow_seconds + 0.1 if g.metrics()["congestion"] < threshold else 0
        )
        g.progress = g.flow_seconds / need * 100
    elif g.goal == "festival":
        g.progress = 100 * (g.crossings - g.initial_crossings) / 38
    elif g.goal == "power":
        g.progress = (3 - len(g.faults)) * 100 / 3
    else:
        g.progress = 100 * sum(v["arrived"] for v in g.units()) / max(1, len(g.units()))
        if g.faults:
            g.progress = 0
    if g.progress >= 99.999:
        if g.goal == "crash":
            g.net.closed.discard("D3-D4")
        g.status = "success"
        g.outcome = (
            "All objectives completed."
            if g.mission != 1
            else "The patient reached City General Hospital."
        )
        fraction = max(0, 1 - g.elapsed / g.limit)
        g.stars = 1 + int(fraction > 0.25) + int(fraction > 0.56)
        cost = (
            sum(v["travel"] for v in g.units()) * 0.15
            + max(0, 1200 - g.budget) * 0.15
            + max(0, g.decisions - 1) * 12
        )
        g.score = max(
            100, round(1000 + 900 * fraction - 2 * g.metrics()["congestion"] - cost)
        )
    elif g.elapsed >= g.limit - 1e-6:
        g.status = "failed"
