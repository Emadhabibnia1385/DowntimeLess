import {
	Button,
	ConfirmDialog,
	EmptyState,
	Notice,
	StaticTable,
	StatusChip,
	toast,
} from "@nyxon/nasim";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { getBgpMapQueryKey, useBgpDnsSource, useBgpDnsSync } from "@/api/generated/bgp/bgp";
import type { BgpMap, CredentialOut } from "@/api/generated/model";
import { errorMessage } from "@/api/transport";
import { RefreshIcon } from "@/shared/icons";
import { formatDateTime, formatNumber, t } from "@/strings";

const c = t.bgp.domains;
const SHOWN = 200;

function Status({ map }: { map: BgpMap }) {
	const { dns } = map;
	return (
		<div className="flex flex-col gap-2">
			<p className="text-sm text-muted">
				{c.summary(
					formatNumber(dns.zones),
					formatNumber(dns.records),
					formatNumber(map.domains.length),
				)}
				{" · "}
				{dns.synced_at > 0 ? c.synced(formatDateTime(dns.synced_at)) : c.never}
			</p>
			{dns.error ? (
				<Notice tone="warning">
					{c.errorTitle}: {c.errors[dns.error]}
				</Notice>
			) : null}
			{dns.failed_zones > 0 ? (
				<Notice tone="warning">{c.partial(formatNumber(dns.failed_zones))}</Notice>
			) : null}
		</div>
	);
}

function DomainTable({ map, onShow }: { map: BgpMap; onShow: (name: string) => void }) {
	const servers = new Map([...map.relays, ...map.exits].map((node) => [node.id, node.name]));
	const names = (ids: readonly number[]) =>
		ids.length === 0 ? t.common.none : ids.map((id) => servers.get(id) ?? t.common.none).join("، ");
	if (map.domains.length === 0) {
		return <EmptyState title={c.emptyTitle} description={c.empty} />;
	}
	return (
		<>
			<StaticTable
				caption={c.tableLabel}
				className="min-w-[48rem]"
				columns={[
					c.columns.name,
					c.columns.zone,
					c.columns.lines,
					c.columns.relays,
					c.columns.exits,
					c.columns.mode,
				]}
				rows={map.domains.slice(0, SHOWN).map((domain) => ({
					id: domain.name,
					cells: [
						<Button key="n" size="sm" variant="ghost" onPress={() => onShow(domain.name)}>
							<span dir="ltr" className="font-mono text-xs">
								{domain.name}
							</span>
						</Button>,
						<span key="z" dir="ltr" className="text-xs">
							{domain.zone}
						</span>,
						formatNumber(domain.lines.length),
						names(domain.relay_ids),
						names(domain.exit_ids),
						<StatusChip
							key="m"
							tone={domain.proxied ? "success" : "neutral"}
							label={domain.proxied ? c.proxied : c.direct}
							size="sm"
						/>,
					],
				}))}
			/>
			{map.domains.length > SHOWN ? (
				<p className="text-xs text-muted">
					{c.shown(formatNumber(SHOWN), formatNumber(map.domains.length))}
				</p>
			) : null}
		</>
	);
}

// Everyone sees the snapshot; only the owner chooses which Cloudflare account is followed.
export function DomainsPanel({
	map,
	tokens,
	isOwner,
	onShow,
}: {
	map: BgpMap;
	tokens: readonly CredentialOut[];
	isOwner: boolean;
	onShow: (name: string) => void;
}) {
	const queryClient = useQueryClient();
	const [stopping, setStopping] = useState(false);
	const refresh = () => void queryClient.invalidateQueries({ queryKey: getBgpMapQueryKey() });
	const fail = (error: unknown) => toast.danger(errorMessage(error));
	const source = useBgpDnsSource({
		mutation: {
			onSuccess: () => {
				refresh();
				setStopping(false);
			},
			onError: fail,
		},
	});
	const sync = useBgpDnsSync({ mutation: { onSuccess: refresh, onError: fail } });
	const followed = map.dns.credential_id;
	const busy = source.isPending || sync.isPending;
	return (
		<div className="flex flex-col gap-4">
			<p className="max-w-3xl text-sm leading-7 text-muted">{c.hint}</p>
			{isOwner && tokens.length === 0 && followed === null ? (
				<EmptyState
					title={c.noTokenTitle}
					description={c.noToken}
					action={{ label: c.openKeys, href: "/automation" }}
				/>
			) : null}
			{isOwner && tokens.length > 0 ? (
				<div className="flex flex-wrap items-center gap-2">
					{tokens
						.filter((token) => token.id !== followed)
						.map((token) => (
							<Button
								key={token.id}
								variant={followed === null ? "primary" : "secondary"}
								isPending={source.isPending}
								onPress={() => source.mutate({ data: { credential_id: token.id } })}
							>
								{c.follow(token.label)}
							</Button>
						))}
					{followed !== null ? (
						<>
							<Button variant="primary" isPending={sync.isPending} onPress={() => sync.mutate()}>
								<RefreshIcon aria-hidden />
								{c.syncNow}
							</Button>
							<Button variant="danger-soft" isDisabled={busy} onPress={() => setStopping(true)}>
								{c.stop}
							</Button>
						</>
					) : null}
				</div>
			) : null}
			{followed !== null ? <p className="text-sm">{c.following(map.dns.label)}</p> : null}
			{followed !== null ? <Status map={map} /> : null}
			{followed !== null ? <DomainTable map={map} onShow={onShow} /> : null}
			<ConfirmDialog
				isOpen={stopping}
				onOpenChange={setStopping}
				tone="danger"
				title={c.stopTitle}
				description={c.stopBody}
				confirmLabel={c.stop}
				isPending={source.isPending}
				onConfirm={() => source.mutate({ data: { credential_id: null } })}
			/>
		</div>
	);
}
