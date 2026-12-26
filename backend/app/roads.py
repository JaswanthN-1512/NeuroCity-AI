"""World coordinates in metres, north toward negative Z. One shared sampled
centreline drives the road mesh, lane offsets, route cost and mini-map."""

import math
from itertools import islice
import networkx as nx

DISTRICTS = [
    "Marina Beach",
    "Mylapore",
    "T. Nagar",
    "Taramani IT Park",
    "Hospital District",
    "Guindy",
    "Central Station",
    "City Centre",
]
NAMES = [
    "Mount Road",
    "Luz Church Road",
    "Cathedral Road",
    "Marina Drive",
    "Beach Walk",
]
CROSS = [
    "Gandhi Road",
    "Kamarajar Salai",
    "Santhome High Road",
    "Royapettah Road",
    "Hospital Road",
    "Anna Salai",
]
COLS = [-222, -148, -74, 0, 54]
ROWS = [140, 70, 0, -72, -142, -214]


def layout():
    nodes, roads = {}, []
    for i, x in enumerate(COLS):
        for j, z in enumerate(ROWS):
            if i == 4 and j >= 4:
                continue
            key = f"{chr(65 + i)}{j}"
            nodes[key] = [x + ([0, 0, 0, 20, 9, 9][j] if i == 3 else 0), z]
            if j:
                kind = ["Highway", "Two lane", "Divided", "Coastal", "Service"][i]
                roads.append([key[0] + str(j - 1), key, NAMES[i], kind])
            if i:
                roads.append(
                    [
                        chr(64 + i) + str(j),
                        key,
                        CROSS[j],
                        "Four lane" if j in (2, 4) else "Two lane",
                    ]
                )
    nodes["H"] = [34, -142]
    roads.append(["D4", "H", "Hospital entrance", "Service"])
    return nodes, roads


def curve(a, b):
    x, z = a
    dx, dz = b[0] - x, b[1] - z
    if not dx or not dz:
        return [a, b]
    return [
        [x + dx * (t * t * (3 - 2 * t)), z + dz * t]
        for t in (i / 24 for i in range(25))
    ]


def measure(points):
    return sum(math.dist(a, b) for a, b in zip(points, points[1:]))


def at(points, distance, side=0):
    for a, b in zip(points, points[1:]):
        length = math.dist(a, b)
        if distance <= length or b == points[-1]:
            u, v = (b[0] - a[0]) / length, (b[1] - a[1]) / length
            return (
                a[0] + u * distance + v * side,
                a[1] + v * distance - u * side,
                math.atan2(-u, -v),
            )
        distance -= length


class Network:
    def __init__(self, additions=()):
        self.nodes, specs = layout()
        for obj in additions:
            if obj["kind"] == "road":
                self.nodes[obj["b"]] = obj["end"]
                specs.append([obj["a"], obj["b"], "Extension " + obj["b"], obj["type"]])
        self.circles = {b for a, b, name, kind in specs if kind == "Roundabout"}
        self.graph = nx.DiGraph()
        self.roads = {}
        for a, b, name, kind in specs:
            pts = curve(self.nodes[a], self.nodes[b])
            if kind == "Flyover":
                pts = [
                    [x + (y - x) * i / 75 for x, y in zip(self.nodes[a], self.nodes[b])]
                    for i in range(76)
                ]
            lanes = 2 if kind in ("Highway", "Four lane", "Divided", "Coastal") else 1
            speed = {"Highway": 20, "Service": 7, "Coastal": 14}.get(kind, 11)
            key = a + "-" + b
            self.roads[key] = dict(
                id=key,
                a=a,
                b=b,
                name=name,
                kind=kind,
                points=pts,
                length=measure(pts),
                lanes=lanes,
                speed=speed,
                capacity=max(2, int((measure(pts) - 18) / 6) * lanes * 2),
                axis="NS" if abs(self.nodes[a][1] - self.nodes[b][1]) > 1 else "EW",
            )
            self.graph.add_edge(a, b, id=key)
            if kind != "One way":
                self.graph.add_edge(b, a, id=key)
        self.closed = set()
        self.upgrades = set()
        self.load = {}

    def road(self, a, b):
        return self.roads[self.graph[a][b]["id"]]

    def points(self, a, b):
        r = self.road(a, b)
        return r["points"] if r["a"] == a else r["points"][::-1]

    def cost(self, a, b):
        r = self.road(a, b)
        k = r["id"]
        return (
            r["length"]
            / (r["speed"] * (1.2 if k in self.upgrades else 1))
            * (1 + 2 * self.load.get(k, 0))
            + 2
        )

    def paths(self, start, end, count=1, algorithm="astar"):
        """Seconds as weights. Straight distance / fastest upgraded speed
        is admissible. NetworkX uses a priority heap for both searches."""
        g = nx.subgraph_view(
            self.graph,
            filter_edge=lambda a, b: self.graph[a][b]["id"] not in self.closed,
        )
        weight = lambda a, b, d: self.cost(a, b)
        try:
            if count > 1:
                return list(
                    islice(
                        nx.shortest_simple_paths(g, start, end, weight=weight), count
                    )
                )
            if algorithm == "dijkstra":
                return [nx.dijkstra_path(g, start, end, weight=weight)]
            return [
                nx.astar_path(
                    g,
                    start,
                    end,
                    heuristic=lambda a, b: math.dist(self.nodes[a], self.nodes[b]) / 24,
                    weight=weight,
                )
            ]
        except (nx.NetworkXNoPath, nx.NodeNotFound):
            return []

    def guidance(self, path, side=1.85):
        points = []
        for a, b in zip(path, path[1:]):
            r = self.road(a, b)
            pts = self.points(a, b)
            for i in range(len(pts)):
                d = measure(pts[: i + 1])
                if i == 0:
                    d = 8 if points else 0
                if i == len(pts) - 1 and b != path[-1]:
                    d -= 8
                if 0 < i < len(pts) - 1 and (d < 8 or d > r["length"] - 8):
                    continue
                points.append(at(pts, d, side)[:2])
        return points
