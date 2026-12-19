import { StatusChip } from "@nyxon/nasim";
import type { BgpEdge } from "@/api/generated/model";
import { t } from "@/strings";

const EDGE_TONES = {
	ok: "success",
	degraded: "warning",
	broken: "danger",
	down: "danger",
	unknown: "neutral",
} as const;

/** A connection's state as a word on a tinted chip. */
export function EdgeChip({ state }: { state: BgpEdge["state"] }) {
	return <StatusChip tone={EDGE_TONES[state]} label={t.bgp.state[state]} size="sm" />;
}

const SERVER_TONES: Record<string, "success" | "danger" | "neutral"> = {
	online: "success",
	offline: "danger",
};

/** Whether a server reports: online, offline or not installed yet. */
export function ServerChip({ status }: { status: string }) {
	const label =
		status === "online" || status === "offline" || status === "pending" ? t.status[status] : status;
	return <StatusChip tone={SERVER_TONES[status] ?? "neutral"} label={label} size="sm" />;
}
