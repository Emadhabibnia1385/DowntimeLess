import type { Issue } from "@/api/generated/model";
import { type Fix, fixOf } from "../fixes/lib";
import { formatDecimal, formatDuration, formatNumber, formatPercent, t } from "@/strings";

export type Severity = "critical" | "warning" | "info";
export type GroupItem = {
	id: string;
	serverId: number | null;
	serverName: string;
	to: "server" | null;
	value: string;
	/** How many times this problem was active in the last 24 hours. */
	recent: number;
	/** The one-click fix this alert offers on its server, if any. */
	fix: Fix | null;
};
export type IssueGroup = {
	family: string;
	title: string;
	severity: Severity;
	suggestion: string;
	items: GroupItem[];
};

const RANK: Record<Severity, number> = { critical: 0, warning: 1, info: 2 };
const PERCENT_KEYS = [
	"steal_pct",
	"cpu_pct",
	"ram_pct",
	"disk_pct",
	"retrans_pct",
	"conntrack_pct",
	"inode_pct",
];
const list = (value: unknown): string => (Array.isArray(value) ? value.map(String).join(", ") : "");

/** "ping:1.2.3.4" and "offline" both name a family of problems: the part before any colon. */
export const familyOf = (code: string): string => code.split(":")[0];

const num = (value: unknown): number | null => (typeof value === "number" ? value : null);

/** What to show beside a server: the measured level, the units, the days left. */
export function valueOf(issue: Issue): string {
	const e = issue.evidence as Record<string, unknown>;
	const family = familyOf(issue.code);
	for (const key of PERCENT_KEYS) {
		const v = num(e[key]);
		if (v !== null) return formatPercent(v);
	}
	if (family === "ping") {
		const loss = num(e.loss_pct);
		const relays = Array.isArray(e.relays) ? e.relays.length : 0;
		const by = relays ? ` (${t.issues.values.relays(formatNumber(relays))})` : "";
		return loss === null ? by.trim() : formatPercent(loss) + by;
	}
	if (family === "drift_ipset" || family === "drift_dnat") {
		const live = num(e.live);
		const file = num(e.file);
		if (live !== null && file !== null)
			return t.issues.values.liveVsFile(formatNumber(live), formatNumber(file));
	}
	if (family === "drift_sysctl" && Array.isArray(e.keys)) return list(e.keys);
	if (family === "path_quality_low") {
		const mb = num(e.mb_per_conn);
		const peer = typeof e.relay === "string" ? e.relay : typeof e.peer === "string" ? e.peer : "";
		if (mb !== null) return t.issues.values.perConn(formatDecimal(mb, 2), peer);
	}
	if (Array.isArray(e.units)) return e.units.join(", ");
	for (const key of ["ports", "containers"]) {
		if (Array.isArray(e[key])) return list(e[key]);
	}
	if (family === "conntrack_limits_reset") {
		const max = num(e.conntrack_max);
		return max === null ? "" : formatNumber(max);
	}
	if (family === "journal_big") {
		const mb = num(e.journal_mb);
		return mb === null ? "" : t.issues.values.mb(formatNumber(mb));
	}
	if (family === "offline") {
		const ago = num(e.last_seen_s_ago);
		return ago === null ? "" : t.issues.values.ago(formatDuration(ago));
	}
	if (family === "quota") {
		const days = num(e.days_left);
		return days === null ? "" : t.issues.values.days(formatNumber(days));
	}
	if (family === "ip_changed") return typeof e.new_ip === "string" ? e.new_ip : "";
	return "";
}

/** One group per kind of problem, worst first, the biggest group first within a severity. */
export function groupIssues(issues: readonly Issue[]): IssueGroup[] {
	const groups = new Map<string, IssueGroup>();
	for (const issue of issues) {
		const family = familyOf(issue.code);
		const severity = (issue.severity in RANK ? issue.severity : "info") as Severity;
		const known = (t.issues.groups as Record<string, string>)[family];
		let group = groups.get(family);
		if (!group) {
			group = {
				family,
				title: known ?? issue.title,
				severity,
				suggestion: issue.suggestion,
				items: [],
			};
			groups.set(family, group);
		}
		if (RANK[severity] < RANK[group.severity]) group.severity = severity;
		group.items.push({
			id: issue.id,
			serverId: issue.server_id ?? null,
			serverName: issue.server_name ?? "",
			to: issue.server_id == null ? null : "server",
			value: valueOf(issue),
			recent: issue.recent_24h ?? 0,
			fix: fixOf(issue),
		});
	}
	return [...groups.values()].sort(
		(a, b) => RANK[a.severity] - RANK[b.severity] || b.items.length - a.items.length,
	);
}
