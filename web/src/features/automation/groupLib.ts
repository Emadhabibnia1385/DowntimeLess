import type { Tone } from "./lib";

const STATE_TONES: Record<string, Tone> = {
	ready: "success",
	main_down: "warning",
	switched: "warning",
	returning: "info",
	verifying: "info",
	no_backup: "danger",
	conflict: "danger",
	flapping: "danger",
	write_failed: "danger",
	cloud_error: "danger",
	key_error: "danger",
	paused: "neutral",
};

export const stateTone = (status: string): Tone => STATE_TONES[status] ?? "neutral";

export const healthTone = (health: string): Tone =>
	health === "up" ? "success" : health === "down" ? "danger" : "neutral";

export const edgeTone = (state: string): Tone =>
	state === "ok"
		? "success"
		: state === "degraded"
			? "warning"
			: state === "broken" || state === "down"
				? "danger"
				: "neutral";

export const dataTone = (state: string): Tone =>
	state === "good"
		? "success"
		: state === "weak"
			? "warning"
			: state === "bad"
				? "danger"
				: "neutral";
