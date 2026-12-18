import {
	Button,
	type DataColumn,
	DataTable,
	PageHeader,
	SearchBox,
	SelectField,
	useIsNarrow,
} from "@nyxon/nasim";
import { type ReactNode, useMemo, useState } from "react";
import type { ServerOut } from "@/api/generated/model";
import { useCanManage } from "@/features/auth";
import { CategoryManager, useCategories } from "@/features/categories";
import { AddIcon, ArrowDownIcon, ArrowUpIcon } from "@/shared/icons";
import { useDocumentTitle } from "@/shared/useDocumentTitle";
import { formatNumber, formatPercent, t } from "@/strings";
import { useServers } from "../api";

import {
	nextSort,
	type SortDirection,
	type SortKey,
	type SortState,
	sortServers,
} from "../lib/sort";
import { displayName, roleLabel, statusLabel } from "../lib/status";
import { cpuUsage, diskUsage, ramUsage, type Usage } from "../lib/usage";
import { AddServerDialog } from "./AddServerDialog";
import { useUptimeFleet } from "@/api/generated/uptime/uptime";
import { FleetBars } from "@/features/uptime";
import { ServerNameCell } from "./ServerNameCell";
import { ServerRowActions } from "./ServerRowActions";
import { ServerStatusChip } from "./ServerStatusChip";
import { PlainHeader, SortHeader } from "./SortHeader";
import { UpdateAllAgentsButton } from "./UpdateAllAgentsButton";

const percent = (value: number | null | undefined) =>
	value == null ? t.common.none : formatPercent(value);
const rate = (value: number | null | undefined) =>
	value == null ? t.common.none : formatNumber(Math.round(value / 1_000_000));

// Download and upload side by side, then "=" and their sum.
function TrafficCell({ rx, tx }: { rx: number | null | undefined; tx: number | null | undefined }) {
	if (rx == null && tx == null) return t.common.none;
	return (
		<div className="flex items-center justify-center gap-2 whitespace-nowrap">
			<span title={t.servers.download} className="inline-flex items-center gap-0.5">
				<ArrowDownIcon aria-hidden className="size-3.5 text-muted" />
				{rate(rx)}
			</span>
			<span title={t.servers.upload} className="inline-flex items-center gap-0.5">
				<ArrowUpIcon aria-hidden className="size-3.5 text-muted" />
				{rate(tx)}
			</span>
			<span className="inline-flex items-center gap-1 font-semibold">
				<span aria-hidden>=</span>
				{rate((rx ?? 0) + (tx ?? 0))}
			</span>
		</div>
	);
}

// A level as its percent with, under it, what that means in cores or gigabytes.
const usageCell = (usage: Usage | null): ReactNode =>
	usage ? (
		<div className="leading-tight">
			<p>{usage.percent}</p>
			{usage.detail ? <p className="text-xs text-muted">{usage.detail}</p> : null}
		</div>
	) : (
		t.common.none
	);

const ALL = "all";
const NONE = "none";
const ROLE_ORDER = ["relay", "exit", "panel", "panel_only", "other"];

