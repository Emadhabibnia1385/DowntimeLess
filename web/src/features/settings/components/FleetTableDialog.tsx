import { zodResolver } from "@hookform/resolvers/zod";
import {
	Button,
	CheckboxGroupField,
	EmptyState,
	FormRoot,
	Modal,
	MultiSelect,
	Notice,
	SelectField,
	StaticTable,
	SubmitButton,
	SwitchField,
	toast,
} from "@nyxon/nasim";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import type { ChannelOut, FleetTableOut } from "@/api/generated/model";
import {
	useTelegramGetFleetTable,
	useTelegramPreviewFleetTable,
	useTelegramPutFleetTable,
	useTelegramSendFleetTable,
} from "@/api/generated/telegram/telegram";
import { errorMessage } from "@/api/transport";
import { useCategories } from "@/features/categories";
import { Loadable } from "@/shared/Loadable";
import { useRefreshAll } from "@/shared/useRefreshAll";
import { formatDateTime, formatNumber, t } from "@/strings";

const T = t.fleetTable;
const COLUMN_LABEL: Record<string, string> = T.column;
const EVERY_LABEL: Record<string, string> = T.every;
const ERROR_LABEL: Record<string, string> = T.error;
const FORMAT_LABEL: Record<string, string> = T.format;
const LTR_COLUMNS = new Set(["ipv4", "ports", "agent_version"]);
const NO_CATEGORY = "0";

const schema = z.object({
	enabled: z.boolean(),
	categories: z.array(z.string()),
	columns: z.array(z.string()).min(1, { error: T.columnsRequired }),
	every_h: z.string(),
	edit_previous: z.boolean(),
});
type Values = z.infer<typeof schema>;

const toValues = (conf: FleetTableOut): Values => ({
	enabled: conf.enabled,
	categories: conf.categories.map(String),
	columns: conf.columns,
	every_h: String(conf.every_h),
	edit_previous: conf.edit_previous,
});

const toBody = (values: Values) => ({
	enabled: values.enabled,
	categories: values.categories.map(Number),
	columns: values.columns,
	every_h: Number(values.every_h),
	edit_previous: values.edit_previous,
});

// One channel's fleet table: what it shows, how often it is posted, a preview and «ارسال الان».
export function FleetTableDialog({
	channel,
	onClose,
}: {
	channel: ChannelOut | null;
	onClose: () => void;
}) {
	return (
		<Modal
			isOpen={channel !== null}
			onOpenChange={(open) => !open && onClose()}
			title={channel ? T.title(channel.name) : ""}
			description={T.hint}
			size="lg"
		>
			{channel ? <FleetTableLoader channelId={channel.id} /> : null}
		</Modal>
	);
}

function FleetTableLoader({ channelId }: { channelId: number }) {
	const conf = useTelegramGetFleetTable(channelId);
	return (
		<Loadable query={conf}>
			{(data) => <FleetTableForm channelId={channelId} conf={data} />}
		</Loadable>
	);
}

