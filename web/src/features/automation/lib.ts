import type { RuleOut } from "@/api/generated/model";
import { t } from "@/strings";

const c = t.automation;
export type Tone = "success" | "warning" | "danger" | "info" | "neutral";

const TONES: Record<string, Tone> = {
	ready: "success",
	restored: "success",
	released: "neutral",
	unconfirmed: "neutral",
	verifying: "info",
	stabilizing: "info",
	waiting: "info",
	would_remove: "info",
	would_redirect: "info",
	approval: "warning",
	removed: "warning",
	redirected: "warning",
	no_backup: "warning",
	failed: "danger",
	conflict: "danger",
	flapping: "danger",
	write_failed: "danger",
	ip_changed: "danger",
	cloud_error: "danger",
	key_error: "danger",
};
const STATES: Record<string, string> = c.state;
const CODES: Record<string, string> = c.codes;

/** The state of one rule in words and a tone: never colour alone. */
export function ruleState(rule: RuleOut): { key: string; tone: Tone; label: string } {
	if (!rule.enabled) return { key: "paused", tone: "neutral", label: c.state.paused };
	const key = (rule.kind === "dns" ? rule.status : rule.phase) || "ready";
	return { key, tone: TONES[key] ?? "neutral", label: STATES[key] ?? t.common.unknown };
}

/** An event signature ("restart_failed, disk") as one readable line. */
export function describeCodes(signature: string): string {
	if (!signature || signature === "resolved") return c.codes.resolved;
	return signature
		.split(", ")
		.map((code) => CODES[code.split(":")[0]] ?? c.codes.other)
		.join("، ");
}

/** Everything the page offers on a rule depends on what the engine is doing with it now. */
export function ruleFlags(rule: RuleOut) {
	return {
		canAck:
			rule.enabled && !rule.acked && (rule.pending || (!!rule.last && rule.last !== "resolved")),
		canRestore: rule.kind === "dns" && rule.protected,
		canRemove: !rule.protected,
		canSwitch: !rule.protected,
	};
}

export const COOLDOWNS = ["300", "900", "3600", "21600", "86400"] as const;
