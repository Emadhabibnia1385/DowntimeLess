import { zodResolver } from "@hookform/resolvers/zod";
import {
	Button,
	ConfirmDialog,
	EmptyState,
	FormRoot,
	LtrText,
	Modal,
	Notice,
	SectionCard,
	SelectField,
	StatusChip,
	SubmitButton,
	TextField,
	toast,
} from "@nyxon/nasim";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import type { CredentialOut } from "@/api/generated/model";
import {
	useCredentialsCreate,
	useCredentialsDelete,
	useCredentialsList,
	useCredentialsTest,
	useCredentialsUpdate,
} from "@/api/generated/credentials/credentials";
import { errorMessage } from "@/api/transport";
import { AddIcon } from "@/shared/icons";
import { Loadable } from "@/shared/Loadable";
import { useRefreshAll } from "@/shared/useRefreshAll";
import { formatDateTime, t } from "@/strings";

const c = t.automation;
const KINDS = ["openai", "anthropic", "gemini", "cloudflare"] as const;
const MODEL = /^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/;
const SECRET = /^[\x21-\x7e]{8,512}$/;
const TESTS: Record<string, string> = c.tests;
const CF_TESTS: Record<string, string> = t.cloudflare.tests;
const CF_HINTS: Record<string, string> = t.cloudflare.hints;
const kindOptions = KINDS.map((value) => ({ value, label: c.kinds[value] }));

const schema = z
	.object({
		kind: z.enum(KINDS),
		label: z.string().trim().min(1, { error: c.credentialLabelInvalid }).max(60),
		model: z.string().trim(),
		secret: z.string().trim(),
		editing: z.boolean(),
	})
	.superRefine((v, ctx) => {
		if (v.kind !== "cloudflare" && !MODEL.test(v.model))
			ctx.addIssue({ code: "custom", path: ["model"], message: c.credentialModelInvalid });
		if ((!v.editing || v.secret) && !SECRET.test(v.secret))
			ctx.addIssue({ code: "custom", path: ["secret"], message: c.credentialSecretInvalid });
	});
type Values = z.input<typeof schema>;

export function CredentialsPanel() {
	const list = useCredentialsList();
	const [dialog, setDialog] = useState<CredentialOut | "new" | null>(null);
	return (
		<div className="flex flex-col gap-4">
			<div className="flex flex-wrap items-center justify-between gap-3">
				<p className="max-w-3xl text-sm leading-7 text-muted">{c.credentialsHint}</p>
				<Button onPress={() => setDialog("new")}>
					<AddIcon aria-hidden />
					{c.addCredential}
				</Button>
			</div>
			<Loadable query={list}>
				{(rows) =>
					rows.length === 0 ? (
						<EmptyState title={c.credentialsEmpty} description={c.credentialsEmptyHint} />
					) : (
						<div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
							{rows.map((row) => (
								// a new secret remounts the card, so an old test result never sits on it
								<CredentialCard
									key={`${row.id}:${row.updated}`}
									row={row}
									onEdit={() => setDialog(row)}
								/>
							))}
						</div>
					)
				}
			</Loadable>
			<CredentialDialog
				key={dialog === null ? "closed" : dialog === "new" ? "new" : dialog.id}
				credential={dialog === "new" ? null : dialog}
				isOpen={dialog !== null}
				onOpenChange={(open) => !open && setDialog(null)}
			/>
		</div>
	);
}

