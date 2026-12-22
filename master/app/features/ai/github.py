"""Reading public GitHub repositories: fixed GitHub hosts only, no token, nothing is ever sent but the repository's own name and path."""
import json
import re
from urllib.parse import quote

import httpx

API = "https://api.github.com"
RAW = "https://raw.githubusercontent.com"
REPO = re.compile(r"[A-Za-z0-9][A-Za-z0-9-]{0,38}/[A-Za-z0-9._-]{1,100}")
REF = re.compile(r"[A-Za-z0-9._/-]{1,100}")
MAX = 28000


class GithubError(Exception):
    pass


def _get(url: str, params=None) -> httpx.Response:
    try:
        res = httpx.get(url, params=params, timeout=30, headers={"User-Agent": "assistant", "Accept": "application/vnd.github+json"})
    except httpx.HTTPError:
        raise GithubError("GitHub did not answer") from None
    if res.status_code == 404:
        raise GithubError("not found on GitHub")
    if res.status_code in (403, 429):
        raise GithubError("GitHub's rate limit is reached; try again later")
    if res.status_code != 200:
        raise GithubError("GitHub answered %d" % res.status_code)
    return res


def read(repo: str, what: str, path: str = "", ref: str = "") -> str:
    if what == "search":
        items = _get(API + "/search/repositories", {"q": repo[:120], "per_page": 8}).json().get("items") or []
        return json.dumps([{"repo": i["full_name"], "stars": i["stargazers_count"], "updated": i["pushed_at"], "about": i["description"]}
                           for i in items], ensure_ascii=False)
    repo = re.sub(r"^https?://github\.com/", "", repo.strip()).strip("/")
    repo = "/".join(repo.split("/")[:2]).removesuffix(".git")
    if not REPO.fullmatch(repo) or ".." in repo or (ref and (not REF.fullmatch(ref) or ".." in ref)):
        raise GithubError("repo must be owner/name")
    if what == "releases":
        r = _get(API + "/repos/%s/releases/latest" % repo).json()
        return json.dumps({"tag": r.get("tag_name"), "published": r.get("published_at"), "notes": (r.get("body") or "")[:3000],
                           "assets": [{"name": a["name"], "size": a["size"], "url": a["browser_download_url"], "digest": a.get("digest")}
                                      for a in (r.get("assets") or [])[:60]]}, ensure_ascii=False)
    if what == "tree":
        tree = _get(API + "/repos/%s/git/trees/%s" % (repo, quote(ref or "HEAD", safe="")), {"recursive": "1"}).json().get("tree") or []
        return "\n".join(t["path"] for t in tree if t.get("type") == "blob")[:MAX]
    if what == "readme":
        res = httpx_raw(API + "/repos/%s/readme" % repo)
        return res[:MAX]
    if what == "file":
        parts = [p for p in path.strip("/").split("/") if p]
        if not parts or any(p in (".", "..") for p in parts) or len(path) > 400:
            raise GithubError("give the file's path")
        return _get("%s/%s/%s/%s" % (RAW, repo, quote(ref or "HEAD", safe="/"), quote("/".join(parts)))).text[:MAX]
    raise GithubError("what must be readme, tree, file, releases or search")


def httpx_raw(url: str) -> str:
    try:
        res = httpx.get(url, timeout=30, headers={"User-Agent": "assistant", "Accept": "application/vnd.github.raw+json"})
    except httpx.HTTPError:
        raise GithubError("GitHub did not answer") from None
    if res.status_code != 200:
        raise GithubError("not found on GitHub" if res.status_code == 404 else "GitHub answered %d" % res.status_code)
    return res.text
