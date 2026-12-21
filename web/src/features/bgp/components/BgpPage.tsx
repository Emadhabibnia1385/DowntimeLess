import { EmptyState, PageHeader, SectionCard, StatCard, Tabs } from "@nyxon/nasim";
import { useState } from "react";
import { useCredentialsList } from "@/api/generated/credentials/credentials";
import { useCanManage, useRole } from "@/features/auth";
import { Loadable } from "@/shared/Loadable";
import { useDocumentTitle } from "@/shared/useDocumentTitle";
import { formatNumber, t } from "@/strings";
import { useBgp } from "../api";
import { ConnectionsTable } from "./ConnectionsTable";
import { DomainLines } from "./DomainLines";
import { DomainsPanel } from "./DomainsPanel";
import { ForeignPanel } from "./ForeignPanel";
import { RoutesPanel } from "./RoutesPanel";
import { TopologyDiagram } from "./TopologyDiagram";

const c = t.bgp;
const TABS = ["routes", "connections", "foreign", "domains"] as const;
type Tab = (typeof TABS)[number];
const isTab = (id: string): id is Tab => (TABS as readonly string[]).includes(id);

export function BgpPage() {
	useDocumentTitle(c.title);
	const [tab, setTab] = useState<Tab>("routes");
	const [picked, setPicked] = useState<string | null>(null);
	const owner = useRole() === "owner";
	const canManage = useCanManage();
	const map = useBgp();
	const credentials = useCredentialsList({ query: { enabled: owner } });
	const tokens = (credentials.data ?? []).filter((item) => item.kind === "cloudflare");
	return (
		<div className="flex min-w-0 flex-col gap-6">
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
								<div id="bgp-map">
									<TopologyDiagram map={data} picked={picked} onPick={setPicked} />
								</div>
							</SectionCard>
							{picked?.startsWith("d:") ? (
								<DomainLines
									map={data}
									name={picked.slice(2)}
									canEdit={owner}
									onClose={() => setPicked(null)}
								/>
							) : null}
							<Tabs
								label={c.tabsLabel}
								selectedKey={tab}
								onSelectionChange={(id) => isTab(id) && setTab(id)}
								items={[
									{
										id: "routes",
										label: c.tabRoutes,
										content: <RoutesPanel map={data} />,
									},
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
										content: <ForeignPanel map={data} canManage={canManage} />,
									},
									{
										id: "domains",
										label: c.tabDomains,
										content: (
											<DomainsPanel
												map={data}
												tokens={tokens}
												isOwner={owner}
												onShow={(name) => {
													setPicked(`d:${name}`);
													document
														.getElementById("bgp-map")
														?.scrollIntoView({ behavior: "smooth" });
												}}
											/>
										),
									},
								]}
							/>
						</>
					)
				}
			</Loadable>
		</div>
	);
}