function CredentialCard({ row, onEdit }: { row: CredentialOut; onEdit: () => void }) {
	const refresh = useRefreshAll();
	const [removing, setRemoving] = useState(false);
	const test = useCredentialsTest({
		mutation: { onSuccess: () => void refresh(), onError: (e) => toast.danger(errorMessage(e)) },
	});
	const del = useCredentialsDelete({
		mutation: {
			onSuccess: () => {
				toast.success(c.credentialRemoved);
				setRemoving(false);
				void refresh();
			},
			onError: (e) => toast.danger(errorMessage(e)),
		},
	});
	const cloud = row.kind === "cloudflare";
	const result = test.data?.status ?? row.status;
	const tone = result === "ok" ? "success" : result ? "danger" : "neutral";
	const word = (cloud ? CF_TESTS[result] : TESTS[result]) ?? c.tests.failed;
	const hint = cloud ? CF_HINTS[result] : undefined;
	return (
		<SectionCard
			title={row.label}
			description={c.kinds[row.kind] + (row.model ? " · " + row.model : "")}
			actions={
				<StatusChip
					tone={row.in_use ? "info" : "neutral"}
					label={row.in_use ? c.credentialUsed : c.credentialFree}
					size="sm"
				/>
			}
		>
			<div className="flex flex-col gap-3">
				<p className="text-sm text-muted">
					{c.credentialHint}: <LtrText mono>{`••••${row.hint}`}</LtrText>
				</p>
				<div className="flex flex-wrap items-center gap-2">
					<StatusChip
						tone={test.isPending ? "neutral" : tone}
						label={test.isPending ? t.cloudflare.testing : word}
						size="sm"
					/>
					{row.checked && !test.isPending ? (
						<span className="text-xs text-muted">
							{c.credentialTested + " · " + formatDateTime(row.checked)}
						</span>
					) : null}
				</div>
				{hint && !test.isPending ? (
					<Notice tone={result === "rejected" ? "danger" : "warning"}>{hint}</Notice>
				) : null}
				<div className="flex flex-wrap gap-2">
					<Button
						variant="secondary"
						isPending={test.isPending}
						onPress={() => test.mutate({ cid: row.id })}
					>
						{c.credentialTest}
					</Button>
					<Button variant="secondary" onPress={onEdit}>
						{c.credentialEdit}
					</Button>
					<Button
						variant="danger-soft"
						isDisabled={row.in_use > 0}
						onPress={() => setRemoving(true)}
					>
						{t.common.delete}
					</Button>
				</div>
			</div>
			<ConfirmDialog
				isOpen={removing}
				onOpenChange={setRemoving}
				tone="danger"
				title={c.credentialDelete}
				confirmLabel={t.common.delete}
				isPending={del.isPending}
				onConfirm={() => del.mutate({ cid: row.id })}
			>
				<p>{c.credentialDeleteBody}</p>
				<bdi>{row.label}</bdi>
			</ConfirmDialog>
		</SectionCard>
	);
}

function CredentialDialog({
	credential,
	isOpen,
	onOpenChange,
}: {
	credential: CredentialOut | null;
	isOpen: boolean;
	onOpenChange: (open: boolean) => void;
}) {
	const refresh = useRefreshAll();
	const editing = credential !== null;
	const check = useCredentialsTest({ mutation: { onSettled: () => void refresh() } });
	const saved = (row: CredentialOut, newSecret: boolean, message: string) => {
		toast.success(message);
		onOpenChange(false);
		// a new Cloudflare token is checked at once, so its card says right away whether it works
		if (row.kind === "cloudflare" && newSecret) check.mutate({ cid: row.id });
		void refresh();
	};
	const create = useCredentialsCreate({
		mutation: { onSuccess: (row) => saved(row, true, c.credentialSaved) },
	});
	const update = useCredentialsUpdate({
		mutation: {
			onSuccess: (row, vars) =>
				saved(
					row,
					Boolean(vars.data.secret),
					vars.data.secret ? c.credentialRotated : c.credentialSaved,
				),
		},
	});
	const form = useForm<Values>({
		resolver: zodResolver(schema),
		defaultValues: {
			kind: credential?.kind ?? "openai",
			label: credential?.label ?? "",
			model: credential?.model ?? "",
			secret: "",
			editing,
		},
	});
	const kind = useWatch({ control: form.control, name: "kind" });
	const error = create.error ?? update.error;
	return (
		<Modal
			isOpen={isOpen}
			onOpenChange={onOpenChange}
			isDismissable={false}
			isBusy={create.isPending || update.isPending}
			title={editing ? c.credentialRotate : c.credentialAdd}
		>
			<FormRoot
				form={form}
				className="flex flex-col gap-4"
				onSubmit={(v) => {
					const model = kind === "cloudflare" ? "" : v.model.trim();
					if (credential) {
						update.mutate({
							cid: credential.id,
							data: {
								label: v.label.trim(),
								model,
								...(v.secret ? { secret: v.secret.trim() } : {}),
							},
						});
					} else {
						create.mutate({
							data: { kind: v.kind, label: v.label.trim(), model, secret: v.secret.trim() },
						});
					}
				}}
			>
				<SelectField
					name="kind"
					label={c.credentialKind}
					options={kindOptions}
					isDisabled={editing}
				/>
				<TextField name="label" label={c.credentialLabel} maxLength={60} isRequired />
				{kind !== "cloudflare" ? (
					<TextField name="model" label={c.credentialModel} dir="ltr" maxLength={100} isRequired />
				) : null}
				<TextField
					name="secret"
					type="password"
					dir="ltr"
					autoComplete="new-password"
					label={editing ? c.credentialSecretNew : c.credentialSecret}
					description={kind === "cloudflare" ? t.cloudflare.secretHint : c.credentialSecretHint}
					isRequired={!editing}
				/>
				{error ? (
					<Notice tone="danger" role="alert">
						{errorMessage(error)}
					</Notice>
				) : null}
				<SubmitButton isPending={create.isPending || update.isPending}>
					{t.common.save}
				</SubmitButton>
			</FormRoot>
		</Modal>
	);
}
