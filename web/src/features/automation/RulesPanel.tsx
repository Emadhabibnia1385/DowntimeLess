import {
	Button,
	Collapsible,
	ConfirmDialog,
	EmptyState,
	Notice,
	SectionCard,
	StatusChip,
	SwitchField,
	toast,
} from "@nyxon/nasim";
import { useState } from "react";
import {
	useAutomationAckRule,
	useAutomationDeleteRule,
	useAutomationPatchRule,
	useAutomationReleaseRule,
	useAutomationRestoreRule,
} from "@/api/generated/automation/automation";
import type { AutomationOut, RuleOut, ServerOut } from "@/api/generated/model";
import { errorMessage } from "@/api/transport";
import { displayName, useServers } from "@/features/servers";
import { AddIcon } from "@/shared/icons";
import { useRefreshAll } from "@/shared/useRefreshAll";
import { formatDateTime, formatDuration, t } from "@/strings";
import { DnsDialog } from "./DnsDialog";
import { describeCodes, ruleFlags, ruleState } from "./lib";
import { RecoveryDialog } from "./RecoveryDialog";

const c = t.automation;
type Action = "delete" | "restore" | "release" | "live";
type Open = { kind: "recovery" | "dns"; rule?: RuleOut } | null;

export function RulesPanel({ data }: { data: AutomationOut }) {
	const servers = useServers();
	const [open, setOpen] = useState<Open>(null);
	const byId = new Map((servers.data ?? []).map((s) => [s.id, s]));
	return (
		<div className="flex flex-col gap-4">
			<div className="flex flex-wrap gap-3">
				<Button onPress={() => setOpen({ kind: "recovery" })}>
					<AddIcon aria-hidden />
					{c.addRecovery}
				</Button>
				<Button variant="secondary" onPress={() => setOpen({ kind: "dns" })}>
					<AddIcon aria-hidden />
					{c.addDns}
				</Button>
			</div>
			{data.rules.length === 0 ? (
				<EmptyState title={c.rulesEmpty} description={c.rulesEmptyHint} />
			) : (
				<div className="grid items-start gap-4 lg:grid-cols-2">
					{data.rules.map((rule) => (
						<RuleCard
							key={rule.id}
							rule={rule}
							server={byId.get(rule.server_id)}
							admins={data.admins}
							onEdit={() => setOpen({ kind: rule.kind, rule })}
						/>
					))}
				</div>
			)}
			<RecoveryDialog
				key={"r" + (open?.rule?.id ?? 0) + String(open?.kind === "recovery")}
				rule={open?.kind === "recovery" ? open.rule : undefined}
				isOpen={open?.kind === "recovery"}
				onOpenChange={(v) => !v && setOpen(null)}
				admins={data.admins}
			/>
			<DnsDialog
				key={"d" + String(open?.kind === "dns")}
				isOpen={open?.kind === "dns"}
				onOpenChange={(v) => !v && setOpen(null)}
				admins={data.admins}
			/>
		</div>
	);
}

