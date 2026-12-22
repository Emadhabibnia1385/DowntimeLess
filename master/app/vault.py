"""Third-party secrets (model keys, Cloudflare tokens): encrypted at rest, bound to their own row, never sent back."""
import hashlib
import hmac
import json
import os

from cryptography.fernet import Fernet, InvalidToken

from .settings import get_settings


class VaultError(Exception):
    """The key file is missing or damaged, or a stored secret does not belong to the row that holds it."""


def _path():
    return get_settings().data_dir / "automation.key"


def _fernet(create: bool = False) -> Fernet:
    path = _path()
    if not path.exists():
        if not create:
            raise VaultError("key file missing")
        path.parent.mkdir(parents=True, exist_ok=True)
        try:
            with os.fdopen(os.open(path, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600), "wb") as f:
                f.write(Fernet.generate_key())
        except FileExistsError:  # another worker created it a moment ago
            pass
    try:
        return Fernet(path.read_bytes().strip())
    except (OSError, ValueError) as exc:
        raise VaultError("key file unreadable") from exc


def valid_secret(value: str) -> bool:
    return (8 <= len(value) <= 512 and value.isascii() and value.isprintable() and " " not in value
            and not value.startswith("dl_"))


def hint(value: str) -> str:
    """What the panel may show of a secret: its last four characters."""
    return value[-4:] if len(value) >= 12 else ""


def seal(workspace: int, credential: int, secret: str, create: bool = False) -> bytes:
    """The token also names its workspace and row, so a copied blob cannot be used from another row."""
    return _fernet(create).encrypt(json.dumps([workspace, credential, secret]).encode())


def unseal(blob: bytes, workspace: int, credential: int) -> str:
    try:
        ws, cid, secret = json.loads(_fernet().decrypt(bytes(blob)))
    except (InvalidToken, ValueError, TypeError) as exc:
        raise VaultError("cannot decrypt") from exc
    if (ws, cid) != (workspace, credential) or not isinstance(secret, str):
        raise VaultError("secret bound to another row")
    return secret


def derive(workspace: int, name: str) -> str:
    """A stable random-looking secret for a name (a tunnel's token), so two servers get the same value and nobody has to store it."""
    _fernet(create=True)
    return hmac.new(_path().read_bytes().strip(), ("derive:%d:%s" % (workspace, name)).encode(), hashlib.sha256).hexdigest()[:40]
