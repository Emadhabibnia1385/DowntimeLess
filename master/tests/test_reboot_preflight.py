"""Before a reboot: a fixed service port inside the ephemeral range that `ip_local_reserved_ports` does not list can be
taken by an outgoing connection while the service is still starting (a tunnel client once connected to itself on an Xray
port and Xray exited 255)."""
import pytest

from checks_data import checks
from conftest import make_server, report


def send(owner, key, reserved="21001", pkgs=3, listeners=None, port_range=None):
    k = dict(checks()["kernel"], reserved_ports=reserved)
    if port_range:
        k["port_range"] = port_range
    c = checks(kernel=k, apt={"dpkg_audit": 0, "held_docker": False, "reboot_required_pkgs": pkgs})
    c["listeners"] = c["listeners"] + (listeners or [])
    r = report(owner, key, agent_version="0.3.3", checks=c)
    assert r.status_code == 200, r.text


def got(owner):
    return {i["code"]: i for i in owner.get("/api/v1/issues").json()}


def public(port, proc="xray", addr="0.0.0.0"):
    return {"proto": "tcp", "port": port, "proc": proc, "addr": addr}


@pytest.fixture
def key(owner):
    return make_server(owner, "de-1", "exit")[1]


def test_an_unreserved_fixed_port_in_the_ephemeral_range_warns_while_a_reboot_is_pending(owner, key):
    send(owner, key, listeners=[public(40443), public(45000, "backpack")])
    issue = got(owner)["reboot_preflight"]
    assert issue["severity"] == "warning" and issue["server_name"] == "de-1"
    assert issue["evidence"]["ports"] == ["tcp/40443", "tcp/45000"] and issue["evidence"]["packages"] == 3
    assert "net.ipv4.ip_local_reserved_ports" in issue["suggestion"]
    assert "reboot_pending_pkgs" in got(owner)  # the existing note stays


def test_reserved_ports_listed_as_ranges_or_single_ports_count(owner, key):
    send(owner, key, reserved="22,21001,40000-45000", listeners=[public(40443), public(45000, "backpack")])
    assert "reboot_preflight" not in got(owner)
    send(owner, key, reserved="40443", listeners=[public(40443), public(45000, "backpack")])
    assert got(owner)["reboot_preflight"]["evidence"]["ports"] == ["tcp/45000"]


def test_no_pending_reboot_means_no_preflight(owner, key):
    send(owner, key, pkgs=0, listeners=[public(40443)])
    assert "reboot_preflight" not in got(owner)


def test_loopback_ports_low_ports_and_the_ports_below_the_range_are_never_listed(owner, key):
    send(owner, key, listeners=[public(40123, addr="127.0.0.1"), public(40124, addr="::1"), public(443), public(22, "sshd"), public(8443)])
    assert "reboot_preflight" not in got(owner)


def test_the_agents_own_port_range_decides_what_is_ephemeral(owner, key):
    send(owner, key, listeners=[public(8443)], port_range="1024 65535")
    assert got(owner)["reboot_preflight"]["evidence"]["ports"] == ["tcp/8443"]


def test_no_reserved_ports_in_the_report_says_nothing_and_the_switch_hides_it(owner, key):
    c = checks(apt={"dpkg_audit": 0, "held_docker": False, "reboot_required_pkgs": 2})
    c["kernel"].pop("reserved_ports")
    c["listeners"] = c["listeners"] + [public(40443)]
    report(owner, key, agent_version="0.3.3", checks=c)
    assert "reboot_preflight" not in got(owner)  # an agent that cannot read it: no guess
    send(owner, key, listeners=[public(40443)])
    assert "reboot_preflight" in got(owner)
    owner.put("/api/v1/settings", json={"on_reboot_preflight": 0})
    assert "reboot_preflight" not in got(owner)
