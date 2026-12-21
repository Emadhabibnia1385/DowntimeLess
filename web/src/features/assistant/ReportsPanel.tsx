import { Button, EmptyState, SectionCard, StatusChip, toast } from "@nyxon/nasim";
import { useAiListActions, useAiListConversations, useAiRunNow } from "@/api/generated/ai/ai";
import { errorMessage } from "@/api/transport";
import { Loadable } from "@/shared/Loadable";
import { useRefreshAll } from "@/shared/useRefreshAll";
import { formatDateTime, t } from "@/strings";
import { ActionCard } from "./ActionCard";

const c = t.assistant;

export function ReportsPanel({ isOwner }: { isOwner: boolean }) {
	const refresh = useRefreshAll();
	const actions = useAiListActions(undefined, { query: { refetchInterval: 15000 } });
	const reports = useAiListConversations(
		{ source: "schedule" },
		{ query: { refetchInterval: 15000 } },
	);
	const run = useAiRunNow({
		mutation: {
			onSuccess: () => {
				toast.success(c.runStarted);
				void refresh();
			},
			onError: (e) => toast.danger(errorMessage(e)),
		},
	});
	return (
		<div className="flex flex-col gap-6">
			<SectionCard title={c.actions}>
				<Loadable query={actions}>
					{(rows) =>
						rows.length === 0 ? (
							<p className="text-sm text-muted">{c.actionsEmpty}</p>
						) : (
							<ul className="flex flex-col gap-3">
								{rows.map((a) => (
									<ActionCard key={a.id} action={a} canDecide />
								))}
							</ul>
						)
					}
				</Loadable>
			</SectionCard>
			<SectionCard
				title={c.reports}
				actions={
					isOwner ? (
						<Button isPending={run.isPending} onPress={() => run.mutate()}>
							{c.runNow}
						</Button>
					) : undefined
				}
			>
				<Loadable query={reports}>
					{(rows) =>
						rows.length === 0 ? (
							<EmptyState title={c.reportsEmpty} description={c.reportsEmptyHint} />
						) : (
							<ul className="flex flex-col gap-3">
								{rows.map((r) => (
									<li key={r.id} className="rounded-2xl border border-border p-4">
										<div className="mb-2 flex flex-wrap items-center gap-2">
											<span className="font-medium">{formatDateTime(r.created)}</span>
											{r.status === "running" ? (
												<StatusChip size="sm" tone="info" label={c.reportRunning} />
											) : r.status === "failed" ? (
												<StatusChip size="sm" tone="danger" label={c.reportFailed} />
											) : null}
										</div>
										{r.report ? (
											<p
												dir="auto"
												className="whitespace-pre-wrap leading-8 [overflow-wrap:anywhere]"
											>
												{r.report}
											</p>
										) : null}
									</li>
								))}
							</ul>
						)
					}
				</Loadable>
			</SectionCard>
		</div>
	);
}
