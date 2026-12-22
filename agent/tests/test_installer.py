"""The installer must enroll with any token the panel can make, also one that starts with a dash."""
import os
import subprocess
import sys

AGENT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def test_installer_passes_the_token_joined():
    with open(os.path.join(AGENT_DIR, "install-agent.sh"), encoding="utf-8") as f:
        script = f.read()
    assert '--token="${TOKEN}"' in script
    assert '--token "${TOKEN}"' not in script


def test_enroll_accepts_a_token_starting_with_a_dash(tmp_path):
    env = dict(os.environ, DL_AGENT_CONFIG=str(tmp_path / "agent.json"))
    run = subprocess.run([sys.executable, os.path.join(AGENT_DIR, "agent.py"), "enroll", "--master", "http://127.0.0.1:1", "--token=-abc"],
                         env=env, capture_output=True, text=True, timeout=60)
    assert "expected one argument" not in run.stderr
    assert run.returncode != 2
