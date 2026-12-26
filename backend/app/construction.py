"""Grid-aligned extensions on the western and southern development belt."""

import math
from copy import deepcopy
from pydantic import BaseModel, Field
from typing import Literal
from .roads import Network
from .traffic import make_signal


class Plan(BaseModel):
    kind: Literal["building", "road"]
    anchor: str
    direction: Literal["South", "West", "North", "East"]
    type: Literal[
        "Two lane",
        "Four lane",
        "One way",
        "Service",
        "Highway",
        "Divided",
        "Flyover",
        "Roundabout",
    ] = "Two lane"
    name: Literal[
        "Apartments",
        "Mall",
        "IT park",
        "Police station",
        "Fire station",
        "School",
        "Hotel",
    ] = "Apartments"
    floors: int = Field(4, ge=1, le=18)


def rebuild(g, objects):
    n = Network(objects)
    for v in g.cars:
        if any(not n.graph.has_edge(a, b) for a, b in zip(v["path"], v["path"][1:])):
            raise ValueError(
                "Vehicles still use this connection. Close it and let them clear."
            )
    n.closed = g.net.closed & set(n.roads)
    n.upgrades = g.net.upgrades & set(n.roads)
    g.net = n
    g.signals = {k: g.signals.get(k, make_signal(i)) for i, k in enumerate(n.nodes)}
    g.additions = objects
    g.map_version += 1


def edit(g, action, value):
    if g.mode != "Sandbox":
        raise ValueError("Construction is available in Sandbox.")
    current = deepcopy(g.additions)
    if action in ("undo", "redo"):
        source, target = (g.undo, g.redo) if action == "undo" else (g.redo, g.undo)
        if not source:
            raise ValueError("No further edits.")
        rebuild(g, source[-1])
        target.append(current)
        source.pop()
        return
    objects = deepcopy(current)
    if action == "build":
        p = Plan.model_validate(value)
        if p.anchor not in g.net.nodes or len(current) >= 30:
            raise ValueError("Select an available intersection.")
        a = g.net.nodes[p.anchor]
        dx, dz = {"South": (0, 1), "North": (0, -1), "West": (-1, 0), "East": (1, 0)}[
            p.direction
        ]
        d = (150 if p.type == "Flyover" else 54) if p.kind == "road" else 27
        end = [a[0] + dx * d, a[1] + dz * d]
        if (
            end[0] < -310
            or end[0] > 50
            or end[1] > 318
            or (end[0] > -242 and end[1] < 161)
        ):
            raise ValueError("Choose an outward lot on the west or south edge.")

        def dist(q, a, b):
            x, z = b[0] - a[0], b[1] - a[1]
            t = max(
                0,
                min(1, ((q[0] - a[0]) * x + (q[1] - a[1]) * z) / max(1, x * x + z * z)),
            )
            return math.dist(q, [a[0] + x * t, a[1] + z * t])

        for r in g.net.roads.values():
            if p.kind == "road" and any(
                dist(pt, a, end) < 17 and pt != a
                for pt in [r["points"][0], r["points"][-1]]
            ):
                raise ValueError("An existing intersection lies in the way.")
            if dist(end, r["points"][0], r["points"][-1]) < 19:
                raise ValueError("This site overlaps an existing road.")
        for obj in current:
            if obj["kind"] == "building" and dist(obj["end"], a, end) < 19:
                raise ValueError("Blocked by a building.")
        objects.append(
            dict(p.model_dump(), a=p.anchor, b="X" + str(len(current) + 1), end=end)
        )
    else:
        if not objects:
            raise ValueError("No custom construction to remove.")
        objects.pop()
    rebuild(g, objects)
    g.undo = (g.undo + [current])[-30:]
    g.redo = []
