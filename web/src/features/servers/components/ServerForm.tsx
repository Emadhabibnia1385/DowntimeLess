import { zodResolver } from "@hookform/resolvers/zod";
import {
	Button,
	FormRoot,
	Notice,
	NumberField,
	SelectField,
	SubmitButton,
	SwitchField,
	TextAreaField,
	TextField,
} from "@nyxon/nasim";
import { type UseFormReturn, useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { useBgpMap } from "@/api/generated/bgp/bgp";
import { errorMessage } from "@/api/transport";
import { useCategories } from "@/features/categories";
import { NO_CATEGORY } from "../lib/category";
import { parsePorts, SECRET_NOTE } from "../lib/ports";
import { t } from "@/strings";

const ROLES = ["exit", "relay", "panel", "panel_only", "other"] as const;
const schema = z.object({
	name: z
		.string()
		.trim()
		.min(1, { error: t.servers.nameRequired })
		.max(64, { error: t.servers.nameTooLong }),
	alias: z.string().trim().max(64, { error: t.servers.nameTooLong }),
	role: z.enum(ROLES),
	category: z.string(),
	quota_gb: z
		.number({ error: t.servers.quotaGbRange })
		.positive({ error: t.servers.quotaGbRange })
		.max(1_000_000, { error: t.servers.quotaGbRange })
		.optional(),
	quota_reset_day: z
		.number({ error: t.servers.quotaDayRange })
		.int({ error: t.servers.quotaDayRange })
		.min(1, { error: t.servers.quotaDayRange })
		.max(31, { error: t.servers.quotaDayRange })
		.optional(),
	count_upload: z.boolean().optional(),
	agent_managed: z.boolean().optional(),
	datapath_on: z.boolean().optional(),
	ssh_access: z.boolean().optional(),
	ports: z
		.string()
		.trim()
		.refine((value) => parsePorts(value) !== null, { error: t.servers.portsInvalid }),
	note: z
		.string()
		.trim()
		.max(200, { error: t.servers.noteTooLong })
		.refine((value) => !SECRET_NOTE.test(value), { error: t.servers.noteSecret }),
});
export type ServerFormValues = z.output<typeof schema>;

const roleOptions = ROLES.map((role) => ({ value: role, label: t.roles[role] }));

// Fields shared by add and edit; the quota only when editing (a new server has no history).
export function ServerForm({
	defaults,
	submitLabel,
	error,
	onSubmit,
	withQuota = false,
	withSsh = false,
	serverId,
}: {
	defaults: ServerFormValues;
	submitLabel: string;
	error: unknown;
	onSubmit: (values: ServerFormValues) => void;
	withQuota?: boolean;
	/** Only for a new server, and only the owner may turn it on. */
	withSsh?: boolean;
	/** When editing: the ports the agents reported are offered under the ports field. */
	serverId?: number;
}) {
	const categories = useCategories();
	const categoryOptions = [
		{ value: NO_CATEGORY, label: t.categories.none },
		...(categories.data ?? []).map((c) => ({ value: String(c.id), label: c.name })),
	];
	const form = useForm<z.input<typeof schema>, unknown, ServerFormValues>({
		resolver: zodResolver(schema),
		defaultValues: defaults,
	});
	const role = useWatch({ control: form.control, name: "role" });
	return (
		<FormRoot form={form} onSubmit={onSubmit} className="flex flex-col gap-4">
			<TextField name="name" label={t.servers.name} isRequired maxLength={64} />
			<TextField name="alias" label={t.servers.alias} maxLength={64} />
			<SelectField name="category" label={t.categories.field} options={categoryOptions} />
			<SelectField name="role" label={t.servers.role} options={roleOptions} />
			<TextField
				name="ports"
				label={t.servers.ports}
				description={t.servers.portsHint}
				dir="ltr"
				maxLength={120}
				autoComplete="off"
				spellCheck={false}
			/>
			{serverId === undefined ? null : <SeenPorts serverId={serverId} form={form} />}
			<TextAreaField
				name="note"
				label={t.servers.note}
				description={t.servers.noteHint}
				maxLength={200}
			/>
			{withQuota ? (
				<>
					<NumberField
						name="quota_gb"
						label={t.servers.quotaGb}
						description={t.servers.quotaGbHint}
						minValue={1}
						maxValue={1_000_000}
						formatOptions={{ useGrouping: false }}
						hideSteppers
					/>
					<NumberField
						name="quota_reset_day"
						label={t.servers.quotaResetDay}
						description={t.servers.quotaResetDayHint}
						minValue={1}
						maxValue={31}
						formatOptions={{ useGrouping: false }}
						hideSteppers
					/>
					<SwitchField
						name="count_upload"
						label={t.servers.countUpload}
						description={t.servers.countUploadHint}
					/>
					<SwitchField
						name="agent_managed"
						label={t.servers.agentManaged}
						description={t.servers.agentManagedHint}
					/>
					{role === "relay" ? (
						<SwitchField
							name="datapath_on"
							label={t.servers.datapathOn}
							description={t.servers.datapathOnHint}
						/>
					) : null}
				</>
			) : null}
			{withSsh ? (
				<SwitchField
					name="ssh_access"
					label={t.servers.sshAccess}
					description={t.servers.sshAccessHint}
				/>
			) : null}
			{error ? (
				<Notice tone="danger" role="alert">
					{errorMessage(error)}
				</Notice>
			) : null}
			<SubmitButton>{submitLabel}</SubmitButton>
		</FormRoot>
	);
}

type ServerFormInput = z.input<typeof schema>;

// Ports the agents reported between this server and its peers: a press adds one, nothing is saved.
function SeenPorts({ serverId, form }: { serverId: number; form: UseFormReturn<ServerFormInput> }) {
	const map = useBgpMap();
	const seen = new Set<number>();
	for (const link of [...(map.data?.edges ?? []), ...(map.data?.chains ?? [])]) {
		const ends = "relay_id" in link ? [link.relay_id, link.exit_id] : [link.from_id, link.to_id];
		if (ends.includes(serverId)) for (const port of link.ports) seen.add(port);
	}
	const current = parsePorts(form.watch("ports") ?? "") ?? [];
	const offered = [...seen].filter((port) => !current.includes(port)).sort((a, b) => a - b);
	if (!offered.length) return null;
	const add = (port: number) =>
		form.setValue("ports", [...current, port].join(", "), {
			shouldDirty: true,
			shouldValidate: true,
		});
	return (
		<div className="-mt-2 flex flex-wrap items-center gap-2">
			<span className="text-xs text-muted">{t.servers.portsSeen}</span>
			{offered.slice(0, 12).map((port) => (
				<Button
					key={port}
					size="sm"
					variant="tertiary"
					aria-label={t.servers.portAdd(String(port))}
					onPress={() => add(port)}
				>
					<span dir="ltr" className="font-mono">
						{port}
					</span>
				</Button>
			))}
		</div>
	);
}
