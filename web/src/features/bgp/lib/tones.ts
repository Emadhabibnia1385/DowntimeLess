import type { BgpEdge } from "@/api/generated/model";

export const EDGE_TEXT = {
	ok: "text-success",
	degraded: "text-warning",
	broken: "text-danger",
	down: "text-danger",
	unknown: "text-muted",
} as const satisfies Record<BgpEdge["state"], string>;

// A domain-to-relay line takes the accent: it is not a health state.
export const DOMAIN_TEXT = "text-accent-soft-foreground";
