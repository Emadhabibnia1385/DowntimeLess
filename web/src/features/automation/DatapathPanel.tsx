import { zodResolver } from "@hookform/resolvers/zod";
import {
	Button,
	ConfirmDialog,
	EmptyState,
	FormRoot,
	Modal,
	Notice,
	SectionCard,
	StatusChip,
	SubmitButton,
	TextField,
	toast,
} from "@nyxon/nasim";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import {
	useAutomationDatapathSourceAdd,
	useAutomationDatapathSourceDelete,
	useAutomationDatapathStatus,
} from "@/api/generated/automation/automation";
import type { DatapathOut, MemberHealth, DatapathSourceOut } from "@/api/generated/model";
import { errorMessage } from "@/api/transport";
import { AddIcon } from "@/shared/icons";
import { Loadable } from "@/shared/Loadable";
import { useRefreshAll } from "@/shared/useRefreshAll";
import { formatDateTime, formatNumber, t } from "@/strings";
import { dataTone } from "./groupLib";

const c = t.datapath;
const g = t.failoverGroups;
const LINK = /^(https?|vless|vmess|trojan|ss|wireguard|wg):\/\/[\x21-\x7e]{4,2040}$/i;

const schema = z.object({
	label: z.string().trim().min(1, { error: c.secretInvalid }).max(64),
	secret: z.string().trim().regex(LINK, { error: c.secretInvalid }),
});
type Values = z.input<typeof schema>;

export function DatapathPanel() {
	const status = useAutomationDatapathStatus({ query: { refetchInterval: 30000 } });
	return <Loadable query={status}>{(data) => <Body data={data} />}</Loadable>;
}

function Body({ data }: { data: DatapathOut }) {
	const [adding, setAdding] = useState(false);
	const groups = new Map<number, MemberHealth[]>();
	for (const m of data.members) groups.set(m.group_id, [...(groups.get(m.group_id) ?? []), m]);
	return (
		<div className="flex flex-col gap-4">
			<p className="max-w-3xl text-sm leading-7 text-muted">{c.intro}</p>
			<SectionCard
				title={c.sources}
				description={c.sourcesHint}
				actions={
					<Button onPress={() => setAdding(true)}>
						<AddIcon aria-hidden />
						{c.add}
					</Button>
				}
			>
				{data.sources.length === 0 ? (
					<EmptyState title={c.empty} description={c.emptyHint} />
				) : (
					<ul className="flex flex-col gap-2">
						{data.sources.map((s) => (
							<SourceRow key={s.id} source={s} />
						))}
					</ul>
				)}
			</SectionCard>
			<SectionCard title={c.testers} description={c.testersHint}>
				{data.testers.length === 0 ? (
					<p className="text-sm text-muted">{c.noTesters}</p>
				) : (
					<div className="flex flex-wrap gap-2">
						{data.testers.map((r) => (
							<StatusChip
								key={r.server_id}
								tone={r.online ? "success" : "neutral"}
								label={r.name + " · " + (r.online ? c.online : c.offline)}
								size="sm"
							/>
						))}
					</div>
				)}
			</SectionCard>
			<SectionCard
				title={c.results}
				description={c.matched(formatNumber(data.matched_groups), formatNumber(data.groups))}
			>
				<div className="grid items-start gap-3 lg:grid-cols-2">
					{[...groups.values()].map((members) => (
						<div
							key={members[0].group_id}
							className="flex flex-col gap-2 rounded-xl border border-border p-3"
						>
							<bdi dir="ltr" className="font-medium">
								{members[0].group}
							</bdi>
							{members.map((m) => (
								<div
									key={m.server_id}
									className="flex flex-wrap items-center justify-between gap-2 text-sm"
								>
									<span className="min-w-0 [overflow-wrap:anywhere]">
										<span className="text-xs text-muted">
											{m.position === 0 ? c.main : c.backup(formatNumber(m.position))}
										</span>{" "}
										{m.name}
									</span>
									<span className="flex flex-wrap items-center gap-2">
										{m.mbps != null ? (
											<span className="text-muted">{c.mbps(formatNumber(m.mbps))}</span>
										) : null}
										{m.relays ? (
											<span className="text-xs text-muted">{c.relays(formatNumber(m.relays))}</span>
										) : null}
										<StatusChip
											tone={dataTone(m.state)}
											label={g.data[m.state] ?? g.data.unknown}
											size="sm"
										/>
									</span>
								</div>
							))}
						</div>
					))}
				</div>
			</SectionCard>
			<AddDialog key={String(adding)} isOpen={adding} onOpenChange={setAdding} />
		</div>
	);
}

function SourceRow({ source }: { source: DatapathSourceOut }) {
	const refresh = useRefreshAll();
	const [asking, setAsking] = useState(false);
	const del = useAutomationDatapathSourceDelete({
		mutation: {
			onSuccess: () => {
				setAsking(false);
				toast.success(c.removed);
				void refresh();
			},
			onError: (e: unknown) => toast.danger(errorMessage(e)),
		},
	});
	return (
		<li className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border px-3 py-2">
			<div className="flex min-w-0 flex-col">
				<span className="font-medium [overflow-wrap:anywhere]">
					{source.label}
					{source.hint ? (
						<bdi dir="ltr" className="ms-2 text-xs text-muted">
							…{source.hint}
						</bdi>
					) : null}
				</span>
				<span className="text-xs text-muted">
					{c.configs(formatNumber(source.configs))}
					{source.fetched ? " · " + c.fetched + " " + formatDateTime(source.fetched) : ""}
				</span>
				{source.error ? (
					<span className="text-xs text-danger">{c.fetchError[source.error] ?? source.error}</span>
				) : null}
			</div>
			<Button variant="danger-soft" size="sm" onPress={() => setAsking(true)}>
				{c.remove}
			</Button>
			<ConfirmDialog
				isOpen={asking}
				onOpenChange={(v) => !v && !del.isPending && setAsking(false)}
				tone="danger"
				title={c.remove}
				confirmLabel={c.remove}
				isPending={del.isPending}
				onConfirm={() => del.mutate({ sid: source.id })}
			>
				<p>{c.removeBody}</p>
			</ConfirmDialog>
		</li>
	);
}

function AddDialog({
	isOpen,
	onOpenChange,
}: {
	isOpen: boolean;
	onOpenChange: (open: boolean) => void;
}) {
	const refresh = useRefreshAll();
	const add = useAutomationDatapathSourceAdd({
		mutation: {
			onSuccess: () => {
				toast.success(c.saved);
				onOpenChange(false);
				void refresh();
			},
		},
	});
	const form = useForm<Values>({
		resolver: zodResolver(schema),
		defaultValues: { label: "", secret: "" },
	});
	return (
		<Modal
			isOpen={isOpen}
			onOpenChange={onOpenChange}
			isDismissable={false}
			isBusy={add.isPending}
			title={c.addTitle}
		>
			<FormRoot
				form={form}
				className="flex flex-col gap-4"
				onSubmit={(v) => add.mutate({ data: { label: v.label.trim(), secret: v.secret.trim() } })}
			>
				<TextField name="label" label={c.label} maxLength={64} isRequired />
				<TextField
					name="secret"
					type="password"
					dir="ltr"
					autoComplete="off"
					label={c.secret}
					description={c.secretHint}
					isRequired
				/>
				{add.error ? (
					<Notice tone="danger" role="alert">
						{errorMessage(add.error)}
					</Notice>
				) : null}
				<SubmitButton isPending={add.isPending}>{t.common.save}</SubmitButton>
			</FormRoot>
		</Modal>
	);
}
