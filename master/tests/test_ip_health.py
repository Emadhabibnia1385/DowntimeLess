"""Per-address connection quality: a network that resends only toward one address of a server moves the name off it."""
import time

import pytest

from app.features.failover_groups import ip_health, service
from cf_fake import install
from test_failover_groups import B1, B2, MAIN, NAME, World

EXTRA = "1.0.0.1"


@pytest.fixture
def cf(monkeypatch):
    return install(monkeypatch)


@pytest.fixture
def w(owner, tg, cf):
    world = World(owner, tg, cf)
    now = int(time.time())
    world.db.execute("INSERT INTO server_ips(workspace_id,server_id,ip,created) VALUES(1,?,?,?)", (world.ids[MAIN], EXTRA, now))
    world.db.execute("INSERT INTO probe_ports VALUES(1,?,?,?)", (EXTRA, 443, now - 600))
    world.db.execute("UPDATE servers SET ipcheck_on=1 WHERE id=?", (world.ids[MAIN],))
    world.create()
    assert (EXTRA, 443) in set(service.probe_targets(world.db, 1))  # a name may move there: the relays watch it too
    world.probe({MAIN: 1, EXTRA: 1, B1: 1, B2: 1})
    assert world.tick(now) == "ready"
    yield world
    world.db.close()


def switch(w, on):
    w.db.execute("INSERT OR REPLACE INTO settings(workspace_id,key,value) VALUES(1,'ip_switch',?)", (str(on),))


def rounds(w, now, bad_on=MAIN, clean_on=EXTRA):
    for t in (now - ip_health.INTERVAL_S, now):
        ip_health.store(w.db, w.ids[MAIN], t, [(bad_on, "5.125", 400, 220, 90), (clean_on, "5.125", 60, 2, 20),
                                               (bad_on, "91.251", 300, 3, 70), (clean_on, "91.251", 40, 0, 15)])


def test_parse_needs_a_finished_capture():
    assert ip_health.parse("78.157.36.61 5.125 856 510 200\n") is None
    assert ip_health.parse("78.157.36.61 5.125 856 510 200\nnoise\n78.157.42.131 5.125 131 7 40\ndone\n") == [
        ("78.157.36.61", "5.125", 856, 510, 200), ("78.157.42.131", "5.125", 131, 7, 40)]


def test_judge_blames_an_address_only_when_the_same_network_is_clean_on_another():
    rows = [("a", "5.125", 400, 200, 80), ("b", "5.125", 60, 3, 20), ("a", "5.214", 300, 120, 60), ("b", "5.214", 200, 90, 50),
            ("a", "2.147", 50, 40, 30), ("b", "2.147", 50, 0, 30), ("a", "192.15", 500, 400, 3), ("b", "192.15", 40, 0, 10)]
    out = ip_health.judge(rows)
    assert [b["prefix"] for b in out["a"]["bad"]] == ["5.125"]  # 5.214 resends on both: that network, not the address
    assert out["b"]["bad"] == [] and out["a"]["conns"] == 1250  # 2.147: too few connections; 192.15: three busy clients


def test_the_script_takes_only_addresses():
    assert "dst host 1.1.1.1 or dst host 1.0.0.1" in ip_health.script_for(["1.1.1.1", "1.0.0.1"])
    with pytest.raises(ValueError):
        ip_health.script_for(["1.1.1.1; reboot"])


def test_two_bad_rounds_move_the_name_to_the_clean_address_and_it_stays(w):
    now = int(time.time()) + 10
    switch(w, 1)
    rounds(w, now)
    w.tg.sent.clear()
    assert ip_health.decide(w.db, w.tg, now) == ["moved %s %s->%s" % (NAME, MAIN, EXTRA)]
    assert w.content() == EXTRA and w.tg.sent
    assert w.tick(now + 1) == "ready" and w.content() == EXTRA
    st = w.state()
    assert st["home"] == EXTRA and st["current"] == EXTRA and st["last_switch"]["reason"] == "ip_bad"
    # the load followed the name and the new address looks bad now: the cooldown keeps it from bouncing back
    rounds(w, now + 2 * ip_health.INTERVAL_S, bad_on=EXTRA, clean_on=MAIN)
    assert ip_health.decide(w.db, w.tg, now + 2 * ip_health.INTERVAL_S) == []
    assert w.content() == EXTRA


def test_a_problem_that_follows_the_name_stops_the_moves(w):
    """Seen live: the loss went with the name to its new address and back; after the cooldown the name stays and the owner hears why."""
    now = int(time.time()) + 10
    switch(w, 1)
    rounds(w, now)
    assert ip_health.decide(w.db, w.tg, now)[0].startswith("moved")
    w.tick(now + 1)
    later = now + ip_health.COOLDOWN_S + 60
    w.probe({MAIN: 1, EXTRA: 1, B1: 1, B2: 1})
    w.tick(later)
    rounds(w, later, bad_on=EXTRA, clean_on=MAIN)
    ip_health._told.clear()
    w.tg.sent.clear()
    assert ip_health.decide(w.db, w.tg, later) == ["told fanava %s (follows %s)" % (EXTRA, NAME)]
    assert w.content() == EXTRA and "دوباره منتقل نمی‌شود" in w.tg.sent[-1][1]
    # after FOLLOW_S the name may move once more
    much_later = now + ip_health.FOLLOW_S + 60
    w.tick(much_later)
    rounds(w, much_later, bad_on=EXTRA, clean_on=MAIN)
    assert ip_health.decide(w.db, w.tg, much_later) == ["moved %s %s->%s" % (NAME, EXTRA, MAIN)]


def test_one_bad_round_or_a_switch_that_is_off_moves_nothing(w):
    now = int(time.time()) + 10
    ip_health.store(w.db, w.ids[MAIN], now, [(MAIN, "5.125", 400, 220, 90), (EXTRA, "5.125", 60, 2, 20)])
    assert ip_health.decide(w.db, w.tg, now) == []
    rounds(w, now + ip_health.INTERVAL_S)
    ip_health._told.clear()
    assert ip_health.decide(w.db, w.tg, now + ip_health.INTERVAL_S) == ["told fanava %s" % MAIN]
    assert ip_health.decide(w.db, w.tg, now + ip_health.INTERVAL_S + 60) == []  # told once an hour
    assert w.content() == MAIN


def test_a_target_the_relays_see_down_is_not_used(w):
    now = int(time.time()) + 10
    switch(w, 1)
    w.probe({MAIN: 1, EXTRA: 0, B1: 1, B2: 1})
    w.tick(now)
    rounds(w, now)
    ip_health._told.clear()
    assert ip_health.decide(w.db, w.tg, now) == ["told fanava %s" % MAIN]
    assert w.content() == MAIN


def test_a_failed_write_gives_the_group_its_old_address_back(w, monkeypatch):
    now = int(time.time()) + 10
    switch(w, 1)
    rounds(w, now)
    real = service.failover.cloud
    with monkeypatch.context() as m:  # the PATCH is accepted but never lands
        m.setattr(service.failover, "cloud", lambda token, zone, method, *a, **k: None if method == "PATCH" else real(token, zone, method, *a, **k))
        assert ip_health.decide(w.db, w.tg, now)
    assert w.tick(now + 1) == "write_failed"
    assert w.state()["home"] == MAIN and w.content() == MAIN
