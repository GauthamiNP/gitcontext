"""
Chunk a local Git repository into data/chunks.jsonl.

Usage:
    python scripts/build_chunks.py /path/to/repo
    python scripts/build_chunks.py /path/to/repo --out data/chunks.jsonl --show 5
"""

from __future__ import annotations

import argparse
import json
import sys
from collections import Counter
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from gitcontext.ingest.chunker import chunk_python_file  # noqa: E402
from gitcontext.ingest import git_meta                     # noqa: E402

SKIP_DIRS = {".git", ".venv", "venv", "node_modules", "__pycache__",
             "build", "dist", ".tox", ".mypy_cache"}


def iter_python_files(root: Path):
    for p in root.rglob("*.py"):
        if not any(part in SKIP_DIRS for part in p.relative_to(root).parts):
            yield p


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("repo", type=Path)
    ap.add_argument("--out", type=Path, default=Path("data/chunks.jsonl"))
    ap.add_argument("--show", type=int, default=3, help="print N sample chunks")
    args = ap.parse_args()

    root = args.repo.resolve()
    chunks, failed = [], []
    for f in iter_python_files(root):
        try:
            chunks += chunk_python_file(f, root)
        except Exception as e:  # keep going on odd files
            failed.append((f, e))

    git_meta.attach(chunks, root)

    args.out.parent.mkdir(parents=True, exist_ok=True)
    with args.out.open("w") as fh:
        for c in chunks:
            fh.write(json.dumps(c.to_dict()) + "\n")

    # ---- report ----
    files = {c.file_path for c in chunks}
    types = Counter(c.chunk_type for c in chunks)
    sizes = sorted(len(c.text.splitlines()) for c in chunks)
    print(f"Files: {len(files)}   Chunks: {len(chunks)}   Failed: {len(failed)}")
    print("By type:", dict(types))
    if sizes:
        print(f"Lines per chunk: median {sizes[len(sizes)//2]}, max {sizes[-1]}")
    print(f"Indexed at commit: {chunks[0].metadata.get('indexed_at_commit', '?')[:10]}")
    print(f"Wrote {args.out}")
    for f, e in failed:
        print(f"  ! {f}: {e}")

    for c in chunks[: args.show]:
        print("\n" + "=" * 70)
        print(f"{c.chunk_type}  {c.symbol_name}  "
              f"{c.file_path}:{c.start_line}-{c.end_line}")
        print(f"commit {c.metadata.get('commit', '')[:8]} by "
              f"{c.metadata.get('author')} on {c.metadata.get('last_modified')}")
        print("-" * 70)
        print("\n".join(c.text.splitlines()[:15]))


if __name__ == "__main__":
    main()
