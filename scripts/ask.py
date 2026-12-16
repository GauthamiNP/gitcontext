"""Ask GitContext a question from the terminal.

    python scripts/ask.py "How is the Authorization header removed on redirects?"
    python scripts/ask.py "..." --api http://localhost:8000     # go through the FastAPI server
    python scripts/ask.py --interactive                           # REPL
"""

import argparse
import sys
import textwrap
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from gitcontext import config  # noqa: E402


def render(res: dict):
    print("\n" + "\n".join(textwrap.fill(p, 100) if not p.startswith(("    ", "```")) else p
                           for p in res["answer"].split("\n")))
    print("\nSources:")
    cited = {c["n"] for c in res["citations"]}
    for s in res["sources"]:
        mark = "*" if s["n"] in cited else " "
        if s.get("kind") in ("commit", "pr", "issue"):
            print(f" {mark}[{s['n']}] {s['kind'].upper():<6} {s['symbol'][:70]}  {s['url'] or ''}")
        else:
            print(f" {mark}[{s['n']}] {s['file_path']}:{s['start_line']}-{s['end_line']}  "
                  f"{s['symbol']}  (commit {str(s['commit'])[:8]}, {str(s['last_modified'])[:10]})")
    if res.get("inferred_citations"):
        print("  (model gave no [n] markers; * marks sources it named)")
    if res["invalid_citations"]:
        print(f"  ! model cited sources that don't exist: {res['invalid_citations']}")
    t = res["timing_ms"]
    print(f"\n{res['model']} | {res['mode']} retrieval {t['retrieve']} ms | "
          f"generation {t['generate']} ms | total {t['total']} ms   (* = cited)")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("question", nargs="?")
    ap.add_argument("--mode", default="hybrid")
    ap.add_argument("--scope", default="auto", choices=["auto", "code", "history", "all"],
                    help="auto routes why/when questions to history+code, others to code")
    ap.add_argument("-k", type=int, default=config.LLM_CONTEXT_CHUNKS)
    ap.add_argument("--model", default=config.LLM_MODEL)
    ap.add_argument("--api", help="FastAPI base URL; omit to run everything in-process")
    ap.add_argument("-i", "--interactive", action="store_true")
    a = ap.parse_args()

    if a.api:
        import httpx

        def ask(q):
            r = httpx.post(f"{a.api}/ask", timeout=300,
                           json={"question": q, "mode": a.mode, "k": a.k, "model": a.model,
                                 "scope": a.scope})
            if r.status_code != 200:
                sys.exit(f"API error {r.status_code}: {r.text}")
            return r.json()
    else:
        from gitcontext.answer import answer
        from gitcontext.llm import OllamaError
        from gitcontext.retrieve.hybrid import Retriever
        retriever = Retriever(scope=a.scope)

        def ask(q):
            try:
                return answer(retriever, q, mode=a.mode, k=a.k, model=a.model)
            except OllamaError as e:
                sys.exit(str(e))

    if a.interactive:
        while True:
            try:
                q = input("\nask> ").strip()
            except (EOFError, KeyboardInterrupt):
                break
            if q:
                render(ask(q))
    elif a.question:
        print(f"Q: {a.question}")
        render(ask(a.question))
    else:
        ap.error("give a question or --interactive")


if __name__ == "__main__":
    main()
