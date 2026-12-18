import type { UptimeOut } from "@/api/generated/model";

const latency = { samples: 0 };

/** A server that has reported nothing yet: every block says "no data" and nothing is invented. */
export const noUptime: UptimeOut = {
	server_id: 1,
	range: "24h",
	status: "online",
	bucket_s: 1800,
	since: 0,
	until: 86_400,
	heartbeat: {
		availability_pct: null,
		buckets: [],
		down_s: 0,
		last_seen: null,
		longest_outage_s: 0,
		observed_s: 0,
		outages: 0,
		recent_outages: [],
		samples: 0,
		streak_full: false,
		streak_kind: "up",
		streak_s: 0,
	},
	service: {
		availability_pct: null,
		available: false,
		buckets: [],
		complete: false,
		covered_s: 0,
		latency,
		points: [],
		retention_s: 172_800,
		samples: 0,
	},
	ping: {
		available: false,
		complete: false,
		covered_s: 0,
		latency,
		loss_pct: null,
		points: [],
		retention_s: 604_800,
	},
	incidents: [],
};
