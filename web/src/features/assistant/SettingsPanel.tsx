import {
	Button,
	CheckboxGroupField,
	LinkButton,
	Notice,
	SectionCard,
	SelectField,
	SwitchField,
	toast,
} from "@nyxon/nasim";
import { useState } from "react";
import { useAiGetSettings, useAiPutSettings } from "@/api/generated/ai/ai";
import { useCredentialsList } from "@/api/generated/credentials/credentials";
import type { SettingsIn, SettingsOut } from "@/api/generated/model";
import { errorMessage } from "@/api/transport";
import { Loadable } from "@/shared/Loadable";
import { useRefreshAll } from "@/shared/useRefreshAll";
import { formatDateTime, formatDuration, t } from "@/strings";
import { SshCard } from "./SshCard";

const c = t.assistant;
const MODEL_KINDS = ["anthropic", "openai"];
const MODES = ["ask", "order", "auto"] as const;
const CHECKS: Record<string, string> = c.checks;
const KINDS: Record<string, string> = c.kinds;

export function SettingsPanel({ isOwner }: { isOwner: boolean }) {
	const settings = useAiGetSettings();
	return <Loadable query={settings}>{(data) => <Form data={data} isOwner={isOwner} />}</Loadable>;
}

function Form({ data, isOwner }: { data: SettingsOut; isOwner: boolean }) {
	const refresh = useRefreshAll();
	const credentials = useCredentialsList();
	const [form, setForm] = useState<Required<SettingsIn>>({
		credential_id: data.credential_id ?? null,
		schedule_on: !!data.schedule_on,
		interval_s: data.interval_s ?? 3600,
		checklist: data.checklist ?? [],
		auto_apply: !!data.auto_apply,
		auto_kinds: data.auto_kinds ?? [],
		telegram_report: data.telegram_report ?? true,
		mode: data.mode ?? "order",
	});
	const set = <K extends keyof SettingsIn>(key: K, value: Required<SettingsIn>[K]) =>
		setForm((f) => ({ ...f, [key]: value }));
	const save = useAiPutSettings({
		mutation: {
			onSuccess: () => {
				toast.success(c.saved);
				void refresh();
			},
			onError: (e) => toast.danger(errorMessage(e)),
		},
	});
	const models = (credentials.data ?? []).filter((k) => MODEL_KINDS.includes(k.kind));
	const locked = !isOwner;
	return (
		<div className="flex flex-col gap-6">
			{locked ? <Notice tone="info">{c.ownerOnlySettings}</Notice> : null}
			<SectionCard title={c.credential} description={c.credentialHint}>
				<div className="flex flex-col gap-4">
					{models.length === 0 ? (
						<Notice tone="warning">{c.noModelKeys}</Notice>
					) : (
						<SelectField
							label={c.credential}
							value={form.credential_id === null ? "none" : String(form.credential_id)}
							isDisabled={locked}
							onChange={(v) => set("credential_id", !v || v === "none" ? null : Number(v))}
							options={[
								{ value: "none", label: c.none },
								...models.map((k) => ({
									value: String(k.id),
									label: k.label + " · " + t.automation.kinds[k.kind] + " · " + k.model,
								})),
							]}
						/>
					)}
					<div>
						<LinkButton variant="secondary" href="/automation">
							{c.addCredential}
						</LinkButton>
					</div>
					<p className="text-sm text-muted">{c.telegramHint}</p>
				</div>
			</SectionCard>
			<SectionCard title={c.mode} description={c.modeHint}>
				<div className="flex flex-col gap-4">
					<SelectField
						label={c.mode}
						value={form.mode}
						isDisabled={locked}
						onChange={(v) => {
							if (v === "ask" || v === "order" || v === "auto") set("mode", v);
						}}
						options={MODES.map((id) => ({ value: id, label: c.modes[id] }))}
					/>
					{form.mode === "auto" ? <Notice tone="warning">{c.modeAutoWarning}</Notice> : null}
				</div>
			</SectionCard>
			<SshCard isOwner={isOwner} />
			<SectionCard title={c.scheduleOn} description={c.scheduleHint}>
				<div className="flex flex-col gap-5">
					<SwitchField
						label={c.scheduleOn}
						value={form.schedule_on}
						onChange={(v) => set("schedule_on", v)}
						isDisabled={locked}
					/>
					<SelectField
						label={c.interval}
						value={String(form.interval_s)}
						isDisabled={locked}
						onChange={(v) => v && set("interval_s", Number(v))}
						options={data.intervals.map((s) => ({ value: String(s), label: formatDuration(s) }))}
					/>
					<CheckboxGroupField
						label={c.checklist}
						value={form.checklist}
						onChange={(v) => set("checklist", v)}
						isDisabled={locked}
						options={data.checklist_options.map((id) => ({ value: id, label: CHECKS[id] ?? id }))}
					/>
					<SwitchField
						label={c.telegramReport}
						value={form.telegram_report}
						onChange={(v) => set("telegram_report", v)}
						isDisabled={locked}
					/>
					{data.schedule_on && data.next_run ? (
						<p className="text-sm text-muted">
							{c.nextRun}: {formatDateTime(data.next_run)}
						</p>
					) : null}
				</div>
			</SectionCard>
			<SectionCard title={c.autoApply} description={c.autoApplyHint}>
				<div className="flex flex-col gap-5">
					<SwitchField
						label={c.autoApply}
						value={form.auto_apply}
						onChange={(v) => set("auto_apply", v)}
						isDisabled={locked}
					/>
					<CheckboxGroupField
						label={c.autoKinds}
						value={form.auto_kinds}
						onChange={(v) => set("auto_kinds", v)}
						isDisabled={locked || !form.auto_apply}
						options={data.auto_options.map((id) => ({ value: id, label: KINDS[id] ?? id }))}
					/>
					{form.auto_apply && form.auto_kinds.length > 0 ? (
						<Notice tone="warning">{c.autoWarning}</Notice>
					) : null}
				</div>
			</SectionCard>
			{isOwner ? (
				<div>
					<Button isPending={save.isPending} onPress={() => save.mutate({ data: form })}>
						{c.save}
					</Button>
				</div>
			) : null}
		</div>
	);
}
