"""Single player storage. A commit is atomic even if the game stops mid-save."""

import os
from pathlib import Path
from datetime import datetime, timezone
from sqlalchemy import JSON, DateTime, String, create_engine
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, sessionmaker

ROOT = Path(__file__).resolve().parents[2]
engine = create_engine(os.getenv("CITY_DB", f"sqlite:///{ROOT}/neurocity.db"))
Session = sessionmaker(engine, expire_on_commit=False)


class Base(DeclarativeBase):
    pass


class Save(Base):
    __tablename__ = "game_saves"
    slot: Mapped[str] = mapped_column(String(32), primary_key=True)
    version: Mapped[int]
    data: Mapped[dict] = mapped_column(JSON)
    updated: Mapped[datetime] = mapped_column(
        DateTime, default=lambda: datetime.now(timezone.utc)
    )


Base.metadata.create_all(engine)
