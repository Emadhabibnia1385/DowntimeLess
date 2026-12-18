import { useId } from "react";
import { formatPercent, t } from "@/strings";
import type { BarState } from "./lib";
import { statesOf } from "./lib";

const FILL: Record<BarState, string> = {
	up: "fill-accent",
	degraded: "fill-warning",
	down: "fill-danger",
	nodata: "fill-muted/25",
};
const SWATCH: Record<BarState, string> = {
	up: "bg-accent",
	degraded: "bg-warning",
	down: "bg-danger",
	nodata: "bg-muted/25",
};
const WORDS: Record<BarState, string> = {
	up: t.uptime.barUp,
	degraded: t.uptime.barDegraded,
	down: t.uptime.barDown,
	nodata: t.uptime.barNone,
};
const STEP = 3;

// One bar per bucket, oldest first; the figure beside it says the same in words.
export function UptimeBars({
	states,
	label,
	height = "h-8",
}: {
	states: readonly BarState[];
	label: string;
	height?: string;
}) {
	const titleId = useId();
	return (
		<svg
			aria-labelledby={titleId}
			viewBox={`0 0 ${Math.max(states.length, 1) * STEP - 1} 10`}
			preserveAspectRatio="none"
			className={`block ${height} w-full`}
		>
			<title id={titleId}>{label}</title>
			{states.map((state, i) => (
				<rect key={i} x={i * STEP} width={STEP - 1} height={10} rx={0.4} className={FILL[state]}>
					<title>{WORDS[state]}</title>
				</rect>
			))}
		</svg>
	);
}

export function UptimeLegend() {
	return (
		<ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
			{(["up", "degraded", "down", "nodata"] as const).map((state) => (
				<li key={state} className="flex items-center gap-1.5">
					<span aria-hidden className={`size-2.5 rounded-sm ${SWATCH[state]}`} />
					{WORDS[state]}
				</li>
			))}
		</ul>
	);
}

// A server in a list: its day as bars and the figure in words beside them.
export function FleetBars({
	row,
	name,
}: {
	row?: { availability_pct?: number | null; bars: string };
	name: string;
}) {
	if (!row) return <span className="text-muted">{t.common.none}</span>;
	const pct = row.availability_pct;
	const figure = pct == null ? t.uptime.noData : formatPercent(pct);
	return (
		<div className="flex min-w-36 flex-col gap-1">
			<UptimeBars
				height="h-4"
				states={statesOf(row.bars)}
				label={t.uptime.barsLabel(name) + " " + figure}
			/>
			<span className="text-xs text-muted">{figure}</span>
		</div>
	);
}
