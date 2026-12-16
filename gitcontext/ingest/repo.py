"""Walk a repo and chunk its Python files (whole repo, or just some files)."""

from __future__ import annotations

from pathlib import Path

from . import git_meta
from .chunker import Chunk, chunk_python_file

SKIP_DIRS = {".git", ".venv", "venv", "node_modules", "__pycache__",
             "build", "dist", ".tox", ".mypy_cache"}


def is_indexable(rel_path: str) -> bool:
    parts = Path(rel_path).parts
    return rel_path.endswith(".py") and not any(p in SKIP_DIRS for p in parts)


def iter_python_files(root: Path):
    for p in root.rglob("*.py"):
        if is_indexable(str(p.relative_to(root))):
            yield p


def chunk_repo(root: Path, only: list[str] | None = None) -> tuple[list[Chunk], list]:
    """Chunk every indexable file, or only the given repo-relative paths."""
    files = [root / f for f in only] if only is not None else iter_python_files(root)
    chunks, failed = [], []
    for f in files:
        if not f.exists():
            continue
        try:
            chunks += chunk_python_file(f, root)
        except Exception as e:  # keep going on odd files
            failed.append((f, e))
    git_meta.attach(chunks, root)
    return chunks, failed
