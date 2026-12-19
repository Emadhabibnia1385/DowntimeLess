"""The domains of the BGP page: a read-only snapshot of one Cloudflare account, and the two guarded edits of a domain's lines."""
import json
import time

import httpx
import pytest

from app import failover
from app.db import connect
from app.features.bgp import dns, domains
from conftest import make_server, report
from test_bgp import EXIT_IP, RELAY2_IP, RELAY_IP, fleet, get, nft, rule

ZONES = [{"id": "z1", "name": "example.com"}, {"id": "z2", "name": "example.net"}]
TOKEN = "cf-token-1234567890"


def records():
    return {
        "z1": [
            {"id": "r1", "type": "A", "name": "nl.example.com", "content": RELAY_IP, "proxied": True, "ttl": 1},
            {"id": "r2", "type": "A", "name": "nl.example.com", "content": RELAY2_IP, "proxied": True, "ttl": 1},
            {"id": "r3", "type": "A", "name": "direct.example.com", "content": EXIT_IP, "proxied": False, "ttl": 300},
            {"id": "r4", "type": "CNAME", "name": "www.example.com", "content": "nl.example.com", "proxied": True, "ttl": 1},
            {"id": "r5", "type": "A", "name": "stray.example.com", "content": "192.0.2.77", "proxied": False, "ttl": 1},
            {"id": "r6", "type": "A", "name": "mixed.example.com", "content": RELAY_IP, "proxied": False, "ttl": 120},
            {"id": "r7", "type": "A", "name": "mixed.example.com", "content": "192.0.2.88", "proxied": False, "ttl": 120},
            {"id": "r8", "type": "TXT", "name": "t.example.com", "content": "v=spf1", "proxied": False, "ttl": 1},
        ],
        "z2": [{"id": "r9", "type": "AAAA", "name": "c.example.net", "content": "2001:db8::1", "proxied": False, "ttl": 1}],
    }


class Cloud:
    """A small Cloudflare: zones holding records, and every call made against it."""

    def __init__(self):
        self.zones, self.records, self.calls = list(ZONES), records(), []
        self.fail_zone = self.fail_write = self.refuse = None
        self.n = 100

    def list_zones(self, token):
        self.calls.append(("zones", token))
        if self.refuse:
            raise httpx.HTTPStatusError("x", request=None, response=type("R", (), {"status_code": self.refuse})())
        return list(self.zones)

    def read(self, token, zone_id):
        self.calls.append(("read", zone_id))
        if zone_id == self.fail_zone:
            raise failover.CloudError("incomplete")
        return [dict(r) for r in self.records[zone_id] if r["type"] in domains.TYPES]

    def cloud(self, token, zone, method, suffix="", **kwargs):
        self.calls.append((method, zone, suffix, kwargs.get("json")))
        if self.fail_write and method in ("POST", "DELETE"):
            raise httpx.ConnectError(token + " refused")
        recs = self.records[zone]
        if method == "POST":
            self.n += 1
            made = dict(kwargs["json"], id="new%d" % self.n)
            recs.append(made)
            return made
        found = next((r for r in recs if r["id"] == suffix.lstrip("/")), None)
        if found is None:
            raise httpx.HTTPStatusError("x", request=None, response=type("R", (), {"status_code": 404})())
        if method == "GET":
            return dict(found)
        recs.remove(found)
        return {"id": found["id"]}

    def writes(self):
        return [c for c in self.calls if c[0] in ("POST", "DELETE")]


@pytest.fixture
def cf(monkeypatch):
    cloud = Cloud()
    monkeypatch.setattr(failover, "zones", cloud.list_zones)
    monkeypatch.setattr(domains, "zone_records", cloud.read)
    monkeypatch.setattr(failover, "cloud", cloud.cloud)
    return cloud


def add_token(owner, label="cf-main", kind="cloudflare"):
    r = owner.post("/api/v1/credentials", json={"kind": kind, "label": label, "secret": TOKEN, "model": "" if kind == "cloudflare" else "gpt-4o-mini"})
    assert r.status_code == 201, r.text
    return r.json()["id"]


def follow(owner, cid=None):
    r = owner.put("/api/v1/bgp/dns/source", json={"credential_id": cid or add_token(owner)})
    assert r.status_code == 200, r.text
    return r.json()


def lined(owner, rid=None):
    """A fleet with a relay that reaches the exit, and the account followed."""
    eid, rid, r2 = fleet(owner, relay_rules=[rule(21001, EXIT_IP)])
    follow(owner)
    return eid, rid, r2


