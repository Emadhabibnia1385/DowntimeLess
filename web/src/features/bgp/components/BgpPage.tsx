import { EmptyState, PageHeader, SectionCard, StatCard, Tabs } from "@nyxon/nasim";
import { useState } from "react";
import { useBgpDomains } from "@/api/generated/bgp/bgp";
import { useCredentialsList } from "@/api/generated/credentials/credentials";
import { useCanManage, useRole } from "@/features/auth";
import { Loadable } from "@/shared/Loadable";
import { useDocumentTitle } from "@/shared/useDocumentTitle";
import { formatNumber, t } from "@/strings";
import { useBgp } from "../api";
import { ConnectionsTable } from "./ConnectionsTable";
import { DomainsPanel } from "./DomainsPanel";
import { ForeignPanel } from "./ForeignPanel";
import { TopologyDiagram } from "./TopologyDiagram";

const c = t.bgp;
const TABS = ["connections", "foreign", "domains"] as const;
type Tab = (typeof TABS)[number];
const isTab = (id: string): id is Tab => (TABS as readonly string[]).includes(id);

export function BgpPage() {
	useDocumentTitle(c.title);
	const [tab, setTab] = useState<Tab>("connections");
	const [picked, setPicked] = useState<number | null>(null);
	const owner = useRole() === "owner";
	const canManage = useCanManage();
	const map = useBgp();
	const credentials = useCredentialsList({ query: { enabled: owner } });
	const tokens = (credentials.data ?? []).filter((item) => item.kind === "cloudflare");
	const domains = useBgpDomains(picked ?? 0, {
		query: { enabled: owner && picked !== null, staleTime: 120_000, retry: false },
	});
	return (
		<div className="flex flex-col gap-6">
			<PageHeader title={c.title} description={c.subtitle} />
			<Loadable query={map}>
				{(data) =>
					data.relays.length === 0 && data.exits.length === 0 ? (
						<EmptyState title={c.emptyTitle} description={c.empty} />
					) : (
						<>
							<div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
								<StatCard label={c.tiles.relays} value={formatNumber(data.summary.relays)} />
								<StatCard label={c.tiles.exits} value={formatNumber(data.summary.exits)} />
								<StatCard label={c.tiles.edges} value={formatNumber(data.summary.edges)} />
								<StatCard
									label={data.summary.broken > 0 ? c.tiles.broken : c.tiles.unassigned}
									value={formatNumber(
										data.summary.broken > 0 ? data.summary.broken : data.summary.unassigned,
									)}
								/>
							</div>
							<SectionCard title={c.mapTitle}>
								<TopologyDiagram map={data} />
							</SectionCard>
							<Tabs
								label={c.tabsLabel}
								selectedKey={tab}
								onSelectionChange={(id) => isTab(id) && setTab(id)}
								items={[
									{
										id: "connections",
										label: c.tabConnections,
										content: <ConnectionsTable map={data} />,
									},
									{
										id: "foreign",
										label: data.summary.unassigned
											? `${c.tabForeign} (${formatNumber(data.summary.unassigned)})`
											: c.tabForeign,
										content: (
											<ForeignPanel
												map={data}
												canManage={canManage}
												domains={domains.data?.by_server}
											/>
										),
									},
									...(owner
										? [
												{
													id: "domains",
													label: c.tabDomains,
													content: (
														<DomainsPanel
															tokens={tokens}
															picked={picked}
															onPick={setPicked}
															query={domains}
														/>
													),
												},
											]
										: []),
								]}
							/>
						</>
					)
				}
			</Loadable>
		</div>
	);
}
