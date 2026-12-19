import { useMemo, useRef, useState } from "react";
import type { BgpMap, BgpNode } from "@/api/generated/model";
import { useElementBox } from "@/shared/charts/useElementWidth";
import { flagOf, formatNumber, t } from "@/strings";
import { type Box, computeLayout, HEAD_H, reachable, ROW_H } from "../lib/layout";
import { EDGE_TEXT } from "../lib/tones";
import { ServerChip } from "./chips";

const c = t.bgp;
const STATES = ["ok", "degraded", "broken", "down", "unknown"] as const;
const NODE = "absolute rounded-xl border bg-card text-start transition-opacity";

function frame(box: Box) {
	return { left: box.x, top: box.y, width: box.w, height: box.h };
}

function Legend() {
	return (
		<ul aria-label={c.legend} className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
			{STATES.map((state) => (
				<li key={state} className={`flex items-center gap-2 ${EDGE_TEXT[state]}`}>
					<span
						aria-hidden
						className={`w-6 border-t-2 border-current ${state === "unknown" ? "border-dashed" : ""}`}
					/>
					<span className="text-muted">{c.state[state]}</span>
				</li>
			))}
		</ul>
	);
}

// Iran on the reading-start side, foreign on the other; boxes are HTML, lines one SVG behind.
export function TopologyDiagram({ map }: { map: BgpMap }) {
	const ref = useRef<HTMLElement>(null);
	const { width, rtl } = useElementBox(ref);
	const [picked, setPicked] = useState<string | null>(null);
	const layout = useMemo(() => computeLayout(map, width, rtl), [map, width, rtl]);
	const lit = reachable(map, picked);
	const relays = new Map(map.relays.map((node) => [node.id, node]));
	const exits = new Map(map.exits.map((node) => [node.id, node]));
	const toggle = (key: string) => setPicked((now) => (now === key ? null : key));
	const fade = (key: string) => (lit && !lit.has(key) ? "opacity-40" : "");
	const edgeLit = (relayId: number, exitId: number) =>
		picked === null || picked === `r:${relayId}` || picked === `e:${exitId}`;
	return (
		<div className="flex flex-col gap-3">
			<div className="flex justify-between gap-4 text-sm font-semibold">
				<span>
					<span aria-hidden>{flagOf("IR")}</span> {c.iranSide}
				</span>
				<span>{c.foreignSide}</span>
			</div>
			<div className="overflow-x-auto">
				<figure
					ref={ref}
					aria-label={c.mapLabel}
					className="relative m-0 min-w-[32rem]"
					style={{ height: layout.height }}
				>
					<svg
						aria-hidden
						width={width}
						height={layout.height}
						className="pointer-events-none absolute inset-0"
					>
						{layout.links.map((link) => (
							<path
								key={link.key}
								d={link.d}
								fill="none"
								stroke="currentColor"
								strokeWidth={2}
								strokeLinecap="round"
								strokeDasharray={link.state === "unknown" ? "5 5" : undefined}
								opacity={edgeLit(link.relayId, link.exitId) ? 1 : 0.12}
								className={`${EDGE_TEXT[link.state]} transition-opacity`}
							/>
						))}
					</svg>
					{layout.relays.map((box) => {
						const relay = relays.get(box.id);
						if (!relay) return null;
						const key = `r:${relay.id}`;
						return (
							<button
								key={key}
								type="button"
								aria-pressed={picked === key}
								onClick={() => toggle(key)}
								style={frame(box)}
								className={`${NODE} flex flex-col justify-center gap-1 px-3 ${picked === key ? "border-accent" : "border-border"} ${fade(key)}`}
							>
								<span className="flex items-center justify-between gap-2">
									<span className="truncate text-sm font-semibold">
										<span aria-hidden>{flagOf(relay.country ?? "IR")}</span> {relay.name}
									</span>
									<ServerChip status={relay.status} />
								</span>
								<span dir="ltr" className="self-start truncate font-mono text-xs text-muted">
									{relay.public_ip ?? t.common.none}
								</span>
							</button>
						);
					})}
					{layout.exits.map((box) => {
						const exit = exits.get(box.id);
						if (!exit) return null;
						const key = `e:${exit.id}`;
						return (
							<button
								key={key}
								type="button"
								aria-pressed={picked === key}
								onClick={() => toggle(key)}
								style={frame(box)}
								className={`${NODE} flex flex-col overflow-hidden ${picked === key ? "border-accent" : "border-border"} ${fade(key)}`}
							>
								<span
									className="flex shrink-0 items-center justify-between gap-2 px-3"
									style={{ height: HEAD_H }}
								>
									<span className="truncate text-sm font-semibold">
										<span aria-hidden>{flagOf(exit.country)}</span> {exit.name}
									</span>
									<ServerChip status={exit.status} />
								</span>
								<AddressRows exit={exit} />
							</button>
						);
					})}
				</figure>
			</div>
			<Legend />
			<p className="text-xs text-muted">{c.mapHint}</p>
		</div>
	);
}

function AddressRows({ exit }: { exit: BgpNode }) {
	if (exit.ips.length === 0) {
		return (
			<span
				className="flex items-center border-t border-border px-3 text-xs text-muted"
				style={{ height: ROW_H }}
			>
				{c.noAddress}
			</span>
		);
	}
	return exit.ips.map((entry) => (
		<span
			key={entry.ip}
			className="flex shrink-0 items-center justify-between gap-2 border-t border-border px-3 text-xs"
			style={{ height: ROW_H }}
		>
			<span dir="ltr" className="truncate font-mono">
				{entry.ip}
			</span>
			<span className="shrink-0 text-muted">
				{entry.kind === "extra" && entry.label
					? entry.label
					: entry.peer_ids.length > 0
						? c.relaysUnder(formatNumber(entry.peer_ids.length))
						: c.unusedAddress}
			</span>
		</span>
	));
}
