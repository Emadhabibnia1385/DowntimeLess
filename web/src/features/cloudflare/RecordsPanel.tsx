import {
	Button,
	EmptyState,
	FilterChips,
	LtrText,
	Notice,
	Pager,
	SearchBox,
	StaticTable,
	StatusChip,
} from "@nyxon/nasim";
import { keepPreviousData } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import {
	useCloudflareDeleteRecord,
	useCloudflareRecords,
} from "@/api/generated/cloudflare/cloudflare";
import type { CfRecord, CfZone, CloudflareRecordsType } from "@/api/generated/model";
import { useServersList } from "@/api/generated/servers/servers";
import { displayName } from "@/features/servers";
import { AddIcon, EditIcon, TrashIcon } from "@/shared/icons";
import { Loadable } from "@/shared/Loadable";
import { formatNumber, t } from "@/strings";
import { ChangeDialog } from "./ChangeReview";
import type { Change } from "./useApply";
import { FILTERS, PROXIABLE, snapOf, ttlLabel } from "./lib";
import { RecordDialog } from "./RecordDialog";
import { useCloudflareRefresh } from "./useCloudflareRefresh";

const c = t.cloudflare;
const PER_PAGE = 25;
const SEARCH_WAIT_MS = 400;

function Actions({
	record,
	canEdit,
	onEdit,
	onDelete,
}: {
	record: CfRecord;
	canEdit: boolean;
	onEdit: () => void;
	onDelete: () => void;
}) {
	if (record.managed) return <StatusChip tone="info" label={c.managed} size="sm" />;
	if (!record.editable || !canEdit) return <span className="text-xs text-muted">{c.locked}</span>;
	return (
		<span className="flex gap-1">
			<Button
				size="sm"
				variant="secondary"
				onPress={onEdit}
				aria-label={`${c.edit} ${record.name}`}
			>
				<EditIcon aria-hidden />
				{c.edit}
			</Button>
			<Button
				size="sm"
				variant="danger-soft"
				onPress={onDelete}
				aria-label={`${c.delete} ${record.name}`}
			>
				<TrashIcon aria-hidden />
				{c.delete}
			</Button>
		</span>
	);
}

// One zone's records: search, type filter, pages; every change goes through a review.
export function RecordsPanel({ cid, zone }: { cid: number; zone: CfZone }) {
	const [draft, setDraft] = useState("");
	const [search, setSearch] = useState("");
	const [type, setType] = useState("");
	const [page, setPage] = useState(1);
	const [editing, setEditing] = useState<CfRecord | "new" | null>(null);
	const [change, setChange] = useState<Change | null>(null);
	const refresh = useCloudflareRefresh();
	const remove = useCloudflareDeleteRecord();
	const servers = useServersList();
	const names = new Map((servers.data ?? []).map((s) => [s.id, displayName(s)]));
	useEffect(() => {
		const timer = setTimeout(() => {
			setSearch(draft.trim());
			setPage(1);
		}, SEARCH_WAIT_MS);
		return () => clearTimeout(timer);
	}, [draft]);
	const records = useCloudflareRecords(
		cid,
		zone.id,
		{
			page,
			per_page: PER_PAGE,
			...(search ? { name: search } : {}),
			...(type ? { type: type as CloudflareRecordsType } : {}),
		},
		{ query: { placeholderData: keepPreviousData } },
	);
	const canEdit = zone.can_edit !== false;
	function askDelete(record: CfRecord) {
		const before = snapOf(record);
		setChange({
			kind: "delete",
			before,
			after: null,
			run: async () => {
				await remove.mutateAsync({
					cid,
					zoneId: zone.id,
					recordId: record.id,
					data: { expected: before },
				});
				refresh();
			},
		});
	}
	return (
		<div className="flex flex-col gap-4">
			{canEdit ? null : <Notice tone="warning">{c.readOnly}</Notice>}
			<div className="flex flex-wrap items-center gap-3">
				<div className="min-w-56 flex-1">
					<SearchBox
						label={c.search}
						placeholder={c.searchPlaceholder}
						value={draft}
						onChange={setDraft}
						onSubmit={(value) => {
							setSearch(value.trim());
							setPage(1);
						}}
					/>
				</div>
				<Button isDisabled={!canEdit} onPress={() => setEditing("new")}>
					<AddIcon aria-hidden />
					{c.add}
				</Button>
			</div>
			<FilterChips
				label={c.typeFilter}
				value={type}
				onChange={(value) => {
					setType(value);
					setPage(1);
				}}
				options={FILTERS.map((value) => ({ value, label: value || c.all }))}
			/>
			<Loadable query={records}>
				{(data) =>
					data.records.length === 0 ? (
						<EmptyState title={c.empty} description={c.emptyHint} />
					) : (
						<div className="flex flex-col gap-3">
							<p className="text-sm text-muted">{c.total(formatNumber(data.total))}</p>
							<StaticTable
								caption={c.recordsLabel}
								className="min-w-[52rem]"
								columns={[
									{ header: c.columns.name, dir: "ltr" },
									c.columns.type,
									{ header: c.columns.content, dir: "ltr" },
									c.columns.proxy,
									c.columns.ttl,
									c.columns.actions,
								]}
								rows={data.records.map((record) => ({
									id: record.id,
									cells: [
										<span key="n" className="flex flex-col items-start gap-1">
											<LtrText mono className="text-xs [overflow-wrap:anywhere]">
												{record.name}
											</LtrText>
											{record.server_id !== null ? (
												<StatusChip
													tone="success"
													label={c.server(names.get(record.server_id) ?? `#${record.server_id}`)}
													size="sm"
												/>
											) : null}
										</span>,
										<StatusChip key="t" tone="neutral" label={record.type} size="sm" />,
										<span key="c" className="flex max-w-80 flex-col items-start gap-1">
											<LtrText mono truncate className="text-xs">
												{record.content}
											</LtrText>
											{record.type === "MX" ? (
												<span className="text-xs text-muted">
													{c.change.fields.priority}: {formatNumber(record.priority ?? 0)}
												</span>
											) : null}
										</span>,
										PROXIABLE.has(record.type) ? (
											<StatusChip
												key="p"
												tone={record.proxied ? "success" : "neutral"}
												label={record.proxied ? c.proxied : c.direct}
												size="sm"
											/>
										) : (
											t.common.none
										),
										ttlLabel(record.ttl ?? 1),
										<Actions
											key="a"
											record={record}
											canEdit={canEdit}
											onEdit={() => setEditing(record)}
											onDelete={() => askDelete(record)}
										/>,
									],
								}))}
							/>
							<Pager
								page={data.page}
								pageCount={data.total_pages}
								isFetching={records.isFetching}
								onPrevious={() => setPage((p) => Math.max(1, p - 1))}
								onNext={() => setPage((p) => Math.min(data.total_pages, p + 1))}
							/>
						</div>
					)
				}
			</Loadable>
			<RecordDialog
				key={editing === null ? "closed" : editing === "new" ? "new" : editing.id}
				cid={cid}
				zone={zone}
				record={editing === "new" ? null : editing}
				isOpen={editing !== null}
				onClose={() => setEditing(null)}
				onChanged={refresh}
			/>
			<ChangeDialog
				key={change ? JSON.stringify([change.kind, change.before]) : "none"}
				change={change}
				onClose={() => setChange(null)}
			/>
		</div>
	);
}
