import type { ReactNode } from "react";
import type { ServerOut } from "@/api/generated/model";
import { FleetBars } from "@/features/uptime";
import { ArrowDownIcon, ArrowUpIcon, ChevronDownIcon } from "@/shared/icons";
import { formatPercent, t } from "@/strings";
import { percent, rate } from "../lib/figures";
import { displayName, roleLabel } from "../lib/status";
import { cpuUsage, diskUsage, ramUsage } from "../lib/usage";
import { ServerNameCell } from "./ServerNameCell";
import { ServerRowActions } from "./ServerRowActions";
import { ServerStatusChip } from "./ServerStatusChip";

type UptimeRow = { availability_pct?: number | null; bars: string };

function Tile({ label, children }: { label: ReactNode; children: ReactNode }) {
	return (
		<div className="min-w-0 rounded-lg bg-surface-secondary px-2 py-2 text-center">
			<dt className="text-xs text-muted">{label}</dt>
			<dd className="mt-0.5 flex items-center justify-center gap-1 text-sm font-semibold">
				{children}
			</dd>
		</div>
	);
}

function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
	return (
		<section className="flex flex-col gap-1.5">
			<h3 className="flex items-baseline justify-between gap-2 text-xs font-semibold text-muted">
				{title}
				{hint ? <span className="font-normal">{hint}</span> : null}
			</h3>
			{children}
		</section>
	);
}

// One server on a phone: the figures that matter up front, the rest behind "network and details".
export function ServerCard({
	server,
	uptime,
	category,
	canManage,
}: {
	server: ServerOut;
	uptime: UptimeRow | undefined;
	category: string | undefined;
	canManage: boolean;
}) {
	const { latest } = server;
	const labels = [roleLabel(server.role), category].filter(Boolean);
	const levels = [
		[t.servers.cpu, cpuUsage(latest)],
		[t.servers.ram, ramUsage(latest)],
		[t.servers.disk, diskUsage(latest)],
	] as const;
	return (
		<li className="min-w-0 rounded-xl border border-border bg-surface p-3">
			<div className="flex items-start justify-between gap-2">
				<ServerNameCell server={server} />
				<ServerStatusChip status={server.status} />
			</div>
			<dl className="my-3 grid grid-cols-3 gap-1 rounded-lg bg-surface-secondary py-2 text-center text-sm">
				{[
					[t.servers.cpu, latest.cpu_pct],
					[t.servers.ram, latest.ram_pct],
					[t.servers.disk, latest.disk_pct],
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
			<FleetBars row={uptime} name={displayName(server)} />
			<details className="group mt-2 border-t border-border">
				<summary className="flex cursor-pointer list-none items-center justify-between gap-2 py-2.5 text-sm font-medium text-accent-soft-foreground [&::-webkit-details-marker]:hidden">
					{t.servers.expand}
					<ChevronDownIcon
						aria-hidden
						className="size-4 shrink-0 transition-transform group-open:rotate-180 motion-reduce:transition-none"
					/>
				</summary>
				<div className="flex flex-col gap-4 pb-1 pt-1">
					{labels.length ? (
						<ul className="flex flex-wrap gap-1.5">
							{labels.map((label) => (
								<li
									key={label}
									className="rounded-full bg-surface-secondary px-2.5 py-0.5 text-xs text-muted"
								>
									{label}
								</li>
							))}
						</ul>
					) : null}
					<dl className="grid grid-cols-3 gap-2">
						{levels.map(([name, usage]) => (
							<Tile key={name} label={name}>
								{usage ? (usage.detail ?? usage.percent) : t.common.none}
							</Tile>
						))}
					</dl>
					<Section title={t.servers.bandwidth} hint={t.servers.mbps}>
						<dl className="grid grid-cols-3 gap-2">
							<Tile label={t.servers.download}>
								<ArrowDownIcon aria-hidden className="size-3.5 text-muted" />
								{rate(latest.rx_bps)}
							</Tile>
							<Tile label={t.servers.upload}>
								<ArrowUpIcon aria-hidden className="size-3.5 text-muted" />
								{rate(latest.tx_bps)}
							</Tile>
							<Tile label={t.servers.total}>
								{latest.rx_bps == null && latest.tx_bps == null
									? t.common.none
									: rate((latest.rx_bps ?? 0) + (latest.tx_bps ?? 0))}
							</Tile>
						</dl>
					</Section>
					<Section title={t.servers.quality}>
						<dl className="grid grid-cols-2 gap-2">
							<Tile label={t.servers.steal}>{percent(latest.steal_pct)}</Tile>
							<Tile label={t.servers.retrans}>{percent(latest.tcp_retrans_pct)}</Tile>
						</dl>
					</Section>
					{canManage ? (
						<div className="border-t border-border pt-3">
							<ServerRowActions server={server} />
						</div>
					) : null}
				</div>
			</details>
		</li>
	);
}
