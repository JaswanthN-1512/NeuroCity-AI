import pytest
from fastapi.testclient import TestClient
from app.main import app, host
from app.api import apply, Command
from app import storage, agents, missions
from app.predict import predict, metrics
from app.simulation import Game
from app.traffic import LENGTH


@pytest.fixture(autouse=True)
def reset():
    host.game = Game()


def test_rest_and_idempotency():
    with TestClient(app) as client:
        payload = dict(action="spawn", value="Bus", uid="duplicate")
        for _ in range(2):
            assert client.post("/api/command", json=payload).is_success
        assert len(client.get("/api/vehicles").json()) == 61
        assert (
            client.post(
                "/api/command", json={"action": "pause", "value": True, "revision": 0}
            ).status_code
            == 409
        )
        assert (
            client.post(
                "/api/command", json={"action": "speed", "value": -1}
            ).status_code
            == 422
        )
        assert (
            client.post(
                "/api/navigation/route", json={"start": "bad", "end": "H"}
            ).status_code
            == 404
        )
        assert client.post(
            "/api/traffic/road-closure", json={"key": "D4-H", "value": True}
        ).is_success
        assert not client.get("/api/navigation/alternatives").json()
        assert client.get("/openapi.json").is_success


def test_save_restore_and_recovery():
    g = host.game
    g.dispatch()
    for _ in range(86):
        g.step()
    storage.save(g, "Slot 1")
    loaded = storage.load("Slot 1")
    for _ in range(42):
        g.step()
        loaded.step()
    assert loaded.snapshot()["cars"] == g.snapshot()["cars"]
    with storage.Session.begin() as session:
        session.get(storage.Save, "Slot 1").data = {"broken": 1}
    with pytest.raises(ValueError):
        storage.load("Slot 1")
    storage.remove("Slot 1")
    assert not storage.slots()


def test_construction():
    g = host.game = Game(mode="Sandbox")

    def build(direction):
        apply(
            host,
            Command(
                action="build",
                value=dict(kind="road", direction=direction, anchor="C0"),
            ),
        )

    with pytest.raises(ValueError):
        build("North")
    build("South")
    assert g.net.paths("X1", "H")
    with pytest.raises(ValueError):
        build("South")
    apply(host, Command(action="undo"))
    assert "X1" not in g.net.nodes
    apply(host, Command(action="redo"))
    assert "X1" in g.net.nodes


def test_assistant_and_override():
    g = host.game
    for text in ["drop database", "set time to 25:00", "change the weather"]:
        with pytest.raises(ValueError):
            agents.parse(text)
    with pytest.raises(ValueError):
        agents.Tool(action="unsupported")
    agents.execute(g, agents.parse("Set the time to 6 PM"))
    assert g.minute == 1080
    agents.execute(g, agents.parse("Change the weather to heavy rain"))
    assert g.factor < 0.7
    g.autopilot = True
    agents.coordinate(g)
    assert g.priority
    apply(host, Command(action="priority", value=False))
    agents.coordinate(g)
    assert not g.priority and g.policy == "AI"


def test_learned_or_fallback():
    data = predict(host.game, "D2-D3")
    assert 0 <= data["congestion"] <= 100 and data["travelSeconds"] >= 0
    if metrics().get("available"):
        assert not set(metrics()["trainSeeds"]) & set(metrics()["testSeeds"])


@pytest.mark.parametrize("mission", range(1, 11))
def test_scenario(mission):
    g = Game(mission=mission)
    missions.intervene(g)
    while g.faults:
        missions.intervene(g)
    if g.goal == "crisis":
        missions.intervene(g)
    while g.status == "running":
        g.step()
    assert g.status == "success" and g.score > 0


def test_spawn_separation():
    from math import dist

    g = Game()
    for i, v in enumerate(g.cars):
        for u in g.cars[:i]:
            assert (
                dist((v["x"], v["z"]), (u["x"], u["z"]))
                > (LENGTH[v["type"]] + LENGTH[u["type"]]) / 2
            )


def test_socket_ping():
    with TestClient(app) as client, client.websocket_connect("/ws/simulation") as ws:
        assert "cars" in ws.receive_json()
        ws.send_json({"ping": 123})
        assert ws.receive_json() == {"pong": 123}


def test_road_variants():
    host.game = Game(mode="Sandbox")
    for k, kind in [("C0", "Flyover"), ("B0", "Roundabout")]:
        apply(
            host,
            Command(
                action="build",
                value={"kind": "road", "type": kind, "anchor": k, "direction": "South"},
            ),
        )
    n = host.game.net
    assert n.road("C0", "X1")["length"] == 150
    assert "X2" in n.circles and n.paths("X2", "H")
