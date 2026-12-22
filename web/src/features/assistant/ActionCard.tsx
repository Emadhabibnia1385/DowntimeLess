import { Button, ConfirmDialog, StatusChip, toast } from "@nyxon/nasim";
import { useState } from "react";
import { useAiDecideAction } from "@/api/generated/ai/ai";
import type { ActionOut } from "@/api/generated/model";
import { errorMessage } from "@/api/transport";
import { useRefreshAll } from "@/shared/useRefreshAll";
import { formatDateTime, t } from "@/strings";

const c = t.assistant;
const TONES: Record<string, "warning" | "success" | "danger" | "neutral" | "info"> = {
	pending: "warning",
	queued: "info",
	done: "success",
	failed: "danger",
	rejected: "neutral",
	expired: "neutral",
	refused: "neutral",
};
const KINDS: Record<string, string> = c.kinds;
const STATES: Record<string, string> = c.actionStates;

// The change runs from the stored proposal only: this card sends nothing but yes or no.
export function ActionCard({ action, canDecide }: { action: ActionOut; canDecide: boolean }) {
	const refresh = useRefreshAll();
	const [asking, setAsking] = useState(false);
	const decide = useAiDecideAction({
		mutation: {
			onSuccess: (done) => {
				toast.success(done.status === "rejected" ? c.rejected : c.approved);
				setAsking(false);
				void refresh();
			},
			onError: (e) => {
				toast.danger(errorMessage(e));
				setAsking(false);
				void refresh();
			},
		},
	});
	const unit =
		typeof action.args.unit === "string"
			? action.args.unit
			: typeof action.args.name === "string"
				? action.args.name
				: "";
	const text = (key: string) => {
		const value = action.args[key];
		return typeof value === "string" ? value : "";
	};
	const record = action.args.record ?? action.args.expected;
	const code =
		action.kind === "server_change"
			? text("command")
			: action.kind === "dns_change"
				? JSON.stringify(record, null, 2)
				: "";
	const heading = text("title") || (KINDS[action.kind] ?? action.kind);
	const pending = action.status === "pending";
	return (
		<li className="flex flex-col gap-3 rounded-2xl border border-border bg-surface p-4">
			<div className="flex flex-wrap items-center gap-2">
				<span className="font-medium" dir="auto">
					{heading}
				</span>
				<span className="text-sm text-muted">
					<bdi>{action.server_name}</bdi>
					{unit ? (
						<>
							{" · "}
							<bdi dir="ltr">{unit}</bdi>
						</>
					) : null}
				</span>
				<StatusChip
					size="sm"
					tone={TONES[action.status] ?? "neutral"}
					label={STATES[action.status] ?? action.status}
				/>
				{action.auto ? <StatusChip size="sm" tone="neutral" label={c.auto} /> : null}
			</div>
			{code ? (
				<Code
					label={action.kind === "dns_change" ? c.dnsRecord : c.command}
					text={code}
					open={pending}
				/>
			) : null}
			{text("verify") ? <Code label={c.verify} text={text("verify")} /> : null}
			<dl className="grid gap-1 text-sm leading-7">
				<div>
					<dt className="inline text-muted">{c.reason}: </dt>
					<dd className="inline" dir="auto">
						{action.reason}
					</dd>
				</div>
				<div>
					<dt className="inline text-muted">{c.rollback}: </dt>
					<dd className="inline" dir="auto">
						{action.rollback || c.noRollback}
					</dd>
				</div>
				{action.result ? (
					<div>
						<dt className="inline text-muted">{c.result}: </dt>
						<dd className="inline whitespace-pre-wrap [overflow-wrap:anywhere]" dir="auto">
							{action.result}
						</dd>
					</div>
				) : null}
			</dl>
			<p className="text-xs text-muted">{formatDateTime(action.decided_at ?? action.created)}</p>
			{pending && canDecide ? (
				<div className="flex flex-wrap gap-2">
					<Button onPress={() => setAsking(true)} isDisabled={decide.isPending}>
						{c.approve}
					</Button>
					<Button
						variant="secondary"
						isPending={decide.isPending && !asking}
						onPress={() => decide.mutate({ aid: action.id, data: { approve: false } })}
					>
						{c.reject}
					</Button>
				</div>
			) : null}
			<ConfirmDialog
				isOpen={asking}
				onOpenChange={setAsking}
				title={c.approveTitle}
				description={c.approveBody}
				impact={[heading, action.server_name].filter(Boolean).join(" · ")}
				confirmLabel={c.approve}
				isPending={decide.isPending}
				onConfirm={() => decide.mutateAsync({ aid: action.id, data: { approve: true } })}
			/>
		</li>
	);
}

// The person approves exactly this text, so it is shown whole and as it will run.
function Code({ label, text, open = false }: { label: string; text: string; open?: boolean }) {
	return (
		<details open={open} className="text-sm">
			<summary className="cursor-pointer text-muted">{label}</summary>
			<pre
				dir="ltr"
				className="mt-2 max-h-72 overflow-auto rounded-xl border border-border p-3 text-start font-mono text-xs leading-6 whitespace-pre-wrap [overflow-wrap:anywhere]"
			>
				{text}
			</pre>
		</details>
	);
}
