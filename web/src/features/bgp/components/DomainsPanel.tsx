import { Button, EmptyState, Notice, StaticTable, StatusChip } from "@nyxon/nasim";
import { Link } from "@tanstack/react-router";
import type { UseQueryResult } from "@tanstack/react-query";
import { useState } from "react";
import type { CredentialOut, DomainRecord, DomainsOut } from "@/api/generated/model";
import { errorMessage } from "@/api/transport";
import { RefreshIcon } from "@/shared/icons";
import { Segmented } from "@/shared/ui/Segmented";
import { formatNumber, t } from "@/strings";

const c = t.bgp.domains;
const SHOWN = 200;
const FILTERS = ["all", "proxied", "direct", "unmapped"] as const;
type Filter = (typeof FILTERS)[number];

const MATCH: Record<Filter, (record: DomainRecord) => boolean> = {
	all: () => true,
	proxied: (record) => record.proxied,
	direct: (record) => !record.proxied,
	unmapped: (record) => record.server_id === null,
};

function serverText(record: DomainRecord): string {
	if (record.server_name === null) return c.noServer;
	return record.ip_label ? `${record.server_name} (${record.ip_label})` : record.server_name;
}

function Loaded({ data }: { data: DomainsOut }) {
	const [filter, setFilter] = useState<Filter>("all");
	const rows = data.records.filter(MATCH[filter]);
	const failed = Object.entries(data.errors);
	return (
		<div className="flex flex-col gap-3">
			<p className="text-sm text-muted">
				{c.summary(
					formatNumber(data.zones),
					formatNumber(data.records.length),
					formatNumber(data.unmapped),
				)}
				{data.cached ? ` · ${c.fromCache}` : ""}
			</p>
			{failed.length > 0 ? (
				<Notice tone="warning">
					{c.errorsTitle}:{" "}
					{failed
						.map(
							([code, n]) =>
								`${c.errors[code as keyof typeof c.errors] ?? code} (${formatNumber(n)})`,
						)
						.join("، ")}
				</Notice>
			) : null}
			{data.truncated ? <Notice tone="warning">{c.truncated}</Notice> : null}
			<Segmented
				label={c.filterLabel}
				value={filter}
				onChange={setFilter}
				options={FILTERS.map((value) => ({ value, label: c.filters[value] }))}
			/>
			{rows.length === 0 ? (
				<EmptyState title={c.emptyFilterTitle} description={c.emptyFilter} />
			) : (
				<>
					<StaticTable
						caption={c.tableLabel}
						className="min-w-[44rem]"
						columns={[
							c.columns.name,
							c.columns.type,
							c.columns.content,
							c.columns.mode,
							c.columns.server,
						]}
						rows={rows.slice(0, SHOWN).map((record) => ({
							id: `${record.zone}-${record.type}-${record.name}-${record.content}`,
							cells: [
								<span key="n" dir="ltr" className="font-mono text-xs">
									{record.name}
								</span>,
								<span key="t" dir="ltr" className="text-xs">
									{record.type}
								</span>,
								<span key="c" dir="ltr" className="font-mono text-xs">
									{record.content}
								</span>,
								<StatusChip
									key="m"
									tone={record.proxied ? "success" : "neutral"}
									label={record.proxied ? c.proxied : c.direct}
									size="sm"
								/>,
								record.server_id === null ? (
									<span key="s" className="text-warning">
										{c.noServer}
									</span>
								) : (
									<Link
										key="s"
										to="/servers/$serverId"
										params={{ serverId: String(record.server_id) }}
										className="text-accent-soft-foreground underline-offset-4 hover:underline"
									>
										{serverText(record)}
									</Link>
								),
							],
						}))}
					/>
					{rows.length > SHOWN ? (
						<p className="text-xs text-muted">
							{c.shown(formatNumber(SHOWN), formatNumber(rows.length))}
						</p>
					) : null}
				</>
			)}
		</div>
	);
}

// Owner only: reads the records of one stored Cloudflare token, never changes them.
export function DomainsPanel({
	tokens,
	picked,
	onPick,
	query,
}: {
	tokens: readonly CredentialOut[];
	picked: number | null;
	onPick: (id: number) => void;
	query: UseQueryResult<DomainsOut, Error>;
}) {
	if (tokens.length === 0) {
		return (
			<EmptyState
				title={c.noTokenTitle}
				description={c.noToken}
				action={{ label: c.openKeys, href: "/automation" }}
			/>
		);
	}
	return (
		<div className="flex flex-col gap-4">
			<div className="flex flex-wrap items-center justify-between gap-3">
				<p className="max-w-3xl text-sm leading-7 text-muted">{c.hint}</p>
				<div className="flex flex-wrap gap-2">
					{tokens.map((token) => (
						<Button
							key={token.id}
							variant={picked === token.id ? "secondary" : "primary"}
							isPending={query.isFetching && picked === token.id}
							onPress={() => (picked === token.id ? void query.refetch() : onPick(token.id))}
						>
							<RefreshIcon aria-hidden />
							{picked === token.id ? c.reload(token.label) : c.load(token.label)}
						</Button>
					))}
				</div>
			</div>
			{picked === null ? null : query.isError ? (
				<Notice tone="danger" role="alert">
					{errorMessage(query.error)}
				</Notice>
			) : query.data ? (
				<Loaded data={query.data} />
			) : null}
		</div>
	);
}
