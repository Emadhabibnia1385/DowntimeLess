import type { BgpEdge } from "@/api/generated/model";

export const EDGE_TEXT = {
	ok: "text-success",
	degraded: "text-warning",
	broken: "text-danger",
	down: "text-danger",
	unknown: "text-muted",
} as const satisfies Record<BgpEdge["state"], string>;
