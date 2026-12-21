import { zodResolver } from "@hookform/resolvers/zod";
import {
	Button,
	FormRoot,
	Modal,
	SelectField,
	SubmitButton,
	SwitchField,
	TextField,
} from "@nyxon/nasim";
import { useState } from "react";
import { type Resolver, useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import {
	useCloudflareCreateRecord,
	useCloudflareUpdateRecord,
} from "@/api/generated/cloudflare/cloudflare";
import type { CfRecord, CfRecordIn } from "@/api/generated/model";
import { formatNumber, t } from "@/strings";
import { ConfirmButton, ReviewBody } from "./ChangeReview";
import { type Change, useApply } from "./useApply";
import {
	EDITABLE,
	type Editable,
	fullName,
	isEditable,
	PROXIABLE,
	type Snap,
	shortName,
	snapOf,
	TTLS,
	ttlLabel,
} from "./lib";

const c = t.cloudflare;
const f = c.form;
const LABEL = "[a-z0-9_]([a-z0-9_-]{0,61}[a-z0-9_])?";
const NAME = new RegExp(`^(@|\\*|${LABEL})(\\.${LABEL})*\\.?$`, "i");
const HOST = new RegExp(`^${LABEL}(\\.${LABEL})+\\.?$`, "i");

const schema = z
	.object({
		type: z.enum(EDITABLE),
		name: z.string().trim().min(1, { error: f.nameInvalid }).max(253),
		content: z.string().trim().min(1, { error: f.textInvalid }).max(2048, { error: f.textInvalid }),
		ttl: z.string(),
		proxied: z.boolean(),
		priority: z.string().trim(),
	})
	.superRefine((v, ctx) => {
		const bad = (path: "name" | "content" | "priority", message: string) =>
			ctx.addIssue({ code: "custom", path: [path], message });
		if (!NAME.test(v.name)) bad("name", f.nameInvalid);
		if (v.type === "A" && !z.ipv4().safeParse(v.content).success) bad("content", f.ipv4Invalid);
		if (v.type === "AAAA" && !z.ipv6().safeParse(v.content).success) bad("content", f.ipv6Invalid);
		if ((v.type === "CNAME" || v.type === "MX") && !HOST.test(v.content))
			bad("content", f.hostInvalid);
		if (v.type === "TXT" && /[\r\n\t]/.test(v.content)) bad("content", f.textInvalid);
		if (v.type === "MX" && !(/^\d{1,5}$/.test(v.priority) && Number(v.priority) <= 65535))
			bad("priority", f.priorityInvalid);
	});
type Values = z.input<typeof schema>;

function body(v: Values, zone: string): CfRecordIn & { ttl: number; proxied: boolean } {
	const proxied = PROXIABLE.has(v.type) && v.proxied;
	const host = v.type === "CNAME" || v.type === "MX";
	return {
		type: v.type,
		name: fullName(v.name, zone),
		content: host ? v.content.trim().toLowerCase().replace(/\.$/, "") : v.content.trim(),
		ttl: proxied ? 1 : Number(v.ttl),
		proxied,
		priority: v.type === "MX" ? Number(v.priority) : null,
	};
}

// Add or edit one record: the form first, then the exact before and after, then Cloudflare.
export function RecordDialog({
	cid,
	zone,
	record,
	isOpen,
	onClose,
	onChanged,
}: {
	cid: number;
	zone: { id: string; name: string };
	record: CfRecord | null;
	isOpen: boolean;
	onClose: () => void;
	onChanged: () => void;
}) {
	const before: Snap | null = record ? snapOf(record) : null;
	const [change, setChange] = useState<Change | null>(null);
	const create = useCloudflareCreateRecord();
	const update = useCloudflareUpdateRecord();
	const done = () => {
		onChanged();
		onClose();
	};
	const { busy, error, apply, reset } = useApply(change, done);
	const form = useForm<Values>({
		resolver: zodResolver(schema) as Resolver<Values>,
		defaultValues: {
			type: record && isEditable(record.type) ? record.type : "A",
			name: record ? shortName(record.name, zone.name) : "",
			content: record?.content ?? "",
			ttl: String(record?.ttl ?? 1),
			proxied: record?.proxied ?? false,
			priority: String(record?.priority ?? 10),
		},
	});
	const type = useWatch({ control: form.control, name: "type" }) as Editable;
	const proxied = useWatch({ control: form.control, name: "proxied" });
	const ttls = [...new Set<number>([...TTLS, record?.ttl ?? 1])].sort((a, b) => a - b);
	function review(values: Values) {
		const data = body(values, zone.name);
		const after: Snap = {
			...data,
			priority: data.priority ?? null,
			comment: before?.comment ?? "",
		};
		setChange({
			kind: record ? "update" : "create",
			before,
			after,
			run: () =>
				record && before
					? update.mutateAsync({
							cid,
							zoneId: zone.id,
							recordId: record.id,
							data: { expected: before, record: data },
						})
					: create.mutateAsync({ cid, zoneId: zone.id, data }),
		});
	}
	function back() {
		reset();
		setChange(null);
	}
	return (
		<Modal
			isOpen={isOpen}
			onOpenChange={(open) => !open && onClose()}
			isBusy={busy}
			isDismissable={false}
			size={change ? "lg" : "md"}
			title={change ? c.change[change.kind] : record ? f.titleEdit : f.titleAdd}
			footer={
				change ? (
					<>
						<Button variant="secondary" isDisabled={busy} onPress={back}>
							{t.common.back}
						</Button>
						<ConfirmButton change={change} busy={busy} onPress={() => void apply()} />
					</>
				) : undefined
			}
		>
			{change ? (
				<ReviewBody change={change} error={error} />
			) : (
				<FormRoot form={form} className="flex flex-col gap-4" onSubmit={review}>
					<SelectField
						name="type"
						label={f.type}
						options={EDITABLE.map((value) => ({ value, label: value }))}
					/>
					<TextField
						name="name"
						label={f.name}
						description={f.nameHint(zone.name)}
						dir="ltr"
						maxLength={253}
						isRequired
					/>
					<TextField
						name="content"
						label={f.content}
						description={f.contentHints[type]}
						dir="ltr"
						maxLength={2048}
						isRequired
					/>
					{type === "MX" ? (
						<TextField
							name="priority"
							label={f.priority}
							dir="ltr"
							inputMode="numeric"
							maxLength={5}
						/>
					) : null}
					{PROXIABLE.has(type) ? (
						<SwitchField name="proxied" label={f.proxied} description={f.proxiedHint} />
					) : null}
					<SelectField
						name="ttl"
						label={f.ttl}
						isDisabled={PROXIABLE.has(type) && proxied}
						options={ttls.map((ttl) => ({
							value: String(ttl),
							label: ttl === 1 ? ttlLabel(1) : `${ttlLabel(ttl)} (${formatNumber(ttl)})`,
						}))}
					/>
					<SubmitButton>{f.review}</SubmitButton>
				</FormRoot>
			)}
		</Modal>
	);
}
