from fastapi.testclient import TestClient
from app.main import app


def test_connection():
    with TestClient(app) as c:
        assert c.get("/api/health").json()["status"] == "ok"
        with c.websocket_connect("/ws/simulation") as ws:
            assert ws.receive_json()