def domain(got, name):
    return next(d for d in got["domains"] if d["name"] == name)


def line_id(got, name, content):
    return next(l["id"] for l in domain(got, name)["lines"] if l["content"] == content)


def log_rows(kind):
    db = connect()
    try:
        return [json.loads(r["detail"]) for r in db.execute("SELECT detail FROM automation_log WHERE workspace_id=1 AND kind=?", (kind,))]
    finally:
        db.close()


def test_a_workspace_without_a_source_has_no_domains(owner):
    fleet(owner)
    got = get(owner)
    assert got["domains"] == [] and got["dns"] == {"credential_id": None, "label": "", "synced_at": 0, "error": "", "zones": 0, "failed_zones": 0, "records": 0}


def test_following_an_account_reads_it_once_and_maps_each_domain_to_its_relays_and_the_exit_behind_them(owner, cf):
    eid, rid, r2 = fleet(owner, relay_rules=[rule(21001, EXIT_IP)])
    got = follow(owner)
    assert got["label"] == "cf-main" and got["zones"] == 2 and got["failed_zones"] == 0 and got["error"] == "" and got["records"] == 8
    assert got["synced_at"] > 0
    m = get(owner)
    assert [d["name"] for d in m["domains"]] == ["direct.example.com", "mixed.example.com", "nl.example.com", "www.example.com"]
    nl = domain(m, "nl.example.com")
    assert nl["zone"] == "example.com" and nl["proxied"] is True
    assert (nl["relay_ids"], nl["exit_ids"]) == ([rid, r2], [eid])  # only iran-1 has a DNAT to the exit, and it is behind this name
    assert [(l["content"], l["server_id"], l["proxied"]) for l in nl["lines"]] == [(RELAY_IP, rid, True), (RELAY2_IP, r2, True)]
    www = domain(m, "www.example.com")
    assert www["lines"][0]["type"] == "CNAME" and www["lines"][0]["server_id"] == r2 and www["relay_ids"] == [r2] and www["exit_ids"] == []
    direct = domain(m, "direct.example.com")
    assert (direct["relay_ids"], direct["exit_ids"], direct["proxied"]) == ([], [eid], False)
    assert TOKEN not in json.dumps(m)


def test_a_record_pointing_at_no_server_shows_up_as_an_address_to_assign_only_inside_a_fleet_domain(owner, cf):
    lined(owner)
    m = get(owner)
    assert [(u["ip"], u["server_ids"], u["domains"]) for u in m["unassigned"]] == [("192.0.2.88", [], ["mixed.example.com"])]
    assert "stray.example.com" not in [d["name"] for d in m["domains"]]  # 192.0.2.77 has no server on any of its lines


def test_assigning_that_address_to_a_server_puts_the_line_behind_it(owner, cf):
    eid, _, _ = lined(owner)
    assert owner.post("/api/v1/bgp/ips", json={"server_id": eid, "ip": "192.0.2.88"}).status_code == 201
    m = get(owner)
    assert m["unassigned"] == [] and domain(m, "mixed.example.com")["exit_ids"] == [eid]


def test_a_failing_zone_keeps_its_last_rows_and_is_counted_while_the_rest_refresh(owner, cf):
    lined(owner)
    cf.fail_zone = "z2"
    cf.records["z1"] = [r for r in cf.records["z1"] if r["id"] != "r3"]
    got = owner.post("/api/v1/bgp/dns/sync").json()
    assert got["error"] == "incomplete" and got["failed_zones"] == 1 and got["records"] == 7
    m = get(owner)
    assert "direct.example.com" not in [d["name"] for d in m["domains"]]
    db = connect()
    assert db.execute("SELECT COUNT(*) FROM dns_records WHERE workspace_id=1 AND zone_id='z2'").fetchone()[0] == 1
    db.close()


def test_a_zone_that_left_the_account_is_forgotten(owner, cf):
    lined(owner)
    cf.zones = [ZONES[0]]
    assert owner.post("/api/v1/bgp/dns/sync").json()["records"] == 7


def test_cloudflare_refusing_the_token_is_recorded_without_the_secret_and_keeps_the_snapshot(owner, cf):
    lined(owner)
    cf.refuse = 403
    r = owner.post("/api/v1/bgp/dns/sync")
    assert r.status_code == 200 and r.json()["error"] == "auth" and r.json()["records"] == 8 and TOKEN not in r.text
    assert get(owner)["dns"]["error"] == "auth"
    cf.refuse = None
    assert owner.post("/api/v1/bgp/dns/sync").json()["error"] == ""


