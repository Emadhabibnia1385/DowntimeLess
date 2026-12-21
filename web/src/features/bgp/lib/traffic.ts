import type { BgpEdge, BgpTrafficBasis } from "@/api/generated/model";

export type Basis = BgpTrafficBasis | null;

/** Mbit/s (bytes) or new connections a minute (conns) of an edge; null when it has none. */
export function edgeValue(edge: BgpEdge, basis: Basis): number | null {
	if (basis === "bytes") return edge.traffic_mbps ?? null;
	if (basis === "conns") return edge.traffic_conns_per_min ?? null;
	return null;
}

/** Each edge's share (0..100) of the group total; null without data or with a zero total. */
export function splitShares(edges: readonly BgpEdge[], basis: Basis): Map<BgpEdge, number | null> {
	const total = edges.reduce((sum, edge) => sum + (edgeValue(edge, basis) ?? 0), 0);
	return new Map(
		edges.map((edge) => {
			const value = edgeValue(edge, basis);
			return [edge, value === null || total <= 0 ? null : Math.round((value * 1000) / total) / 10];
		}),
	);
}

/** Largest share first, edges without data last. */
export function byShare(shares: Map<BgpEdge, number | null>): BgpEdge[] {
	return [...shares.keys()].sort((a, b) => (shares.get(b) ?? -1) - (shares.get(a) ?? -1));
}
