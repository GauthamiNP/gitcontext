# GitContext

I built GitContext to answer the questions I kept asking when I opened an unfamiliar codebase: where
does this happen, what does this class do, and why was it changed? It answers in plain English and
cites the exact file, line range and commit, so every claim can be checked.

I used [`psf/requests`](https://github.com/psf/requests) as the test repo because it's small enough to
index in a minute, most developers know it, and it has years of history to learn from.

> Status: **All core pieces work:** AST + history ingestion, hybrid retrieval, reranking, cited answers from a free local LLM (Ollama), FastAPI + CLI, incremental re-indexing, and a 90-question eval.

![Cited answer from a local LLM](docs/img/ask.png)

## Try it in the browser

I wanted people to be able to try GitContext without cloning anything, so I built a web UI for it
(`web/`). The hosted demo runs keyword, semantic and hybrid search over `psf/requests` right in the
browser, replays answers my local LLM generated, and shows the full evaluation.
Live demo: **https://gauthaminp.github.io/gitcontext/**

![Ask: a cited answer, with the cited lines open](docs/img/web-ask.png)

| Compare retrieval modes | Browse AST chunks |
|---|---|
| ![Search page comparing four retrieval modes](docs/img/web-search.png) | ![Repository explorer with chunk metadata](docs/img/web-repo.png) |
| **Repository insights** | **Evaluation** |
| ![Repository insights dashboard](docs/img/web-insights.png) | ![Evaluation page with recall and latency per mode](docs/img/web-eval.png) |

It comes with eight themes; this is Terminal:

![Terminal theme](docs/img/web-themes-terminal.png)

How the static demo works, and how to point the UI at your own backend, is in [`web/README.md`](web/README.md).

## Why AST chunking

Fixed-size token chunks cut functions in half and mix unrelated code, so I parse the source with
**tree-sitter** and chunk along real boundaries instead:

| Chunk type | What it contains | Good for |
|---|---|---|
| `module` | imports, constants, top-level statements | "what does this file set up?" |
| `class` | header, docstring, attributes, method signatures | "what does class X do?" |
| `method` / `function` | the full definition | "where/how does X happen?" |

![AST chunking output](docs/img/chunker.png)

I split functions longer than 120 lines into overlapping windows. Every chunk carries
`file_path`, `symbol_name`, `start_line`/`end_line`, `content_hash`, last `commit`, `author`,
`last_modified`, `commit_message`, and the `indexed_at_commit` SHA, which I use later to detect a stale index.

## Quickstart

```bash
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt

git clone https://github.com/psf/requests.git repos/requests
python scripts/build_chunks.py repos/requests --show 3
```

On `psf/requests` this gives me about 750 chunks from 36 files (490 methods, 146 functions, 73 classes, 41 module chunks).

Then embed, index and search:

```bash
python scripts/build_history.py repos/requests   # optional: commit history (see below)
python scripts/index.py            # embeds code (+ history), loads Qdrant (embedded mode, no Docker needed)
python scripts/search.py "where is the Authorization header stripped on redirect?" --compare
python scripts/eval.py -v --out eval/results.md
```

By default Qdrant runs embedded in Python, so no Docker is needed. To use a Qdrant server instead: `docker compose up -d` and `export QDRANT_URL=http://localhost:6333`.

## Ask questions (free, local LLM via Ollama)

I wanted this to run for free on my own laptop, so answers come from a small open model served locally by
[Ollama](https://ollama.com): no API key, no cost, and the code never leaves the machine. I use
`qwen2.5-coder:3b` (~1.9 GB) as the default because it runs on a MacBook Air with 8 GB of RAM.

**One-time setup (macOS)**

```bash
brew install ollama            # or download the app from https://ollama.com/download
ollama serve                   # skip if the Ollama app is already running (menu bar icon)
ollama pull qwen2.5-coder:3b   # in a second terminal
```

**Ask from the terminal**

```bash
python scripts/ask.py "How is the Authorization header removed on cross-host redirects?"
python scripts/ask.py -i                           # interactive mode
```

**Or run the API**

```bash
uvicorn api.main:app --reload                      # docs at http://localhost:8000/docs
curl -s localhost:8000/ask -H 'content-type: application/json' \
     -d '{"question": "Where are redirects followed?"}' | python -m json.tool
python scripts/ask.py "Where are redirects followed?" --api http://localhost:8000
```

| Endpoint | What it does |
|---|---|
| `GET /health` | index size, commit it was built from, models in use |
| `POST /search` | `{query, mode, k}` -> ranked chunks with file, lines, commit, score |
| `POST /ask` | `{question, mode, k, model}` -> answer, `[n]` citations mapped to file:line and commit, timings |

How I keep answers grounded: the top 5 hybrid chunks are numbered and sent as the only context, and the
model has to cite `[n]` after each claim. I parse those citations back to file, line and commit, and drop
and report any `[n]` that doesn't match a source. Small models sometimes forget the markers, so in that
case I link the sources the answer names by symbol and flag them as inferred.

![A why-question answered from commit history](docs/img/ask_history.png)

![FastAPI /health and /ask](docs/img/api.png)

Other models: `GITCONTEXT_LLM=llama3.2:3b python scripts/ask.py ...` (pull it first). With 16 GB RAM,
`qwen2.5-coder:7b` gives noticeably better answers.

### Answer quality (local LLM)

`scripts/eval_answers.py` runs every gold question end to end and checks the citations.
My first run used 35 questions, `qwen2.5-coder:3b` and hybrid retrieval on a 4-core CPU with no GPU.

| Metric | Result |
|---|---|
| Answer cites the gold function/method | 0.80 |
| Citation precision (cited sources in the gold file) | 0.77 |
| Valid citations (no made-up `[n]`) | 1.00 |
| Refusals | 0 |
| Latency p50 / p95 | 31 s / 73 s on CPU; expect a few seconds on an Apple-silicon Mac |

Citations can be checked automatically, but answer *correctness* needs a human, so every answer is saved
to `eval/answers.jsonl` for me to grade by hand.

## History: commits, PRs and issues

Code tells you *what* happens; history tells you *why*. So I index commits, and optionally PRs and issues, next to the code.

```bash
python scripts/build_history.py repos/requests                       # commits, offline
export GITHUB_TOKEN=ghp_...                                           # optional, raises rate limit to 5,000/h
python scripts/build_history.py repos/requests --github --prs 300 --issues 300
python scripts/index.py                                               # re-embed code + history
```

On `psf/requests` this gives 2,151 commit chunks, 712 of them linked to a PR number through `(#1234)` or
"Merge pull request #1234". With `--github`, I also add merged PRs and closed issues with their description
and discussion, skipping bots. Every history chunk links back to its commit, PR or issue.

**Routing.** My first version searched code and history together for every question, and code questions
lost 8 points of Recall@5 (hybrid 0.96 -> 0.88). So `scope=auto` (the default) sends only "why was / when
did / which PR / regression / CVE ..." questions to code + history, and everything else to code only. Force it with
`--scope code|history|all` or the `scope` field in the API.

## Staying fresh: stale detection and incremental re-index

![Stale detection and incremental re-index](docs/img/reindex.png)

Code changes, so an index goes stale. The index records the commit it was built from, and `reindex.py`
diffs that against `HEAD`, re-chunks only the changed files, reuses the vector of any function whose code
didn't change (matched by file, symbol and content hash), and deletes chunks that disappeared. I tested it
across 25 real commits of `requests`: it re-embedded 23 chunks instead of 750, and the result was
identical to a full rebuild. `GET /health` reports
`stale`, `commits_behind` and `files_changed`.

```bash
python scripts/reindex.py repos/requests --check     # exit 1 if stale (CI-friendly)
python scripts/reindex.py repos/requests --pull      # git pull, then re-index what changed
python scripts/reindex.py repos/requests --watch 300 # keep it fresh every 5 minutes
```

## Retrieval

| Mode | How it works |
|---|---|
| `dense` | `BAAI/bge-small-en-v1.5` embeddings, cosine search in Qdrant |
| `bm25` | BM25 with a code-aware tokenizer (`rebuild_auth` -> `rebuild_auth`, `rebuild`, `auth`; CamelCase split too) |
| `hybrid` | dense + BM25 fused with Reciprocal Rank Fusion (ranks, not raw scores, so nothing needs calibrating) |
| `rerank` | top 30 hybrid candidates re-scored by a cross-encoder (`ms-marco-MiniLM-L-6-v2`) |

I filter test files out by default (`--include-tests` keeps them). They name every feature and were
crowding out the real code; on BM25, removing them alone lifted Recall@5 from 0.69 to 0.89.

## Results

I evaluate on 90 labelled questions about `psf/requests` (`eval/questions.md`), each checked against the
index, on CPU only, code scope. A hit means the function or method that answers it is in the top K.

| Mode | Recall@1 | Recall@5 | File@5 | MRR@10 | p50 ms | p95 ms |
|---|---|---|---|---|---|---|
| dense | 0.80 | 0.94 | 0.99 | 0.86 | 118 | 161 |
| bm25 | 0.63 | 0.87 | 0.96 | 0.74 | 4 | 6 |
| hybrid | 0.80 | 0.96 | 0.98 | 0.86 | 111 | 152 |
| rerank | 0.81 | 0.92 | 0.99 | 0.86 | 1524 | 1899 |

![eval.py output](docs/img/eval.png)

What I take from this: hybrid has the best Recall@5 (0.96) at ~110 ms. The general-purpose reranker
(`ms-marco-MiniLM`, trained on web search) adds ~1.5 s and doesn't beat hybrid on code, so a code-aware
reranker is my next experiment. Excluding test files mattered too: they mention every feature by name and
pulled BM25 Recall@5 down from 0.89 to 0.69 on my first 35 questions.

![Comparing four retrieval modes on one question](docs/img/search-compare.png)

## Roadmap

- [x] AST-aware chunking + Git metadata (file, lines, commit, author, date)
- [x] Embeddings + Qdrant
- [x] Hybrid retrieval (dense + BM25, RRF) and reranking
- [x] Eval: Recall@K, MRR, latency across four modes on 90 questions
- [x] Cited answers from a local LLM (Ollama) + FastAPI backend + CLI
- [x] Commit history, PR and issue ingestion with question routing
- [x] Stale detection + incremental re-index
- [ ] Hand-grade answer correctness on a sample; LLM-judge spot-checked against it
- [ ] Code-aware reranker and code embedding model comparison
- [x] Web UI with an in-browser demo (GitHub Pages)

## Project layout

```
gitcontext/ingest/chunker.py   # tree-sitter chunker
gitcontext/ingest/git_meta.py  # per-file commit metadata (single git log pass)
gitcontext/retrieve/           # embedder, Qdrant store, BM25, RRF hybrid, reranker
scripts/build_chunks.py        # CLI: repo -> data/chunks.jsonl
scripts/index.py               # chunks -> embeddings -> Qdrant
scripts/search.py              # ask a question, optionally compare all modes
scripts/eval.py                # Recall@K / MRR / latency table
scripts/ask.py                 # CLI: ask a question, get a cited answer
scripts/eval_answers.py        # end-to-end answer + citation eval
gitcontext/answer.py           # retrieval -> prompt -> LLM -> citation mapping
gitcontext/llm.py              # Ollama client
api/main.py                    # FastAPI: /health, /search, /ask
gitcontext/ingest/history.py   # commits, PRs, issues -> chunks
gitcontext/ingest/reindex.py   # stale detection + incremental re-index
scripts/build_history.py       # CLI: build history chunks
scripts/reindex.py             # CLI: --check / re-index / --pull / --watch
eval/questions.md              # gold question set (grows as you read the code)
docs/img/                      # README screenshots (docs/render_screenshot.py)
docker-compose.yml             # Qdrant
scripts/export_demo.py         # snapshot of the index + answers for the web demo
web/                           # React + TypeScript web UI (static demo or live against the API)
.github/workflows/pages.yml    # deploys web/ to GitHub Pages
```