def test_following_another_account_drops_the_old_snapshot_and_stopping_forgets_everything(owner, cf):
    lined(owner)
    second = add_token(owner, "cf-second")
    cf.zones = [ZONES[1]]
    got = follow(owner, second)
    assert got["label"] == "cf-second" and got["records"] == 1
    assert get(owner)["domains"] == []
    stopped = owner.put("/api/v1/bgp/dns/source", json={"credential_id": None}).json()
    assert stopped["credential_id"] is None and stopped["records"] == 0


def test_only_a_cloudflare_credential_of_this_workspace_can_be_followed(owner, cf):
    assert owner.put("/api/v1/bgp/dns/source", json={"credential_id": 9999}).json()["code"] == "credential.not_found"
    assert owner.put("/api/v1/bgp/dns/source", json={"credential_id": add_token(owner, "oa", "openai")}).json()["code"] == "credential.wrong_kind"
    assert owner.post("/api/v1/bgp/dns/sync").json()["code"] == "bgp.no_source"


def test_deleting_the_credential_takes_the_source_and_its_snapshot_with_it(owner, cf):
    lined(owner)
    cid = get(owner)["dns"]["credential_id"]
    assert owner.delete("/api/v1/credentials/%d" % cid).status_code == 204
    m = get(owner)
    assert m["dns"]["credential_id"] is None and m["domains"] == []


def test_the_background_refresh_reads_only_snapshots_older_than_ten_minutes(owner, cf):
    lined(owner)
    reads = len([c for c in cf.calls if c[0] == "zones"])
    assert dns.sync_due() == 0 and len([c for c in cf.calls if c[0] == "zones"]) == reads
    assert dns.sync_due(int(time.time()) + dns.INTERVAL_S + 5) == 1 and len([c for c in cf.calls if c[0] == "zones"]) == reads + 1


# ---- adding a line ---------------------------------------------------------------------------------


def add(owner, name, ip):
    return owner.post("/api/v1/bgp/dns/lines", json={"name": name, "ip": ip})


def test_adding_a_line_creates_one_record_like_its_neighbours_and_logs_it(owner, cf):
    eid, rid, r2 = lined(owner)
    r = add(owner, "mixed.example.com", RELAY2_IP)
    assert r.status_code == 201, r.text
    got = r.json()
    assert (got["name"], got["type"], got["content"], got["proxied"], got["ttl"], got["server_id"]) == ("mixed.example.com", "A", RELAY2_IP, False, 120, r2)
    assert cf.writes() == [("POST", "z1", "", {"type": "A", "name": "mixed.example.com", "content": RELAY2_IP, "proxied": False, "ttl": 120})]
    mixed = domain(get(owner), "mixed.example.com")
    assert mixed["relay_ids"] == [rid, r2] and len(mixed["lines"]) == 3
    [entry] = log_rows("bgp_line_add")
    assert entry["name"] == "mixed.example.com" and entry["content"] == RELAY2_IP and TOKEN not in json.dumps(entry)


def test_a_line_to_an_ipv6_address_of_a_server_is_an_aaaa_record(owner, cf):
    eid, _, _ = lined(owner)
    assert owner.post("/api/v1/bgp/ips", json={"server_id": eid, "ip": "2001:db8::5"}).status_code == 201
    r = add(owner, "direct.example.com", "2001:db8::5")
    assert r.status_code == 201 and r.json()["type"] == "AAAA" and r.json()["ttl"] == 300
    assert cf.writes()[0][3]["type"] == "AAAA"


@pytest.mark.parametrize("name,ip,code", [
    ("stray.example.com", RELAY_IP, "bgp.line_invalid"),      # no line of this name ends at a server of ours
    ("nowhere.example.com", RELAY_IP, "bgp.line_invalid"),    # not in the snapshot at all
    ("nl.example.com", "198.51.100.200", "bgp.line_invalid"),  # an address no server owns
    ("nl.example.com", "not-an-ip", "bgp.line_invalid"),
    ("www.example.com", RELAY_IP, "bgp.line_invalid"),        # Cloudflare refuses an address next to an alias
    ("nl.example.com", RELAY_IP, "bgp.line_exists"),
])
def test_a_line_that_is_not_ours_to_add_is_refused_before_cloudflare_is_asked(owner, cf, name, ip, code):
    lined(owner)
    r = add(owner, name, ip)
    assert r.json()["code"] == code
    assert cf.writes() == []


