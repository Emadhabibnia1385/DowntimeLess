import { Notice, SectionCard, Sparkline, StatusChip } from "@nyxon/nasim";
import { useState } from "react";
import type { Latency, Point } from "@/api/generated/model";
import { useUptimeServer } from "@/api/generated/uptime/uptime";
import { Loadable } from "@/shared/Loadable";
import { Segmented } from "@/shared/ui/Segmented";
import {
	formatDateTime,
	formatDuration,
	formatMs,
	formatNumber,
	formatPercent,
	t,
} from "@/strings";
import { UptimeBars, UptimeLegend } from "./UptimeBars";

const c = t.uptime;
const RANGES = ["24h", "7d", "30d"] as const;
type Range = (typeof RANGES)[number];
const options = RANGES.map((value) => ({ value, label: c.ranges[value] }));

// Agent heartbeat, real service connections and ICMP, each with the part of the window it covers.
export function UptimeCard({ serverId }: { serverId: number }) {
	const [range, setRange] = useState<Range>("24h");
	const query = useUptimeServer(serverId, { range }, { query: { refetchInterval: 60_000 } });
	return (
		<SectionCard title={c.title} description={c.subtitle}>
			<div className="flex flex-col gap-6">
				<Segmented
					label={c.rangeLabel}
					value={range}
					onChange={setRange}
					options={options}
					className="sm:w-80"
				/>
				<Loadable query={query}>
					{(data) => (
						<>
							<Block title={c.heartbeat} hint={c.heartbeatHint}>
								{data.heartbeat.availability_pct === null ? (
									<p className="text-sm text-muted">{c.noHeartbeat}</p>
								) : (
									<>
										<Figure value={data.heartbeat.availability_pct} />
										<UptimeBars
											states={data.heartbeat.buckets.map((b) => b.state)}
											label={
												c.heartbeat + " " + formatPercent(data.heartbeat.availability_pct ?? 0)
											}
										/>
										<UptimeLegend />
										<dl className="grid grid-cols-2 gap-3 text-sm lg:grid-cols-4">
											<Stat label={c.downtime} value={formatDuration(data.heartbeat.down_s)} />
											<Stat label={c.outages} value={formatNumber(data.heartbeat.outages)} />
											<Stat
												label={c.longest}
												value={formatDuration(data.heartbeat.longest_outage_s)}
											/>
											<Stat
												label={data.heartbeat.streak_kind === "down" ? c.downSince : c.upSince}
												value={
													data.heartbeat.streak_full
														? c.upWindow
														: formatDuration(data.heartbeat.streak_s)
												}
											/>
										</dl>
										<Outages rows={data.heartbeat.recent_outages} />
									</>
								)}
							</Block>
							<Block title={c.service} hint={c.serviceHint}>
								{!data.service.available ? (
									<Notice tone="info">{c.noService}</Notice>
								) : (
									<>
										<Figure value={data.service.availability_pct} />
										{!data.service.complete ? (
											<Notice tone="info">
												{c.partial(formatDuration(data.service.covered_s))}
											</Notice>
										) : null}
										<UptimeBars
											states={data.service.buckets.map((b) => b.state)}
											label={c.service + " " + formatPercent(data.service.availability_pct ?? 0)}
										/>
										<LatencyStats latency={data.service.latency} />
										<Series points={data.service.points} label={c.service} />
									</>
								)}
							</Block>
							<Block title={c.ping} hint={c.pingHint}>
								{!data.ping.available ? (
									<p className="text-sm text-muted">{c.noPing}</p>
								) : (
									<>
										{!data.ping.complete ? (
											<Notice tone="info">{c.partial(formatDuration(data.ping.covered_s))}</Notice>
										) : null}
										<LatencyStats latency={data.ping.latency} loss={data.ping.loss_pct} />
										<Series points={data.ping.points} label={c.ping} />
									</>
								)}
							</Block>
							<Block title={c.incidents}>
								{data.incidents.length === 0 ? (
									<p className="text-sm text-muted">{c.noIncidents}</p>
								) : (
									<ul className="flex flex-col divide-y divide-border">
										{data.incidents.map((i) => (
											<li
												key={i.opened_at + (i.code ?? "")}
												className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2 text-sm"
											>
												<StatusChip
													tone={i.open ? "danger" : "neutral"}
													label={i.open ? c.open : formatDuration(i.duration_s)}
													size="sm"
												/>
												<span className="min-w-0 flex-1 [overflow-wrap:anywhere]" dir="auto">
													{i.title}
												</span>
												<span className="text-xs text-muted">{formatDateTime(i.opened_at)}</span>
											</li>
										))}
									</ul>
								)}
							</Block>
						</>
					)}
				</Loadable>
			</div>
		</SectionCard>
	);
}

function Block({
	title,
	hint,
	children,
}: {
	title: string;
	hint?: string;
	children: React.ReactNode;
}) {
	return (
		<section className="flex flex-col gap-3">
			<div>
				<h3 className="font-semibold">{title}</h3>
				{hint ? <p className="text-sm text-muted">{hint}</p> : null}
			</div>
			{children}
		</section>
	);
}

function Figure({ value }: { value?: number | null }) {
	return (
		<p className="flex items-baseline gap-2">
			<span className="text-3xl font-semibold tabular-nums">
				{value == null ? t.common.none : formatPercent(value)}
			</span>
			<span className="text-sm text-muted">{c.availability}</span>
		</p>
	);
}

function Stat({ label, value }: { label: string; value: string }) {
	return (
		<div className="rounded-xl bg-surface-secondary px-3 py-2">
			<dt className="text-xs text-muted">{label}</dt>
			<dd className="font-medium">{value}</dd>
		</div>
	);
}

function Outages({
	rows,
}: {
	rows: { start: number; end: number; duration_s: number; open: boolean }[];
}) {
	return (
		<div>
			<p className="mb-1 text-sm font-medium">{c.recentOutages}</p>
			{rows.length === 0 ? (
				<p className="text-sm text-muted">{c.noOutages}</p>
			) : (
				<ul className="flex flex-col gap-1 text-sm">
					{rows.map((r) => (
						<li key={r.start} className="flex flex-wrap items-center justify-between gap-2">
							<span>{formatDateTime(r.start)}</span>
							<span className="text-muted">
								{r.open ? c.ongoing : formatDuration(r.duration_s)}
							</span>
						</li>
					))}
				</ul>
			)}
		</div>
	);
}

function LatencyStats({ latency, loss }: { latency: Latency; loss?: number | null }) {
	if (latency.samples === 0 && loss == null) return null;
	const ms = (v: number | null | undefined) => (v == null ? t.common.none : formatMs(v));
	return (
		<dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-3 lg:grid-cols-6">
			<Stat label={c.avg} value={ms(latency.avg)} />
			<Stat label={c.p50} value={ms(latency.p50)} />
			<Stat label={c.p95} value={ms(latency.p95)} />
			<Stat label={c.p99} value={ms(latency.p99)} />
			<Stat label={c.max} value={ms(latency.max)} />
			{loss != null ? (
				<Stat label={c.loss} value={formatPercent(loss)} />
			) : (
				<Stat label={c.samples} value={formatNumber(latency.samples)} />
			)}
		</dl>
	);
}

// A null is a gap in the line, never a zero.
function Series({ points, label }: { points: Point[]; label: string }) {
	const data = points.map((p) => p.avg ?? null);
	if (!data.some((v) => v !== null)) return null;
	return <Sparkline data={data} summary={label} variant="line" />;
}
