"""The vpnopsnyx knowledge base: the public skill's guides and scripts, fetched once a day into the data directory, searched locally."""
import io
import logging
import re
import tarfile
import threading
import time
from pathlib import Path
from typing import Dict, List

import httpx

from ...settings import get_settings

log = logging.getLogger("dl.ai.kb")
SOURCE = "https://codeload.github.com/nyxon-tech/vpnopsnyx/tar.gz/refs/heads/main"
REFRESH_S = 86400
MAX_BYTES = 40 * 1024 * 1024
KEEP = re.compile(r"^(SKILL\.md|guides/.+\.md|references/.+\.md|scripts/.+\.(sh|md))$")
_lock = threading.Lock()


def root() -> Path:
    return get_settings().data_dir / "knowledge"


def _stale() -> bool:
    stamp = root() / ".fetched"
    try:
        return time.time() - stamp.stat().st_mtime > REFRESH_S
    except OSError:
        return True


def refresh(force: bool = False) -> bool:
    """Download the skill and keep only its Markdown; a failed download keeps the copy we already have."""
    with _lock:
        if not force and not _stale():
            return True
        try:
            res = httpx.get(SOURCE, timeout=60, follow_redirects=True)
            res.raise_for_status()
            if len(res.content) > MAX_BYTES:
                raise ValueError("archive too large")
            fresh = root().with_name("knowledge.new")
            if fresh.exists():
                _wipe(fresh)
            fresh.mkdir(parents=True)
            with tarfile.open(fileobj=io.BytesIO(res.content), mode="r:gz") as tar:
                for member in tar.getmembers():
                    rel = member.name.split("/", 1)[1] if "/" in member.name else ""
                    if not member.isfile() or not KEEP.match(rel) or ".." in rel.split("/"):
                        continue
                    data = tar.extractfile(member)
                    if data is None:
                        continue
                    target = fresh / rel
                    target.parent.mkdir(parents=True, exist_ok=True)
                    target.write_bytes(data.read())
            (fresh / ".fetched").write_text(str(int(time.time())))
            old = root()
            if old.exists():
                _wipe(old)
            fresh.rename(old)
            return True
        except Exception as exc:  # the agent still works without the knowledge base, only less well
            log.warning("knowledge refresh failed: %s", exc)
            if root().exists():
                (root() / ".fetched").touch()  # try again tomorrow, not on every question
            return root().exists()


def _wipe(path: Path) -> None:
    for p in sorted(path.rglob("*"), key=lambda x: len(x.parts), reverse=True):
        p.rmdir() if p.is_dir() else p.unlink()
    path.rmdir()


def _files() -> List[Path]:
    base = root()
    return sorted(p for p in base.rglob("*") if p.is_file() and p.suffix in (".md", ".sh")) if base.exists() else []


def skill_core(limit: int = 9000) -> str:
    """The operating rules at the top of SKILL.md, for the system prompt."""
    path = root() / "SKILL.md"
    try:
        text = path.read_text(encoding="utf-8")
    except OSError:
        return ""
    text = re.sub(r"^---\n.*?\n---\n", "", text, flags=re.S)
    return text[:limit]


def index(limit: int = 400) -> List[str]:
    base = root()
    return [str(p.relative_to(base)) for p in _files()][:limit]


def search(query: str, limit: int = 8) -> List[Dict[str, object]]:
    """Files ranked by how many query words they hold, each with the best matching lines."""
    words = [w.lower() for w in re.findall(r"[\w.:-]{3,}", query)][:8]
    if not words:
        return []
    base, found = root(), []
    for path in _files():
        try:
            text = path.read_text(encoding="utf-8")
        except OSError:
            continue
        low = text.lower()
        score = sum(low.count(w) for w in words) + 5 * sum(w in str(path).lower() for w in words)
        if not score:
            continue
        lines = [ln.strip() for ln in text.splitlines() if any(w in ln.lower() for w in words)]
        found.append({"path": str(path.relative_to(base)), "score": score, "lines": [ln[:240] for ln in lines[:6]]})
    found.sort(key=lambda f: -int(f["score"]))
    return found[:limit]


def read(rel: str, offset: int = 0, size: int = 12000) -> str:
    base = root().resolve()
    path = (base / rel).resolve()
    if base not in path.parents or not path.is_file() or path.suffix not in (".md", ".sh"):
        return ""
    text = path.read_text(encoding="utf-8")
    part = text[max(offset, 0):max(offset, 0) + size]
    more = len(text) > offset + size
    return part + ("\n\n[... more: read again with offset=%d]" % (offset + size) if more else "")
