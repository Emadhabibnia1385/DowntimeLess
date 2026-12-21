import { Button, LtrText, Modal, Notice, StaticTable, StatusChip } from "@nyxon/nasim";
import { errorMessage } from "@/api/transport";
import { t } from "@/strings";
import { diff, type Snap } from "./lib";
import { type Change, type ChangeKind, useApply } from "./useApply";

const c = t.cloudflare.change;

const TITLES: Record<ChangeKind, string> = {
	create: c.create,
	update: c.update,
	delete: c.delete,
	rollback: c.rollback,
};
const CONFIRMS: Record<ChangeKind, string> = {
	create: c.confirmCreate,
	update: c.confirmUpdate,
	delete: c.confirmDelete,
	rollback: c.confirmRollback,
};

const value = (text: string | null) =>
	text === null ? (
		<span className="text-muted">{c.absent}</span>
	) : (
		<LtrText className="[overflow-wrap:anywhere]">{text}</LtrText>
	);

// The record before and after, field by field; a change carries a word, not only a colour.
export function ChangeTable({ before, after }: { before: Snap | null; after: Snap | null }) {
	return (
		<StaticTable
			caption={c.tableLabel}
			columns={[c.field, c.before, c.after]}
			rows={diff(before, after).map((row) => ({
				id: row.field,
				cells: [
					<span key="f" className="flex flex-col items-start gap-1">
						{row.field}
						{row.changed ? <StatusChip tone="warning" label={c.changed} size="sm" /> : null}
					</span>,
					value(row.before),
					<span key="a" className={row.changed ? "font-semibold" : undefined}>
						{value(row.after)}
					</span>,
				],
			}))}
		/>
	);
}

export function ReviewBody({ change, error }: { change: Change; error: unknown }) {
	return (
		<div className="flex flex-col gap-4">
			<p className="text-sm leading-7 text-muted">
				{change.kind === "delete" ? c.deleteNote : c.note}
			</p>
			<ChangeTable before={change.before} after={change.after} />
			{error ? (
				<Notice tone="danger" role="alert">
					{errorMessage(error)}
				</Notice>
			) : null}
		</div>
	);
}

export function ConfirmButton({
	change,
	busy,
	onPress,
}: {
	change: Change;
	busy: boolean;
	onPress: () => void;
}) {
	return (
		<Button
			variant={change.kind === "delete" ? "danger" : "primary"}
			isPending={busy}
			onPress={onPress}
		>
			{CONFIRMS[change.kind]}
		</Button>
	);
}

// A delete or a rollback: nothing to fill in, only the review and the confirm.
export function ChangeDialog({ change, onClose }: { change: Change | null; onClose: () => void }) {
	const { busy, error, apply } = useApply(change, onClose);
	return (
		<Modal
			isOpen={change !== null}
			onOpenChange={(open) => !open && onClose()}
			isBusy={busy}
			isDismissable={false}
			size="lg"
			title={change ? TITLES[change.kind] : ""}
			footer={
				change ? (
					<>
						<Button variant="secondary" isDisabled={busy} onPress={onClose}>
							{c.cancel}
						</Button>
						<ConfirmButton change={change} busy={busy} onPress={() => void apply()} />
					</>
				) : undefined
			}
		>
			{change ? <ReviewBody change={change} error={error} /> : null}
		</Modal>
	);
}
