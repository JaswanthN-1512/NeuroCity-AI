import os, tempfile
from pathlib import Path

testdir = tempfile.TemporaryDirectory()
os.environ["CITY_DB"] = "sqlite:///" + str(Path(testdir.name) / "test.db")
