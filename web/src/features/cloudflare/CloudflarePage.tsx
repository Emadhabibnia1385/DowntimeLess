import {
	EmptyState,
	LinkButton,
	PageHeader,
	SectionCard,
	SelectField,
	StatusChip,
} from "@nyxon/nasim";
import { useState } from "react";
import { useCloudflareZones } from "@/api/generated/cloudflare/cloudflare";
import { useCredentialsList } from "@/api/generated/credentials/credentials";
import type { CfZone, CredentialOut } from "@/api/generated/model";
import { useRole } from "@/features/auth";
import { Loadable } from "@/shared/Loadable";
import { useDocumentTitle } from "@/shared/useDocumentTitle";
import { formatNumber, t } from "@/strings";
import { LogPanel } from "./LogPanel";
import { RecordsPanel } from "./RecordsPanel";

const c = t.cloudflare;
const TESTS: Record<string, string> = c.tests;

// Owner only: the master refuses everyone else, so the page does not even ask.
export function CloudflarePage() {
	useDocumentTitle(c.title);
	const role = useRole();
	if (role !== "owner")
		return <EmptyState as="h1" title={c.ownerOnlyTitle} description={c.ownerOnly} />;
	return <Shell />;
}

function Shell() {
	const credentials = useCredentialsList();
	return (
		<div className="flex flex-col gap-6">
			<PageHeader title={c.title} description={c.subtitle} />
			<Loadable query={credentials}>
				{(rows) => {
					const tokens = rows.filter((row) => row.kind === "cloudflare");
					return tokens.length === 0 ? (
						<EmptyState
							title={c.noToken}
							description={c.noTokenHint}
							action={<LinkButton href="/automation">{c.openKeys}</LinkButton>}
						/>
					) : (
						<Dashboard tokens={tokens} />
					);
				}}
			</Loadable>
			<SectionCard title={c.log.title}>
				<LogPanel />
			</SectionCard>
		</div>
	);
}

function Dashboard({ tokens }: { tokens: readonly CredentialOut[] }) {
	const [cid, setCid] = useState(tokens[0].id);
	const [zoneId, setZoneId] = useState<string | null>(null);
	const token = tokens.find((row) => row.id === cid) ?? tokens[0];
	const zones = useCloudflareZones(token.id);
	return (
		<>
			<SectionCard
				title={c.zonesTitle}
				actions={
					token.status ? (
						<StatusChip
							tone={token.status === "ok" ? "success" : "danger"}
							label={TESTS[token.status] ?? c.tests.failed}
							size="sm"
						/>
					) : undefined
				}
			>
				<div className="grid gap-4 md:grid-cols-2">
					<SelectField
						label={c.account}
						value={String(token.id)}
						options={tokens.map((row) => ({ value: String(row.id), label: row.label }))}
						onChange={(value) => {
							setCid(Number(value));
							setZoneId(null);
						}}
					/>
					<Loadable query={zones} skeleton={null}>
						{(list) =>
							list.length === 0 ? (
								<EmptyState title={c.zonesEmpty} description={c.zonesEmptyHint} />
							) : (
								<SelectField
									label={c.zone}
									description={c.zoneCount(formatNumber(list.length))}
									value={zoneId ?? list[0].id}
									options={list.map((zone) => ({ value: zone.id, label: zone.name }))}
									onChange={(value) => value && setZoneId(value)}
								/>
							)
						}
					</Loadable>
				</div>
			</SectionCard>
			{zones.data && zones.data.length > 0 ? (
				<Records cid={token.id} zone={zones.data.find((z) => z.id === zoneId) ?? zones.data[0]} />
			) : null}
		</>
	);
}

function Records({ cid, zone }: { cid: number; zone: CfZone }) {
	return (
		<SectionCard title={c.recordsTitle} description={zone.name}>
			<RecordsPanel key={`${cid}:${zone.id}`} cid={cid} zone={zone} />
		</SectionCard>
	);
}
