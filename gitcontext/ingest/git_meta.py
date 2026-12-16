"""
Attach Git metadata to chunks: last commit SHA, author, date, and message
for each file, plus the repo HEAD SHA the index was built from.

Uses one `git log` pass over the whole history instead of one call per
file, so it stays fast on large repos.
"""

from __future__ import annotations

from pathlib import Path

from git import Repo

from .chunker import Chunk


def head_sha(repo_root: Path) -> str:
    return Repo(repo_root).head.commit.hexsha


def last_commit_per_file(repo_root: Path) -> dict[str, dict]:
    """Map file path -> info about the most recent commit that touched it."""
    repo = Repo(repo_root)
    sep = "\x1f"
    raw = repo.git.log(
        f"--format=@@{sep}%H{sep}%an{sep}%aI{sep}%s",
        "--name-only",
        "--no-merges",
    )
    info: dict[str, dict] = {}
    current = None
    for line in raw.splitlines():
        if line.startswith("@@" + sep):
            _, sha, author, date, subject = line.split(sep, 4)
            current = {"commit": sha, "author": author,
                       "last_modified": date, "commit_message": subject}
        elif line.strip() and current is not None:
            # git log is newest-first, so the first time we see a file wins
            info.setdefault(line.strip(), current)
    return info


def attach(chunks: list[Chunk], repo_root: Path) -> list[Chunk]:
    per_file = last_commit_per_file(repo_root)
    head = head_sha(repo_root)
    for c in chunks:
        meta = per_file.get(c.file_path, {})
        c.metadata.update(meta)
        c.metadata["indexed_at_commit"] = head
    return chunks
