import { useBgpMap } from "@/api/generated/bgp/bgp";

/** The relay-to-foreign map, refreshed every 30 seconds like the agents report. */
export function useBgp() {
	return useBgpMap({ query: { refetchInterval: 30_000 } });
}
