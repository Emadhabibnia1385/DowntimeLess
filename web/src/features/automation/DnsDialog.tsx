import { zodResolver } from "@hookform/resolvers/zod";
import {
	Button,
	FormRoot,
	Modal,
	MultiSelect,
	Notice,
	RadioGroupField,
	SelectField,
	StatusChip,
	SubmitButton,
	TextField,
	toast,
} from "@nyxon/nasim";
import { useEffect } from "react";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import type { AutomationOut, DnsCfg, Preview } from "@/api/generated/model";
import { useAutomationAddDns, useAutomationPreview } from "@/api/generated/automation/automation";
import { useCredentialsList, useCredentialsZones } from "@/api/generated/credentials/credentials";
import { errorMessage } from "@/api/transport";
import { displayName, useServers } from "@/features/servers";
import { useRefreshAll } from "@/shared/useRefreshAll";
import { formatDuration, t } from "@/strings";

const c = t.automation;
const NAME = /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)*$/i;

const schema = z
	.object({
		server: z.string().min(1, { error: c.chooseServer }),
		credential: z.string().min(1, { error: c.dnsNoCloudflare }),
		zones: z.array(z.string()).min(1, { error: c.zonePick }).max(8),
		domain: z.string().trim().regex(NAME, { error: c.previewError }),
		kind: z.enum(["A", "AAAA", "CNAME"]),
		port: z.string().regex(/^\d{1,5}$/, { error: c.portField }),
		address: z.string().trim(),
		fallback: z.string().trim(),
		mode: z.enum(["dry_run", "live"]),
		admin: z.string(),
	})
	.superRefine((v, ctx) => {
		if (v.kind === "CNAME" && !NAME.test(v.fallback))
			ctx.addIssue({ code: "custom", path: ["fallback"], message: c.previewError });
		if (v.kind === "AAAA" && !v.address.includes(":"))
			ctx.addIssue({ code: "custom", path: ["address"], message: c.previewError });
	});
type Values = z.input<typeof schema>;

function body(v: Values): DnsCfg {
	return {
		credential_id: Number(v.credential),
		domain: v.domain.trim().toLowerCase(),
		zone: v.zones.join(","),
		kind: v.kind,
		port: Number(v.port),
		address: v.kind === "AAAA" ? v.address.trim() : "",
		fallback: v.kind === "CNAME" ? v.fallback.trim().toLowerCase() : "",
		mode: v.mode,
		admin_id: Number(v.admin),
	};
}

export function DnsDialog({
	isOpen,
	onOpenChange,
	admins,
}: {
	isOpen: boolean;
	onOpenChange: (open: boolean) => void;
	admins: AutomationOut["admins"];
}) {
	const servers = useServers();
	const credentials = useCredentialsList();
	const refresh = useRefreshAll();
	const preview = useAutomationPreview();
	const add = useAutomationAddDns({
		mutation: {
			onSuccess: () => {
				toast.success(c.saved);
				void refresh();
				onOpenChange(false);
			},
		},
	});
	const form = useForm<Values>({
		resolver: zodResolver(schema),
		defaultValues: {
			server: "",
			credential: "",
			zones: [],
			domain: "",
			kind: "A",
			port: "443",
			address: "",
			fallback: "",
			mode: "dry_run",
			admin: "0",
		},
	});
	const values = useWatch({ control: form.control }) as Values;
	const keys = (credentials.data ?? []).filter((k) => k.kind === "cloudflare");
	const cid = Number(values.credential) || 0;
	const zones = useCredentialsZones(cid, { query: { enabled: cid > 0, retry: false } });
	// A saved rule is only the one that was previewed: any change of the fields asks for a new preview.
	const signature = JSON.stringify([
		values.credential,
		values.zones,
		values.domain,
		values.kind,
		values.fallback,
		values.address,
	]);
	const { reset: resetPreview } = preview;
	useEffect(() => {
		resetPreview();
	}, [signature, resetPreview]);
	const error = preview.error ?? add.error;
	return (
		<Modal isOpen={isOpen} onOpenChange={onOpenChange} title={c.dnsTitle} size="lg">
			<FormRoot
				form={form}
				className="flex flex-col gap-4"
				onSubmit={(v) => add.mutate({ sid: Number(v.server), data: body(v) })}
			>
				<p className="text-sm leading-7 text-muted">{c.dnsIntro}</p>
				{keys.length === 0 && credentials.isSuccess ? (
					<Notice tone="warning">{c.dnsNoCloudflare}</Notice>
				) : null}
				<SelectField
					name="server"
					label={c.serverField}
					options={(servers.data ?? []).map((s) => ({
						value: String(s.id),
						label: displayName(s) + (s.public_ip ? " · " + s.public_ip : ""),
					}))}
				/>
				<SelectField
					name="credential"
					label={c.credentialField}
					options={keys.map((k) => ({ value: String(k.id), label: k.label }))}
				/>
				{cid ? (
					<MultiSelect
						name="zones"
						label={c.zoneField}
						description={zones.isError ? c.zoneError : zones.isPending ? c.zoneLoading : undefined}
						options={(zones.data ?? []).map((z) => ({ value: z.id, label: z.name }))}
					/>
				) : null}
				<TextField name="domain" label={c.domainField} dir="ltr" maxLength={253} />
				<div className="grid gap-4 sm:grid-cols-2">
					<SelectField
						name="kind"
						label={c.kindField}
						options={["A", "AAAA", "CNAME"].map((value) => ({ value, label: value }))}
					/>
					<TextField name="port" label={c.portField} dir="ltr" inputMode="numeric" maxLength={5} />
				</div>
				{values.kind === "AAAA" ? (
					<TextField name="address" label={c.addressField} dir="ltr" maxLength={45} />
				) : null}
				{values.kind === "CNAME" ? (
					<TextField name="fallback" label={c.fallbackField} dir="ltr" maxLength={253} />
				) : null}
				<SelectField
					name="admin"
					label={c.responsible}
					options={[
						{ value: "0", label: c.everyAdmin },
						...admins.map((a) => ({ value: String(a.id), label: a.name })),
					]}
				/>
				<RadioGroupField
					name="mode"
					label={c.modeField}
					options={[
						{ value: "dry_run", label: c.modeDry, description: c.dryRunHint },
						{ value: "live", label: c.modeLive, description: c.liveBody },
					]}
				/>
				<div className="flex flex-wrap items-center gap-3">
					<Button
						variant="secondary"
						isPending={preview.isPending}
						onPress={() => {
							void form.trigger().then((ok) => {
								if (ok) preview.mutate({ data: body(form.getValues()) });
							});
						}}
					>
						{c.preview}
					</Button>
					<span className="text-sm text-muted">{c.previewHint}</span>
				</div>
				{preview.data ? <Dependencies info={preview.data} /> : null}
				{error ? (
					<Notice tone="danger" role="alert">
						{preview.error ? c.previewError : errorMessage(error)}
					</Notice>
				) : null}
				<SubmitButton isDisabled={!preview.data} isPending={add.isPending}>
					{c.save}
				</SubmitButton>
			</FormRoot>
		</Modal>
	);
}

