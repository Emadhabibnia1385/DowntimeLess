import { EmptyState, PageHeader, Tabs } from "@nyxon/nasim";
import { useAiListActions } from "@/api/generated/ai/ai";
import { useRole } from "@/features/auth";
import { useDocumentTitle } from "@/shared/useDocumentTitle";
import { formatNumber, t } from "@/strings";
import { ChatPanel } from "./ChatPanel";
import { ReportsPanel } from "./ReportsPanel";
import { SettingsPanel } from "./SettingsPanel";
import { type AssistantTab, isAssistantTab } from "./tabs";

const c = t.assistant;

type Props = { tab: AssistantTab; onTab: (tab: AssistantTab) => void };

// Owner and admins: the master refuses everyone else, so the page does not even ask.
export function AssistantPage({ tab, onTab }: Props) {
	useDocumentTitle(c.title);
	const role = useRole();
	const staff = role === "owner" || role === "admin";
	const actions = useAiListActions(undefined, {
		query: { enabled: staff, refetchInterval: 20000 },
	});
	if (!staff) {
		return (
			<EmptyState
				as="h1"
				title={t.automation.ownerOnlyTitle}
				description={t.automation.ownerOnly}
			/>
		);
	}
	const waiting = (actions.data ?? []).filter((a) => a.status === "pending").length;
	return (
		<div className="flex flex-col gap-6">
			<PageHeader title={c.title} description={c.intro} />
			<Tabs
				label={c.tabsLabel}
				selectedKey={tab}
				onSelectionChange={(id) => isAssistantTab(id) && onTab(id)}
				items={[
					{
						id: "chat",
						label: c.tabChat,
						content: <ChatPanel onSettings={() => onTab("settings")} />,
					},
					{
						id: "reports",
						label: waiting ? c.tabReports + " (" + formatNumber(waiting) + ")" : c.tabReports,
						content: <ReportsPanel isOwner={role === "owner"} />,
					},
					{
						id: "settings",
						label: c.tabSettings,
						content: <SettingsPanel isOwner={role === "owner"} />,
					},
				]}
			/>
		</div>
	);
}
