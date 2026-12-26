"""Grounded deterministic assistant. Optional local tool proposals pass
through the same schema. No generated code, queries or untrusted URLs."""

from typing import Literal, TypedDict
from pydantic import BaseModel, Field, model_validator, ConfigDict
import re, os, httpx
from functools import lru_cache
from . import missions
from .simulation import WEATHER
from .predict import predict
from .storage import results

names = [
    "City orchestrator",
    "Traffic",
    "Navigation",
    "Emergency",
    "Weather",
    "Energy",
    "Infrastructure",
    "Assistant",
]


class Tool(BaseModel):
    model_config = ConfigDict(extra="forbid")
    action: Literal[
        "get_city_state",
        "get_traffic_summary",
        "get_road_details",
        "calculate_route",
        "find_alternative_routes",
        "optimize_traffic_signals",
        "prioritize_emergency_vehicle",
        "change_weather",
        "change_simulation_time",
        "focus_camera",
        "start_mission",
        "get_mission_status",
        "predict_congestion",
        "generate_city_report",
        "infrastructure",
        "energy",
        "explain",
        "history",
    ]
    weather: str | None = None
    minute: int | None = Field(None, ge=0, lt=1440, strict=True)

    @model_validator(mode="after")
    def valid(self):
        if self.action == "change_weather" and self.weather not in WEATHER:
            raise ValueError("Choose a supported weather condition.")
        if self.action == "change_simulation_time" and self.minute is None:
            raise ValueError("Specify a time.")
        return self


def parse(message: str):
    q = message.lower().strip()
    if not q or len(q) > 400:
        raise ValueError("Use a command of 1–400 characters.")
    if re.search(r"\b(weather|rain|fog|cloudy|clear skies)\b", q):
        for w in WEATHER:
            if w.lower() in q:
                return Tool(action="change_weather", weather=w)
        raise ValueError("Try “change weather to light rain”.")
    if re.search(r"\b(time|clock)\b", q):
        m = re.search(r"\b(\d{1,2})(?::(\d\d))?\s*(am|pm)?\b", q)
        if not m:
            raise ValueError("Try “set time to 6 PM”.")
        h = int(m[1])
        minute = int(m[2] or 0)
        if (m[3] and not 1 <= h <= 12) or h > 23 or minute > 59:
            raise ValueError("Invalid time.")
        if m[3]:
            h = h % 12 + (12 if m[3] == "pm" else 0)
        return Tool(action="change_simulation_time", minute=h * 60 + minute)
    for pattern, name in [
        ("predict|forecast", "predict_congestion"),
        ("alternative|detour", "find_alternative_routes"),
        ("follow|focus", "focus_camera"),
        ("previous|last mission", "history"),
        ("why|explain", "explain"),
        (
            "clear.*(route|hospital)|emergency mode|priorit|dispatch",
            "prioritize_emergency_vehicle",
        ),
        ("optimi[sz]|adapt", "optimize_traffic_signals"),
        ("congested road|busiest", "get_road_details"),
        ("infrastructure|improvement|upgrade", "infrastructure"),
        ("energy|power", "energy"),
        ("start.*mission", "start_mission"),
        ("mission|objective", "get_mission_status"),
        ("route", "calculate_route"),
        ("traffic|congestion", "get_traffic_summary"),
        ("summary|report", "generate_city_report"),
        ("city|status|help", "get_city_state"),
    ]:
        if re.search(pattern, q):
            return Tool(action=name)
    raise ValueError(
        "Unknown command. Try “show the busiest road” or “optimize signals”."
    )


async def interpret(text: str):
    try:
        return parse(text)
    except ValueError as error:
        if not os.getenv("NEUROCITY_OLLAMA"):
            raise
        payload = dict(
            model=os.environ["NEUROCITY_OLLAMA"],
            stream=False,
            format=Tool.model_json_schema(),
            prompt="Select a NeuroCity game tool for this instruction. Return only validated JSON. "
            + text[:400],
        )
        async with httpx.AsyncClient(timeout=4, trust_env=False) as client:
            try:
                reply = await client.post(
                    "http://127.0.0.1:11434/api/generate", json=payload
                )
                return Tool.model_validate_json(
                    reply.raise_for_status().json()["response"]
                )
            except (httpx.HTTPError, KeyError, ValueError):
                raise error


def busiest(g):
    return max(g.net.roads, key=lambda k: g.net.load.get(k, 0))


def recommendations(g):
    m = g.metrics()
    key = busiest(g)
    return [
        (
            "coordinate",
            f"{len(g.units())} response units · {len(g.faults)} signal faults",
        ),
        (
            "optimize",
            f"{m['stopped']} waiting · {'shorten quiet phases' if m['stopped'] else 'maintain timing'}",
        ),
        (
            "route",
            f"{len(g.net.closed)} closures · "
            + ("check detours" if g.net.closed else "monitor routes"),
        ),
        (
            "priority",
            "Protect the response corridor" if g.units() else "No active incident",
        ),
        ("pace", f"{g.weather} · {g.factor:.0%} of normal speed"),
        (
            "economy",
            "Dim street lamps during daylight"
            if 390 < g.minute < 1020
            else "Keep night lighting active",
        ),
        ("upgrade", f"{key} · {g.net.roads[key]['name']} is busiest"),
        ("report", f"{g.title} · {g.status}"),
    ]


