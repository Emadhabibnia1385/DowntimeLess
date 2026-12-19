import type { BgpEdge, BgpMap, BgpNode } from "@/api/generated/model";

export const RELAY_H = 64;
export const HEAD_H = 44;
export const ROW_H = 26;
const GAP = 14;
const LANE = 72;
const MIN_W = 150;
const MAX_W = 260;

export type Box = { id: number; x: number; y: number; w: number; h: number };
export type Link = {
	key: string;
	relayId: number;
	exitId: number;
	state: BgpEdge["state"];
	d: string;
};
export type Layout = { height: number; relays: Box[]; exits: Box[]; links: Link[] };

/** A foreign server's box: a header and one row per address (one empty row when it has none). */
export const exitHeight = (node: BgpNode) => HEAD_H + Math.max(1, node.ips.length) * ROW_H;

// Foreign servers sit near the relays they connect to, so fewer lines cross.
function orderExits(exits: readonly BgpNode[], relayIndex: Map<number, number>): BgpNode[] {
	const score = (node: BgpNode) => {
		const at = node.peer_ids.flatMap((id) => relayIndex.get(id) ?? []);
		return at.length === 0 ? Number.POSITIVE_INFINITY : at.reduce((a, b) => a + b, 0) / at.length;
	};
	return exits
		.map((node, index) => ({ node, index, at: score(node) }))
		.sort((a, b) => (a.at === b.at ? a.index - b.index : a.at < b.at ? -1 : 1))
		.map((entry) => entry.node);
}

function stack(nodes: readonly BgpNode[], x: number, w: number, height: (n: BgpNode) => number) {
	let y = 0;
	return nodes.map((node) => {
		const box = { id: node.id, x, y, w, h: height(node) };
		y += box.h + GAP;
		return box;
	});
}

const bottom = (boxes: readonly Box[]) => {
	const last = boxes.at(-1);
	return last ? last.y + last.h : 0;
};

/** Boxes of both columns and one curve per (relay, address) pair, `width` pixels wide. */
export function computeLayout(map: BgpMap, width: number, iranOnRight: boolean): Layout {
	const w = Math.max(MIN_W, Math.min(MAX_W, Math.floor((width - LANE) / 2)));
	const iranX = iranOnRight ? width - w : 0;
	const foreignX = iranOnRight ? 0 : width - w;
	const relayIndex = new Map(map.relays.map((node, index) => [node.id, index]));
	const ordered = orderExits(map.exits, relayIndex);
	const relays = stack(map.relays, iranX, w, () => RELAY_H);
	const exits = stack(ordered, foreignX, w, exitHeight);
	const relayBox = new Map(relays.map((box) => [box.id, box]));
	const exitBox = new Map(exits.map((box) => [box.id, box]));
	const exitNode = new Map(ordered.map((node) => [node.id, node]));
	const links: Link[] = [];
	for (const edge of map.edges) {
		const from = relayBox.get(edge.relay_id);
		const to = exitBox.get(edge.exit_id);
		const exit = exitNode.get(edge.exit_id);
		if (!from || !to || !exit) continue;
		for (const ip of edge.ips) {
			const row = Math.max(
				0,
				exit.ips.findIndex((entry) => entry.ip === ip),
			);
			const x1 = iranOnRight ? from.x : from.x + from.w;
			const x2 = iranOnRight ? to.x + to.w : to.x;
			const y1 = from.y + RELAY_H / 2;
			const y2 = to.y + HEAD_H + row * ROW_H + ROW_H / 2;
			const mid = (x1 + x2) / 2;
			links.push({
				key: `${edge.relay_id}-${edge.exit_id}-${ip}`,
				relayId: edge.relay_id,
				exitId: edge.exit_id,
				state: edge.state,
				d: `M ${x1} ${y1} C ${mid} ${y1}, ${mid} ${y2}, ${x2} ${y2}`,
			});
		}
	}
	return { height: Math.max(bottom(relays), bottom(exits)), relays, exits, links };
}

/** The server keys a pick lights up: the picked one and everyone joined to it by a line. */
export function reachable(map: BgpMap, picked: string | null): Set<string> | null {
	if (picked === null) return null;
	const lit = new Set([picked]);
	for (const edge of map.edges) {
		const relay = `r:${edge.relay_id}`;
		const exit = `e:${edge.exit_id}`;
		if (picked === relay) lit.add(exit);
		if (picked === exit) lit.add(relay);
	}
	return lit;
}
