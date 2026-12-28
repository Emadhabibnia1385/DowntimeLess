"""Agent 0.3.8 data-path tests: the plan is checked, the client is pinned, rounds run in the background and report once."""
import socket
import threading
import time

import agent

OB = {"protocol": "vless", "settings": {"vnext": [{"address": "8.8.8.8", "port": 443, "users": [{"id": "u", "encryption": "none"}]}]}}
SHA = agent.XRAY_KNOWN["26.11.9"]


def plan(**over):
    base = {"items": [{"id": "g1s2", "label": "x", "outbound": OB}], "interval_s": 300, "speed_every_s": 1800, "speed_bytes": 1000,
            "check_host": "speed.cloudflare.com", "check_ip": "1.2.3.4", "xray": {"version": "26.11.9", "sha256": SHA}}
    base.update(over)
    return base


def test_plan_drops_bad_items_and_clamps_numbers():
    p = agent.dp_plan(plan(items=[{"id": "g1s2", "outbound": OB}, {"id": "../x", "outbound": OB},
                                  {"id": "g2s3", "outbound": {"protocol": "freedom"}}, "junk"], interval_s=5, speed_bytes=10 ** 9))
    assert [i["id"] for i in p["items"]] == ["g1s2"]
    assert p["interval_s"] == 60 and p["speed_bytes"] == 20_000_000
    assert agent.dp_plan(None) == {"items": []}
    assert agent.dp_plan(plan(check_host="bad host!", check_ip="nope"))["check_host"] == ""


def test_unknown_client_hash_is_never_fetched(monkeypatch):
    called = []
    monkeypatch.setattr(agent, "http_call", lambda *a, **k: called.append(a))
    assert agent.xray_binary({"master": "https://m", "key": "k"}, {"version": "26.11.9", "sha256": "0" * 64}) is None
    assert agent.xray_binary({"master": "https://m", "key": "k"}, {"version": "1.0.0", "sha256": SHA}) is None
    assert called == []


def test_xray_config_routes_each_port_to_its_outbound():
    cfg = agent.xray_config([{"id": "g1s2", "outbound": OB}, {"id": "g1s3", "outbound": OB}], [20001, 20002])
    assert [i["port"] for i in cfg["inbounds"]] == [20001, 20002]
    assert all(i["listen"] == "127.0.0.1" for i in cfg["inbounds"])
    assert cfg["routing"]["rules"][1] == {"type": "field", "inboundTag": ["i1"], "outboundTag": "o1"}
    assert OB.get("tag") is None  # the plan's outbound is not changed in place


def test_schedule_runs_one_round_at_a_time_and_keeps_results(monkeypatch):
    gate = threading.Event()
    rounds = []

    def fake_round(state, p, speed):
        rounds.append(speed)
        gate.wait(2)
        return [{"id": "g1s2", "ok": True, "ts": 1}]

    monkeypatch.setattr(agent, "dp_round", fake_round)
    state = {"dp_plan": agent.dp_plan(plan())}
    assert agent.dp_schedule(state, clock=lambda: 900) is True  # the start of the slot (phase 0, every 300 s)
    assert agent.dp_schedule(state, clock=lambda: 905) is False  # the first one still runs
    gate.set()
    state["dp_thread"].join(2)
    assert state["dp_results"] == [{"id": "g1s2", "ok": True, "ts": 1}]
    assert agent.dp_schedule(state, clock=lambda: 1000) is False  # not due yet
    assert agent.dp_schedule(state, clock=lambda: 1210) is True
    state["dp_thread"].join(2)
    assert rounds == [True, False]  # the first round measures speed, the next one only checks


def test_socks_errors_become_short_words():
    srv = socket.socket()
    srv.bind(("127.0.0.1", 0))
    srv.listen(1)
    port = srv.getsockname()[1]

    def refuse():
        c, _ = srv.accept()
        c.recv(3)
        c.sendall(b"\x05\x00")
        c.recv(64)
        c.sendall(b"\x05\x05\x00\x01\x00\x00\x00\x00\x00\x00")  # connection refused by the far end
        c.close()

    threading.Thread(target=refuse, daemon=True).start()
    try:
        agent.socks_https(port, "speed.cloudflare.com", "/", 0, "1.2.3.4", timeout=3)
        assert False, "expected an error"
    except RuntimeError as e:
        assert str(e) == "refused"
    srv.close()
    free = agent.free_ports(1)[0]
    try:
        agent.socks_https(free, "speed.cloudflare.com", "/", 0, timeout=1)
        assert False
    except RuntimeError as e:
        assert str(e) == "client"


