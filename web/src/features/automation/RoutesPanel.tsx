import { EmptyState, SectionCard, StatusChip } from "@nyxon/nasim";
import type { RouteEdge, RoutesOut } from "@/api/generated/model";
import { formatDateTime, t } from "@/strings";
import { edgeTone } from "./groupLib";

const c = t.failoverGroups;

// Read only: which Iran relay feeds which foreign exit, per group and per Cloudflare domain.
export function RoutesPanel({ data }: { data: RoutesOut }) {
	const names = new Map(data.servers.map((s) => [s.id, s.name]));
	return (
		<div className="flex flex-col gap-4">
			<p className="text-sm leading-7 text-muted">{c.routesIntro}</p>
			<SectionCard title={c.routesGroups}>
				{data.groups.length === 0 ? (
					<p className="text-sm text-muted">{c.empty}</p>
				) : (
					<div className="flex flex-col gap-4">
						{data.groups.map((g) => (
							<div key={g.id} className="flex min-w-0 flex-col gap-2">
								<bdi dir="ltr" className="font-medium [overflow-wrap:anywhere]">
									{g.name}
								</bdi>
								<Edges edges={g.edges} names={names} active={g.current_server_id ?? undefined} />
							</div>
						))}
					</div>
				)}
			</SectionCard>
			<SectionCard
				title={c.routesDomains}
				description={data.synced_at ? c.routesSynced(formatDateTime(data.synced_at)) : undefined}
			>
				{data.domains.length === 0 ? (
					<EmptyState title={c.routesNoDomains} />
				) : (
					<div className="grid items-start gap-4 lg:grid-cols-2">
						{data.domains.map((d) => (
							<div
								key={d.name}
								className="flex min-w-0 flex-col gap-2 rounded-xl border border-border p-3"
							>
								<bdi dir="ltr" className="font-medium [overflow-wrap:anywhere]">
									{d.name}
								</bdi>
								<Edges edges={d.edges} names={names} />
							</div>
						))}
					</div>
				)}
			</SectionCard>
		</div>
	);
}

function Edges({
	edges,
	names,
	active,
}: {
	edges: RouteEdge[];
	names: Map<number, string>;
	active?: number;
}) {
	if (edges.length === 0) return <p className="text-sm text-muted">{c.routesNone}</p>;
	return (
		<ul className="flex flex-col gap-1 text-sm">
			{edges.map((e) => (
				<li
					key={e.relay_id + "-" + e.exit_id}
					className="flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-lg bg-surface-secondary px-3 py-2"
				>
					<span className="min-w-0 [overflow-wrap:anywhere]">
						{(names.get(e.relay_id) ?? "#" + e.relay_id) +
							" ← " +
							(names.get(e.exit_id) ?? "#" + e.exit_id)}
					</span>
					<span className="flex flex-wrap gap-2">
						{active !== undefined && (e.relay_id === active || e.exit_id === active) ? (
							<StatusChip tone="info" label={c.active} size="sm" />
						) : null}
						<StatusChip
							tone={edgeTone(e.state)}
							label={c.edgeStates[e.state] ?? c.edgeStates.unknown}
							size="sm"
						/>
					</span>
				</li>
			))}
		</ul>
	);
}
