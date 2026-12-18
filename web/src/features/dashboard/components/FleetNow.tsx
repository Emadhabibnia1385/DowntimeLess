import { LinkButton, SectionCard, Skeleton, useIsNarrow } from "@nyxon/nasim";
import { Link } from "@tanstack/react-router";
import { displayName, useServers, whereOf } from "@/features/servers";
import { Loadable } from "@/shared/Loadable";
import { formatNumber, t } from "@/strings";
import { useOverview } from "../api";

const rank = (state: string) => (state === "offline" ? 0 : state === "online" ? 2 : 1);

function ReportHistory({ series }: { series?: string }) {
	if (!series || !/^[01-]{30}$/.test(series)) return null;
	const count = series.split("1").length - 1;
	const label = t.dashboard.reportCount(formatNumber(count));
	return (
		<span title={label} dir="ltr" className="flex w-full gap-0.5">
			<span className="sr-only">{label}</span>
			{Array.from(series, (value, index) => (
				<span
					key={index}
					className={`h-3 flex-1 rounded-sm ${value === "1" ? "bg-accent" : value === "0" ? "bg-warning" : "bg-muted/25"}`}
				/>
			))}
		</span>
	);
}

export function FleetNow() {
	const query = useServers();
	const history = useOverview().data?.report_history;
	const narrow = useIsNarrow("md");
	return (
		<SectionCard
			title={t.dashboard.fleetNow}
			description={history ? t.dashboard.reportHint : t.dashboard.fleetHint}
			actions={
				<LinkButton href="/servers" variant="secondary">
					{t.dashboard.allServers}
				</LinkButton>
			}
		>
			<Loadable query={query} skeleton={<Skeleton className="h-32 rounded-lg" />}>
				{(rows) =>
					rows.length ? (
						<ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
							{[...rows]
								.sort((a, b) => rank(a.status) - rank(b.status))
								.slice(0, narrow ? 4 : 12)
								.map((s) => (
									<li key={s.id} className="min-w-0">
										<Link
											to="/servers/$serverId"
											params={{ serverId: String(s.id) }}
											className="flex min-h-12 flex-wrap items-center gap-2 rounded-lg bg-surface-secondary px-3 py-2 text-sm hover:bg-default active:bg-accent-soft"
										>
											<span aria-hidden className="text-lg">
												{whereOf(s).flag}
											</span>
											<bdi className="flex-1 truncate font-medium" title={displayName(s)}>
												{displayName(s)}
											</bdi>
											<span
												className={
													s.status === "online"
														? "text-success-soft-foreground"
														: s.status === "offline"
															? "font-bold text-danger"
															: "text-muted"
												}
											>
												{s.status === "online"
													? t.status.online
													: s.status === "offline"
														? t.status.offline
														: t.status.pending}
											</span>
											<ReportHistory series={history?.[s.id]} />
										</Link>
									</li>
								))}
						</ul>
					) : (
						<p>{t.servers.emptyTitle}</p>
					)
				}
			</Loadable>
		</SectionCard>
	);
}
