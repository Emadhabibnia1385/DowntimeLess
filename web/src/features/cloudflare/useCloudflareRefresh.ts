import { useQueryClient } from "@tanstack/react-query";

/** After a write: the records and the log of the dashboard, nothing else. */
export function useCloudflareRefresh() {
	const queryClient = useQueryClient();
	return () =>
		void queryClient.invalidateQueries({
			predicate: (query) => String(query.queryKey[0]).startsWith("/api/v1/cloudflare/"),
		});
}
