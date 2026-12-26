"""DNS failover groups against a fake Cloudflare: one record, a main server and ordered backups."""
import json
import time

import pytest

from app import failover
from app.db import connect
from app.features.failover_groups import service
from app.features.overview import probes as probe_plan
from cf_fake import GOOD, Z1, install, rid
from conftest import make_server, report

API = "/api/v1/automation/groups"
NAME = "grp.example.com"  # one A record, added to the fake below; a group needs public addresses
MAIN, B1, B2 = "1.1.1.1", "8.8.8.8", "9.9.9.9"


@pytest.fixture
def cf(monkeypatch):
    return install(monkeypatch)


class World:
    def __init__(self, owner, tg, cf):
        self.owner, self.tg, self.cf = owner, tg, cf
        self.db = connect()
        cf.records[Z1].append({"id": rid(50), "type": "A", "name": NAME, "content": MAIN, "proxied": False, "proxiable": True, "ttl": 60})
        cred = owner.post("/api/v1/credentials", json={"kind": "cloudflare", "label": "cf", "secret": GOOD})
        assert cred.status_code == 201, cred.text
        self.cred = cred.json()["id"]
        self.ids = {}
        for name, ip in (("fanava", MAIN), ("b1", B1), ("b2", B2)):
            sid, key = make_server(owner, name)
            report(owner, key, public_ip=ip)
            self.ids[ip] = sid
        self.relays = []
        for i in range(2):
            relay, key = make_server(owner, "relay-%d" % i, "relay")
            report(owner, key)
            self.relays.append(relay)
        now = int(time.time())
        for ip in (MAIN, B1, B2):
            self.db.execute("INSERT INTO probe_ports VALUES(1,?,?,?)", (ip, 443, now - 600))
        tg.sent.clear()

    def body(self, **over):
        return {"credential_id": self.cred, "zone_id": Z1, "name": NAME, "record_type": "A", "main_server_id": self.ids[MAIN],
                "backup_server_ids": [self.ids[B1], self.ids[B2]], "down_after_s": 60, "back_after_s": 120,
                "switch_back": True, "enabled": True, **over}

    def create(self, **over):
        r = self.owner.post(API, json=self.body(**over))
        assert r.status_code == 201, r.text
        self.gid = r.json()["id"]
        return r.json()

    def probe(self, health, relays=2):
        """health: ip -> 1/0; every relay probes every address three times, 30 s apart, just before each tick."""
        self.health, self.nrelays = health, relays

    def tick(self, at=None):
        at = at or int(time.time())
        self.db.execute("DELETE FROM probes")
        for relay in self.relays:
            self.db.execute("UPDATE servers SET last_seen=? WHERE id=?", (at, relay))
        for relay in self.relays[:self.nrelays]:
            for ip, ok in self.health.items():
                for age in (60, 30, 0):
                    self.db.execute("INSERT INTO probes(server_id,ts,target,port,ok) VALUES(?,?,?,443,?)", (relay, at - age, ip, ok))
        return service.tick(self.db, self.tg, at).get(self.gid)

    def state(self):
        return json.loads(self.db.execute("SELECT state FROM failover_groups WHERE id=?", (self.gid,)).fetchone()[0])

    def content(self):
        return self.cf.find(NAME, "A")[0]["content"]


@pytest.fixture
def w(owner, tg, cf):
    world = World(owner, tg, cf)
    yield world
    world.db.close()


