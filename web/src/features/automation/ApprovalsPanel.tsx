import { Button, EmptyState, StatusChip, toast } from "@nyxon/nasim";
import { useAutomationApprovals, useAutomationDecide } from "@/api/generated/automation/automation";
import type { ApprovalOut } from "@/api/generated/model";
import { errorMessage } from "@/api/transport";
import { Loadable } from "@/shared/Loadable";
import { useRefreshAll } from "@/shared/useRefreshAll";
import { formatDateTime, t } from "@/strings";

const c = t.automation;
const TONES: Record<string, "warning" | "success" | "danger" | "neutral"> = {
	pending: "warning",
	approved: "success",
	rejected: "neutral",
	expired: "neutral",
	failed: "danger",
	cancelled: "neutral",
};
const LABELS: Record<string, string> = c.approvalStates;

export function ApprovalsPanel() {
	const list = useAutomationApprovals({ query: { refetchInterval: 15000 } });
	return (
		<Loadable query={list}>
			{(rows) =>
				rows.length === 0 ? (
					<EmptyState title={c.approvalsEmpty} description={c.approvalsEmptyHint} />
				) : (
					<ul className="flex flex-col gap-3">
						{rows.map((row) => (
							<Approval key={row.id} row={row} />
						))}
					</ul>
				)
			}
		</Loadable>
	);
}

function Approval({ row }: { row: ApprovalOut }) {
	const refresh = useRefreshAll();
	const decide = useAutomationDecide({
		mutation: {
			onSuccess: (done) => {
				toast.success(done.status === "approved" ? c.approvalApproved : c.approvalRejected);
				void refresh();
			},
			onError: (e) => {
				toast.danger(errorMessage(e));
				void refresh();
			},
		},
	});
	const pending = row.status === "pending";
	return (
		<li className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-4 sm:flex-row sm:items-center sm:justify-between">
			<div className="flex min-w-0 flex-col gap-1">
				<div className="flex flex-wrap items-center gap-2">
					<span className="font-medium">{c.approvalAction}</span>
					<StatusChip
						tone={TONES[row.status] ?? "neutral"}
						label={LABELS[row.status] ?? row.status}
						size="sm"
					/>
				</div>
				<p className="text-sm text-muted">
					{c.approvalUnit}: <bdi dir="ltr">{row.unit}</bdi> · #{row.server_id}
				</p>
				<p className="text-xs text-muted">
					{pending
						? c.approvalExpires + " · " + formatDateTime(row.expires)
						: row.decided_at
							? c.approvalDecided + " · " + formatDateTime(row.decided_at)
							: formatDateTime(row.created)}
				</p>
			</div>
			{pending ? (
				<div className="flex gap-2">
					<Button
						isPending={decide.isPending}
						onPress={() => decide.mutate({ aid: row.id, data: { decision: "approve" } })}
					>
						{c.approve}
					</Button>
					<Button
						variant="secondary"
						isDisabled={decide.isPending}
						onPress={() => decide.mutate({ aid: row.id, data: { decision: "reject" } })}
					>
						{c.reject}
					</Button>
				</div>
			) : null}
		</li>
	);
}
