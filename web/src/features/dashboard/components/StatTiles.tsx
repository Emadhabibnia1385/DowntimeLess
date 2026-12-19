import { Skeleton, StatCard } from "@nyxon/nasim";
import { useIssues } from "@/features/issues";
import { rankLinks, type Thresholds, usePingMatrix } from "@/features/ping-matrix";
import { useServers } from "@/features/servers";
import { useThresholds } from "@/features/settings";
import { formatNumber, formatPercent, t } from "@/strings";
import { useOverview } from "../api";
import { fleetAverages, issueCounts } from "../lib/stats";

// Compact type so the tiles fit one row beside the sidebar.
const TILE =
	"gap-1 p-4 sm:p-4 [&>div:first-child>p]:text-xs [&>div:nth-child(2)]:text-xl [&>p]:text-xs [&>p]:leading-5";
const COPY = t.dashboard.tiles;

type Shown = { value: string; hint?: string };
type Source<T> = { data: T | undefined; isPending: boolean };

// A tile waits with a bar where the figure goes, and shows a dash when its request failed.
function Tile<T>({
	label,
	source,
	show,
}: {
	label: string;
	source: Source<T>;
	show: (data: T) => Shown;
}) {
	const { data, isPending } = source;
	const shown = data === undefined ? { value: t.common.none } : show(data);
	return (
		<StatCard
			className={TILE}
			label={label}
			value={isPending ? <Skeleton aria-hidden className="h-8 w-16 rounded-md" /> : shown.value}
			hint={isPending ? undefined : shown.hint}
		/>
	);
}

const percentOrNone = (value: number | null) =>
	value === null ? t.common.none : formatPercent(value);

// Five figures: servers, issues, CPU, RAM, worst link.
export function StatTiles() {
	const overview = useOverview();
	const issues = useIssues();
	const servers = useServers();
	const pings = usePingMatrix();
	const limits = useThresholds() as Thresholds;
	return (
		<section
			aria-label={t.dashboard.statsLabel}
			className="fleet-stats grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5"
		>
			<Tile
				label={COPY.servers}
				source={overview}
				show={(data) => ({
					value: COPY.serversValue(formatNumber(data.online), formatNumber(data.servers_total)),
					hint:
						data.pending > 0
							? COPY.serversPending(formatNumber(data.offline), formatNumber(data.pending))
							: COPY.serversHint(formatNumber(data.offline)),
				})}
			/>
			<Tile
				label={COPY.issues}
				source={issues}
				show={(data) => {
					const counts = issueCounts(data);
					return {
						value: formatNumber(counts.total),
						hint:
							counts.total === 0
								? COPY.issuesNone
								: COPY.issuesHint(
										formatNumber(counts.critical),
										formatNumber(counts.warning),
										formatNumber(counts.info),
									),
					};
				}}
			/>
			<Tile
				label={COPY.cpu}
				source={servers}
				show={(rows) => {
					const average = fleetAverages(rows);
					return {
						value: percentOrNone(average.cpu),
						hint:
							average.cpuCount === 0
								? COPY.noOnline
								: COPY.onServers(formatNumber(average.cpuCount)),
					};
				}}
			/>
			<Tile
				label={COPY.ram}
				source={servers}
				show={(rows) => {
					const average = fleetAverages(rows);
					return {
						value: percentOrNone(average.ram),
						hint:
							average.ramCount === 0
								? COPY.noOnline
								: COPY.onServers(formatNumber(average.ramCount)),
					};
				}}
			/>
			<Tile
				label={COPY.ping}
				source={pings}
				show={(cells) => {
					const worst = rankLinks(cells, limits)[0];
					if (!worst) return { value: t.common.none, hint: COPY.pingNone };
					return {
						value: percentOrNone(worst.loss),
						hint: COPY.pingHint(worst.cell.from_name, worst.cell.to_name),
					};
				}}
			/>
		</section>
	);
}
