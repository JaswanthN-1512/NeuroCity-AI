from app.simulation import Game
from app.traffic import change, make_signal


def test_priority_clearance():
    s = make_signal(1)
    seen = []
    for _ in range(100):
        change(s, "NS", "Fixed", False)
        if not seen or seen[-1] != s["phase"]:
            seen.append(s["phase"])
    assert seen == ["green", "yellow", "clear", "green"]
    assert s["axis"] == "NS"


def test_response():
    g = Game()
    g.dispatch()
    for _ in range(1800):
        g.step()
        if g.status != "running":
            break
    assert g.status == "success" and g.score > 0
    g = Game()
    g.signals["D2"]["manual"] = "EW"
    g.dispatch()
    for _ in range(1800):
        g.step()
    assert g.status == "failed"


def test_pause():
    g = Game()
    g.paused = True
    g.step()
    assert not g.ticks


def test_no_coincident_centres_on_golden_hour_route():
    """A coarse regression check. Does not certify rectangle collision safety."""
    from itertools import combinations

    g = Game()
    g.dispatch()
    while g.status == "running":
        g.step()
        for a, b in combinations(g.cars, 2):
            assert max(abs(a["x"] - b["x"]), abs(a["z"] - b["z"])) > 1.45
