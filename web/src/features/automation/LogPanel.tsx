import { Button, EmptyState, StatusChip } from "@nyxon/nasim";
import { useState } from "react";
import { useAutomationLog } from "@/api/generated/automation/automation";
import type { LogOut } from "@/api/generated/model";
import { Loadable } from "@/shared/Loadable";
import { formatDateTime, t } from "@/strings";

const c = t.automation;
const KINDS: Record<string, string> = c.logKinds;
const PAGE = 30;

// The newest lines first; "older" asks for the next page by the id of the last line shown.
export function LogPanel() {
	const [before, setBefore] = useState<number[]>([]);
	const cursor = before.at(-1);
	const list = useAutomationLog(
		{ limit: PAGE, ...(cursor ? { before: cursor } : {}) },
		{ query: { refetchInterval: cursor ? false : 20000 } },
	);
	return (
		<Loadable query={list}>
			{(rows) =>
				rows.length === 0 && before.length === 0 ? (
					<EmptyState title={c.logEmpty} />
				) : (
					<div className="flex flex-col gap-3">
						<ul className="flex flex-col divide-y divide-border rounded-2xl border border-border bg-card">
							{rows.map((row) => (
								<Line key={row.id} row={row} />
							))}
						</ul>
						<div className="flex gap-2">
							{before.length ? (
								<Button variant="secondary" onPress={() => setBefore(before.slice(0, -1))}>
									{t.common.back}
								</Button>
							) : null}
							{rows.length === PAGE ? (
								<Button
									variant="secondary"
									onPress={() => setBefore([...before, rows[rows.length - 1].id])}
								>
									{c.logMore}
								</Button>
							) : null}
						</div>
					</div>
				)
			}
		</Loadable>
	);
}

function Line({ row }: { row: LogOut }) {
	return (
		<li className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 text-sm">
			<StatusChip tone="neutral" label={KINDS[row.kind] ?? c.codes.other} size="sm" />
			<span className="min-w-0 flex-1 [overflow-wrap:anywhere]" dir="auto">
				{row.title}
			</span>
			<span className="text-xs text-muted">{formatDateTime(row.ts)}</span>
		</li>
	);
}
