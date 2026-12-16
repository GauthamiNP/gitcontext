# GitContext

A RAG copilot that answers questions about a codebase (where something happens, why it was changed, what a class does) with citations to file, line, and commit.

> Status: **Ingestion, hybrid retrieval, reranking and a first eval are working.** API, re-indexing and PR/issue ingestion are next.

![Comparing four retrieval modes on one question](docs/img/search-compare.png)

## Why AST chunking

Fixed-size token chunks cut functions in half and mix unrelated code. GitContext parses source with **tree-sitter** and chunks along real boundaries:

| Chunk type | What it contains | Good for |
|---|---|---|
| `module` | imports, constants, top-level statements | "what does this file set up?" |
| `class` | header, docstring, attributes, method signatures | "what does class X do?" |
| `method` / `function` | the full definition | "where/how does X happen?" |

![AST chunking output](docs/img/chunker.png)

Functions longer than 120 lines are split into overlapping windows. Each chunk carries:
`file_path`, `symbol_name`, `start_line`/`end_line`, `content_hash`, last `commit`, `author`, `last_modified`, `commit_message`, and the `indexed_at_commit` SHA (used later for stale-index detection).

## Quickstart

```bash
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt

git clone https://github.com/psf/requests.git repos/requests
python scripts/build_chunks.py repos/requests --show 3
```

On `psf/requests` this produces about 750 chunks from 36 files (490 methods, 146 functions, 73 classes, 41 module chunks).

Then embed, index and search:

```bash
python scripts/index.py            # embeds chunks, loads Qdrant (embedded mode, no Docker needed)
python scripts/search.py "where is the Authorization header stripped on redirect?" --compare
python scripts/eval.py -v --out eval/results.md
```

To use a Qdrant server instead: `docker compose up -d` and `export QDRANT_URL=http://localhost:6333`.

## Retrieval

| Mode | How it works |
|---|---|
| `dense` | `BAAI/bge-small-en-v1.5` embeddings, cosine search in Qdrant |
| `bm25` | BM25 with a code-aware tokenizer (`rebuild_auth` -> `rebuild_auth`, `rebuild`, `auth`; CamelCase split too) |
| `hybrid` | dense + BM25 fused with Reciprocal Rank Fusion (ranks, not raw scores, so nothing needs calibrating) |
| `rerank` | top 30 hybrid candidates re-scored by a cross-encoder (`ms-marco-MiniLM-L-6-v2`) |

Test files are filtered out by default (`--include-tests` to keep them): they name every feature
and crowded out the real code. On BM25 this alone lifted Recall@5 from 0.69 to 0.89.

## Results (first pass)

35 hand-labelled questions on `psf/requests`, CPU only. A hit means the gold function or method is in the top K.

| Mode | Recall@1 | Recall@5 | File@5 | MRR@10 | p50 ms | p95 ms |
|---|---|---|---|---|---|---|
| dense | 0.74 | 0.91 | 1.00 | 0.82 | 32 | 39 |
| bm25 | 0.49 | 0.89 | 0.97 | 0.65 | 1 | 2 |
| hybrid | 0.69 | 0.94 | 1.00 | 0.79 | 37 | 46 |
| rerank | 0.74 | 0.89 | 1.00 | 0.81 | 1850 | 2084 |

![eval.py output](docs/img/eval.png)

What this says so far: hybrid has the best recall; the general-purpose web reranker does not help
on code and costs about 1.8 s per query. Next experiments: a code-aware reranker, a code embedding model,
and a gold set of 75+ questions (35 questions means one question moves a score by about 0.03).

## Roadmap

- [x] AST-aware chunking + Git metadata
- [x] Embeddings + Qdrant (dense vectors)
- [x] Hybrid retrieval (dense + BM25, RRF) and reranking
- [x] Eval harness: Recall@K, MRR, latency across the four modes (35 questions so far)
- [ ] Grow gold set to 75+; try a code-aware reranker and embedding model
- [ ] LLM answers with citations; citation accuracy and answer correctness
- [ ] FastAPI backend + CLI
- [ ] Incremental re-index via `git diff` + content hashes
- [ ] PR and issue ingestion

## Project layout

```
gitcontext/ingest/chunker.py   # tree-sitter chunker
gitcontext/ingest/git_meta.py  # per-file commit metadata (single git log pass)
gitcontext/retrieve/           # embedder, Qdrant store, BM25, RRF hybrid, reranker
scripts/build_chunks.py        # CLI: repo -> data/chunks.jsonl
scripts/index.py               # chunks -> embeddings -> Qdrant
scripts/search.py              # ask a question, optionally compare all modes
scripts/eval.py                # Recall@K / MRR / latency table
eval/questions.md              # gold question set (grows as you read the code)
docs/img/                      # README screenshots (docs/render_screenshot.py)
docker-compose.yml             # Qdrant
```
