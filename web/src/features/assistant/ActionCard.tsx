import { Button, ConfirmDialog, StatusChip, toast } from "@nyxon/nasim";
import { useState } from "react";
import { useAiDecideAction } from "@/api/generated/ai/ai";
import type { ActionOut } from "@/api/generated/model";
import { errorMessage } from "@/api/transport";
import { useRefreshAll } from "@/shared/useRefreshAll";
import { formatDateTime, t } from "@/strings";

const c = t.assistant;
const TONES: Record<
  string,
  "warning" | "success" | "danger" | "neutral" | "info"
> = {
  pending: "warning",
  queued: "info",
  done: "success",
  failed: "danger",
  rejected: "neutral",
  expired: "neutral",
  refused: "neutral",
};
const KINDS: Record<string, string> = c.kinds;
const STATES: Record<string, string> = c.actionStates;

// The change runs from the stored proposal only: this card sends nothing but yes or no.
export function ActionCard({
  action,
  canDecide,
}: {
  action: ActionOut;
  canDecide: boolean;
}) {
  const refresh = useRefreshAll();
  const [asking, setAsking] = useState(false);
  const decide = useAiDecideAction({
    mutation: {
      onSuccess: (done) => {
        toast.success(done.status === "rejected" ? c.rejected : c.approved);
        setAsking(false);
        void refresh();
      },
      onError: (e) => {
        toast.danger(errorMessage(e));
        setAsking(false);
        void refresh();
      },
    },
  });
  const unit =
    typeof action.args.unit === "string"
      ? action.args.unit
      : typeof action.args.name === "string"
        ? action.args.name
        : "";
  const pending = action.status === "pending";
  return (
    <li className="flex flex-col gap-3 rounded-2xl border border-border bg-surface p-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-medium">{KINDS[action.kind] ?? action.kind}</span>
        <span className="text-sm text-muted">
          <bdi>{action.server_name}</bdi>
          {unit ? (
            <>
              {" · "}
              <bdi dir="ltr">{unit}</bdi>
            </>
          ) : null}
        </span>
        <StatusChip
          size="sm"
          tone={TONES[action.status] ?? "neutral"}
          label={STATES[action.status] ?? action.status}
        />
        {action.auto ? (
          <StatusChip size="sm" tone="neutral" label={c.auto} />
        ) : null}
      </div>
      <dl className="grid gap-1 text-sm leading-7">
        <div>
          <dt className="inline text-muted">{c.reason}: </dt>
          <dd className="inline" dir="auto">
            {action.reason}
          </dd>
        </div>
        <div>
          <dt className="inline text-muted">{c.rollback}: </dt>
          <dd className="inline" dir="auto">
            {action.rollback}
          </dd>
        </div>
        {action.result ? (
          <div>
            <dt className="inline text-muted">{c.result}: </dt>
            <dd
              className="inline whitespace-pre-wrap [overflow-wrap:anywhere]"
              dir="auto"
            >
              {action.result}
            </dd>
          </div>
        ) : null}
      </dl>
      <p className="text-xs text-muted">
        {formatDateTime(action.decided_at ?? action.created)}
      </p>
      {pending && canDecide ? (
        <div className="flex flex-wrap gap-2">
          <Button onPress={() => setAsking(true)} isDisabled={decide.isPending}>
            {c.approve}
          </Button>
          <Button
            variant="secondary"
            isPending={decide.isPending && !asking}
            onPress={() =>
              decide.mutate({ aid: action.id, data: { approve: false } })
            }
          >
            {c.reject}
          </Button>
        </div>
      ) : null}
      <ConfirmDialog
        isOpen={asking}
        onOpenChange={setAsking}
        title={c.approveTitle}
        description={c.approveBody}
        impact={
          (KINDS[action.kind] ?? action.kind) + " · " + action.server_name
        }
        confirmLabel={c.approve}
        isPending={decide.isPending}
        onConfirm={() =>
          decide.mutateAsync({ aid: action.id, data: { approve: true } })
        }
      />
    </li>
  );
}
