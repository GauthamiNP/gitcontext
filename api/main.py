"""FastAPI backend.

    uvicorn api.main:app --reload
    open http://localhost:8000/docs
"""

from __future__ import annotations

import sys
import time
from contextlib import asynccontextmanager
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import os                                                  # noqa: E402

from fastapi import FastAPI, HTTPException                 # noqa: E402
from fastapi.middleware.cors import CORSMiddleware         # noqa: E402
from pydantic import BaseModel, Field                      # noqa: E402

from gitcontext import config                              # noqa: E402
from gitcontext.answer import answer, citation             # noqa: E402
from gitcontext.ingest import reindex                      # noqa: E402
from gitcontext.llm import OllamaError                     # noqa: E402
from gitcontext.retrieve.hybrid import MODES, SCOPES, Retriever  # noqa: E402

state: dict = {}


@asynccontextmanager
async def lifespan(app: FastAPI):
    state["retriever"] = Retriever()   # loads BM25, embedder, Qdrant once
    yield
    state.clear()


app = FastAPI(title="GitContext", version="0.3.0",
              description="Ask questions about a codebase; answers cite file, line and commit.",
              lifespan=lifespan)

# Let the web UI (web/, `npm run dev` or the hosted demo) call this API from the browser.
# Override with a comma-separated list, e.g. GITCONTEXT_CORS_ORIGINS=https://me.github.io
app.add_middleware(
    CORSMiddleware,
    allow_origins=os.getenv("GITCONTEXT_CORS_ORIGINS",
                            "http://localhost:5173,http://127.0.0.1:5173,http://localhost:4173,"
                            "https://gauthaminp.github.io").split(","),
    allow_methods=["GET", "POST"],
    allow_headers=["content-type"],
)


class SearchRequest(BaseModel):
    query: str = Field(..., examples=["where are redirects followed?"])
    scope: str = Field("auto", description="auto | code | history | all")
    mode: str = Field("hybrid", description=f"one of {MODES}")
    k: int = Field(5, ge=1, le=50)


class AskRequest(BaseModel):
    question: str = Field(..., examples=["How is the Authorization header removed on redirects?"])
    scope: str = Field("auto", description="auto | code | history | all")
    mode: str = Field("hybrid", description=f"one of {MODES}")
    k: int = Field(config.LLM_CONTEXT_CHUNKS, ge=1, le=15)
    model: str = Field(config.LLM_MODEL)


def _check(req):
    if req.mode not in MODES:
        raise HTTPException(422, f"mode must be one of {MODES}")
    if req.scope not in SCOPES:
        raise HTTPException(422, f"scope must be one of {SCOPES}")


def _scoped(scope: str) -> Retriever:
    """Share one loaded retriever; scope is a cheap per-request filter."""
    import copy
    r = copy.copy(state["retriever"])
    r.scope = scope
    return r


@app.get("/health")
def health():
    r: Retriever = state["retriever"]
    out = {"status": "ok", "chunks": len(r.bm25.chunks),
           "indexed_at_commit": r.bm25.chunks[0]["metadata"].get("indexed_at_commit"),
           "embed_model": config.EMBED_MODEL, "llm": config.LLM_MODEL}
    try:  # is the index behind the repo's HEAD?
        st = reindex.check(Path(config.REPO_PATH))
        out.update(stale=st.stale, commits_behind=st.commits_behind,
                   files_changed=sorted(st.changed))
    except Exception as e:
        out["stale"] = f"unknown ({type(e).__name__})"
    return out


@app.post("/search")
def search(req: SearchRequest):
    _check(req)
    t = time.perf_counter()
    hits = _scoped(req.scope).search(req.query, mode=req.mode, k=req.k)
    return {"query": req.query, "mode": req.mode,
            "took_ms": round((time.perf_counter() - t) * 1000),
            "results": [{**citation(i, h), "score": h.get("rerank_score", h["score"]),
                         "text": h["text"]} for i, h in enumerate(hits, 1)]}


@app.post("/ask")
def ask(req: AskRequest):
    _check(req)
    try:
        return answer(_scoped(req.scope), req.question, mode=req.mode, k=req.k, model=req.model)
    except OllamaError as e:
        raise HTTPException(503, str(e))
