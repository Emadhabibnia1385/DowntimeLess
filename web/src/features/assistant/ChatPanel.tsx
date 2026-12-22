import {
	Button,
	ConfirmDialog,
	Conversation,
	type ConversationMessage,
	ConversationList,
	EmptyState,
	MessageBar,
	StatusChip,
	toast,
} from "@nyxon/nasim";
import { useState } from "react";
import {
	useAiDeleteConversation,
	useAiGetConversation,
	useAiGetSettings,
	useAiListConversations,
	useAiSendMessage,
	useAiStartConversation,
	useAiStopConversation,
} from "@/api/generated/ai/ai";
import type { MessageOut } from "@/api/generated/model";
import { errorMessage } from "@/api/transport";
import { useRole } from "@/features/auth";
import { useRefreshAll } from "@/shared/useRefreshAll";
import { t } from "@/strings";
import { ActionCard } from "./ActionCard";

const c = t.assistant;
const SOURCES: Record<string, string> = c.sources;
const STATUSES: Record<string, string> = c.statuses;

// The model writes light Markdown for Telegram; the bubble shows plain text.
const plain = (text: string) => text.replace(/\*\*(.+?)\*\*/g, "$1").replace(/^#{1,4}\s+/gm, "");

// Tool output stays on the master: the page shows what the person and the agent said, and progress.
function toBubble(m: MessageOut): ConversationMessage | null {
	const at = m.ts * 1000;
	if (m.role === "user") return { id: m.id, author: "me", text: m.content, at };
	if (m.role === "assistant")
		return { id: m.id, author: "them", name: c.bot, text: plain(m.content), at };
	if (m.role === "progress" || m.role === "error")
		return { id: m.id, author: "system", text: m.content, at };
	return null;
}

export function ChatPanel({ onSettings }: { onSettings: () => void }) {
	const settings = useAiGetSettings();
	const list = useAiListConversations(undefined, { query: { refetchInterval: 15000 } });
	const [selected, setSelected] = useState<number | null>(null);
	const current = selected ?? null;
	if (settings.data && !settings.data.credential_id) {
		return (
			<EmptyState
				title={c.noCredential}
				description={c.telegramHint}
				action={<Button onPress={onSettings}>{c.goSettings}</Button>}
			/>
		);
	}
	const chats = (list.data ?? []).filter((x) => x.source !== "schedule");
	return (
		<div className="grid gap-4 lg:grid-cols-[18rem_minmax(0,1fr)]">
			<div className="flex h-64 min-h-0 flex-col rounded-2xl border border-border bg-surface lg:h-[70vh]">
				<ConversationList
					label={c.chats}
					items={chats.map((x) => ({
						id: String(x.id),
						title: x.title,
						subject: SOURCES[x.source] ?? x.source,
						at: x.updated * 1000,
						status:
							x.status === "idle" ? undefined : (
								<StatusChip
									size="sm"
									tone={x.status === "running" ? "info" : "danger"}
									label={STATUSES[x.status] ?? x.status}
								/>
							),
					}))}
					selectedId={current === null ? undefined : String(current)}
					onSelect={(id) => setSelected(Number(id))}
					toolbar={
						<Button variant="secondary" className="w-full" onPress={() => setSelected(null)}>
							{c.newChat}
						</Button>
					}
					isError={list.isError}
					onRetry={() => void list.refetch()}
					emptyTitle={c.chatsEmpty}
					emptyDescription={c.chatsEmptyHint}
				/>
			</div>
			<Thread
				key={current ?? "new"}
				cid={current}
				onStarted={setSelected}
				onGone={() => setSelected(null)}
			/>
		</div>
	);
}

function Thread({
	cid,
	onStarted,
	onGone,
}: {
	cid: number | null;
	onStarted: (id: number) => void;
	onGone: () => void;
}) {
	const role = useRole();
	const refresh = useRefreshAll();
	const [text, setText] = useState("");
	const [deleting, setDeleting] = useState(false);
	const detail = useAiGetConversation(cid ?? 0, undefined, {
		query: {
			enabled: cid !== null,
			refetchInterval: (q) => (q.state.data?.conversation.status === "running" ? 2500 : 20000),
		},
	});
	const onError = (e: unknown) => toast.danger(errorMessage(e));
	const start = useAiStartConversation({
		mutation: {
			onSuccess: (d) => {
				setText("");
				onStarted(d.conversation.id);
				void refresh();
			},
			onError,
		},
	});
	const send = useAiSendMessage({
		mutation: {
			onSuccess: () => {
				setText("");
				void detail.refetch();
			},
			onError,
		},
	});
	const remove = useAiDeleteConversation({
		mutation: {
			onSuccess: () => {
				setDeleting(false);
				onGone();
				void refresh();
			},
			onError,
		},
	});
	const stop = useAiStopConversation({
		mutation: {
			onSuccess: () => {
				toast.info(c.stopping);
				void detail.refetch();
			},
			onError,
		},
	});
	const data = detail.data;
	const running = data?.conversation.status === "running";
	const busy = start.isPending || send.isPending || running;
	function submit(message: string) {
		const body = message.trim();
		if (!body || busy) return;
		if (cid === null) start.mutate({ data: { message: body } });
		else send.mutate({ cid, data: { message: body } });
	}
	const messages = (data?.messages ?? [])
		.map(toBubble)
		.filter((m): m is ConversationMessage => m !== null);
	const last = messages.at(-1);
	if (running)
		messages.push({ id: "working", author: "system", text: c.working, at: last ? last.at : 0 });
	return (
		<div className="flex flex-col gap-4">
			<div className="flex h-[32rem] min-h-0 flex-col overflow-hidden rounded-2xl border border-border bg-surface lg:h-[70vh]">
				<Conversation
					title={data?.conversation.title ?? c.newChat}
					status={
						running ? <StatusChip size="sm" tone="info" label={STATUSES.running} /> : undefined
					}
					actions={
						cid !== null && running ? (
							<Button
								size="sm"
								variant="secondary"
								isPending={stop.isPending}
								onPress={() => stop.mutate({ cid })}
							>
								{c.stop}
							</Button>
						) : cid !== null ? (
							<Button size="sm" variant="ghost" onPress={() => setDeleting(true)}>
								{c.deleteChat}
							</Button>
						) : undefined
					}
					messages={cid === null ? [] : messages}
					isError={detail.isError}
					onRetry={() => void detail.refetch()}
					meLabel={c.me}
					themLabel={c.bot}
					emptyTitle={c.welcomeTitle}
					emptyDescription={c.welcomeHint}
					composer={
						<div className="flex flex-col gap-2">
							{cid === null ? (
								<div className="flex flex-wrap gap-2">
									{c.quick.map((q) => (
										<Button
											key={q}
											size="sm"
											variant="secondary"
											isDisabled={busy}
											onPress={() => submit(q)}
										>
											{q}
										</Button>
									))}
								</div>
							) : null}
							<MessageBar
								label={c.ask}
								value={text}
								onValueChange={setText}
								onSubmit={() => submit(text)}
								sendLabel={c.send}
								canSend={!!text.trim() && !busy}
								isSending={start.isPending || send.isPending}
								maxLength={4000}
							/>
						</div>
					}
				/>
			</div>
			{data && data.actions.length > 0 ? (
				<section className="flex flex-col gap-3" aria-label={c.actions}>
					<h2 className="font-semibold">{c.actions}</h2>
					<ul className="flex flex-col gap-3">
						{data.actions.map((a) => (
							<ActionCard key={a.id} action={a} canDecide={role === "owner" || role === "admin"} />
						))}
					</ul>
				</section>
			) : null}
			<ConfirmDialog
				isOpen={deleting}
				onOpenChange={setDeleting}
				tone="danger"
				title={c.deleteChat}
				description={c.deleteChatBody}
				confirmLabel={t.common.delete}
				isPending={remove.isPending}
				onConfirm={() => {
					if (cid !== null) remove.mutate({ cid });
				}}
			/>
		</div>
	);
}
