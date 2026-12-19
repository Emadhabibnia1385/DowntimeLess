import { describe, expect, it } from "vitest";
import type { BgpEdge, BgpIp, BgpMap, BgpNode } from "@/api/generated/model";
import { computeLayout, exitHeight, HEAD_H, reachable, RELAY_H, ROW_H } from "./layout";

const ip = (address: string, over: Partial<BgpIp> = {}): BgpIp => ({
	id: null,
	ip: address,
	kind: "main",
	label: "",
	peer_ids: [],
	...over,
});

const node = (id: number, over: Partial<BgpNode> = {}): BgpNode => ({
	id,
	name: `s${id}`,
	role: "exit",
	status: "online",
	country: null,
	public_ip: null,
	last_seen: 1,
	ips: [],
	peer_ids: [],
	...over,
});

const edge = (
	relay: number,
	exit: number,
	ips: string[],
	over: Partial<BgpEdge> = {},
): BgpEdge => ({
	relay_id: relay,
	exit_id: exit,
	ips,
	via: ["dnat"],
	ports: [21001],
	state: "ok",
	verdict: null,
	loss_pct: null,
	rtt_ms: null,
	tcp_fail_pct: null,
	tunnel_active: null,
	...over,
});

const map = (over: Partial<BgpMap>): BgpMap => ({
	generated_at: 1,
	relays: [],
	exits: [],
	edges: [],
	chains: [],
	unassigned: [],
	note: "",
	summary: { relays: 0, exits: 0, edges: 0, broken: 0, unassigned: 0 },
	...over,
});

describe("computeLayout", () => {
	it("is empty for an empty map", () => {
		expect(computeLayout(map({}), 600, true)).toEqual({
			height: 0,
			relays: [],
			exits: [],
			links: [],
		});
	});

	it("puts Iran on the right in a right-to-left page and foreign servers on the left", () => {
		const layout = computeLayout(
			map({
				relays: [node(1, { role: "relay" })],
				exits: [node(2, { ips: [ip("198.51.100.2")] })],
			}),
			600,
			true,
		);
		const [relay] = layout.relays;
		const [exit] = layout.exits;
		expect(relay?.x).toBe(600 - (relay?.w ?? 0));
		expect(exit?.x).toBe(0);
		expect(
			layout.relays.concat(layout.exits).every((box) => box.x >= 0 && box.x + box.w <= 600),
		).toBe(true);
	});

	it("mirrors for a left-to-right page", () => {
		const layout = computeLayout(map({ relays: [node(1)], exits: [node(2)] }), 600, false);
		expect(layout.relays[0]?.x).toBe(0);
		expect(layout.exits[0]?.x).toBe(600 - (layout.exits[0]?.w ?? 0));
	});

	it("draws one curve per address, ending on that address's row of the foreign server", () => {
		const exit = node(2, {
			ips: [ip("198.51.100.2"), ip("198.51.100.77", { kind: "extra" })],
			peer_ids: [1, 3],
		});
		const layout = computeLayout(
			map({
				relays: [node(1), node(3)],
				exits: [exit],
				edges: [edge(1, 2, ["198.51.100.2"]), edge(3, 2, ["198.51.100.77"], { state: "broken" })],
			}),
			600,
			true,
		);
		expect(exitHeight(exit)).toBe(HEAD_H + 2 * ROW_H);
		expect(layout.links.map((link) => link.key)).toEqual(["1-2-198.51.100.2", "3-2-198.51.100.77"]);
		const [first, second] = layout.links;
		const end = (d: string | undefined) => Number(d?.split(" ").at(-1));
		expect(end(first?.d)).toBe(HEAD_H + ROW_H / 2);
		expect(end(second?.d)).toBe(HEAD_H + ROW_H + ROW_H / 2);
		expect(second?.state).toBe("broken");
		const start = layout.relays[1];
		expect(start?.y).toBe(RELAY_H + 14);
	});

	it("orders foreign servers by where their relays are, unconnected ones last", () => {
		const layout = computeLayout(
			map({
				relays: [node(1), node(2)],
				exits: [
					node(10, { peer_ids: [] }),
					node(11, { peer_ids: [2] }),
					node(12, { peer_ids: [1] }),
				],
			}),
			600,
			true,
		);
		expect(layout.exits.map((box) => box.id)).toEqual([12, 11, 10]);
	});

	it("skips an edge whose server is not in the map", () => {
		const layout = computeLayout(
			map({ relays: [node(1)], exits: [node(2)], edges: [edge(1, 99, ["1.1.1.1"])] }),
			600,
			true,
		);
		expect(layout.links).toEqual([]);
	});

	it("keeps both columns inside a narrow drawing", () => {
		const layout = computeLayout(map({ relays: [node(1)], exits: [node(2)] }), 320, true);
		expect(layout.relays[0]?.w).toBeGreaterThanOrEqual(150);
	});
});

describe("reachable", () => {
	const m = map({
		relays: [node(1), node(2)],
		exits: [node(10), node(11)],
		edges: [edge(1, 10, ["a"]), edge(2, 11, ["b"])],
	});
	it("is null while nothing is picked", () => expect(reachable(m, null)).toBeNull());
	it("lights the picked server and its neighbours", () => {
		expect([...(reachable(m, "r:1") ?? [])].sort()).toEqual(["e:10", "r:1"]);
		expect([...(reachable(m, "e:11") ?? [])].sort()).toEqual(["e:11", "r:2"]);
	});
});
