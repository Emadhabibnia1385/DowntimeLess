import { EmptyState, FilterChips, Notice, UsageBar } from "@nyxon/nasim";
import { Link } from "@tanstack/react-router";
import { type ReactNode, useState } from "react";
import type { BgpEdge, BgpMap, BgpNode } from "@/api/generated/model";
import {
	countryName,
	flagOf,
	formatBitRate,
	formatDecimal,
	formatNumber,
	formatPercent,
	t,
} from "@/strings";
import { type Basis, byShare, edgeValue, splitShares } from "../lib/traffic";
import { EdgeChip, ServerChip } from "./chips";

const c = t.bgp;
const r = c.routes;
const SHOWN_PORTS = 3;
const VIEWS = ["relay", "exit"] as const;
type View = (typeof VIEWS)[number];
const isView = (value: string): value is View => (VIEWS as readonly string[]).includes(value);

function valueText(edge: BgpEdge, basis: Basis): string | null {
	const value = edgeValue(edge, basis);
	if (value === null) return null;
	return basis === "bytes" ? formatBitRate(value * 1e6) : r.conns(formatDecimal(value, 1));
}

function portsText(ports: readonly number[]): string {
	const shown = ports.slice(0, SHOWN_PORTS).map(formatNumber).join("، ");
	const more = ports.length - SHOWN_PORTS;
	return more > 0 ? `${shown} ${c.morePorts(formatNumber(more))}` : shown;
}

function ServerName({ node }: { node: BgpNode | undefined }) {
	if (!node) return <span>{t.common.none}</span>;
	const country = countryName(node.country);
	return (
		<span className="flex min-w-0 items-center gap-2">
			<span aria-hidden className="shrink-0 text-lg leading-none">
				{flagOf(node.country)}
			</span>
			<span className="flex min-w-0 flex-col">
				<Link
					to="/servers/$serverId"
					params={{ serverId: String(node.id) }}
					className="truncate font-semibold text-accent-soft-foreground underline-offset-4 hover:underline"
				>
					{node.name}
				</Link>
				{country ? <span className="truncate text-xs text-muted">{country}</span> : null}
			</span>
		</span>
	);
}

/** One line of a card: the server on the other side, its state, ports, rate and share bar. */
function EdgeRow({
	edge,
	other,
	share,
	basis,
	owner,
}: {
	edge: BgpEdge;
	other: BgpNode | undefined;
	share: number | null;
	basis: Basis;
	owner: string;
}) {
	const value = valueText(edge, basis);
	const ports = portsText(edge.ports);
	return (
		<li className="flex flex-col gap-2 rounded-xl bg-surface-secondary p-3" data-testid="route-row">
			<div className="flex flex-wrap items-center justify-between gap-2">
				<ServerName node={other} />
				<EdgeChip state={edge.state} />
			</div>
			<div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted">
				<span>
					{edge.via.map((v) => c.via[v]).join("، ")}
					{edge.tunnel_active === false ? ` (${c.tunnelStopped})` : ""}
				</span>
				{ports ? <span>{r.ports(ports)}</span> : null}
				{value ? <span className="text-foreground">{value}</span> : null}
			</div>
			{share === null ? (
				<p className="text-xs text-muted">{r.noData}</p>
			) : (
				<UsageBar
					label={r.shareOf(owner)}
					used={share}
					total={100}
					valueText={formatPercent(share)}
					warningAt={101}
					dangerAt={101}
					size="compact"
				/>
			)}
		</li>
	);
}

function NodeCard({
	node,
	count,
	rate,
	fleetShare,
	children,
}: {
	node: BgpNode;
	count: string;
	rate: string | null;
	fleetShare: number | null | undefined;
	children: ReactNode;
}) {
	return (
		<article
			className="flex min-w-0 flex-col gap-3 rounded-2xl border border-border bg-surface p-4"
			data-testid="route-card"
		>
			<header className="flex flex-wrap items-start justify-between gap-2">
				<ServerName node={node} />
				<ServerChip status={node.status} />
			</header>
			<p className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted">
				<span>{count}</span>
				{rate ? <span className="text-foreground">{rate}</span> : null}
				{fleetShare != null ? <span>{r.fleetShare(formatPercent(fleetShare))}</span> : null}
			</p>
			{children}
		</article>
	);
}

