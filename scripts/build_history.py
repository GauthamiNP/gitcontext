"""Build history chunks (commits, and optionally PRs + issues) into data/history.jsonl.

    python scripts/build_history.py repos/requests                 # commits only, offline
    export GITHUB_TOKEN=ghp_...                                     # optional but recommended
    python scripts/build_history.py repos/requests --github --prs 300 --issues 300
    python scripts/index.py                                         # re-embed code + history
"""

import argparse
import json
import sys
from collections import Counter
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from git import Repo                                    # noqa: E402

from gitcontext import config                           # noqa: E402
from gitcontext.ingest import history                   # noqa: E402


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("repo", type=Path)
    ap.add_argument("--out", type=Path, default=Path(config.HISTORY_PATH))
    ap.add_argument("--commits", type=int, default=3000, help="max commits to ingest")
    ap.add_argument("--github", action="store_true", help="also fetch PRs and issues")
    ap.add_argument("--prs", type=int, default=200)
    ap.add_argument("--issues", type=int, default=200)
    ap.add_argument("--no-comments", action="store_true")
    a = ap.parse_args()

    root = a.repo.resolve()
    chunks = history.commit_chunks(root, a.commits)
    if a.github:
        slug = history.repo_slug(root)
        if not slug:
            sys.exit("Couldn't find a github.com 'origin' remote for this repo")
        print(f"Fetching PRs and issues for {slug} ...")
        chunks += history.github_chunks(slug, a.prs, a.issues, not a.no_comments,
                                        head_sha=Repo(root).head.commit.hexsha)
    a.out.parent.mkdir(parents=True, exist_ok=True)
    with a.out.open("w") as fh:
        for c in chunks:
            fh.write(json.dumps(c) + "\n")
    print(f"Wrote {len(chunks)} history chunks to {a.out}: {dict(Counter(c['chunk_type'] for c in chunks))}")
    with_pr = sum(1 for c in chunks if c["chunk_type"] == "commit" and c["metadata"]["pr"])
    print(f"Commits linked to a PR number: {with_pr}")


if __name__ == "__main__":
    main()
