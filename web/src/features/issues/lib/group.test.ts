import { describe, expect, it } from "vitest";
import type { Issue } from "@/api/generated/model";
import { familyOf, groupIssues, valueOf } from "./group";

const issue = (over: Partial<Issue>): Issue => ({
	id: "x",
	server_id: 1,
	server_name: "de-1",
	code: "steal",
	severity: "warning",
	title: "steal بالا",
	suggestion: "تیکت بدهید",
	evidence: {},
	...over,
});

describe("familyOf", () => {
	it("keeps the part before a colon", () => {
		expect(familyOf("ping:1.2.3.4")).toBe("ping");
		expect(familyOf("offline")).toBe("offline");
	});
});

describe("valueOf", () => {
	it("shows the measured percent, the units, the days left and the relays", () => {
		expect(valueOf(issue({ evidence: { steal_pct: 12.8 } }))).toContain("۱۲");
		expect(
			valueOf(issue({ code: "failed_units", evidence: { units: ["a.service", "b.service"] } })),
		).toBe("a.service, b.service");
		expect(valueOf(issue({ code: "quota", evidence: { days_left: 5 } }))).toContain("۵ روز");
		expect(
			valueOf(issue({ code: "ping:1.1.1.1", evidence: { loss_pct: 40, relays: ["a", "b"] } })),
		).toContain("۲ رله");
		expect(valueOf(issue({ code: "reboot_required" }))).toBe("");
	});
});

describe("groupIssues", () => {
	const groups = groupIssues([
		issue({ id: "1", server_name: "a", evidence: { steal_pct: 10 } }),
		issue({ id: "2", server_name: "b", evidence: { steal_pct: 30 } }),
		issue({
			id: "3",
			code: "offline",
			severity: "critical",
			server_name: "c",
			evidence: { last_seen_s_ago: 600 },
		}),
		issue({
			id: "4",
			code: "blacklisted",
			severity: "critical",
			server_id: null,
			server_name: "x",
		}),
	]);

	it("makes one row per kind of problem with every server listed in it", () => {
		const steal = groups.find((g) => g.family === "steal");
		expect(steal?.items.map((i) => i.serverName)).toEqual(["a", "b"]);
		expect(steal?.title).toBe("استیل بالا (میزبان مجازی شلوغ)");
	});

	it("puts critical kinds before warnings and links only rows that have a server", () => {
		expect(groups.map((g) => g.severity)).toEqual(["critical", "critical", "warning"]);
		expect(groups.find((g) => g.family === "blacklisted")?.items[0].to).toBeNull();
		expect(groups.find((g) => g.family === "offline")?.items[0].to).toBe("server");
	});
});

describe("the Phase 1 detectors", () => {
	it("groups each new kind under its own Persian title", () => {
		const codes = [
			"rebooted",
			"ip_changed",
			"resized",
			"blacklisted",
			"relay_egress",
			"relay_filtered",
		];
		const groups = groupIssues(
			[...codes, "load_per_core", "quota", "quota_pair"].map((code) => issue({ id: code, code })),
		);
		expect(groups.map((group) => group.title)).not.toContain("steal بالا");
		expect(new Set(groups.map((group) => group.family)).size).toBe(9);
		expect(groups.find((group) => group.family === "quota")?.title).toBe("حجم ماهانه رو به پایان");
	});

	it("shows the days left of a quota and the new address of a changed IP", () => {
		expect(valueOf(issue({ code: "quota", evidence: { days_left: 1.5 } }))).toContain("روز");
		expect(valueOf(issue({ code: "ip_changed", evidence: { new_ip: "203.0.113.7" } }))).toBe(
			"203.0.113.7",
		);
	});
});

describe("phase 2 and 3 issues", () => {
	it("shows the ports", () => {
		expect(
			valueOf(issue({ code: "listener_missing", evidence: { ports: ["tcp/443", "tcp/22"] } })),
		).toBe("tcp/443, tcp/22");
	});
});

describe("forward issues", () => {
	it("groups each relay forward under one Persian title and shows the ports", () => {
		const groups = groupIssues([
			issue({ id: "a", code: "relay_forward_broken:3:21001", evidence: { ports: ["tcp/21001"] } }),
			issue({
				id: "b",
				code: "relay_forward_broken:4:all",
				evidence: { ports: ["tcp/21001", "tcp/21002"] },
			}),
			issue({ id: "c", code: "dnat_dead_target", evidence: { ports: ["tcp/21005"] } }),
		]);
		const forward = groups.find((g) => g.family === "relay_forward_broken");
		expect(forward?.title).toBe("فوروارد لوکیشن روی رله خراب");
		expect(forward?.items.map((i) => i.value)).toEqual(["tcp/21001", "tcp/21001, tcp/21002"]);
		expect(groups.find((g) => g.family === "dnat_dead_target")?.title).toBe(
			"قانون DNAT به مقصد مرده",
		);
	});
});

describe("drift issues", () => {
	it("shows live against file counts and the sysctl keys", () => {
		expect(valueOf(issue({ code: "drift_ipset", evidence: { live: 4120, file: 4186 } }))).toBe(
			"۴٬۱۲۰ زنده، ۴٬۱۸۶ در فایل",
		);
		expect(
			valueOf(issue({ code: "drift_sysctl", evidence: { keys: ["net.ipv4.ip_forward"] } })),
		).toBe("net.ipv4.ip_forward");
	});
});

describe("real-user quality issues", () => {
	it("shows MB per connection and the relay", () => {
		expect(
			valueOf(
				issue({
					code: "path_quality_low:203.0.113.1",
					evidence: { mb_per_conn: 0.01, relay: "iran-1" },
				}),
			),
		).toBe("۰٫۰۱ مگابایت در هر اتصال از iran-1");
	});
});