function RuleCard({
	rule,
	server,
	admins,
	onEdit,
}: {
	rule: RuleOut;
	server?: ServerOut;
	admins: AutomationOut["admins"];
	onEdit: () => void;
}) {
	const refresh = useRefreshAll();
	const [action, setAction] = useState<Action | null>(null);
	const settle = {
		onSuccess: () => {
			setAction(null);
			void refresh();
		},
		onError: (e: unknown) => {
			setAction(null);
			toast.danger(errorMessage(e));
		},
	};
	const patch = useAutomationPatchRule({ mutation: settle });
	const ack = useAutomationAckRule({ mutation: settle });
	const del = useAutomationDeleteRule({ mutation: settle });
	const restore = useAutomationRestoreRule({ mutation: settle });
	const release = useAutomationReleaseRule({ mutation: settle });
	const state = ruleState(rule);
	const flags = ruleFlags(rule);
	const dns = rule.dns;
	const recovery = rule.recovery;
	const admin = admins.find((a) => a.id === (dns?.admin_id ?? recovery?.admin_id ?? 0));
	const busy =
		patch.isPending || ack.isPending || del.isPending || restore.isPending || release.isPending;
	const last = rule.events[0];
	const confirm: Record<Action, { title: string; body: string; label: string; run: () => void }> = {
		delete: {
			title: c.remove,
			body: c.removeBody,
			label: c.remove,
			run: () => del.mutate({ rid: rule.id }),
		},
		restore: {
			title: c.restore,
			body: c.restoreBody,
			label: c.restore,
			run: () => restore.mutate({ rid: rule.id }),
		},
		release: {
			title: c.release,
			body: c.releaseBody,
			label: c.release,
			run: () => release.mutate({ rid: rule.id }),
		},
		live: {
			title: c.liveTitle,
			body: c.liveBody,
			label: c.liveConfirm,
			run: () => patch.mutate({ rid: rule.id, data: { mode: "live" } }),
		},
	};
	return (
		<SectionCard
			title={server ? displayName(server) : "#" + rule.server_id}
			description={
				rule.kind === "dns" && dns
					? c.kindDns + " · " + dns.kind + " · " + dns.domain
					: c.kindRecovery + " · " + (recovery?.unit || c.noUnit)
			}
			actions={<StatusChip tone={state.tone} label={state.label} size="sm" />}
		>
			<div className="flex flex-col gap-4">
				{rule.protected ? <Notice tone="warning">{c.protectedNote}</Notice> : null}
				<dl className="grid gap-x-4 gap-y-2 text-sm sm:grid-cols-2">
					{dns ? (
						<Row label={c.portField} value={String(dns.port)} ltr />
					) : (
						<>
							<Row
								label={c.approvalField}
								value={recovery?.approval === "auto" ? c.approvalAuto : c.approvalAsk}
							/>
							<Row label={c.cooldown} value={formatDuration(recovery?.cooldown_s ?? 0)} />
							<Row label={c.attempts} value={String(recovery?.max_attempts ?? 1)} />
						</>
					)}
					<Row label={c.responsible} value={admin?.name ?? c.everyAdmin} />
					<Row
						label={c.lastEvent}
						value={last ? describeCodes(last.code) + " · " + formatDateTime(last.ts) : c.noEvent}
					/>
				</dl>
				{rule.analysis ? (
					<div className="rounded-xl bg-surface-secondary p-3">
						<p className="mb-1 text-xs font-medium text-muted">{c.analysis}</p>
						<p
							dir="auto"
							className="text-sm leading-7 whitespace-pre-wrap [overflow-wrap:anywhere]"
						>
							{rule.analysis}
						</p>
					</div>
				) : null}
				<div className="flex flex-col gap-2 rounded-xl border border-border px-3 py-2">
					<SwitchField
						label={c.enabled}
						value={rule.enabled}
						isDisabled={busy || !flags.canSwitch}
						onChange={(enabled) => patch.mutate({ rid: rule.id, data: { enabled } })}
					/>
					{dns ? (
						<SwitchField
							label={c.live}
							description={dns.mode === "live" ? undefined : c.dryRunHint}
							value={dns.mode === "live"}
							isDisabled={busy || !flags.canSwitch}
							onChange={(live) =>
								live ? setAction("live") : patch.mutate({ rid: rule.id, data: { mode: "dry_run" } })
							}
						/>
					) : null}
				</div>
				<div className="flex flex-wrap gap-2">
					{recovery ? (
						<Button variant="secondary" onPress={onEdit}>
							{c.edit}
						</Button>
					) : null}
					{flags.canAck ? (
						<Button
							variant="secondary"
							isDisabled={busy}
							onPress={() => ack.mutate({ rid: rule.id })}
						>
							{c.ack}
						</Button>
					) : null}
					{flags.canRestore ? (
						<>
							<Button isDisabled={busy} onPress={() => setAction("restore")}>
								{c.restore}
							</Button>
							<Button variant="secondary" isDisabled={busy} onPress={() => setAction("release")}>
								{c.release}
							</Button>
						</>
					) : null}
					<Button
						variant="danger-soft"
						isDisabled={busy || !flags.canRemove}
						onPress={() => setAction("delete")}
					>
						{c.remove}
					</Button>
				</div>
				{rule.events.length > 1 ? (
					<Collapsible title={c.eventsTitle}>
						<ul className="flex flex-col gap-1 text-sm">
							{rule.events.map((e) => (
								<li key={e.ts + e.code} className="flex flex-wrap justify-between gap-2">
									<span>{describeCodes(e.code)}</span>
									<span className="text-muted">{formatDateTime(e.ts)}</span>
								</li>
							))}
						</ul>
					</Collapsible>
				) : null}
			</div>
			<ConfirmDialog
				isOpen={action !== null}
				onOpenChange={(v) => !v && !busy && setAction(null)}
				tone={action === "live" ? "default" : "danger"}
				title={action ? confirm[action].title : ""}
				confirmLabel={action ? confirm[action].label : ""}
				isPending={busy}
				onConfirm={() => {
					if (action) confirm[action].run();
				}}
			>
				<p>{action ? confirm[action].body : null}</p>
				<bdi dir="ltr">{dns?.domain ?? recovery?.unit ?? ""}</bdi>
			</ConfirmDialog>
		</SectionCard>
	);
}

function Row({ label, value, ltr }: { label: string; value: string; ltr?: boolean }) {
	return (
		<div className="min-w-0">
			<dt className="text-xs text-muted">{label}</dt>
			<dd className="[overflow-wrap:anywhere]">{ltr ? <bdi dir="ltr">{value}</bdi> : value}</dd>
		</div>
	);
}
