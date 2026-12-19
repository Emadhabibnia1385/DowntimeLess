import type { BgpEdge, BgpMap, BgpNode } from "@/api/generated/model";

export const RELAY_H = 64;
export const HEAD_H = 44;
export const ROW_H = 26;
export const DOMAIN_H = 40;
export const MAX_DOMAINS = 40;
const GAP = 14;
const LANE = 72;
const MIN_W = 150;
const MAX_W = 260;

export type Box = { id: number; x: number; y: number; w: number; h: number };
export type DomainBox = { name: string; x: number; y: number; w: number; h: number };
export type Link = {
	key: string;
	relayId: number;
	exitId: number;
	state: BgpEdge["state"];
	d: string;
};
export type DomainLink = { key: string; name: string; relayId: number; d: string };
export type Layout = {
	height: number;
	relays: Box[];
	exits: Box[];
	domains: DomainBox[];
	links: Link[];
	domainLinks: DomainLink[];
};

/** A foreign server's box: a header and one row per address (one empty row when it has none). */
export const exitHeight = (node: BgpNode) => HEAD_H + Math.max(1, node.ips.length) * ROW_H;

const mean = (values: readonly number[]) =>
	values.length === 0
		? Number.POSITIVE_INFINITY
		: values.reduce((a, b) => a + b, 0) / values.length;

// Boxes sit near what they connect to, so fewer lines cross; unconnected ones go last.
function byPosition<T>(items: readonly T[], at: (item: T) => number): T[] {
	return items
		.map((item, index) => ({ item, index, at: at(item) }))
		.sort((a, b) => (a.at === b.at ? a.index - b.index : a.at < b.at ? -1 : 1))
		.map((entry) => entry.item);
}

function stack(nodes: readonly BgpNode[], x: number, w: number, height: (n: BgpNode) => number) {
	let y = 0;
	return nodes.map((node) => {
		const box = { id: node.id, x, y, w, h: height(node) };
		y += box.h + GAP;
		return box;
	});
}

const bottom = (boxes: readonly { y: number; h: number }[]) => {
	const last = boxes.at(-1);
	return last ? last.y + last.h : 0;
};

/** Boxes of each column, a curve per (relay, address) and per domain line, `width` pixels wide. */
export function computeLayout(map: BgpMap, width: number, iranOnRight: boolean): Layout {
	const shown = map.domains.filter((d) => d.relay_ids.length > 0).slice(0, MAX_DOMAINS);
	const columns = shown.length > 0 ? 3 : 2;
	const w = Math.max(MIN_W, Math.min(MAX_W, Math.floor((width - LANE * (columns - 1)) / columns)));
	// from the start side: domains (when there are any), Iran, foreign
	const start = iranOnRight ? width - w : 0;
	const end = iranOnRight ? 0 : width - w;
	const iranX = columns === 3 ? Math.round((start + end) / 2) : start;
	const foreignX = end;
	const relayIndex = new Map(map.relays.map((node, index) => [node.id, index]));
	const exitsOrdered = byPosition(map.exits, (node) =>
		mean(node.peer_ids.flatMap((id) => relayIndex.get(id) ?? [])),
	);
	const domainsOrdered = byPosition(shown, (d) =>
		mean(d.relay_ids.flatMap((id) => relayIndex.get(id) ?? [])),
	);
	const relays = stack(map.relays, iranX, w, () => RELAY_H);
	const exits = stack(exitsOrdered, foreignX, w, exitHeight);
	let top = 0;
	const domains: DomainBox[] = domainsOrdered.map((d) => {
		const box = { name: d.name, x: start, y: top, w, h: DOMAIN_H };
		top += DOMAIN_H + GAP;
		return box;
	});
	const relayBox = new Map(relays.map((box) => [box.id, box]));
	const exitBox = new Map(exits.map((box) => [box.id, box]));
	const exitNode = new Map(exitsOrdered.map((node) => [node.id, node]));
	const side = (box: { x: number; w: number }, towardEnd: boolean) =>
		iranOnRight === towardEnd ? box.x : box.x + box.w;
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
			const x1 = side(from, true);
			const x2 = side(to, false);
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
	const domainLinks: DomainLink[] = [];
	for (const box of domains) {
		const domain = shown.find((d) => d.name === box.name);
		for (const relayId of domain?.relay_ids ?? []) {
			const to = relayBox.get(relayId);
			if (!to) continue;
			const x1 = side(box, true);
			const x2 = side(to, false);
			const y1 = box.y + DOMAIN_H / 2;
			const y2 = to.y + RELAY_H / 2;
			const mid = (x1 + x2) / 2;
			domainLinks.push({
				key: `${box.name}-${relayId}`,
				name: box.name,
				relayId,
				d: `M ${x1} ${y1} C ${mid} ${y1}, ${mid} ${y2}, ${x2} ${y2}`,
			});
		}
	}
	return {
		height: Math.max(bottom(relays), bottom(exits), bottom(domains)),
		relays,
		exits,
		domains,
		links,
		domainLinks,
	};
}

/** Keys a pick lights up: itself and all joined to it by a line (r: relay, e: exit, d: domain). */
export function reachable(map: BgpMap, picked: string | null): Set<string> | null {
	if (picked === null) return null;
	const lit = new Set([picked]);
	for (const edge of map.edges) {
		const relay = `r:${edge.relay_id}`;
		const exit = `e:${edge.exit_id}`;
		if (picked === relay) lit.add(exit);
		if (picked === exit) lit.add(relay);
	}
	for (const d of map.domains) {
		const key = `d:${d.name}`;
		if (picked === key) {
			for (const id of d.relay_ids) lit.add(`r:${id}`);
			for (const id of d.exit_ids) lit.add(`e:${id}`);
		} else if (
			d.relay_ids.some((id) => picked === `r:${id}`) ||
			d.exit_ids.some((id) => picked === `e:${id}`)
		) {
			lit.add(key);
		}
	}
	return lit;
}