def test_main_down_switches_to_the_first_healthy_backup_and_back(w):
    g = w.create()
    assert g["current_server_id"] == w.ids[MAIN] and g["backup_server_ids"] == [w.ids[B1], w.ids[B2]]
    now = int(time.time())
    w.probe({MAIN: 0, B1: 0, B2: 1})
    assert w.tick(now) == "main_down"  # first sight: the clock starts
    assert w.cf.writes() == []
    assert w.tick(now + 61) == "verifying"
    assert w.content() == B2  # B1 is down too, so the first healthy backup is B2
    writes = w.cf.writes()
    assert len(writes) == 1 and writes[0][0] == "PATCH" and writes[0][3] == {"content": B2}
    assert len(w.tg.sent) == 1 and B2 in w.tg.sent[0][1]
    log = w.db.execute("SELECT detail FROM automation_log WHERE kind='auto_group' AND title LIKE 'switching%'").fetchone()
    detail = json.loads(log[0])
    assert detail["before"]["content"] == MAIN and detail["after"]["content"] == B2 and detail["rollback"]["content"] == MAIN
    assert w.tick(now + 62) == "switched"
    # the main comes back: it must stay up for back_after_s before the record returns
    w.probe({MAIN: 1, B1: 0, B2: 1})
    assert w.tick(now + 100) == "returning"
    assert w.tick(now + 219) == "returning"
    assert w.tick(now + 221) == "verifying"
    assert w.content() == MAIN and len(w.cf.writes()) == 2 and len(w.tg.sent) == 2
    assert w.tick(now + 222) == "ready"


def test_one_relays_opinion_never_switches(w):
    w.create()
    now = int(time.time())
    w.probe({MAIN: 0, B1: 1, B2: 1}, relays=1)
    for dt in (0, 100, 400):
        assert w.tick(now + dt) == "ready"
    assert w.cf.writes() == [] and w.content() == MAIN


def test_without_switch_back_the_record_stays_on_the_backup(w):
    w.create(switch_back=False)
    now = int(time.time())
    w.probe({MAIN: 0, B1: 1, B2: 1})
    w.tick(now)
    assert w.tick(now + 61) == "verifying" and w.content() == B1
    w.probe({MAIN: 1, B1: 1, B2: 1})
    for dt in (100, 2000):
        assert w.tick(now + dt) == "switched"
    assert w.content() == B1


def test_a_record_changed_by_someone_else_is_left_alone(w):
    w.create()
    w.cf.find(NAME, "A")[0]["content"] = "4.4.4.4"
    now = int(time.time())
    w.probe({MAIN: 0, B1: 1, B2: 1})
    assert w.tick(now) == "conflict"
    assert w.tick(now + 120) == "conflict"
    assert w.cf.writes() == [] and w.content() == "4.4.4.4"
    w.cf.find(NAME, "A")[0].update(content=MAIN, ttl=300)  # a TTL change is someone else's change too
    assert w.tick(now + 200) == "conflict" and w.cf.writes() == []


def test_switches_are_capped_per_window(w):
    w.create()
    state = w.state()
    state["changes"] = [int(time.time()) - 60] * service.MAX_SWITCHES
    w.db.execute("UPDATE failover_groups SET state=? WHERE id=?", (json.dumps(state), w.gid))
    now = int(time.time())
    w.probe({MAIN: 0, B1: 1, B2: 1})
    w.tick(now)
    assert w.tick(now + 61) == "flapping"
    assert w.cf.writes() == [] and w.content() == MAIN


def test_a_write_that_did_not_apply_is_read_back_and_retried_later(w):
    w.create()
    now = int(time.time())
    w.probe({MAIN: 0, B1: 1, B2: 1})
    w.tick(now)
    w.cf.refuse_write = (500, 10000)
    assert w.tick(now + 61) == "cloud_error"
    assert w.state()["intent"]["to"] == B1  # the intent was saved before the call
    assert w.tick(now + 62) == "write_failed" and w.content() == MAIN
    assert w.tick(now + 63) == "verifying" and w.content() == MAIN  # waits RETRY_S
    assert w.tick(now + 62 + service.RETRY_S + 1) == "verifying" and w.content() == B1


def test_a_disabled_group_writes_nothing(w):
    w.create(enabled=False)
    now = int(time.time())
    w.probe({MAIN: 0, B1: 1, B2: 1})
    assert w.tick(now) is None and w.tick(now + 600) is None
    assert w.cf.writes() == [] and w.tg.sent == []
    assert w.owner.get(API).json()["groups"][0]["status"] == "paused"