def test_results_go_out_once_with_the_report(monkeypatch):
    sent = []
    monkeypatch.setattr(agent, "build_report", lambda state: {"jobs_done": [], "datapath": list(state.get("dp_results") or [])})
    monkeypatch.setattr(agent, "http_json", lambda url, body, key: sent.append(body) or {"interval_s": 30})
    state = agent.new_state({"master": "https://m", "agent_key": "k"})
    state["dp_results"] = [{"id": "g1s2", "ok": True}]
    agent.run_cycle(state)
    assert sent[0]["datapath"] == [{"id": "g1s2", "ok": True}] and state["dp_results"] == []


def test_wireguard_items_run_one_at_a_time(monkeypatch, tmp_path):
    active, peak = [], []
    lock = threading.Lock()

    def fake_https(port, host, path, max_bytes, ip="", timeout=10):
        with lock:
            active.append(port)
            peak.append(len(active))
        time.sleep(0.05)
        with lock:
            active.remove(port)
        return 200, 1.0, None

    class Proc:
        def kill(self):
            pass

        def wait(self, timeout=None):
            pass

    wg = {"protocol": "wireguard", "settings": {}}
    p = agent.dp_plan(plan(items=[{"id": "g1s%d" % n, "outbound": wg} for n in range(4)], speed_bytes=0))
    monkeypatch.setattr(agent, "DP_DIR", str(tmp_path))
    monkeypatch.setattr(agent, "xray_binary", lambda state, xr: "/bin/true")
    monkeypatch.setattr(agent.subprocess, "Popen", lambda *a, **k: Proc())
    monkeypatch.setattr(agent, "wait_ports", lambda ports, deadline: None)
    monkeypatch.setattr(agent, "socks_https", fake_https)
    out = agent.dp_round({}, p, False)
    assert [r["id"] for r in out] == ["g1s0", "g1s1", "g1s2", "g1s3"] and all(r["ok"] for r in out)
    assert max(peak) == 1


def test_each_relay_starts_only_in_its_own_slot(monkeypatch):
    monkeypatch.setattr(agent, "dp_round", lambda state, p, speed: [])
    state = {"dp_plan": agent.dp_plan(plan(phase_s=75))}
    assert agent.dp_schedule(state, clock=lambda: 900) is False  # 225 s into its slot: another relay's turn
    assert state["dp_next"] == 975
    assert agent.dp_schedule(state, clock=lambda: 980) is True
    state["dp_thread"].join(2)
    assert state["dp_next"] == 1275


def test_plan_keeps_only_clean_speed_sources():
    alt = [{"host": "cachefly.cachefly.net", "path": "/100mb.test"}, {"host": "bad host", "path": "/x"},
           {"host": "a.example", "path": "x\r\nHost: y"}, "junk", {"host": "b.example", "path": "/f?bytes=1"}]
    p = agent.dp_plan(plan(speed_alt=alt))
    assert p["speed_alt"] == [{"host": "cachefly.cachefly.net", "path": "/100mb.test"}, {"host": "b.example", "path": "/f?bytes=1"}]
    assert agent.dp_plan(plan())["speed_alt"] == []


def _round_with(monkeypatch, tmp_path, answers, alt):
    calls = []

    def fake_https(port, host, path, max_bytes, ip="", timeout=None):
        calls.append(host)
        if not max_bytes:
            return 200, 5.0, None
        status, mbps = answers[host]
        return status, 50.0, mbps

    class Proc:
        def kill(self):
            pass

        def wait(self, timeout=None):
            pass

    monkeypatch.setattr(agent, "DP_DIR", str(tmp_path))
    monkeypatch.setattr(agent, "xray_binary", lambda state, xr: "/bin/true")
    monkeypatch.setattr(agent.subprocess, "Popen", lambda *a, **k: Proc())
    monkeypatch.setattr(agent, "wait_ports", lambda ports, deadline: None)
    monkeypatch.setattr(agent, "socks_https", fake_https)
    out = agent.dp_round({}, agent.dp_plan(plan(speed_alt=alt)), True)
    return out[0], calls


def test_a_challenged_download_moves_to_the_next_source(monkeypatch, tmp_path):
    alt = [{"host": "a.example", "path": "/f"}, {"host": "b.example", "path": "/f"}]
    res, calls = _round_with(monkeypatch, tmp_path, {"speed.cloudflare.com": (403, 0.1), "a.example": (200, None), "b.example": (206, 42.0)}, alt)
    assert res["ok"] and res["mbps"] == 42.0
    assert calls == ["speed.cloudflare.com", "speed.cloudflare.com", "a.example", "b.example"]  # a.example sent a short page
    res, calls = _round_with(monkeypatch, tmp_path, {"speed.cloudflare.com": (200, 77.0)}, alt)
    assert res["mbps"] == 77.0 and calls == ["speed.cloudflare.com", "speed.cloudflare.com"]

