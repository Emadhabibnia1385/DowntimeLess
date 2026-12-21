import { zodResolver } from "@hookform/resolvers/zod";
import {
	Button,
	FormRoot,
	Modal,
	Notice,
	SelectField,
	StatusChip,
	SubmitButton,
	SwitchField,
	TextField,
	toast,
} from "@nyxon/nasim";
import { useEffect } from "react";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import {
	useAutomationGroupsCreate,
	useAutomationGroupsPreview,
	useAutomationGroupsUpdate,
} from "@/api/generated/automation/automation";
import { useCredentialsList, useCredentialsZones } from "@/api/generated/credentials/credentials";
import type { GroupIn, GroupOut, GroupPreview, GroupsOut } from "@/api/generated/model";
import { errorMessage } from "@/api/transport";
import { displayName, useServers } from "@/features/servers";
import { useRefreshAll } from "@/shared/useRefreshAll";
import { formatDuration, formatNumber, t } from "@/strings";
import { healthTone } from "./groupLib";

const c = t.failoverGroups;
const NAME = /^[a-z0-9_]([a-z0-9-_]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)+$/i;
const SLOTS = ["b1", "b2", "b3"] as const;

const schema = z
	.object({
		credential: z.string().min(1, { error: c.noCloudflare }),
		zone: z.string().min(1, { error: c.zoneField }),
		name: z.string().trim().regex(NAME, { error: c.nameHint }),
		type: z.enum(["A", "AAAA"]),
		port: z.string().regex(/^\d{1,5}$/, { error: c.portField }),
		main: z.string().min(1, { error: c.chooseServer }),
		b1: z.string(),
		b2: z.string(),
		b3: z.string(),
		down: z.string(),
		back: z.string(),
		switchBack: z.boolean(),
		enabled: z.boolean(),
	})
	.superRefine((v, ctx) => {
		const picked = [v.main, v.b1, v.b2, v.b3].filter(Boolean);
		if (!v.b1 && !v.b2 && !v.b3)
			ctx.addIssue({ code: "custom", path: ["b1"], message: c.needBackup });
		if (new Set(picked).size !== picked.length)
			ctx.addIssue({ code: "custom", path: ["b1"], message: c.duplicate });
	});
type Values = z.input<typeof schema>;

function body(v: Values): GroupIn {
	return {
		credential_id: Number(v.credential),
		zone_id: v.zone,
		name: v.name.trim().toLowerCase(),
		record_type: v.type,
		port: Number(v.port),
		main_server_id: Number(v.main),
		backup_server_ids: [v.b1, v.b2, v.b3].filter(Boolean).map(Number),
		down_after_s: Number(v.down),
		back_after_s: Number(v.back),
		switch_back: v.switchBack,
		enabled: v.enabled,
	};
}

function defaults(group?: GroupOut): Values {
	const b = group?.backup_server_ids ?? [];
	return {
		credential: group ? String(group.credential_id) : "",
		zone: group?.zone_id ?? "",
		name: group?.name ?? "",
		type: group?.record_type === "AAAA" ? "AAAA" : "A",
		port: String(group?.port ?? 443),
		main: group ? String(group.main_server_id) : "",
		b1: b[0] ? String(b[0]) : "",
		b2: b[1] ? String(b[1]) : "",
		b3: b[2] ? String(b[2]) : "",
		down: String(group?.down_after_s ?? 120),
		back: String(group?.back_after_s ?? 300),
		switchBack: group?.switch_back ?? true,
		enabled: group?.enabled ?? true,
	};
}

