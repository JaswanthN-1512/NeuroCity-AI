from app.roads import Network, at
import networkx as nx


def test_paths():
    n = Network()
    assert nx.is_strongly_connected(n.graph)
    assert (
        n.paths("D2", "H")
        == n.paths("D2", "H", algorithm="dijkstra")
        == [["D2", "D3", "D4", "H"]]
    )
    n.closed.add("D2-D3")
    assert n.paths("D2", "H")[0][1] != "D3"
    n.closed.add("D4-H")
    assert not n.paths("D2", "H")
    assert at(n.points("D1", "D2"), 10, 1.85)[0] == -1.85
