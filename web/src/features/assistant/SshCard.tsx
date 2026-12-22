import { Button, ConfirmDialog, SectionCard, StatusChip, toast } from "@nyxon/nasim";
import { useState } from "react";
import type { SshServer } from "@/api/generated/model";
import { useSshInstall, useSshOverview, useSshRemove, useSshTest } from "@/api/generated/ssh/ssh";
import { errorMessage } from "@/api/transport";
import { Loadable } from "@/shared/Loadable";
import { t } from "@/strings";

const c = t.assistant.ssh;
const STATES: Record<string, string> = c.states;
const BLOCKED: Record<string, string> = c.blocked;
const ERRORS: Record<string, string> = c.errors;
const TONES: Record<string, "warning" | "success" | "danger" | "neutral" | "info"> = {
	ok: "success",
	failed: "danger",
	wanted: "info",
	installing: "info",
	testing: "info",
	removing: "info",
};
const MOVING = ["wanted", "installing", "testing", "removing"];

export function SshCard({ isOwner }: { isOwner: boolean }) {
	const [asking, setAsking] = useState(false);
	const [removing, setRemoving] = useState<SshServer | null>(null);
	const overview = useSshOverview({
		query: {
			refetchInterval: (q) =>
				q.state.data?.servers.some((s) => MOVING.includes(s.state)) ? 5000 : 60000,
		},
	});
	const mutation = {
		onSuccess: () => {
			toast.success(c.requested);
			setAsking(false);
			setRemoving(null);
			void overview.refetch();
		},
		onError: (e: unknown) => {
			toast.danger(errorMessage(e));
			setAsking(false);
			setRemoving(null);
		},
	};
	const install = useSshInstall({ mutation });
	const test = useSshTest({ mutation });
	const remove = useSshRemove({ mutation });
	return (
		<SectionCard title={c.title} description={c.hint}>
			<Loadable query={overview}>
				{(data) => (
					<div className="flex flex-col gap-4">
						{data.servers.length === 0 ? (
							<p className="text-sm text-muted">{c.empty}</p>
						) : (
							<ul className="flex flex-col divide-y divide-border">
								{data.servers.map((s) => (
									<li
										key={s.server_id}
										className="flex flex-wrap items-center justify-between gap-3 py-3"
									>
										<div className="flex min-w-0 flex-col gap-1">
											<div className="flex flex-wrap items-center gap-2">
												<bdi className="font-medium">{s.server_name}</bdi>
												<StatusChip
													size="sm"
													tone={TONES[s.state] ?? "neutral"}
													label={STATES[s.state] ?? s.state}
												/>
											</div>
											<Detail server={s} />
										</div>
										{isOwner && !s.blocked ? (
											<div className="flex flex-wrap gap-2">
												{s.state === "" || s.state === "failed" ? (
													<Button
														size="sm"
														variant="secondary"
														isDisabled={install.isPending}
														onPress={() => install.mutate({ data: { server_ids: [s.server_id] } })}
													>
														{c.install}
													</Button>
												) : null}
												{s.state === "ok" || s.state === "failed" ? (
													<>
														<Button
															size="sm"
															variant="ghost"
															isDisabled={test.isPending}
															onPress={() => test.mutate({ serverId: s.server_id })}
														>
															{c.test}
														</Button>
														<Button size="sm" variant="ghost" onPress={() => setRemoving(s)}>
															{c.remove}
														</Button>
													</>
												) : null}
											</div>
										) : null}
									</li>
								))}
							</ul>
						)}
						{isOwner && data.servers.length > 0 ? (
							<div>
								<Button onPress={() => setAsking(true)}>{c.installAll}</Button>
							</div>
						) : null}
					</div>
				)}
			</Loadable>
			<ConfirmDialog
				isOpen={asking}
				onOpenChange={setAsking}
				title={c.installTitle}
				description={c.installBody}
				confirmLabel={c.install}
				isPending={install.isPending}
				onConfirm={() => install.mutate({ data: { server_ids: null } })}
			/>
			<ConfirmDialog
				isOpen={removing !== null}
				onOpenChange={(open) => !open && setRemoving(null)}
				tone="danger"
				title={c.remove}
				description={c.removeBody}
				impact={removing?.server_name}
				confirmLabel={c.remove}
				isPending={remove.isPending}
				onConfirm={() => {
					if (removing) remove.mutate({ serverId: removing.server_id });
				}}
			/>
		</SectionCard>
	);
}

function Detail({ server }: { server: SshServer }) {
	const text = server.blocked
		? BLOCKED[server.blocked]
		: server.error
			? (ERRORS[server.error] ?? c.errorOther)
			: server.state === "ok" && server.via
				? c.via(server.via)
				: "";
	return text ? <p className="text-xs text-muted">{text}</p> : null;
}
