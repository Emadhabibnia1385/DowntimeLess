import { Button, ConfirmDialog, EmptyState, SectionCard, toast } from "@nyxon/nasim";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { getBgpMapQueryKey, useBgpDeleteIp } from "@/api/generated/bgp/bgp";
import type { BgpChain, BgpIp, BgpMap, BgpNode } from "@/api/generated/model";
import { AddIcon, TrashIcon } from "@/shared/icons";
import { IpText } from "@/shared/IpText";
import { flagOf, formatNumber, t } from "@/strings";
import { type AddIpTarget, AddIpDialog } from "./AddIpDialog";
import { ServerChip } from "./chips";

const c = t.bgp;

function serverNames(ids: readonly number[], servers: Map<number, BgpNode>): string {
	return ids.map((id) => servers.get(id)?.name ?? t.common.none).join("، ");
}

// One line per hop between two foreign servers, seen from `selfId`.
function chainLines(chains: readonly BgpChain[], selfId: number, servers: Map<number, BgpNode>) {
	return chains
		.filter((chain) => chain.from_id === selfId || chain.to_id === selfId)
		.map((chain) => {
			const out = chain.from_id === selfId;
			const other = servers.get(out ? chain.to_id : chain.from_id)?.name ?? t.common.none;
			const via = chain.via.map((v) => c.via[v]).join(" + ");
			const ports = chain.ports.map(formatNumber).join("، ");
			return {
				key: `${chain.from_id}-${chain.to_id}`,
				text: (out ? c.chainTo : c.chainFrom)(other, via, ports),
			};
		});
}

function AddressRow({
	entry,
	servers,
	onRemove,
}: {
	entry: BgpIp;
	servers: Map<number, BgpNode>;
	onRemove?: () => void;
}) {
	return (
		<li className="flex flex-wrap items-center justify-between gap-2 border-t border-border py-2 first:border-t-0">
			<div className="flex min-w-0 flex-col gap-1">
				<span className="flex items-center gap-2">
					<IpText ip={entry.ip} />
					<span className="text-xs text-muted">
						{entry.kind === "main" ? c.mainAddress : entry.label || c.extraAddress}
					</span>
				</span>
				<span className="text-xs text-muted">
					{entry.peer_ids.length > 0
						? `${c.usedBy}: ${serverNames(entry.peer_ids, servers)}`
						: c.unusedAddress}
				</span>
			</div>
			{onRemove ? (
				<Button size="sm" variant="danger-soft" onPress={onRemove}>
					<TrashIcon aria-hidden />
					{c.removeAddress}
				</Button>
			) : null}
		</li>
	);
}

// Each foreign server with its addresses and relays; admins attach more addresses here.
export function ForeignPanel({ map, canManage }: { map: BgpMap; canManage: boolean }) {
	const queryClient = useQueryClient();
	const [adding, setAdding] = useState<AddIpTarget | null>(null);
	const [removing, setRemoving] = useState<number | null>(null);
	const servers = new Map([...map.relays, ...map.exits].map((node) => [node.id, node]));
	const remove = useBgpDeleteIp({
		mutation: {
			onSuccess: () => {
				toast.success(c.dialog.removed);
				void queryClient.invalidateQueries({ queryKey: getBgpMapQueryKey() });
				setRemoving(null);
			},
		},
	});
	return (
		<div className="flex flex-col gap-4">
			{map.unassigned.length > 0 ? (
				<SectionCard title={c.unassignedTitle} description={c.unassignedHint}>
					<ul className="flex flex-col">
						{map.unassigned.map((entry) => (
							<li
								key={entry.ip}
								className="flex flex-wrap items-center justify-between gap-2 border-t border-border py-2 first:border-t-0"
							>
								<div className="flex flex-col gap-1">
									<IpText ip={entry.ip} />
									<span className="text-xs text-muted">
										{[
											entry.server_ids.length > 0
												? c.unassignedBy(
														serverNames(entry.server_ids, servers),
														entry.ports.map(formatNumber).join("، "),
													)
												: null,
											entry.domains.length > 0
												? c.unassignedDomains(entry.domains.join("، "))
												: null,
										]
											.filter(Boolean)
											.join(" · ")}
									</span>
								</div>
								{canManage ? (
									<Button size="sm" variant="secondary" onPress={() => setAdding({ ip: entry.ip })}>
										{c.assign}
									</Button>
								) : null}
							</li>
						))}
					</ul>
				</SectionCard>
			) : null}
			{map.exits.length === 0 ? (
				<EmptyState title={c.emptyForeignTitle} description={c.emptyForeign} />
			) : (
				map.exits.map((exit) => {
					const behind = map.domains.filter((d) => d.exit_ids.includes(exit.id));
					return (
						<SectionCard
							key={exit.id}
							title={
								<span className="flex flex-wrap items-center gap-2">
									<span>
										<span aria-hidden>{flagOf(exit.country)}</span> {exit.name}
									</span>
									<ServerChip status={exit.status} />
								</span>
							}
							description={[
								c.exitSummary(formatNumber(exit.ips.length), formatNumber(exit.peer_ids.length)),
								behind.length > 0
									? c.domainCount(
											formatNumber(behind.length),
											formatNumber(behind.filter((d) => d.proxied).length),
										)
									: null,
							]
								.filter(Boolean)
								.join(" · ")}
							actions={
								canManage ? (
									<Button
										size="sm"
										variant="secondary"
										onPress={() => setAdding({ serverId: exit.id })}
									>
										<AddIcon aria-hidden />
										{c.addAddress}
									</Button>
								) : null
							}
						>
							{exit.ips.length === 0 ? (
								<p className="text-sm text-muted">{c.noAddress}</p>
							) : (
								<ul className="flex flex-col">
									{exit.ips.map((entry) => (
										<AddressRow
											key={entry.ip}
											entry={entry}
											servers={servers}
											onRemove={
												canManage && entry.id !== null ? () => setRemoving(entry.id) : undefined
											}
										/>
									))}
								</ul>
							)}
							{exit.peer_ids.length === 0 ? (
								<p className="mt-2 text-sm text-muted">{c.noRelays}</p>
							) : null}
							<ul className="mt-2 flex flex-col gap-1 text-xs text-muted">
								{chainLines(map.chains, exit.id, servers).map((line) => (
									<li key={line.key}>{line.text}</li>
								))}
							</ul>
						</SectionCard>
					);
				})
			)}
			<AddIpDialog
				target={adding}
				servers={[...map.relays, ...map.exits]}
				onClose={() => setAdding(null)}
			/>
			<ConfirmDialog
				isOpen={removing !== null}
				onOpenChange={(open) => !open && setRemoving(null)}
				tone="danger"
				title={c.removeAddress}
				description={c.removeBody}
				confirmLabel={t.common.delete}
				isPending={remove.isPending}
				onConfirm={() => {
					if (removing !== null) remove.mutate({ ipId: removing });
				}}
			/>
		</div>
	);
}
