"""Bundle tracked files, local frontend build and evaluated model. Excludes personal data."""

from pathlib import Path
import subprocess, zipfile

root = Path(__file__).resolve().parents[1]
tracked = (
    subprocess.check_output(["git", "ls-files", "-z"], cwd=root).decode().split("\0")
)
paths = [root / f for f in tracked if f]
paths.extend(p for p in (root / "frontend/dist").rglob("*") if p.is_file())
paths.append(root / "trained_models/local.joblib")
out = root.parent / "NeuroCity-AI.zip"
with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED, compresslevel=8) as archive:
    for path in sorted(paths):
        if (
            path.suffix in (".db", ".sqlite", ".env", ".pyc")
            or "node_modules" in path.parts
        ):
            raise ValueError(path)
        name = (Path(root.name) / path.relative_to(root)).as_posix()
        if path.suffix == ".cmd":
            archive.writestr(name, path.read_text().replace("\n", "\r\n"))
        else:
            archive.write(path, name)
with zipfile.ZipFile(out) as archive:
    assert archive.testzip() is None
    for required in [
        "Play.cmd",
        "frontend/dist/index.html",
        "backend/app/main.py",
        "trained_models/local.joblib",
        "README.md",
    ]:
        assert root.name + "/" + required in archive.namelist()
    print(len(archive.namelist()), "files", out.stat().st_size, "bytes")