export function ServersPage() {
	const mobile = useIsNarrow("md");
	useDocumentTitle(t.servers.title);
	const servers = useServers();
	const canManage = useCanManage();
	const [query, setQuery] = useState("");
	const [state, setState] = useState(ALL);
	const term = query
		.trim()
		.toLowerCase()
		.replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 1776));
	const [adding, setAdding] = useState(false);
	const [sort, setSort] = useState<SortState>(null);
	const categories = useCategories();
	const [managing, setManaging] = useState(false);
	const [filter, setFilter] = useState<string>(ALL);
	const names = useMemo(
		() => new Map((categories.data ?? []).map((category) => [category.id, category.name])),
		[categories.data],
	);
	const hasUncategorized = (servers.data ?? []).some((server) => server.category_id == null);
	const count = (test: (server: ServerOut) => boolean) =>
		formatNumber((servers.data ?? []).filter(test).length);
	const withCount = (label: string, amount: string) => `${label} (${amount})`;
	const options = [
		{
			value: ALL,
			label: withCount(
				t.categories.filterAll,
				count(() => true),
			),
		},
		...(categories.data ?? []).map((category) => ({
			value: String(category.id),
			label: withCount(
				category.name,
				count((server) => server.category_id === category.id),
			),
		})),
		...(hasUncategorized && names.size > 0
			? [
					{
						value: NONE,
						label: withCount(
							t.categories.none,
							count((server) => server.category_id == null),
						),
					},
				]
			: []),
	];
	const fleet = options.some((option) => option.value === filter) ? filter : ALL;
	const [roleChoice, setRoleChoice] = useState<string>(ALL);
	const rolesPresent = ROLE_ORDER.filter((role) =>
		(servers.data ?? []).some((server) => server.role === role),
	);
	const roleOptions = [
		{
			value: ALL,
			label: withCount(
				t.categories.filterAll,
				count(() => true),
			),
		},
		...rolesPresent.map((role) => ({
			value: role,
			label: withCount(
				roleLabel(role),
				count((server) => server.role === role),
			),
		})),
	];
	const role = roleOptions.some((option) => option.value === roleChoice) ? roleChoice : ALL;
	const onSort = (key: SortKey, first: SortDirection) =>
		setSort((current) => nextSort(current, key, first));
	const rows = useMemo(
		() =>
			sortServers(
				(servers.data ?? []).filter(
					(server) =>
						(state === ALL || server.status === state) &&
						(!term ||
							[
								server.name,
								server.alias,
								server.hostname,
								server.public_ip,
								server.city,
								server.org,
							].some((v) => v?.toLowerCase().includes(term))) &&
						(role === ALL || server.role === role) &&
						(fleet === ALL ||
							(fleet === NONE ? server.category_id == null : String(server.category_id) === fleet)),
				),
				sort,
			),
		[servers.data, sort, fleet, role, state, term],
	);
	const head = (label: string, key: SortKey, first: SortDirection = "desc", unit?: string) => (
		<SortHeader label={label} unit={unit} sortKey={key} first={first} sort={sort} onSort={onSort} />
	);
	const fleetUptime = useUptimeFleet({ range: "24h" }, { query: { refetchInterval: 60_000 } });
	const uptime = useMemo(
		() => new Map((fleetUptime.data?.servers ?? []).map((r) => [r.server_id, r])),
		[fleetUptime.data],
	);
	const columnDefs: DataColumn<ServerOut>[] = [
		{
			id: "name",
			header: head(t.servers.name, "name", "asc"),
			isRowHeader: true,
			cell: (server) => <ServerNameCell server={server} />,
		},
		{
			id: "status",
			header: head(t.servers.status, "status", "asc"),
			cell: (server) => (
				<div className="flex flex-col items-center gap-1">
					<ServerStatusChip status={server.status} />
					<span className="text-xs text-muted">
						{[roleLabel(server.role), names.get(server.category_id ?? -1)]
							.filter(Boolean)
							.join(" · ")}
					</span>
				</div>
			),
		},
		{
			id: "cpu",
			header: head(t.servers.cpu, "cpu"),
			cell: (s) => usageCell(cpuUsage(s.latest)),
		},
		{
			id: "ram",
			header: head(t.servers.ram, "ram"),
			cell: (s) => usageCell(ramUsage(s.latest)),
		},
		{
			id: "disk",
			header: head(t.servers.disk, "disk"),
			cell: (s) => usageCell(diskUsage(s.latest)),
		},
		{
			id: "steal",
			header: head(t.servers.steal, "steal"),
			cell: (s) => percent(s.latest.steal_pct),
		},
		{
			id: "uptime",
			header: <PlainHeader label={t.uptime.list} help={t.uptime.fleetHint} />,
			cell: (s) => <FleetBars row={uptime.get(s.id)} name={displayName(s)} />,
		},
		{
			id: "traffic",
			header: head(t.servers.bandwidth, "bandwidth", "desc", t.servers.mbps),
			cell: (s) => <TrafficCell rx={s.latest.rx_bps} tx={s.latest.tx_bps} />,
		},
		{
			id: "retrans",
			header: head(t.servers.retrans, "retrans"),
			cell: (s) => percent(s.latest.tcp_retrans_pct),
		},
		...(canManage
			? [
					{
						id: "actions",
						header: <PlainHeader label={t.servers.actions} help={t.servers.help.actions} />,
						isActions: true,
						cell: (server: ServerOut) => <ServerRowActions server={server} />,
					},
				]
			: []),
	];
	// every title and cell reads from the middle
	const columns = columnDefs.map((column) => ({ ...column, className: "text-center" }));
	return (
		<div className="flex flex-col gap-6">
			<PageHeader
				title={t.servers.title}
				description={t.servers.subtitle}
				actions={
					canManage ? (
						<>
							<Button onPress={() => setAdding(true)}>
								<AddIcon aria-hidden />
								{t.servers.add}
							</Button>
							<Button variant="secondary" onPress={() => setManaging(true)}>
								{t.categories.manage}
							</Button>
							<UpdateAllAgentsButton servers={servers.data ?? []} />
						</>
					) : undefined
				}
			/>
			<div className="grid grid-cols-2 items-end gap-3 xl:grid-cols-4">
				<div className="col-span-2 xl:col-span-1">
					<SearchBox
						label={t.servers.search}
						placeholder={t.servers.search}
						value={query}
						onChange={setQuery}
					/>
				</div>
				<SelectField
					label={t.servers.status}
					value={state}
					onChange={(v) => setState(v ?? ALL)}
					options={[
						{ value: ALL, label: t.categories.filterAll },
						...["online", "offline", "pending"].map((value) => ({
							value,
							label: withCount(
								statusLabel(value),
								count((s) => s.status === value),
							),
						})),
					]}
				/>
				<SelectField
					label={t.categories.filterField}
					value={fleet}
					onChange={(next) => setFilter(next ?? ALL)}
					options={options}
				/>
				<SelectField
					label={t.servers.roleField}
					value={role}
					onChange={(next) => setRoleChoice(next ?? ALL)}
					options={roleOptions}
				/>
				{mobile ? (
					<details>
						<summary className="cursor-pointer py-3 text-sm font-medium text-accent-soft-foreground">
							{t.servers.sorting}
						</summary>
						<div className="flex flex-wrap gap-2">
							{columns
								.filter((col) => !col.isActions)
								.map((col) => (
									<div key={col.id}>{col.header}</div>
								))}
						</div>
					</details>
				) : null}
			</div>
			{mobile && rows.length > 0 && !servers.isError ? (
				<ul aria-label={t.servers.tableLabel} className="grid gap-3 sm:grid-cols-2">
					{rows.map((server) => (
						<li key={server.id} className="min-w-0 rounded-xl border border-border bg-surface p-3">
							<div className="flex items-start justify-between gap-2">
								<ServerNameCell server={server} />
								<ServerStatusChip status={server.status} />
							</div>
							<dl className="my-3 grid grid-cols-3 gap-1 rounded-lg bg-surface-secondary py-2 text-center text-sm">
								{[
									[t.servers.cpu, server.latest.cpu_pct],
									[t.servers.ram, server.latest.ram_pct],
									[t.servers.disk, server.latest.disk_pct],
								].map(([name, value]) => (
									<div key={name}>
										<dt className="text-muted">{name}</dt>
										<dd className="font-semibold">
											{typeof value === "number" && server.status === "online"
												? formatPercent(value)
												: t.common.none}
										</dd>
									</div>
								))}
							</dl>
							<FleetBars row={uptime.get(server.id)} name={displayName(server)} />
							<details>
								<summary className="cursor-pointer py-2 text-sm text-accent-soft-foreground">
									{t.servers.expand}
								</summary>
								<p className="text-sm">
									{[roleLabel(server.role), names.get(server.category_id ?? -1)]
										.filter(Boolean)
										.join(" · ")}
								</p>
								{[cpuUsage(server.latest), ramUsage(server.latest), diskUsage(server.latest)].map(
									(usage, i) =>
										usage?.detail ? (
											<p className="text-sm" key={i}>
												{[t.servers.cpu, t.servers.ram, t.servers.disk][i]} · {usage.detail}
											</p>
										) : null,
								)}
								<p className="my-2 text-sm">
									{t.servers.bandwidth} · {t.servers.mbps}
								</p>
								<TrafficCell rx={server.latest.rx_bps} tx={server.latest.tx_bps} />
								<p className="my-2 text-sm">
									{t.servers.steal} {percent(server.latest.steal_pct)} · {t.servers.retrans}{" "}
									{percent(server.latest.tcp_retrans_pct)}
								</p>
								{canManage ? <ServerRowActions server={server} /> : null}
							</details>
						</li>
					))}
				</ul>
			) : (
				<DataTable
					cards="md"
					ariaLabel={t.servers.tableLabel}
					columns={columns}
					rows={rows}
					getRowId={(server) => String(server.id)}
					status={servers.isPending ? "loading" : servers.isError ? "error" : "ready"}
					onRetry={() => void servers.refetch()}
					emptyTitle={servers.data?.length ? t.servers.noMatch : t.servers.emptyTitle}
					empty={servers.data?.length ? t.servers.clearFilters : t.servers.empty}
				/>
			)}
			<AddServerDialog isOpen={adding} onOpenChange={setAdding} />
			<CategoryManager isOpen={managing} onOpenChange={setManaging} />
		</div>
	);
}
