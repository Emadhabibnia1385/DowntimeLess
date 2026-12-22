import os
import stat

import pytest

import agent

KEY = "ssh-ed25519 " + "A" * 68


@pytest.fixture
def home(tmp_path, monkeypatch):
    monkeypatch.setenv("DL_SSH_DIR", str(tmp_path / ".ssh"))
    monkeypatch.setenv("DL_SSH_HOST_GLOB", str(tmp_path / "ssh_host_*_key.pub"))
    (tmp_path / "ssh_host_ed25519_key.pub").write_text("ssh-ed25519 " + "B" * 68 + " root@x\n")
    monkeypatch.setattr(agent, "run_cmd", lambda argv, timeout=25: ("port 2224\npermitrootlogin without-password\npubkeyauthentication yes", 0))
    return tmp_path / ".ssh" / "authorized_keys"


def test_install_keeps_other_keys_and_replaces_only_ours(home):
    home.parent.mkdir()
    home.write_text("ssh-rsa AAAA owner@mac\n")
    out = agent.job_ssh_key_install({"public_key": KEY}, {})
    agent.job_ssh_key_install({"public_key": KEY.replace("A" * 68, "C" * 68)}, {})
    lines = home.read_text().splitlines()
    assert out == {"ports": [2224], "host_keys": ["ssh-ed25519 " + "B" * 68]}
    assert lines[0] == "ssh-rsa AAAA owner@mac" and len(lines) == 2 and "C" * 68 in lines[1]
    assert stat.S_IMODE(os.stat(home).st_mode) == 0o600
    agent.job_ssh_key_remove({}, {})
    assert home.read_text() == "ssh-rsa AAAA owner@mac\n"


@pytest.mark.parametrize("key", ["", "ssh-rsa AAAA", KEY + "\nssh-rsa x", 'command="id" ' + KEY, None])
def test_only_one_plain_key_is_accepted(home, key):
    with pytest.raises(ValueError):
        agent.job_ssh_key_install({"public_key": key}, {})


def test_symlink_and_closed_root_login_are_refused(home, monkeypatch, tmp_path):
    home.parent.mkdir()
    home.symlink_to(tmp_path / "elsewhere")
    with pytest.raises(RuntimeError):
        agent.job_ssh_key_install({"public_key": KEY}, {})
    monkeypatch.setattr(agent, "run_cmd", lambda argv, timeout=25: ("port 22\npermitrootlogin no", 0))
    with pytest.raises(RuntimeError):
        agent.job_ssh_key_install({"public_key": KEY}, {})


def test_needs_the_full_level(home):
    res = agent.run_job({"id": 1, "kind": "ssh_key_install", "args": {"public_key": KEY}}, {"permission": "safe"})
    assert res["status"] == "rejected" and not home.exists()
