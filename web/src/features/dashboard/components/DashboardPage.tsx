import { LinkButton, PageHeader } from "@nyxon/nasim";
import type { Range } from "@/features/servers";
import { useDocumentTitle } from "@/shared/useDocumentTitle";
import { t } from "@/strings";
import { FleetHistoryCard } from "./FleetHistoryCard";
import { FleetNow } from "./FleetNow";
import { IssuesCard } from "./IssuesCard";
import { PingCard } from "./PingCard";
import { RecurringCard } from "./RecurringCard";
import { SslCard } from "./SslCard";
import { StatTiles } from "./StatTiles";
import { TopServersCard } from "./TopServersCard";

// The fleet at a glance: key figures, one big history chart, then tables side by side.
export function DashboardPage({
	range,
	onRangeChange,
}: {
	range: Range;
	onRangeChange: (range: Range) => void;
}) {
	useDocumentTitle(t.dashboard.title);
	return (
		<div className="flex flex-col gap-5">
			<PageHeader
				title={t.dashboard.title}
				description={t.dashboard.subtitle}
				actions={
					<>
						<LinkButton href="/issues">{t.dashboard.issues.all}</LinkButton>
						<LinkButton href="/traffic" variant="secondary">
							{t.dashboard.trafficLink}
						</LinkButton>
					</>
				}
			/>
			<FleetNow />
			<StatTiles range={range} />
			<FleetHistoryCard range={range} onRangeChange={onRangeChange} />
			<div className="grid items-start gap-5 xl:grid-cols-2">
				<IssuesCard />
				<TopServersCard />
				<RecurringCard />
				<SslCard />
				<PingCard />
			</div>
		</div>
	);
}