def proposals(g):
    return [
        dict(agent=n, tool=t, reason=r, overridden=t in g.overrides, version=g.version)
        for n, (t, r) in zip(names, recommendations(g))
    ]


class Workflow(TypedDict):
    choices: list
    blocked: list
    selected: str


def select(state):
    return dict(
        selected=next(
            (a for a in state["choices"] if a not in state["blocked"]), "monitor"
        )
    )


def verify(state):
    if state["selected"] not in [
        "repair",
        "priority",
        "optimize",
        "economy",
        "monitor",
    ]:
        raise ValueError("Invalid plan")
    return state


@lru_cache(maxsize=1)
def workflow():
    try:
        from langgraph.graph import StateGraph, START, END

        graph = StateGraph(Workflow)
        graph.add_node("resolve", select)
        graph.add_node("validate", verify)
        graph.add_edge(START, "resolve")
        graph.add_edge("resolve", "validate")
        graph.add_edge("validate", END)
        return graph.compile()
    except ImportError:
        return None


def log(g, agent, action, reason):
    g.logs = (
        g.logs
        + [
            dict(
                agent=agent,
                action=action,
                reason=reason,
                tick=g.ticks,
                before=g.metrics()["congestion"],
                after=None,
            )
        ]
    )[-50:]


def coordinate(g):
    for row in g.logs:
        if row["after"] is None and g.ticks - row["tick"] >= 50:
            row["after"] = g.metrics()["congestion"]
    if not g.autopilot:
        return
    if g.policy == "AI" and g.ticks % 150 == 0:
        key = busiest(g)
        log(
            g,
            "Traffic",
            "adaptive cycle",
            f"{key} load {g.net.load.get(key, 0):.0%}. Green durations follow approach queues.",
        )
    choices = []
    if g.faults:
        choices.append("repair")
    if g.units() and not g.priority:
        choices.append("priority")
    if g.policy != "AI":
        choices.append("optimize")
    daylight = 390 < g.minute < 1020
    if g.economy != daylight:
        choices.append("economy")
    state = dict(choices=choices, blocked=g.overrides, selected="")
    plan = workflow()
    action = (plan.invoke(state) if plan else verify(select(state)))["selected"]
    if action == "monitor":
        return
    if action == "repair":
        if g.budget < 100:
            return
        missions.intervene(g)
    if action == "priority":
        g.dispatch()
    if action == "optimize":
        g.policy = "AI"
    if action == "economy":
        g.economy = daylight
    index = {"repair": 5, "priority": 3, "optimize": 1, "economy": 5}[action]
    log(g, names[index], action, recommendations(g)[index][1])
    g.version += 1


def execute(g, t: Tool):
    a = t.action
    key = busiest(g)
    m = g.metrics()
    extra = {}
    match a:
        case "change_weather":
            g.weather = t.weather
            msg = f"{g.weather} · traffic limited to {g.factor:.0%} of normal speed."
        case "change_simulation_time":
            g.minute = t.minute
            msg = f"Clock set to {g.minute // 60:02}:{g.minute % 60:02}."
        case "optimize_traffic_signals":
            g.policy = "AI"
            msg = f"Adaptive queues enabled. {m['stopped']} vehicles waiting before the change."
        case "get_road_details" | "infrastructure":
            msg = f"{key} · {g.net.roads[key]['name']} has the highest load at {100 * g.net.load.get(key, 0):.0f}% of capacity. Consider a speed upgrade."
            extra = {"road": key}
        case "calculate_route" | "find_alternative_routes":
            msg = (
                " | ".join(
                    " → ".join(r["path"]) + f" ({r['seconds']} s)" for r in g.routes()
                )
                or "No reachable active destination."
            )
        case "focus_camera":
            if not g.units():
                raise ValueError("No emergency units on duty.")
            extra = {"focus": g.units()[0]["id"]}
            msg = "Following the lead response vehicle."
        case "start_mission" | "prioritize_emergency_vehicle":
            msg = missions.intervene(g)
        case "get_mission_status":
            msg = f"{g.objective} · {g.status} · {max(0, g.limit - g.elapsed):.0f} s left."
        case "history":
            history = results()
            msg = (
                f"Mission {history[0]['mission']} · {history[0]['status']} · {history[0]['score']} points."
                if history
                else "No completed missions yet."
            )
        case "predict_congestion":
            r = predict(g, key)
            msg = f"{key} · {r['congestion']}% queued. {r['source']}. Forecast horizon is 10 simulated seconds only."
        case "energy":
            msg = recommendations(g)[5][1]
        case "explain":
            msg = f"{m['stopped']} vehicles are queued. Speed factor {g.factor:.0%} during {g.weather.lower()}, {len(g.net.closed)} closed roads and {g.policy.lower()} signal timing."
        case _:
            msg = f"{g.mode} · {m['congestion']}% stopped, {m['speed']} km/h mean, {m['journeys']} completed journeys. {g.objective}."
    log(g, "Assistant", a, msg)
    return dict(message=msg, action=a, **extra)
