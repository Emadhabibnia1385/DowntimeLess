import { ArrowDownIcon, ArrowUpIcon } from "@/shared/icons";
import { t } from "@/strings";
import { rate } from "../lib/figures";

// Download and upload on one line, their sum under it, so the column stays narrow.
export function TrafficCell({
	rx,
	tx,
}: {
	rx: number | null | undefined;
	tx: number | null | undefined;
}) {
	if (rx == null && tx == null) return t.common.none;
	return (
		<div className="flex flex-col items-center gap-0.5 whitespace-nowrap leading-tight">
			<div className="flex items-center justify-center gap-2">
				<span title={t.servers.download} className="inline-flex items-center gap-0.5">
					<ArrowDownIcon aria-hidden className="size-3.5 text-muted" />
					{rate(rx)}
				</span>
				<span title={t.servers.upload} className="inline-flex items-center gap-0.5">
					<ArrowUpIcon aria-hidden className="size-3.5 text-muted" />
					{rate(tx)}
				</span>
			</div>
			<span className="inline-flex items-center gap-1 font-semibold">
				<span aria-hidden>=</span>
				{rate((rx ?? 0) + (tx ?? 0))}
			</span>
		</div>
	);
}
