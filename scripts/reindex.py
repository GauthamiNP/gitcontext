"""Detect a stale index and re-index only what changed.

    python scripts/reindex.py repos/requests --check          # report only; exit 1 if stale
    python scripts/reindex.py repos/requests                  # incremental re-index to HEAD
    python scripts/reindex.py repos/requests --pull           # git pull first, then re-index
    python scripts/reindex.py repos/requests --watch 300      # pull + re-index every 5 minutes

Or make it automatic on every pull with a git hook:
    printf '#!/bin/sh\\ncd "%s" && python scripts/reindex.py "$PWD/repos/requests"\\n' "$PWD" \\
        > repos/requests/.git/hooks/post-merge && chmod +x repos/requests/.git/hooks/post-merge
"""

import argparse
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from gitcontext.ingest import reindex as ri  # noqa: E402


def once(repo: Path, pull: bool, check_only: bool) -> bool:
    st = ri.check(repo, pull=pull)
    if not st.stale:
        print(f"Up to date at {st.head_commit[:10]}")
        return False
    print(f"STALE: index at {st.indexed_commit[:10]}, HEAD at {st.head_commit[:10]} "
          f"({st.commits_behind} commits behind, {len(st.changed)} indexed files changed)")
    for f, s in sorted(st.changed.items()):
        print(f"  {s}  {f}")
    if check_only:
        return True
    r = ri.reindex(repo)
    print(f"Re-indexed in {r['seconds']} s: {r['chunks_added']} chunks embedded, "
          f"{r['chunks_reused']} reused unchanged, {r['chunks_deleted']} outdated points removed")
    return True


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("repo", type=Path)
    ap.add_argument("--check", action="store_true")
    ap.add_argument("--pull", action="store_true")
    ap.add_argument("--watch", type=int, metavar="SECONDS")
    a = ap.parse_args()
    repo = a.repo.resolve()
    if a.watch:
        while True:
            once(repo, pull=True, check_only=False)
            time.sleep(a.watch)
    stale = once(repo, a.pull, a.check)
    sys.exit(1 if (a.check and stale) else 0)


if __name__ == "__main__":
    main()
