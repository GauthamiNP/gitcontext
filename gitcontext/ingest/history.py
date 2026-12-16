"""Ingest the "why" behind the code: commit history, pull requests and issues.

Two sources:
  * git history (offline, no API): one chunk per commit with subject, body, PR
    number parsed from "(#1234)" and the files it touched.
  * GitHub REST API (optional): merged PRs with their description and review
    discussion, and closed issues with their comments. Set GITHUB_TOKEN for the
    5,000 req/h limit (unauthenticated is 60 req/h).

Every chunk carries a `url` so answers can link straight to the commit/PR/issue.
"""

from __future__ import annotations

import hashlib
import os
import re
import time

from git import Repo

_PR_REF = re.compile(r"\(#(\d+)\)|Merge pull request #(\d+)")
MAX_CHARS = 4000  # keep long PR threads within the embedding model's reach


def _h(s: str) -> str:
    return hashlib.sha256(s.encode()).hexdigest()[:16]


def repo_slug(repo_root) -> str | None:
    """'https://github.com/psf/requests.git' -> 'psf/requests'"""
    try:
        url = Repo(repo_root).remotes.origin.url
    except Exception:
        return None
    m = re.search(r"github\.com[:/]([^/]+/[^/.]+)", url)
    return m.group(1) if m else None


def _chunk(kind, ident, title, text, meta) -> dict:
    text = text[:MAX_CHARS]
    return {
        "chunk_id": _h(f"{kind}:{ident}"),
        "file_path": f"{kind}:{ident}",
        "chunk_type": kind,
        "symbol_name": title[:120],
        "start_line": 0, "end_line": 0,
        "text": text,
        "content_hash": _h(text),
        "language": "text", "parent_symbol": None, "docstring": None,
        "metadata": meta,
    }


def commit_chunks(repo_root, max_commits: int = 3000, code_only: bool = True) -> list[dict]:
    repo = Repo(repo_root)
    slug = repo_slug(repo_root)
    head = repo.head.commit.hexsha
    sep, end = "\x1f", "\x1e"
    fmt = f"--format={end}%H{sep}%an{sep}%aI{sep}%s{sep}%b{sep}"
    raw = repo.git.log(f"-{max_commits}", "--no-merges", fmt, "--name-only")
    # older PRs landed as merge commits ("Merge pull request #123 ..."); diff them
    # against the first parent so the files list is the PR's files
    raw += repo.git.log(f"-{max_commits}", "--merges", "--first-parent", "-m",
                        "--grep=Merge pull request", fmt, "--name-only")
    out, seen = [], set()
    for rec in raw.split(end)[1:]:
        sha, author, date, subject, body, files = rec.split(sep, 5)
        if sha in seen:
            continue
        seen.add(sha)
        files = [f for f in files.strip().splitlines() if f.strip()]
        if code_only and not any(f.endswith(".py") for f in files):
            continue
        m = _PR_REF.search(subject + " " + body)
        pr = int(m.group(1) or m.group(2)) if m else None
        text = (f"# commit {sha[:10]}" + (f" | PR #{pr}" if pr else "") + f" | {date[:10]} | {author}\n"
                f"{subject}\n\n{body.strip()}\n\nFiles changed: {', '.join(files[:30])}")
        title = subject
        if subject.startswith("Merge pull request") and body.strip():
            title = body.strip().splitlines()[0] + (f" (#{pr})" if pr else "")
        out.append(_chunk("commit", sha[:10], title, text, {
            "commit": sha, "author": author, "last_modified": date, "pr": pr,
            "files": files, "indexed_at_commit": head,
            "url": f"https://github.com/{slug}/commit/{sha}" if slug else None,
        }))
    return out


# ---------------- GitHub API (PRs + issues) ----------------

def _get(client, url, params=None):
    for attempt in range(3):
        r = client.get(url, params=params)
        if r.status_code == 403 and r.headers.get("x-ratelimit-remaining") == "0":
            wait = int(r.headers.get("x-ratelimit-reset", time.time() + 60)) - time.time()
            raise RuntimeError(f"GitHub rate limit hit; resets in {int(wait)} s. Set GITHUB_TOKEN.")
        if r.status_code >= 500:
            time.sleep(2 ** attempt)
            continue
        r.raise_for_status()
        return r.json()
    r.raise_for_status()


def _comments(client, slug, number, limit=30) -> list[str]:
    items = _get(client, f"https://api.github.com/repos/{slug}/issues/{number}/comments",
                 {"per_page": limit})
    return [f"{c['user']['login']}: {(c.get('body') or '').strip()}" for c in items
            if c.get("user", {}).get("type") != "Bot" and (c.get("body") or "").strip()]


def github_chunks(slug: str, max_prs: int = 200, max_issues: int = 200,
                  with_comments: bool = True, head_sha: str | None = None,
                  client=None) -> list[dict]:
    """Merged PRs and closed issues, newest first. Each list page is 1 request,
    plus 1 request per item for comments."""
    import httpx
    tok = os.getenv("GITHUB_TOKEN")
    own = client is None
    client = client or httpx.Client(timeout=30, headers={
        "Accept": "application/vnd.github+json",
        **({"Authorization": f"Bearer {tok}"} if tok else {})})
    out = []
    try:
        # issues endpoint returns both; 'pull_request' key marks PRs
        for kind, cap in (("pr", max_prs), ("issue", max_issues)):
            got, page = 0, 1
            while got < cap:
                items = _get(client, f"https://api.github.com/repos/{slug}/issues",
                             {"state": "closed", "per_page": 100, "page": page,
                              "sort": "updated", "direction": "desc"})
                if not items:
                    break
                for it in items:
                    is_pr = "pull_request" in it
                    if (kind == "pr") != is_pr or got >= cap:
                        continue
                    if is_pr and not (it["pull_request"] or {}).get("merged_at"):
                        continue  # skip unmerged PRs
                    n = it["number"]
                    body = (it.get("body") or "").strip()
                    disc = _comments(client, slug, n) if with_comments and it.get("comments") else []
                    labels = [l["name"] for l in it.get("labels", [])]
                    text = (f"# {'PR' if is_pr else 'issue'} #{n} | {it['user']['login']} | "
                            f"closed {str(it.get('closed_at'))[:10]}"
                            + (f" | labels: {', '.join(labels)}" if labels else "") + "\n"
                            f"{it['title']}\n\n{body}\n\n" + "\n\n".join(disc))
                    out.append(_chunk(kind, f"#{n}", f"#{n} {it['title']}", text, {
                        "number": n, "author": it["user"]["login"],
                        "last_modified": it.get("closed_at"), "labels": labels,
                        "url": it["html_url"], "commit": None, "indexed_at_commit": head_sha,
                    }))
                    got += 1
                page += 1
    finally:
        if own:
            client.close()
    return out
