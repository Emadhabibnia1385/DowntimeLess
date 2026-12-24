import { Button, ConfirmDialog, EmptyState, SectionCard, StatusChip, toast } from "@nyxon/nasim";
import { useState } from "react";
import { useAutomationGroupsDelete } from "@/api/generated/automation/automation";
import type { GroupOut, GroupsOut } from "@/api/generated/model";
import { errorMessage } from "@/api/transport";
import { AddIcon } from "@/shared/icons";
import { IpText } from "@/shared/IpText";
import { useRefreshAll } from "@/shared/useRefreshAll";
import { formatDateTime, formatDuration, formatNumber, t } from "@/strings";
import { GroupDialog } from "./GroupDialog";
import { dataTone, healthTone, stateTone } from "./groupLib";

const c = t.failoverGroups;
type Open = { group?: GroupOut } | null;

export function GroupsPanel({ data }: { data: GroupsOut }) {
	const [open, setOpen] = useState<Open>(null);
	return (
		<div className="flex flex-col gap-4">
			<p className="text-sm leading-7 text-muted">{c.intro}</p>
			<div className="flex flex-wrap gap-3">
				<Button onPress={() => setOpen({})} isDisabled={data.groups.length >= data.max_groups}>
					<AddIcon aria-hidden />
					{c.add}
				</Button>
			</div>
			{data.groups.length === 0 ? (
				<EmptyState title={c.empty} description={c.emptyHint} />
			) : (
				<div className="grid items-start gap-4 lg:grid-cols-2">
					{data.groups.map((g) => (
						<GroupCard key={g.id} group={g} onEdit={() => setOpen({ group: g })} />
					))}
				</div>
			)}
			<GroupDialog
				key={String(open?.group?.id ?? 0) + String(open !== null)}
				isOpen={open !== null}
				onOpenChange={(v) => !v && setOpen(null)}
				group={open?.group}
				choices={data}
			/>
		</div>
	);
}

function GroupCard({ group, onEdit }: { group: GroupOut; onEdit: () => void }) {
	const refresh = useRefreshAll();
	const [asking, setAsking] = useState(false);
	const del = useAutomationGroupsDelete({
		mutation: {
			onSuccess: () => {
				setAsking(false);
				toast.success(c.removed);
				void refresh();
			},
			onError: (e: unknown) => {
				setAsking(false);
				toast.danger(errorMessage(e));
			},
		},
	});
	const current = group.members.find((m) => m.server_id === group.current_server_id);
	const sw = group.last_switch;
	const nameOf = (id: number) => group.members.find((m) => m.server_id === id)?.name ?? "#" + id;
	return (
		<SectionCard
			title={group.name}
			description={group.record_type + " · " + c.portField + " " + formatNumber(group.port)}
			actions={
				<StatusChip
					tone={stateTone(group.status)}
					label={c.states[group.status] ?? t.common.unknown}
					size="sm"
				/>
			}
		>
			<div className="flex flex-col gap-4">
				<ol className="flex flex-col gap-2" aria-label={c.mainField}>
					{group.members.map((m) => (
						<li
							key={m.server_id}
							className="flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-xl border border-border px-3 py-2"
						>
							<div className="flex min-w-0 flex-wrap items-center gap-2">
								<span className="text-xs text-muted">
									{m.position === 0 ? c.main : c.backupField(formatNumber(m.position))}
								</span>
								<span className="font-medium [overflow-wrap:anywhere]">{m.name}</span>
								{m.address ? <IpText ip={m.address} className="text-sm text-muted" /> : null}
							</div>
							<div className="flex flex-wrap gap-2">
								{m.server_id === group.current_server_id ? (
									<StatusChip tone="info" label={c.active} size="sm" />
								) : null}
								<StatusChip
									tone={healthTone(m.health)}
									label={c.health[m.health] ?? c.health.unknown}
									size="sm"
								/>
								{m.data && m.data !== "unknown" ? (
									<StatusChip
										tone={dataTone(m.data)}
										label={c.data[m.data] ?? c.data.unknown}
										size="sm"
									/>
								) : null}
							</div>
						</li>
					))}
				</ol>
				<dl className="grid gap-x-4 gap-y-2 text-sm sm:grid-cols-2">
					<Row label={c.current} value={current ? current.name : c.unknownTarget} />
					<Row
						label={c.timing}
						value={
							group.switch_back
								? c.timingValue(
										formatDuration(group.down_after_s),
										formatDuration(group.back_after_s),
									)
								: formatDuration(group.down_after_s) + " · " + c.noReturn
						}
					/>
					<Row
						label={c.lastSwitch}
						value={
							sw
								? nameOf(sw.from_server_id) +
									" ← " +
									nameOf(sw.to_server_id) +
									" · " +
									(c.reasons[sw.reason] ?? "") +
									" · " +
									formatDateTime(sw.at)
								: c.noSwitch
						}
					/>
					<Row label={c.switches} value={formatNumber(group.switches)} />
				</dl>
				<div className="flex flex-wrap gap-2">
					<Button variant="secondary" onPress={onEdit}>
						{c.edit}
					</Button>
					<Button variant="danger-soft" isDisabled={del.isPending} onPress={() => setAsking(true)}>
						{c.remove}
					</Button>
				</div>
			</div>
			<ConfirmDialog
				isOpen={asking}
				onOpenChange={(v) => !v && !del.isPending && setAsking(false)}
				tone="danger"
				title={c.remove}
				confirmLabel={c.remove}
				isPending={del.isPending}
				onConfirm={() => del.mutate({ gid: group.id })}
			>
				<p>{c.removeBody}</p>
				<bdi dir="ltr">{group.name}</bdi>
			</ConfirmDialog>
		</SectionCard>
	);
}

function Row({ label, value }: { label: string; value: string }) {
	return (
		<div className="min-w-0">
			<dt className="text-xs text-muted">{label}</dt>
			<dd className="[overflow-wrap:anywhere]">{value}</dd>
		</div>
	);
}