export function GroupDialog({
	isOpen,
	onOpenChange,
	group,
	choices,
}: {
	isOpen: boolean;
	onOpenChange: (open: boolean) => void;
	group?: GroupOut;
	choices: GroupsOut;
}) {
	const servers = useServers();
	const credentials = useCredentialsList();
	const refresh = useRefreshAll();
	const preview = useAutomationGroupsPreview();
	const done = {
		onSuccess: () => {
			toast.success(c.saved);
			void refresh();
			onOpenChange(false);
		},
	};
	const create = useAutomationGroupsCreate({ mutation: done });
	const update = useAutomationGroupsUpdate({ mutation: done });
	const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: defaults(group) });
	const values = useWatch({ control: form.control }) as Values;
	const keys = (credentials.data ?? []).filter((k) => k.kind === "cloudflare");
	const cid = Number(values.credential) || 0;
	const zones = useCredentialsZones(cid, { query: { enabled: cid > 0, retry: false } });
	// Only what was previewed is saved: any change asks for a new preview.
	const signature = JSON.stringify(body(values));
	const { reset: resetPreview } = preview;
	useEffect(() => {
		resetPreview();
	}, [signature, resetPreview]);
	const list = (servers.data ?? []).filter((s) => s.public_ip);
	const options = list.map((s) => ({
		value: String(s.id),
		label: displayName(s) + " · " + (s.public_ip ?? ""),
	}));
	const minutes = (s: number) => ({ value: String(s), label: formatDuration(s) });
	const saving = create.isPending || update.isPending;
	const error = preview.error ?? create.error ?? update.error;
	return (
		<Modal
			isOpen={isOpen}
			onOpenChange={onOpenChange}
			title={group ? c.editTitle : c.newTitle}
			size="lg"
		>
			<FormRoot
				form={form}
				className="flex flex-col gap-4"
				onSubmit={(v) =>
					group ? update.mutate({ gid: group.id, data: body(v) }) : create.mutate({ data: body(v) })
				}
			>
				<p className="text-sm leading-7 text-muted">{c.intro}</p>
				{keys.length === 0 && credentials.isSuccess ? (
					<Notice tone="warning">{c.noCloudflare}</Notice>
				) : null}
				<div className="grid gap-4 sm:grid-cols-2">
					<SelectField
						name="credential"
						label={c.credentialField}
						options={keys.map((k) => ({ value: String(k.id), label: k.label }))}
					/>
					<SelectField
						name="zone"
						label={c.zoneField}
						description={
							zones.isError ? c.zoneError : cid && zones.isPending ? c.zoneLoading : undefined
						}
						options={(zones.data ?? []).map((z) => ({ value: z.id, label: z.name }))}
					/>
				</div>
				<TextField
					name="name"
					label={c.nameField}
					description={c.nameHint}
					dir="ltr"
					maxLength={253}
				/>
				<div className="grid gap-4 sm:grid-cols-2">
					<SelectField
						name="type"
						label={c.typeField}
						options={["A", "AAAA"].map((value) => ({ value, label: value }))}
					/>
					<TextField name="port" label={c.portField} dir="ltr" inputMode="numeric" maxLength={5} />
				</div>
				<SelectField name="main" label={c.mainField} options={options} />
				<div className="grid gap-4 sm:grid-cols-3">
					{SLOTS.map((slot, i) => (
						<SelectField
							key={slot}
							name={slot}
							label={c.backupField(formatNumber(i + 1))}
							options={[{ value: "", label: c.backupNone }, ...options]}
						/>
					))}
				</div>
				<div className="grid gap-4 sm:grid-cols-2">
					<SelectField
						name="down"
						label={c.downField}
						options={choices.down_choices.map(minutes)}
					/>
					<SelectField
						name="back"
						label={c.backField}
						options={choices.back_choices.map(minutes)}
						isDisabled={!values.switchBack}
					/>
				</div>
				{values.down === "60" ? <Notice tone="warning">{c.oneMinute}</Notice> : null}
				<div className="flex flex-col gap-2 rounded-xl border border-border px-3 py-2">
					<SwitchField name="switchBack" label={c.switchBack} description={c.switchBackHint} />
					<SwitchField name="enabled" label={c.enabled} />
				</div>
				<div className="flex flex-wrap items-center gap-3">
					<Button
						variant="secondary"
						isPending={preview.isPending}
						onPress={() => {
							void form.trigger().then((ok) => {
								if (ok)
									preview.mutate({
										data: body(form.getValues()),
										params: group ? { gid: group.id } : {},
									});
							});
						}}
					>
						{c.preview}
					</Button>
					<span className="text-sm text-muted">{c.previewHint}</span>
				</div>
				{preview.data ? <PreviewBox info={preview.data} /> : null}
				{error ? (
					<Notice tone="danger" role="alert">
						{errorMessage(error)}
					</Notice>
				) : null}
				<SubmitButton isDisabled={!preview.data} isPending={saving}>
					{c.save}
				</SubmitButton>
				{!preview.data ? <p className="text-xs text-muted">{c.previewFirst}</p> : null}
			</FormRoot>
		</Modal>
	);
}

function PreviewBox({ info }: { info: GroupPreview }) {
	const now = info.members.find((m) => m.server_id === info.current_server_id);
	const next = info.members.find((m) => m.server_id === info.next_server_id);
	return (
		<div
			className="flex flex-col gap-3 rounded-xl bg-surface-secondary p-4 text-sm"
			data-testid="group-preview"
		>
			<div className="min-w-0">
				<p className="font-medium">{c.previewRecord}</p>
				<bdi dir="ltr" className="font-mono [overflow-wrap:anywhere]">
					{info.record.type + " " + info.record.name + " → " + info.record.content}
				</bdi>
			</div>
			<p>
				{c.previewNow + ": "}
				<b>{now?.name ?? c.unknownTarget}</b>
			</p>
			<p>
				{next ? (
					<>
						{c.previewNext + ": "}
						<b>{next.name}</b>{" "}
						<bdi dir="ltr" className="font-mono">
							{next.address}
						</bdi>
					</>
				) : (
					c.previewNothing
				)}
			</p>
			<ul className="flex flex-wrap gap-2">
				{info.members.map((m) => (
					<li key={m.server_id}>
						<StatusChip
							tone={healthTone(m.health)}
							label={m.name + " · " + (c.health[m.health] ?? c.health.unknown)}
							size="sm"
						/>
					</li>
				))}
			</ul>
		</div>
	);
}
