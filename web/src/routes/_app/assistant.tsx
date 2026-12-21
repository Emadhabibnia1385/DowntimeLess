import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { AssistantPage } from "@/features/assistant/AssistantPage";
import { type AssistantTab, isAssistantTab } from "@/features/assistant/tabs";

export const Route = createFileRoute("/_app/assistant")({
	// The tab lives in the address, so the bot can link straight to the settings.
	validateSearch: (search: Record<string, unknown>): { tab?: Exclude<AssistantTab, "chat"> } => ({
		tab: isAssistantTab(search.tab) && search.tab !== "chat" ? search.tab : undefined,
	}),
	component: AssistantRoute,
});

function AssistantRoute() {
	const { tab } = Route.useSearch();
	const navigate = useNavigate({ from: Route.fullPath });
	return (
		<AssistantPage
			tab={tab ?? "chat"}
			onTab={(next) =>
				void navigate({ search: { tab: next === "chat" ? undefined : next }, replace: true })
			}
		/>
	);
}
