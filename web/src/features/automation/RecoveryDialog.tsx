import { zodResolver } from "@hookform/resolvers/zod";
import {
	FormRoot,
	Modal,
	Notice,
	RadioGroupField,
	SelectField,
	SubmitButton,
	TextField,
	toast,
} from "@nyxon/nasim";
import { useForm } from "react-hook-form";
import { z } from "zod";
import type { AutomationOut, RuleOut } from "@/api/generated/model";
import { useAutomationPutRecovery } from "@/api/generated/automation/automation";
import { useCredentialsList } from "@/api/generated/credentials/credentials";
import { errorMessage } from "@/api/transport";
import { displayName, useServers } from "@/features/servers";
import { useRefreshAll } from "@/shared/useRefreshAll";
import { formatNumber, t } from "@/strings";
import { COOLDOWNS } from "./lib";

const c = t.automation;
const UNIT = /^[A-Za-z0-9][A-Za-z0-9@._:-]{0,99}\.service$/;
const AI = ["openai", "anthropic", "gemini"];

const schema = z.object({
	server: z.string().min(1, { error: c.chooseServer }),
	unit: z
		.string()
		.trim()
		.refine((v) => v === "" || UNIT.test(v), { error: c.unitInvalid }),
	approval: z.enum(["ask", "auto"]),
	cooldown: z.string(),
	attempts: z.string(),
	admin: z.string(),
	ai: z.string(),
});
type Values = z.input<typeof schema>;

// One recovery policy per server: choosing a server that has one edits it.
export function RecoveryDialog({
	rule,
	isOpen,
	onOpenChange,
	admins,
}: {
	rule?: RuleOut;
	isOpen: boolean;
	onOpenChange: (open: boolean) => void;
	admins: AutomationOut["admins"];
}) {
	const servers = useServers();
	const credentials = useCredentialsList();
	const refresh = useRefreshAll();
	const put = useAutomationPutRecovery({
		mutation: {
			onSuccess: () => {
				toast.success(c.saved);
				void refresh();
				onOpenChange(false);
			},
		},
	});
	const cfg = rule?.recovery;
	const form = useForm<Values>({
		resolver: zodResolver(schema),
		defaultValues: {
			server: rule ? String(rule.server_id) : "",
			unit: cfg?.unit ?? "",
			approval: cfg?.approval ?? "ask",
			cooldown: String(cfg?.cooldown_s ?? 3600),
			attempts: String(cfg?.max_attempts ?? 1),
			admin: String(cfg?.admin_id ?? 0),
			ai: String(rule?.recovery ? (rule.recovery.ai_id ?? 0) : 0),
		},
	});
	const aiKeys = (credentials.data ?? []).filter((x) => AI.includes(x.kind));
	return (
		<Modal
			isOpen={isOpen}
			onOpenChange={onOpenChange}
			title={rule ? c.recoveryEdit : c.recoveryTitle}
		>
			<FormRoot
				form={form}
				className="flex flex-col gap-4"
				onSubmit={(v) =>
					put.mutate({
						sid: Number(v.server),
						data: {
							unit: v.unit.trim(),
							approval: v.approval,
							cooldown_s: Number(v.cooldown),
							max_attempts: Number(v.attempts),
							admin_id: Number(v.admin),
							ai_id: Number(v.ai),
						},
					})
				}
			>
				<SelectField
					name="server"
					label={c.serverField}
					isDisabled={!!rule}
					options={(servers.data ?? []).map((s) => ({
						value: String(s.id),
						label: displayName(s),
					}))}
				/>
				<TextField
					name="unit"
					label={c.unitField}
					description={c.unitHint}
					dir="ltr"
					maxLength={100}
				/>
				<RadioGroupField
					name="approval"
					label={c.approvalField}
					options={[
						{ value: "ask", label: c.approvalAsk, description: c.approvalAskHint },
						{ value: "auto", label: c.approvalAuto, description: c.approvalAutoHint },
					]}
				/>
				<div className="grid gap-4 sm:grid-cols-2">
					<SelectField
						name="cooldown"
						label={c.cooldown}
						options={COOLDOWNS.map((value) => ({ value, label: c.cooldowns[value] }))}
					/>
					<SelectField
						name="attempts"
						label={c.attempts}
						options={[1, 2, 3].map((n) => ({ value: String(n), label: formatNumber(n) }))}
					/>
				</div>
				<SelectField
					name="admin"
					label={c.responsible}
					options={[
						{ value: "0", label: c.everyAdmin },
						...admins.map((a) => ({ value: String(a.id), label: a.name })),
					]}
				/>
				<SelectField
					name="ai"
					label={c.aiField}
					description={c.aiHint}
					options={[
						{ value: "0", label: c.noAi },
						...aiKeys.map((k) => ({ value: String(k.id), label: k.label })),
					]}
				/>
				{put.error ? (
					<Notice tone="danger" role="alert">
						{errorMessage(put.error)}
					</Notice>
				) : null}
				<SubmitButton isPending={put.isPending}>{c.save}</SubmitButton>
			</FormRoot>
		</Modal>
	);
}