def test_a_name_an_automatic_dns_rule_manages_cannot_be_edited_here(owner, cf):
    eid, _, _ = lined(owner)
    db = connect()
    db.execute("INSERT INTO automation_rules (workspace_id, server_id, kind, owner_id, config, created) VALUES (1,?,'dns',1,?,?)",
               (eid, json.dumps({"domain": "NL.example.com.", "kind": "A", "port": 443, "zone": "z1"}), int(time.time())))
    db.close()
    assert add(owner, "nl.example.com", EXIT_IP).json()["code"] == "bgp.line_managed"
    assert add(owner, "mixed.example.com", RELAY2_IP).status_code == 201
    line = line_id(get(owner), "nl.example.com", RELAY2_IP)
    assert owner.delete("/api/v1/bgp/dns/lines/%d" % line).json()["code"] == "bgp.line_managed"
    assert [c for c in cf.writes() if c[0] == "DELETE"] == []


def test_adding_with_no_followed_account_says_so(owner):
    fleet(owner)
    assert add(owner, "nl.example.com", RELAY_IP).json()["code"] == "bgp.no_source"


def test_cloudflare_failing_on_the_write_changes_nothing_here_and_never_echoes_the_token(owner, cf):
    lined(owner)
    cf.fail_write = True
    r = add(owner, "mixed.example.com", RELAY2_IP)
    assert r.status_code == 502 and r.json()["code"] == "cloud.unavailable" and "cf-token" not in r.text
    assert len(domain(get(owner), "mixed.example.com")["lines"]) == 2 and log_rows("bgp_line_add") == []


# ---- removing a line -------------------------------------------------------------------------------


def remove(owner, line):
    return owner.delete("/api/v1/bgp/dns/lines/%d" % line)


def test_removing_a_line_checks_cloudflare_deletes_the_record_and_logs_it(owner, cf):
    _, rid, r2 = lined(owner)
    victim = line_id(get(owner), "nl.example.com", RELAY2_IP)
    assert remove(owner, victim).status_code == 204
    assert cf.writes() == [("DELETE", "z1", "/r2", None)]
    assert ("GET", "z1", "/r2", None) in cf.calls  # looked at right before deleting
    nl = domain(get(owner), "nl.example.com")
    assert [l["content"] for l in nl["lines"]] == [RELAY_IP] and nl["relay_ids"] == [rid]
    [entry] = log_rows("bgp_line_remove")
    assert entry["content"] == RELAY2_IP and entry["record"] == "r2"


def test_the_last_line_of_a_name_is_never_removed(owner, cf):
    lined(owner)
    only = line_id(get(owner), "direct.example.com", EXIT_IP)
    assert remove(owner, only).json()["code"] == "bgp.line_last"
    assert cf.writes() == []


def test_a_record_that_belongs_to_no_fleet_domain_is_not_ours_to_remove(owner, cf):
    lined(owner)
    db = connect()
    stray = db.execute("SELECT id FROM dns_records WHERE workspace_id=1 AND record_id='r5'").fetchone()[0]
    db.close()
    assert remove(owner, stray).json()["code"] == "bgp.line_foreign" and cf.writes() == []


def test_a_record_changed_at_cloudflare_since_the_snapshot_is_not_deleted(owner, cf):
    lined(owner)
    victim = line_id(get(owner), "nl.example.com", RELAY2_IP)
    next(r for r in cf.records["z1"] if r["id"] == "r2")["content"] = "198.51.100.250"
    assert remove(owner, victim).json()["code"] == "bgp.line_stale" and cf.writes() == []


def test_a_record_already_gone_at_cloudflare_is_dropped_from_the_snapshot_with_a_stale_answer(owner, cf):
    lined(owner)
    victim = line_id(get(owner), "nl.example.com", RELAY2_IP)
    cf.records["z1"] = [r for r in cf.records["z1"] if r["id"] != "r2"]
    assert remove(owner, victim).json()["code"] == "bgp.line_stale"
    assert [l["content"] for l in domain(get(owner), "nl.example.com")["lines"]] == [RELAY_IP]


def test_an_unknown_line_is_404_and_a_failing_delete_keeps_the_row(owner, cf):
    lined(owner)
    assert remove(owner, 424242).json()["code"] == "bgp.line_not_found"
    victim = line_id(get(owner), "nl.example.com", RELAY2_IP)
    cf.fail_write = True
    r = remove(owner, victim)
    assert r.status_code == 502 and r.json()["code"] == "cloud.unavailable" and "cf-token" not in r.text
    assert len(domain(get(owner), "nl.example.com")["lines"]) == 2 and log_rows("bgp_line_remove") == []
