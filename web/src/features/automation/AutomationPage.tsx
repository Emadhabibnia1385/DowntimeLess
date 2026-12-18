import { EmptyState, PageHeader, Tabs } from "@nyxon/nasim";
import { useState } from "react";
import { useAutomationApprovals, useAutomationList } from "@/api/generated/automation/automation";
import { useRole } from "@/features/auth";
import { Loadable } from "@/shared/Loadable";
import { useDocumentTitle } from "@/shared/useDocumentTitle";
import { formatNumber, t } from "@/strings";
import { ApprovalsPanel } from "./ApprovalsPanel";
import { CredentialsPanel } from "./CredentialsPanel";
import { LogPanel } from "./LogPanel";
import { RulesPanel } from "./RulesPanel";

const c = t.automation;
const TABS = ["rules", "approvals", "credentials", "log"] as const;
type Tab = (typeof TABS)[number];
const isTab = (id: string): id is Tab => (TABS as readonly string[]).includes(id);

// Owner only: the master refuses everyone else, so the page does not even ask.
export function AutomationPage() {
	useDocumentTitle(c.title);
	const role = useRole();
	if (role !== "owner")
		return <EmptyState as="h1" title={c.ownerOnlyTitle} description={c.ownerOnly} />;
	return <Shell />;
}

function Shell() {
	const [tab, setTab] = useState<Tab>("rules");
	const rules = useAutomationList({ query: { refetchInterval: 30000 } });
	const approvals = useAutomationApprovals({ query: { refetchInterval: 15000 } });
	const waiting = (approvals.data ?? []).filter((a) => a.status === "pending").length;
	return (
		<div className="flex flex-col gap-6">
			<PageHeader title={c.title} description={c.subtitle} />
			<Tabs
				label={c.tabsLabel}
				selectedKey={tab}
				onSelectionChange={(id) => isTab(id) && setTab(id)}
				items={[
					{
						id: "rules",
						label: c.tabRules,
						content: <Loadable query={rules}>{(data) => <RulesPanel data={data} />}</Loadable>,
					},
					{
						id: "approvals",
						label: waiting ? c.tabApprovals + " (" + formatNumber(waiting) + ")" : c.tabApprovals,
						content: <ApprovalsPanel />,
					},
					{ id: "credentials", label: c.tabCredentials, content: <CredentialsPanel /> },
					{ id: "log", label: c.tabLog, content: <LogPanel /> },
				]}
			/>
		</div>
	);
}