function FleetTableForm({ channelId, conf }: { channelId: number; conf: FleetTableOut }) {
	const refresh = useRefreshAll();
	const categories = useCategories();
	const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: toValues(conf) });
	const save = useTelegramPutFleetTable();
	const send = useTelegramSendFleetTable();
	const submit = async (values: Values) => {
		try {
			const saved = await save.mutateAsync({ channelId, data: toBody(values) });
			form.reset(toValues(saved));
			toast.success(t.common.saved);
			void refresh();
		} catch (error) {
			toast.danger(errorMessage(error));
		}
	};
	const sendNow = async () => {
		const ok = await form.trigger();
		if (!ok) return;
		try {
			// the post uses the saved choices, so what is on screen is saved first
			const saved = await save.mutateAsync({ channelId, data: toBody(form.getValues()) });
			form.reset(toValues(saved));
			const result = await send.mutateAsync({ channelId });
			if (result.status === "partial") toast.warning(T.partial);
			else toast.success(T.sent(formatNumber(result.messages)));
			void refresh();
		} catch (error) {
			toast.danger(errorMessage(error));
		}
	};
	const categoryOptions = [
		{ value: NO_CATEGORY, label: T.noCategory },
		...(categories.data ?? []).map((c) => ({ value: String(c.id), label: c.name })),
	];
	const columnOptions = conf.available_columns.map((id) => ({
		value: id,
		label: COLUMN_LABEL[id] ?? id,
	}));
	const scheduleOptions = conf.schedules.map((hours) => ({
		value: String(hours),
		label: EVERY_LABEL[String(hours)] ?? String(hours),
	}));
	const failure = save.error ?? send.error;
	return (
		<div className="flex flex-col gap-5">
			<FormRoot form={form} className="flex flex-col gap-4" onSubmit={submit}>
				<SwitchField name="enabled" label={T.enabled} description={T.enabledHint} />
				<SelectField name="every_h" label={T.schedule} options={scheduleOptions} />
				<MultiSelect
					name="categories"
					label={T.categories}
					description={T.categoriesHint}
					options={categoryOptions}
				/>
				<CheckboxGroupField
					name="columns"
					label={T.columns}
					options={columnOptions}
					className="grid grid-cols-2 gap-x-4 sm:grid-cols-3 [&>:not([data-slot=checkbox])]:col-span-full"
				/>
				<SwitchField name="edit_previous" label={T.editPrevious} description={T.editPreviousHint} />
				<Status conf={conf} />
				{failure ? (
					<Notice tone="danger" role="alert">
						{errorMessage(failure)}
					</Notice>
				) : null}
				<div className="flex flex-wrap gap-2">
					<SubmitButton>{T.save}</SubmitButton>
					<Button variant="secondary" isPending={send.isPending} onPress={() => void sendNow()}>
						{T.sendNow}
					</Button>
				</div>
			</FormRoot>
			<Preview channelId={channelId} control={form.control} />
		</div>
	);
}

function Status({ conf }: { conf: FleetTableOut }) {
	const lines = [
		conf.posted_at
			? `${T.lastPosted(formatDateTime(conf.posted_at))}${conf.format ? ` · ${FORMAT_LABEL[conf.format] ?? conf.format}` : ""}`
			: T.neverPosted,
	];
	if (conf.next_at) lines.push(T.nextPost(formatDateTime(conf.next_at)));
	return (
		<div className="flex flex-col gap-1 text-sm text-muted">
			{lines.map((line) => (
				<span key={line}>{line}</span>
			))}
			{conf.last_error ? (
				<Notice tone="warning">{ERROR_LABEL[conf.last_error] ?? conf.last_error}</Notice>
			) : null}
		</div>
	);
}

// The rows exactly as the master would post them, for the choices on screen (saved or not).
function Preview({
	channelId,
	control,
}: {
	channelId: number;
	control: ReturnType<typeof useForm<Values>>["control"];
}) {
	const columns = useWatch({ control, name: "columns" });
	const categories = useWatch({ control, name: "categories" });
	const preview = useTelegramPreviewFleetTable(
		channelId,
		{ columns: columns.join(","), categories: categories.join(",") },
		{ query: { enabled: columns.length > 0, placeholderData: (previous) => previous } },
	);
	if (!columns.length) return null;
	return (
		<section className="flex flex-col gap-2" aria-labelledby={`fleet-preview-${channelId}`}>
			<h3 id={`fleet-preview-${channelId}`} className="text-base font-bold">
				{T.preview}
			</h3>
			<Loadable query={preview} skeleton={null}>
				{(data) => (
					<>
						<p className="text-sm font-semibold">{data.title}</p>
						<p className="text-sm text-muted">
							{data.stamp}
							<br />
							{data.summary}
							{data.messages > 1 ? ` · ${T.messages(formatNumber(data.messages))}` : ""}
						</p>
						{data.rows.length ? (
							<StaticTable
								caption={T.previewLabel}
								className="min-w-[32rem]"
								columns={data.columns.map((id, index) => ({
									header: data.headers[index] ?? id,
									dir: LTR_COLUMNS.has(id) ? "ltr" : undefined,
								}))}
								rows={data.rows.map((row, index) => ({
									id: String(index),
									cells: row.map((value, cell) => (
										<span key={data.columns[cell]} className="whitespace-nowrap">
											{value}
										</span>
									)),
								}))}
							/>
						) : (
							<EmptyState title={T.previewEmpty} />
						)}
					</>
				)}
			</Loadable>
		</section>
	);
}
