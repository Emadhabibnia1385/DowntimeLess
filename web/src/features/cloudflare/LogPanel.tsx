import { Button, EmptyState, LtrText, StatusChip } from "@nyxon/nasim";
import { useState } from "react";
import { useCloudflareLog, useCloudflareRollback } from "@/api/generated/cloudflare/cloudflare";
import type { CfLogEntry } from "@/api/generated/model";
import { Loadable } from "@/shared/Loadable";
import { formatDateTime, t } from "@/strings";
import { ChangeDialog } from "./ChangeReview";
import type { Change } from "./useApply";
import { snapOf } from "./lib";
import { useCloudflareRefresh } from "./useCloudflareRefresh";

const c = t.cloudflare.log;
const PAGE = 20;

function Line({ entry, onRollback }: { entry: CfLogEntry; onRollback: () => void }) {
	const shown = entry.after ?? entry.before;
	const was = entry.before?.content ?? t.cloudflare.change.absent;
	const now = entry.after?.content ?? t.cloudflare.change.absent;
	return (
		<li className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3 text-sm">
			<StatusChip
				tone={
					entry.kind === "cf_delete"
						? "danger"
						: entry.kind === "cf_rollback"
							? "warning"
							: "neutral"
				}
				label={c.kinds[entry.kind]}
				size="sm"
			/>
			<span className="flex min-w-0 flex-1 flex-col gap-1">
				<LtrText mono className="text-xs [overflow-wrap:anywhere]">
					{`${shown?.type ?? ""} ${shown?.name ?? ""}`}
				</LtrText>
				<span className="text-xs text-muted [overflow-wrap:anywhere]">
					<LtrText>{was}</LtrText>
					{" ← "}
					<LtrText>{now}</LtrText>
				</span>
			</span>
			<span className="text-xs text-muted">{formatDateTime(entry.ts)}</span>
			{entry.rolled_back ? (
				<StatusChip tone="success" label={c.rolledBack} size="sm" />
			) : (
				<Button size="sm" variant="secondary" onPress={onRollback}>
					{c.rollback}
				</Button>
			)}
		</li>
	);
}

// The dashboard's own changes, newest first; a rollback shows the record now and after.
export function LogPanel() {
	const [before, setBefore] = useState<number[]>([]);
	const [change, setChange] = useState<Change | null>(null);
	const cursor = before.at(-1);
	const list = useCloudflareLog({ limit: PAGE, ...(cursor ? { before: cursor } : {}) });
	const rollback = useCloudflareRollback();
	const refresh = useCloudflareRefresh();
	function ask(entry: CfLogEntry) {
		setChange({
			kind: "rollback",
			before: entry.after ? snapOf(entry.after) : null,
			after: entry.before ? snapOf(entry.before) : null,
			run: async () => {
				await rollback.mutateAsync({ logId: entry.id });
				refresh();
			},
		});
	}
	return (
		<div className="flex flex-col gap-3">
			<p className="max-w-3xl text-sm leading-7 text-muted">{c.hint}</p>
			<Loadable query={list}>
				{(rows) =>
					rows.length === 0 && before.length === 0 ? (
						<EmptyState title={c.empty} />
					) : (
						<>
							<ul className="flex flex-col divide-y divide-border rounded-2xl border border-border bg-card">
								{rows.map((entry) => (
									<Line key={entry.id} entry={entry} onRollback={() => ask(entry)} />
								))}
							</ul>
							<div className="flex gap-2">
								{before.length ? (
									<Button variant="secondary" onPress={() => setBefore(before.slice(0, -1))}>
										{c.newer}
									</Button>
								) : null}
								{rows.length === PAGE ? (
									<Button
										variant="secondary"
										onPress={() => setBefore([...before, rows[rows.length - 1].id])}
									>
										{c.more}
									</Button>
								) : null}
							</div>
						</>
					)
				}
			</Loadable>
			<ChangeDialog
				key={change ? JSON.stringify([change.kind, change.before, change.after]) : "none"}
				change={change}
				onClose={() => setChange(null)}
			/>
		</div>
	);
}
