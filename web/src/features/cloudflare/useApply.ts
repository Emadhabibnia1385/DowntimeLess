import { toast } from "@nyxon/nasim";
import { useState } from "react";
import { t } from "@/strings";
import type { Snap } from "./lib";

export type ChangeKind = "create" | "update" | "delete" | "rollback";

export type Change = {
	kind: ChangeKind;
	before: Snap | null;
	after: Snap | null;
	run: () => Promise<unknown>;
};

/** The confirm step of every write; an error (Cloudflare or a guard refused) keeps it open. */
export function useApply(change: Change | null, onDone: () => void) {
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<unknown>(null);
	async function apply() {
		if (!change) return;
		setBusy(true);
		setError(null);
		try {
			await change.run();
			toast.success(t.cloudflare.change.done[change.kind]);
			onDone();
		} catch (failure) {
			setError(failure);
		} finally {
			setBusy(false);
		}
	}
	return { busy, error, apply, reset: () => setError(null) };
}
