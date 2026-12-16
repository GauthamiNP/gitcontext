import json
from pathlib import Path


def is_test_path(path: str) -> bool:
    parts = path.split("/")
    return any(p in ("tests", "test", "testing") for p in parts[:-1]) or \
        parts[-1].startswith("test_") or parts[-1].endswith("_test.py") or parts[-1] == "conftest.py"


def load_chunks(path: str | Path) -> list[dict]:
    with open(path) as fh:
        chunks = [json.loads(line) for line in fh if line.strip()]
    for c in chunks:
        c["is_test"] = is_test_path(c["file_path"])
    return chunks
