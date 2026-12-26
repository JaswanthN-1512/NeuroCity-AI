"""Versioned snapshots contain the exact queued vehicles, pending junction
reservations, map edits and RNG state. Live traffic stays in memory."""

import json, math, hashlib
from datetime import datetime, timezone
from sqlalchemy import JSON, DateTime, ForeignKey, delete, select
from sqlalchemy.orm import Mapped, mapped_column, relationship
from pydantic import BaseModel
from .db import Base, Save, Session, engine
from .roads import Network
from .traffic import LENGTH
from .simulation import Game, WEATHER


class Event(Base):
    __tablename__ = "events"
    id: Mapped[int] = mapped_column(primary_key=True)
    kind: Mapped[str] = mapped_column(index=True)
    data: Mapped[dict] = mapped_column(JSON)
    created: Mapped[datetime] = mapped_column(
        DateTime, default=lambda: datetime.now(timezone.utc)
    )


class Player(Base):
    __tablename__ = "players"
    id: Mapped[int] = mapped_column(primary_key=True)
    results: Mapped[list["Result"]] = relationship(back_populates="player")


class Result(Base):
    __tablename__ = "mission_results"
    id: Mapped[int] = mapped_column(primary_key=True)
    owner: Mapped[int] = mapped_column(ForeignKey("players.id"))
    player: Mapped[Player] = relationship(back_populates="results")
    mission: Mapped[int] = mapped_column(index=True)
    score: Mapped[int]
    data: Mapped[dict] = mapped_column(JSON)
    created: Mapped[datetime] = mapped_column(
        DateTime, default=lambda: datetime.now(timezone.utc)
    )


Base.metadata.create_all(engine)
VALID = ("Auto", "Slot 1", "Slot 2", "Slot 3", "Recovery")


def event(kind: str, data: dict):
    with Session.begin() as db:
        db.add(Event(kind=kind, data=data))
        q = (
            select(Event.id)
            .where(Event.kind == kind)
            .order_by(Event.id.desc())
            .offset(1999)
        )
        db.execute(delete(Event).where(Event.id.in_(q)))


def recent(kind: str, count: int = 50) -> list:
    with Session() as db:
        return [
            e.data
            for e in db.scalars(
                select(Event)
                .where(Event.kind == kind)
                .order_by(Event.id.desc())
                .limit(count)
            )
        ]


def record(g: Game):
    with Session.begin() as db:
        if not db.get(Player, 1):
            db.add(Player(id=1))
        db.add(
            Result(
                owner=1,
                mission=g.mission,
                score=g.score,
                data=dict(
                    status=g.status,
                    seconds=round(g.elapsed, 1),
                    difficulty=g.difficulty,
                    stars=g.stars,
                    mode=g.mode,
                    policy=g.policy,
                    **g.metrics(),
                ),
            )
        )


def results():
    with Session() as db:
        return [
            dict(
                mission=r.mission,
                score=r.score,
                created=r.created.isoformat(),
                **r.data,
            )
            for r in db.scalars(select(Result).order_by(Result.id.desc()).limit(500))
        ]


def profile():
    entries = results()
    won = {e["mission"] for e in entries if e["status"] == "success"}
    return dict(
        xp=sum(e["score"] for e in entries),
        unlocked=min(10, max(won, default=0) + 1),
        badges=[
            label
            for label, ok in [
                ("First responder", won),
                (
                    "Rapid response",
                    any(e["seconds"] < 50 and e["score"] for e in entries),
                ),
                ("Fire marshal", 3 in won),
                ("Crisis manager", 10 in won),
                ("Perfect shift", any(e["stars"] == 3 for e in entries)),
            ]
            if ok
        ],
    )


class Snapshot(BaseModel):
    state: dict
    closed: list[str]
    upgrades: list[str]
    random_state: list
    checksum: str


def checksum(data: dict) -> str:
    return hashlib.sha256(
        json.dumps(data, sort_keys=True, allow_nan=False).encode()
    ).hexdigest()


def save(g: Game, slot: str):
    if slot not in VALID:
        raise ValueError("Choose an existing slot.")
    data = dict(
        state={k: v for k, v in vars(g).items() if k not in ["rng", "net", "profile"]},
        closed=list(g.net.closed),
        upgrades=list(g.net.upgrades),
        random_state=g.rng.getstate(),
    )
    data["checksum"] = checksum(data)
    with Session.begin() as db:
        db.merge(
            Save(slot=slot, data=data, version=1, updated=datetime.now(timezone.utc))
        )
    return {"message": f"Saved to {slot}"}


def load(slot: str) -> Game:
    with Session() as db:
        row = db.get(Save, slot)
        if not row or row.version != 1:
            raise ValueError("No compatible save in this slot.")
        try:
            snap = Snapshot.model_validate(row.data)
            if snap.checksum != checksum(snap.model_dump(exclude={"checksum"})):
                raise ValueError()
            g = Game()
            if set(snap.state) != set(vars(g)) - {"rng", "net", "profile"}:
                raise ValueError()
            vars(g).update(snap.state)
            g.net = Network(g.additions)
            g.net.closed = set(snap.closed)
            g.net.upgrades = set(snap.upgrades)
            if (
                g.weather not in WEATHER
                or not 0 <= g.minute < 1440
                or g.speed not in (1, 2, 4)
            ):
                raise ValueError()
            if len(g.cars) > 110 or set(g.signals) != set(g.net.nodes):
                raise ValueError()
            for v in g.cars:
                if v["type"] not in LENGTH or not math.isfinite(v["x"] + v["z"]):
                    raise ValueError()
                for a, b in zip(v["path"], v["path"][1:]):
                    g.net.road(a, b)
            a, b, c = snap.random_state
            g.rng.setstate((a, tuple(b), c))
            g.profile = profile()
            g.snapshot()
            return g
        except (KeyError, TypeError, ValueError, AttributeError, IndexError) as e:
            raise ValueError(
                "Damaged or incompatible save. Try a different slot."
            ) from e


def slots():
    with Session() as db:
        return [
            dict(slot=r.slot, updated=r.updated.isoformat(), version=r.version)
            for r in db.scalars(select(Save))
        ]


def remove(slot: str):
    if slot not in VALID:
        raise ValueError("Invalid slot.")
    with Session.begin() as db:
        db.execute(delete(Save).where(Save.slot == slot))
