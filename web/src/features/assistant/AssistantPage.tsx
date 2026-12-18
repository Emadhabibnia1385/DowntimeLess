import {
	Button,
	EmptyState,
	LinkButton,
	Notice,
	PageHeader,
	SectionCard,
	SelectField,
	useTheme,
} from "@nyxon/nasim";
import { useState } from "react";
import { useAssistantChat } from "@/api/generated/assistant/assistant";
import { useCredentialsList } from "@/api/generated/credentials/credentials";
import { useRole } from "@/features/auth";
import { displayName, useServers } from "@/features/servers";
import { brandMark } from "@/shared/brand";
import { Loadable } from "@/shared/Loadable";
import { useDocumentTitle } from "@/shared/useDocumentTitle";
import { t } from "@/strings";

const copy = t.assistant;
const AI = ["openai", "anthropic", "gemini"];
type Turn = { ask: string; reply: string };

// The page never holds a key: the master adds the stored one on its side.
export function AssistantPage() {
	useDocumentTitle(copy.title);
	const role = useRole();
	if (role !== "owner") {
		return (
			<EmptyState
				as="h1"
				title={t.automation.ownerOnlyTitle}
				description={t.automation.ownerOnly}
			/>
		);
	}
	return <Conversation />;
}

function Conversation() {
	const { scheme } = useTheme();
	const servers = useServers();
	const credentials = useCredentialsList();
	const [credential, setCredential] = useState("");
	const [scope, setScope] = useState("");
	const [message, setMessage] = useState("");
	const [history, setHistory] = useState<Turn[]>([]);
	const chat = useAssistantChat();
	const models = (credentials.data ?? []).filter((k) => AI.includes(k.kind));
	const chosen =
		credential ||
		(models[0] ? String((models.find((k) => k.status === "ok") ?? models[0]).id) : "");
	const valid = !!chosen && !!message.trim() && !chat.isPending;
	function reset() {
		setHistory([]);
		setMessage("");
		chat.reset();
	}
	function send() {
		if (!valid) return;
		const ask = message.trim();
		const previous = history
			.slice(-3)
			.map((h) => "User: " + h.ask + "\nAssistant: " + h.reply)
			.join("\n")
			.slice(-8000);
		chat.mutate(
			{
				data: {
					credential_id: Number(chosen),
					server_id: scope ? Number(scope) : null,
					message: (previous ? previous + "\n" : "") + "User: " + ask,
				},
			},
			{
				onSuccess: (result) => {
					setHistory([...history, { ask, reply: result.reply }]);
					setMessage("");
				},
			},
		);
	}
	return (
		<div className="flex flex-col gap-6">
			<PageHeader
				title={copy.title}
				description={copy.intro}
				actions={
					<>
						<LinkButton href="/automation">{t.automation.title}</LinkButton>
						<LinkButton variant="secondary" href={scope ? "/servers/" + scope : "/servers"}>
							{copy.open}
						</LinkButton>
					</>
				}
			/>
			<Loadable query={credentials}>
				{() =>
					models.length === 0 ? (
						<EmptyState
							title={copy.noCredential}
							action={<LinkButton href="/automation">{copy.addCredential}</LinkButton>}
						/>
					) : (
						<div className="grid items-start gap-6 lg:grid-cols-[20rem_minmax(0,1fr)]">
							<SectionCard title={copy.credential}>
								<div className="flex flex-col gap-4">
									<SelectField
										label={copy.credential}
										value={chosen || null}
										options={models.map((k) => ({
											value: String(k.id),
											label: k.label + " · " + t.automation.kinds[k.kind] + " · " + k.model,
										}))}
										isDisabled={chat.isPending}
										onChange={(v) => {
											reset();
											setCredential(v ?? "");
										}}
									/>
									<SelectField
										label={copy.scope}
										value={scope || "all"}
										isDisabled={chat.isPending}
										onChange={(v) => {
											setScope(v === "all" ? "" : (v ?? ""));
											setHistory([]);
											chat.reset();
										}}
										options={[
											{ value: "all", label: copy.all },
											...(servers.data ?? []).map((s) => ({
												value: String(s.id),
												label: displayName(s) + " · #" + s.id,
											})),
										]}
									/>
									<p className="text-sm leading-7 text-muted">{copy.notice}</p>
									<div className="flex flex-wrap gap-2">
										<Button variant="secondary" isDisabled={chat.isPending} onPress={reset}>
											{copy.reset}
										</Button>
										<LinkButton variant="secondary" href="/automation">
											{copy.manage}
										</LinkButton>
									</div>
								</div>
							</SectionCard>
							<SectionCard title={copy.conversation}>
								<div className="flex flex-col gap-4">
									<div className="flex items-center gap-3">
										<img width={48} height={48} alt="" src={brandMark(scheme)} />
										<p className="text-sm text-muted">{copy.readOnly}</p>
									</div>
									<div
										role="log"
										className="flex flex-col gap-4 whitespace-pre-wrap [overflow-wrap:anywhere]"
									>
										{history.map((h, i) => (
											<div key={i} className="flex flex-col gap-3">
												<p
													dir="auto"
													className="max-w-[90%] self-start rounded-xl bg-accent-soft p-4"
												>
													{h.ask}
												</p>
												<p dir="auto" className="rounded-xl bg-surface-secondary p-4 leading-8">
													{h.reply}
												</p>
											</div>
										))}
									</div>
									{chat.isError ? (
										<Notice role="alert" tone="danger">
											{copy.failed}
										</Notice>
									) : null}
									<label className="flex flex-col gap-2">
										{copy.ask}
										<textarea
											className="min-h-28 rounded-xl border border-border bg-background p-4 focus-visible:outline-2 focus-visible:outline-accent"
											maxLength={3000}
											placeholder={copy.example}
											value={message}
											onChange={(e) => setMessage(e.target.value)}
											disabled={chat.isPending}
										/>
									</label>
									<Button isPending={chat.isPending} isDisabled={!valid} onPress={send}>
										{copy.send}
									</Button>
								</div>
							</SectionCard>
						</div>
					)
				}
			</Loadable>
		</div>
	);
}