const dash = (list: string[]) => (list.length ? list.join("، ") : c.previewNone);

// Shown before anything is switched on: the chain, who points at it, what is never touched.
function Dependencies({ info }: { info: Preview }) {
	return (
		<div
			className="flex flex-col gap-3 rounded-xl bg-surface-secondary p-4 text-sm"
			data-testid="dns-preview"
		>
			<Line label={c.previewPath} value={info.path.join(" ← ")} />
			<Line label={c.previewAddresses} value={dash(info.addresses)} />
			<Line label={c.previewAliases} value={dash(info.aliases)} />
			{info.backup[0].length ? (
				<Line
					label={c.previewBackup}
					value={info.backup[0].join(" ← ") + " · " + dash(info.backup[1])}
				/>
			) : null}
			<Line label={c.previewTypes} value={dash(info.types)} />
			<div>
				<p className="mb-1 font-medium">{c.previewRecords}</p>
				<ul className="flex flex-col gap-2">
					{Object.entries(info.records).map(([name, rows]) => (
						<li key={name} className="rounded-lg border border-border p-2">
							<bdi dir="ltr" className="font-medium">
								{name}
							</bdi>
							<ul className="mt-1 flex flex-col gap-1">
								{rows.map((r) => (
									<li key={r.type + r.content} className="flex flex-wrap items-center gap-2">
										<StatusChip tone="neutral" label={r.type} size="sm" />
										<bdi dir="ltr">{r.content}</bdi>
										{r.ttl ? <span className="text-muted">{formatDuration(r.ttl)}</span> : null}
										{r.proxied ? (
											<StatusChip tone="info" label={c.recordProxied} size="sm" />
										) : null}
									</li>
								))}
							</ul>
						</li>
					))}
				</ul>
			</div>
			<div>
				<p className="mb-1 font-medium">{c.previewDependents}</p>
				{info.dependents.length ? (
					<ul className="flex flex-col gap-1">
						{info.dependents.map((d) => (
							<li key={d.name + d.type + d.content} className="flex flex-wrap items-center gap-2">
								<StatusChip tone="warning" label={d.type} size="sm" />
								<bdi dir="ltr">
									{d.name} → {d.content}
								</bdi>
							</li>
						))}
					</ul>
				) : (
					<p className="text-muted">{c.previewNone}</p>
				)}
			</div>
		</div>
	);
}

function Line({ label, value }: { label: string; value: string }) {
	return (
		<div className="min-w-0">
			<p className="font-medium">{label}</p>
			<bdi dir="ltr" className="[overflow-wrap:anywhere]">
				{value}
			</bdi>
		</div>
	);
}
