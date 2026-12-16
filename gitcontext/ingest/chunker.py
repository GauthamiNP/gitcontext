"""
AST-aware chunker for Python source code.

Splits each file into semantically meaningful chunks using tree-sitter:
  - one "module" chunk per file (imports, constants, top-level statements)
  - one chunk per top-level function
  - one "class" summary chunk per class (header, docstring, method signatures)
  - one chunk per method, tagged with its parent class

Functions longer than MAX_LINES are split into overlapping windows so no
chunk blows past the embedding model's context.
"""

from __future__ import annotations

import hashlib
from dataclasses import dataclass, field, asdict
from pathlib import Path

import tree_sitter_python as tspython
from tree_sitter import Language, Parser, Node

PY_LANGUAGE = Language(tspython.language())
_parser = Parser(PY_LANGUAGE)

MAX_LINES = 120       # split anything longer than this
WINDOW_OVERLAP = 20   # lines of overlap between split windows


@dataclass
class Chunk:
    chunk_id: str
    file_path: str            # path relative to repo root
    chunk_type: str           # module | class | function | method
    symbol_name: str          # e.g. "Session.request" or "<module>"
    start_line: int           # 1-indexed, inclusive
    end_line: int
    text: str                 # what gets embedded
    content_hash: str         # used to detect stale chunks on re-index
    language: str = "python"
    parent_symbol: str | None = None
    docstring: str | None = None
    metadata: dict = field(default_factory=dict)  # filled in later (git info)

    def to_dict(self) -> dict:
        return asdict(self)


# ---------- helpers ----------

def _hash(s: str) -> str:
    return hashlib.sha256(s.encode("utf-8")).hexdigest()[:16]


def _text(node: Node, src: bytes) -> str:
    return src[node.start_byte:node.end_byte].decode("utf-8", errors="replace")


def _name(node: Node, src: bytes) -> str:
    n = node.child_by_field_name("name")
    return _text(n, src) if n else "<anonymous>"


def _unwrap(node: Node) -> Node:
    """decorated_definition -> the underlying function/class node."""
    if node.type == "decorated_definition":
        d = node.child_by_field_name("definition")
        if d is not None:
            return d
    return node


def _docstring(def_node: Node, src: bytes) -> str | None:
    body = def_node.child_by_field_name("body")
    if body is None or body.named_child_count == 0:
        return None
    first = body.named_children[0]
    if first.type == "expression_statement" and first.named_child_count:
        s = first.named_children[0]
        if s.type == "string":
            return _text(s, src).strip("\"' \n")
    return None


def _signature(def_node: Node, src: bytes) -> str:
    """Everything before the body, e.g. 'def get(self, url, **kwargs) -> Response:'"""
    body = def_node.child_by_field_name("body")
    end = body.start_byte if body is not None else def_node.end_byte
    return src[def_node.start_byte:end].decode("utf-8", errors="replace").strip()


def _make(file_path, chunk_type, symbol, start, end, body_text,
          parent=None, doc=None) -> list[Chunk]:
    """Build one chunk, or several overlapping ones if the span is long.

    A short header line ("# file: ... | symbol: ...") is prepended so the
    embedding carries location context even when the code itself is generic.
    """
    lines = body_text.splitlines()
    windows: list[tuple[int, int]] = []
    if len(lines) <= MAX_LINES:
        windows.append((0, len(lines)))
    else:
        step = MAX_LINES - WINDOW_OVERLAP
        for i in range(0, len(lines), step):
            windows.append((i, min(i + MAX_LINES, len(lines))))
            if i + MAX_LINES >= len(lines):
                break

    out = []
    for part, (a, b) in enumerate(windows):
        seg = "\n".join(lines[a:b])
        label = symbol if len(windows) == 1 else f"{symbol} (part {part + 1}/{len(windows)})"
        header = f"# file: {file_path} | {chunk_type}: {label}\n"
        text = header + seg
        s, e = start + a, start + b - 1
        out.append(Chunk(
            chunk_id=_hash(f"{file_path}:{symbol}:{s}"),
            file_path=file_path,
            chunk_type=chunk_type,
            symbol_name=symbol,
            start_line=s,
            end_line=e,
            text=text,
            content_hash=_hash(seg),
            parent_symbol=parent,
            docstring=doc,
        ))
    return out


# ---------- main entry ----------

def chunk_python_file(path: Path, repo_root: Path) -> list[Chunk]:
    src = path.read_bytes()
    rel = str(path.relative_to(repo_root))
    tree = _parser.parse(src)
    root = tree.root_node
    chunks: list[Chunk] = []
    module_parts: list[str] = []

    for top in root.named_children:
        node = _unwrap(top)

        if node.type == "function_definition":
            name = _name(node, src)
            chunks += _make(rel, "function", name,
                            top.start_point[0] + 1, top.end_point[0] + 1,
                            _text(top, src), doc=_docstring(node, src))

        elif node.type == "class_definition":
            cls = _name(node, src)
            cls_doc = _docstring(node, src)
            method_sigs = []
            body = node.child_by_field_name("body")
            for member in (body.named_children if body else []):
                m = _unwrap(member)
                if m.type == "function_definition":
                    mname = _name(m, src)
                    method_sigs.append("    " + _signature(m, src))
                    chunks += _make(rel, "method", f"{cls}.{mname}",
                                    member.start_point[0] + 1, member.end_point[0] + 1,
                                    _text(member, src), parent=cls,
                                    doc=_docstring(m, src))

            # Class summary: header + docstring + class attrs + method signatures.
            # Good for "what does class X do?" questions.
            header = _signature(node, src)
            attrs = [
                _text(m, src) for m in (body.named_children if body else [])
                if _unwrap(m).type not in ("function_definition",)
                and not (m.type == "expression_statement" and m.named_child_count
                         and m.named_children[0].type == "string")
            ]
            summary = "\n".join(
                [header]
                + ([f'    """{cls_doc}"""'] if cls_doc else [])
                + ["    " + a for a in attrs[:15]]
                + method_sigs
            )
            chunks += _make(rel, "class", cls,
                            top.start_point[0] + 1, top.end_point[0] + 1,
                            summary, doc=cls_doc)
            # _make sets end_line from summary length; restore real span
            chunks[-1].end_line = top.end_point[0] + 1

        else:
            module_parts.append(_text(top, src))

    if module_parts:
        mod_text = "\n".join(module_parts)
        mod = _make(rel, "module", "<module>", 1, root.end_point[0] + 1, mod_text,
                    doc=_docstring_module(root, src))
        for c in mod:  # module chunk is a collection of statements; span = whole file
            c.start_line, c.end_line = 1, root.end_point[0] + 1
        chunks = mod + chunks

    return chunks


def _docstring_module(root: Node, src: bytes) -> str | None:
    if root.named_child_count:
        first = root.named_children[0]
        if first.type == "expression_statement" and first.named_child_count \
                and first.named_children[0].type == "string":
            return _text(first.named_children[0], src).strip("\"' \n")
    return None
