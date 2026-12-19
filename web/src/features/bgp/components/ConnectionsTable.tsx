import { EmptyState, StaticTable } from "@nyxon/nasim";
import { Link } from "@tanstack/react-router";
import type { BgpEdge, BgpMap, BgpNode } from "@/api/generated/model";
import { formatMs, formatNumber, formatPercent, t } from "@/strings";
import { EdgeChip } from "./chips";

const c = t.bgp;
const ORDER: Record<BgpEdge["state"], number> = {
	broken: 0,
	down: 1,
	degraded: 2,
	unknown: 3,
	ok: 4,
};
const SHOWN_PORTS = 4;

function ServerLink({ node }: { node: BgpNode | undefined }) {
	if (!node) return <span>{t.common.none}</span>;
	return (
		<Link
			to="/servers/$serverId"
			params={{ serverId: String(node.id) }}
			className="font-semibold text-accent-soft-foreground underline-offset-4 hover:underline"
		>
			{node.name}
		</Link>
	);
}

function portsText(ports: readonly number[]): string {
	const shown = ports.slice(0, SHOWN_PORTS).map(formatNumber).join("، ");
	const more = ports.length - SHOWN_PORTS;
	return more > 0 ? `${shown} ${c.morePorts(formatNumber(more))}` : shown || t.common.none;
}

function qualityText(edge: BgpEdge): string {
	const loss = edge.tcp_fail_pct ?? edge.loss_pct;
	if (loss === null && edge.rtt_ms === null) return c.noQuality;
	return c.quality(
		loss === null ? t.common.none : formatPercent(loss),
		edge.rtt_ms === null ? t.common.none : formatMs(edge.rtt_ms),
	);
}

export function ConnectionsTable({ map }: { map: BgpMap }) {
	if (map.edges.length === 0)
		return <EmptyState title={c.emptyConnectionsTitle} description={c.emptyConnections} />;
	const relays = new Map(map.relays.map((node) => [node.id, node]));
	const exits = new Map(map.exits.map((node) => [node.id, node]));
	const rows = [...map.edges].sort(
		(a, b) =>
			ORDER[a.state] - ORDER[b.state] ||
			(relays.get(a.relay_id)?.name ?? "").localeCompare(relays.get(b.relay_id)?.name ?? ""),
	);
	return (
		<StaticTable
			caption={c.connectionsLabel}
			className="min-w-[48rem]"
			columns={[
				c.columns.relay,
				c.columns.exit,
				c.columns.address,
				c.columns.via,
				c.columns.ports,
				c.columns.state,
				c.columns.quality,
			]}
			rows={rows.map((edge) => ({
				id: `${edge.relay_id}-${edge.exit_id}`,
				cells: [
					<ServerLink key="relay" node={relays.get(edge.relay_id)} />,
					<ServerLink key="exit" node={exits.get(edge.exit_id)} />,
					<span key="ip" dir="ltr" className="font-mono text-xs">
						{edge.ips.join(" ")}
					</span>,
					<span key="via">
						{edge.via.map((v) => c.via[v]).join("، ")}
						{edge.tunnel_active === false ? ` (${c.tunnelStopped})` : ""}
					</span>,
					<span key="ports" className="text-xs">
						{portsText(edge.ports)}
					</span>,
					<EdgeChip key="state" state={edge.state} />,
					<span key="quality" className="text-xs text-muted">
						{qualityText(edge)}
					</span>,
				],
			}))}
		/>
	);
}