def test_no_healthy_backup_means_no_change(w):
    w.create()
    now = int(time.time())
    w.probe({MAIN: 0, B1: 0, B2: 0})
    w.tick(now)
    assert w.tick(now + 61) == "no_backup" and w.cf.writes() == []


@pytest.mark.parametrize("over,code", [
    ({"backup_server_ids": []}, 422),
    ({"backup_server_ids": [1, 2, 3, 4]}, 422),
    ({"down_after_s": 45}, 422),
    ({"zone_id": "nope"}, 422),
    ({"name": "nl.example.com"}, 409),  # two A records on that name
    ({"name": "stray.example.com"}, 409),  # points at an address outside the group
])
def test_input_is_checked(w, over, code):
    r = w.owner.post(API, json=w.body(**over))
    assert r.status_code == code, r.text
    assert w.cf.writes() == []


def test_a_server_without_a_public_address_is_refused(w, owner):
    sid, _ = make_server(owner, "no-ip")
    r = owner.post(API, json=w.body(backup_server_ids=[sid]))
    assert r.status_code == 422 and r.json()["code"] == "group.no_ip"


def test_preview_update_delete_and_service_contract(w, owner):
    p = owner.post(API + "/preview", json=w.body())
    assert p.status_code == 200, p.text
    assert p.json()["record"]["content"] == MAIN and p.json()["current_server_id"] == w.ids[MAIN]
    assert w.cf.writes() == []
    g = w.create()
    again = owner.post(API, json=w.body())
    assert again.status_code == 409 and again.json()["code"] == "rule.dns_managed"
    r = owner.put("%s/%d" % (API, g["id"]), json=w.body(backup_server_ids=[w.ids[B2]], down_after_s=300))
    assert r.status_code == 200 and r.json()["backup_server_ids"] == [w.ids[B2]] and r.json()["down_after_s"] == 300
    groups = service.list_groups(w.db, 1)
    assert [x["id"] for x in groups] == [g["id"]]
    assert owner.delete("/api/v1/servers/%d" % w.ids[B2]).json()["code"] == "server.in_automation"
    assert owner.get(API + "/routes").status_code == 200
    assert owner.delete("%s/%d" % (API, g["id"])).status_code == 204
    assert service.list_groups(w.db, 1) == [] and w.cf.writes() == []
    assert w.cf.find(NAME, "A")[0]["id"] == rid(50)


def test_only_the_owner_with_a_session(client, owner):
    from app.deps import Actor
    from app.errors import DLError

    db = connect()
    with pytest.raises(DLError):
        service.save_group(db, 1, Actor(1, "admin", "session", 1), {})
    db.close()
    assert client.get(API, headers={"Authorization": "Bearer nope"}).status_code in (401, 403)


def test_a_relay_never_votes_on_its_own_address(owner, tg, cf):
    """A relay's DNAT skips its own traffic: it sees its port refused while every other relay gets through."""
    w = World(owner, tg, cf)
    now = int(time.time())
    me, one, two = [*w.relays, make_server(owner, "relay-x", "relay")[0]]
    w.db.execute("UPDATE servers SET public_ip=? WHERE id=?", ("4.4.4.4", me))
    w.db.execute("INSERT INTO server_ips(workspace_id,server_id,ip,created) VALUES(1,?,?,?)", (me, "4.4.8.8", now))

    def judged(port, votes, target="4.4.4.4"):
        w.db.execute("INSERT INTO probe_ports VALUES(1,?,?,?)", (target, port, now - 600))
        for sid, ok in votes.items():
            w.db.execute("UPDATE servers SET last_seen=? WHERE id=?", (now, sid))
            for age in (60, 30, 0):
                w.db.execute("INSERT INTO probes(server_id,ts,target,port,ok) VALUES(?,?,?,?,?)", (sid, now - age, target, port, ok))
        return failover.verdict(w.db, 1, target, port, now)

    assert judged(1001, {me: 0, one: 1, two: 1}) == "up"
    assert judged(1002, {me: 1, one: 0, two: 0}) == "down"  # reachable only from itself: down for everyone else
    assert judged(1003, {me: 1, one: 1}) == "unknown"  # its own vote is not the second relay
    assert judged(1004, {me: 0, one: 1, two: 1}, "4.4.8.8") == "up"  # an added address is its own too


