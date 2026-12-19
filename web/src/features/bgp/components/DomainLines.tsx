import { Button, ConfirmDialog, SectionCard, StaticTable, StatusChip, toast } from "@nyxon/nasim";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { getBgpMapQueryKey, useBgpDeleteLine } from "@/api/generated/bgp/bgp";
import type { BgpLine, BgpMap } from "@/api/generated/model";
import { errorMessage } from "@/api/transport";
import { AddIcon, TrashIcon } from "@/shared/icons";
import { t } from "@/strings";
import { AddLineDialog } from "./AddLineDialog";

const c = t.bgp;
const L = t.bgp.lines;

// The picked domain's lines: all roles read them, only the owner changes them (writes Cloudflare).
export function DomainLines({
	map,
	name,
	canEdit,
	onClose,
}: {
	map: BgpMap;
	name: string;
	canEdit: boolean;
	onClose: () => void;
}) {
	const queryClient = useQueryClient();
	const [adding, setAdding] = useState(false);
	const [removing, setRemoving] = useState<BgpLine | null>(null);
	const remove = useBgpDeleteLine({
		mutation: {
			onSuccess: () => {
				toast.success(L.removed);
				void queryClient.invalidateQueries({ queryKey: getBgpMapQueryKey() });
				setRemoving(null);
			},
			onError: (error) => {
				toast.danger(errorMessage(error));
				setRemoving(null);
			},
		},
	});
	const domain = map.domains.find((d) => d.name === name);
	if (!domain) return null;
	const servers = new Map([...map.relays, ...map.exits].map((node) => [node.id, node]));
	const nameOf = (line: BgpLine) =>
		(line.server_id === null ? undefined : servers.get(line.server_id)?.name) ?? L.noServer;
	const last = domain.lines.length <= 1;
	return (
		<SectionCard
			title={L.title(domain.name)}
			description={L.hint}
			actions={
				<div className="flex gap-2">
					{canEdit ? (
						<Button size="sm" variant="secondary" onPress={() => setAdding(true)}>
							<AddIcon aria-hidden />
							{L.add}
						</Button>
					) : null}
					<Button size="sm" variant="ghost" onPress={onClose}>
						{L.close}
					</Button>
				</div>
			}
		>
			<div className="flex flex-col gap-3">
				<StaticTable
					caption={L.tableLabel}
					className="min-w-[36rem]"
					columns={[
						L.columns.address,
						L.columns.server,
						L.columns.type,
						L.columns.mode,
						...(canEdit ? [L.columns.actions] : []),
					]}
					rows={domain.lines.map((line) => ({
						id: String(line.id),
						cells: [
							<span key="a" dir="ltr" className="font-mono text-xs">
								{line.content}
							</span>,
							<span key="s" className={line.server_id === null ? "text-warning" : undefined}>
								{nameOf(line)}
							</span>,
							<span key="t" dir="ltr" className="text-xs">
								{line.type}
							</span>,
							<StatusChip
								key="m"
								tone={line.proxied ? "success" : "neutral"}
								label={line.proxied ? c.domains.proxied : c.domains.direct}
								size="sm"
							/>,
							...(canEdit
								? [
										<Button
											key="x"
											size="sm"
											variant="danger-soft"
											isDisabled={last}
											onPress={() => setRemoving(line)}
										>
											<TrashIcon aria-hidden />
											{L.remove}
										</Button>,
									]
								: []),
						],
					}))}
				/>
				{canEdit && last ? <p className="text-xs text-muted">{L.lastLine}</p> : null}
				{canEdit ? null : <p className="text-xs text-muted">{L.ownerOnly}</p>}
			</div>
			{canEdit ? (
				<AddLineDialog
					domain={domain}
					servers={[...map.relays, ...map.exits]}
					isOpen={adding}
					onClose={() => setAdding(false)}
				/>
			) : null}
			<ConfirmDialog
				isOpen={removing !== null}
				onOpenChange={(open) => !open && setRemoving(null)}
				tone="danger"
				title={L.removeTitle}
				description={removing ? L.removeBody(domain.name, removing.content, nameOf(removing)) : ""}
				confirmLabel={L.remove}
				isPending={remove.isPending}
				onConfirm={() => {
					if (removing) remove.mutate({ lineId: removing.id });
				}}
			/>
		</SectionCard>
	);
}
