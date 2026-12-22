"""One SSH command on one server as root, with the workspace's own key and the host keys the agent read on the server itself."""
import json
import os
import re
import shutil
import sqlite3
import subprocess
import tempfile
from typing import Dict, List, NamedTuple, Optional

from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey

from ... import vault

KEY_ROW = 0  # the vault binds a secret to (workspace, row); credentials start at 1, so 0 is the SSH key
OUTPUT_MAX = 60_000
IP = re.compile(r"[0-9a-fA-F.:]{3,45}")


class SshError(Exception):
    """The connection itself failed; the message is one of a few fixed words."""


class Result(NamedTuple):
    code: int
    output: str


def public_key(db: sqlite3.Connection, ws: int, now: int) -> str:
    """The workspace's public key, made on first use."""
    row = db.execute("SELECT public_key FROM ssh_keys WHERE workspace_id=?", (ws,)).fetchone()
    if row:
        return row["public_key"]
    key = Ed25519PrivateKey.generate()
    private = key.private_bytes(serialization.Encoding.PEM, serialization.PrivateFormat.OpenSSH, serialization.NoEncryption()).decode()
    public = key.public_key().public_bytes(serialization.Encoding.OpenSSH, serialization.PublicFormat.OpenSSH).decode()
    db.execute("INSERT INTO ssh_keys (workspace_id, public_key, secret, created) VALUES (?,?,?,?) ON CONFLICT(workspace_id) DO NOTHING",
               (ws, public, vault.seal(ws, KEY_ROW, private, create=True), now))
    return db.execute("SELECT public_key FROM ssh_keys WHERE workspace_id=?", (ws,)).fetchone()["public_key"]


def _host_block(row: sqlite3.Row, folder: str, jump: Optional[sqlite3.Row]) -> str:
    if not row["public_ip"] or not IP.fullmatch(row["public_ip"]):
        raise SshError("no_address")
    lines = ["Host dl-%d" % row["id"], "  HostName %s" % row["public_ip"], "  Port %d" % (row["ssh_port"] or 22)]
    if jump is not None:
        lines.append("  ProxyJump dl-%d" % jump["id"])
    return "\n".join(lines)


def _files(db: sqlite3.Connection, ws: int, row: sqlite3.Row, jump: Optional[sqlite3.Row], folder: str) -> str:
    key = db.execute("SELECT secret FROM ssh_keys WHERE workspace_id=?", (ws,)).fetchone()
    if not key:
        raise SshError("no_key")
    try:
        private = vault.unseal(key["secret"], ws, KEY_ROW)
    except vault.VaultError:
        raise SshError("no_key") from None
    hosts: List[sqlite3.Row] = [row] + ([jump] if jump is not None else [])
    known = ["dl-%d %s" % (h["id"], k) for h in hosts for k in json.loads(h["ssh_host_keys"] or "[]")]
    if len({k.split()[0] for k in known}) < len(hosts):
        raise SshError("no_host_key")
    blocks = [_host_block(row, folder, jump)] + ([_host_block(jump, folder, None)] if jump is not None else [])
    # HostKeyAlias pins each server to its own keys, whatever its address is today
    blocks = [b + "\n  HostKeyAlias dl-%d" % h["id"] for b, h in zip(blocks, hosts)]
    common = ("Host *\n  User root\n  IdentityFile %s/key\n  IdentitiesOnly yes\n  UserKnownHostsFile %s/known\n"
              "  GlobalKnownHostsFile /dev/null\n  StrictHostKeyChecking yes\n  BatchMode yes\n  ConnectTimeout 15\n"
              "  ServerAliveInterval 10\n  ServerAliveCountMax 6\n  ForwardAgent no\n  LogLevel ERROR\n" % (folder, folder))
    files: Dict[str, str] = {"key": private, "known": "\n".join(known) + "\n", "config": "\n".join(blocks) + "\n" + common}
    for name, text in files.items():
        with os.fdopen(os.open(os.path.join(folder, name), os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), "w") as f:
            f.write(text)
    return os.path.join(folder, "config")


def run(db: sqlite3.Connection, ws: int, row: sqlite3.Row, script: str, timeout: int = 60,
        jump: Optional[sqlite3.Row] = None) -> Result:
    """Runs a bash script as root and returns its exit code with stdout and stderr together. Raises SshError when it never connected."""
    if not shutil.which("ssh"):
        raise SshError("no_client")
    folder = tempfile.mkdtemp(prefix="dl-ssh-")
    try:
        config = _files(db, ws, row, jump, folder)
        # the remote side stops by itself too, so a lost connection never leaves a command running forever
        argv = ["ssh", "-F", config, "-T", "dl-%d" % row["id"], "timeout -k 10 %d bash -s 2>&1" % timeout]
        # ssh starts its jump through $SHELL, and the service user's is nologin
        env = {"PATH": os.environ.get("PATH", "/usr/bin:/bin"), "SHELL": "/bin/sh", "HOME": folder, "LC_ALL": "C.UTF-8"}
        try:
            p = subprocess.run(argv, input=script.encode(), capture_output=True, timeout=timeout + 45, env=env)
        except subprocess.TimeoutExpired:
            raise SshError("timeout") from None
        out = p.stdout.decode("utf-8", "replace")
        if p.returncode == 255:
            err = p.stderr.decode("utf-8", "replace").lower()
            if "permission denied" in err:
                raise SshError("denied")
            if "host key" in err:
                raise SshError("host_key")
            if err.strip() or not out.strip():
                raise SshError("unreachable")
        if len(out) > OUTPUT_MAX:
            out = out[:OUTPUT_MAX // 2] + "\n... [cut] ...\n" + out[-OUTPUT_MAX // 2:]
        return Result(p.returncode, out)
    finally:
        shutil.rmtree(folder, ignore_errors=True)