def test_many_groups_share_the_probes_and_leave_room_for_the_exits(owner, monkeypatch):
    """Seven groups of four servers once pushed the last group and every exit port out of the plan, without a word."""
    db, now = connect(), int(time.time())
    relays = {}
    for i in range(5):
        sid, _ = make_server(owner, "r%d" % i, "relay")
        db.execute("UPDATE servers SET public_ip=?, last_seen=? WHERE id=?", ("4.4.4.%d" % i, now, sid))
        relays[sid] = "4.4.4.%d" % i
    listeners = {"checks": {"listeners": [{"proto": "tcp", "port": p, "proc": "xray", "addr": "0.0.0.0"} for p in (443, 8443)]}}
    for i in range(12):
        sid, _ = make_server(owner, "exit%d" % i)
        db.execute("UPDATE servers SET public_ip=?, last_report=? WHERE id=?", ("5.5.5.%d" % i, json.dumps(listeners), sid))
    wanted = [(ip, port) for port in range(19001, 19008) for ip in ("4.4.4.0", "4.4.4.1", "4.4.4.2", "9.9.9.9")]
    monkeypatch.setattr(probe_plan, "automation_targets", lambda db, ws: iter(wanted))

    def plans():
        return {sid: [(t["target"], t["port"]) for t in probe_plan.targets_for_relay(db, 1, now, sid)] for sid in relays}

    got = plans()
    for key in wanted:
        assert sum(key in plan for plan in got.values()) == probe_plan.VOTERS, key
    for sid, plan in got.items():
        assert len(plan) == len(set(plan)) <= probe_plan.TOTAL_MAX
        assert not any(ip == relays[sid] for ip, _ in plan)
        assert {ip for ip, _ in plan if ip.startswith("5.5.5.")} == {"5.5.5.%d" % i for i in range(12)}
    away = next(iter(relays))
    db.execute("UPDATE servers SET last_seen=? WHERE id=?", (now - 600, away))  # one relay went silent: the others take over its share
    got = {sid: plan for sid, plan in plans().items() if sid != away}
    assert all(sum(key in plan for plan in got.values()) >= 2 for key in wanted)
    monkeypatch.setattr(probe_plan, "automation_targets", lambda db, ws: iter(()))
    assert len(probe_plan.targets_for_relay(db, 1, now, away)) == 24  # without groups both ports of every exit, as before
    db.close()


def test_a_record_on_the_mains_added_ip_stays_there_and_comes_back_there(w):
    """Names spread over a server's addresses: the group serves the main from the added IP its record points at."""
    extra = "1.0.0.1"
    now = int(time.time())
    w.db.execute("INSERT INTO server_ips(workspace_id,server_id,ip,created) VALUES(1,?,?,?)", (w.ids[MAIN], extra, now))
    w.db.execute("INSERT INTO probe_ports VALUES(1,?,?,?)", (extra, 443, now - 600))
    w.cf.find(NAME, "A")[0]["content"] = extra
    g = w.create()
    assert g["current_server_id"] == w.ids[MAIN] and g["members"][0]["address"] == extra
    assert (extra, 443) in set(service.probe_targets(w.db, 1)) and (MAIN, 443) not in set(service.probe_targets(w.db, 1))
    # the main's own first IP is healthy, its added IP is not: the group judges the address it serves from
    w.probe({MAIN: 1, extra: 0, B1: 1, B2: 1})
    assert w.tick(now) == "main_down"
    assert w.tick(now + 61) == "verifying" and w.content() == B1
    w.probe({MAIN: 1, extra: 1, B1: 1, B2: 1})
    assert w.tick(now + 62) == "returning"
    assert w.tick(now + 183) == "verifying"
    assert w.content() == extra  # back to the added IP, not to the server's first address
    assert w.tick(now + 184) == "ready"