function nodeRate(node: BgpNode, basis: Basis): string | null {
	if (basis === "bytes" && node.traffic_mbps != null) return formatBitRate(node.traffic_mbps * 1e6);
	if (basis === "conns" && node.traffic_conns_per_min != null)
		return r.conns(formatDecimal(node.traffic_conns_per_min, 1));
	return null;
}

function RelayCards({ map }: { map: BgpMap }) {
	const exits = new Map(map.exits.map((node) => [node.id, node]));
	return (
		<ul aria-label={r.relayCards} className="grid gap-4 lg:grid-cols-2">
			{map.relays.map((relay) => {
				const edges = map.edges.filter((edge) => edge.relay_id === relay.id);
				const basis = edges[0]?.traffic_basis ?? null;
				const shares = new Map(edges.map((edge) => [edge, edge.traffic_share_pct ?? null]));
				return (
					<li key={relay.id} className="min-w-0">
						<NodeCard
							node={relay}
							count={r.exitsCount(formatNumber(edges.length))}
							rate={nodeRate(relay, basis)}
							fleetShare={relay.traffic_share_pct}
						>
							{edges.length === 0 ? (
								<p className="text-sm text-muted">{r.noEdges}</p>
							) : (
								<ul className="flex flex-col gap-2">
									{byShare(shares).map((edge) => (
										<EdgeRow
											key={edge.exit_id}
											edge={edge}
											other={exits.get(edge.exit_id)}
											share={shares.get(edge) ?? null}
											basis={basis}
											owner={relay.name}
										/>
									))}
								</ul>
							)}
						</NodeCard>
					</li>
				);
			})}
		</ul>
	);
}

function ExitCards({ map }: { map: BgpMap }) {
	const relays = new Map(map.relays.map((node) => [node.id, node]));
	const basis = map.traffic.basis;
	const fed = map.exits.filter((node) => map.edges.some((edge) => edge.exit_id === node.id));
	return (
		<ul aria-label={r.exitCards} className="grid gap-4 lg:grid-cols-2">
			{fed.map((exit) => {
				const shares = splitShares(
					map.edges.filter((edge) => edge.exit_id === exit.id),
					basis,
				);
				return (
					<li key={exit.id} className="min-w-0">
						<NodeCard
							node={exit}
							count={r.relaysCount(formatNumber(shares.size))}
							rate={nodeRate(exit, basis)}
							fleetShare={exit.traffic_share_pct}
						>
							<ul className="flex flex-col gap-2">
								{byShare(shares).map((edge) => (
									<EdgeRow
										key={edge.relay_id}
										edge={edge}
										other={relays.get(edge.relay_id)}
										share={shares.get(edge) ?? null}
										basis={basis}
										owner={exit.name}
									/>
								))}
							</ul>
						</NodeCard>
					</li>
				);
			})}
		</ul>
	);
}

/** Which Iran relay feeds which foreign exit, and how the forwarded traffic splits between them. */
export function RoutesPanel({ map }: { map: BgpMap }) {
	const [view, setView] = useState<View>("relay");
	if (map.relays.length === 0 && map.edges.length === 0)
		return <EmptyState title={c.emptyConnectionsTitle} description={c.emptyConnections} />;
	const { basis, edges, edges_with_data: withData } = map.traffic;
	const note = basis === "bytes" ? r.basisBytes : basis === "conns" ? r.basisConns : r.basisNone;
	return (
		<div className="flex min-w-0 flex-col gap-4">
			<FilterChips
				label={r.viewLabel}
				value={view}
				onChange={(value) => isView(value) && setView(value)}
				options={[
					{ value: "relay", label: r.byRelay },
					{ value: "exit", label: r.byExit },
				]}
			/>
			<Notice tone={basis ? "neutral" : "info"}>
				{note}
				{basis && withData < edges
					? ` ${r.partial(formatNumber(withData), formatNumber(edges))}`
					: ""}
			</Notice>
			{view === "relay" ? <RelayCards map={map} /> : <ExitCards map={map} />}
		</div>
	);
}
