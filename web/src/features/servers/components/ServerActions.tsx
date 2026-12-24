import { Button, ConfirmDialog, Modal, toast } from "@nyxon/nasim";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import type { ServerOut } from "@/api/generated/model";
import { useServersDelete, useServersUpdate } from "@/api/generated/servers/servers";
import { errorMessage } from "@/api/transport";
import { EditIcon, TrashIcon } from "@/shared/icons";
import { useRefreshAll } from "@/shared/useRefreshAll";
import { t } from "@/strings";
import { categoryValue, toServerPatch } from "../lib/category";
import { ServerForm, type ServerFormValues } from "./ServerForm";

const ROLES = ["exit", "relay", "panel", "panel_only", "other"];

// Edit and delete for one server, shown in the page header.
export function ServerActions({ server }: { server: ServerOut }) {
	const refresh = useRefreshAll();
	const navigate = useNavigate();
	const [editing, setEditing] = useState(false);
	const [deleting, setDeleting] = useState(false);
	const update = useServersUpdate({
		mutation: {
			onSuccess: () => {
				toast.success(t.common.saved);
				void refresh();
				setEditing(false);
			},
		},
	});
	const remove = useServersDelete({
		mutation: {
			onSuccess: () => {
				void refresh();
				void navigate({ to: "/servers", replace: true });
			},
			onError: (error) => {
				setDeleting(false);
				toast.danger(errorMessage(error));
			},
		},
	});
	const defaults: ServerFormValues = {
		name: server.name,
		alias: server.alias,
		category: categoryValue(server.category_id),
		quota_gb: server.quota_gb ?? undefined,
		quota_reset_day: server.quota_reset_day ?? undefined,
		count_upload: server.count_upload !== false,
		agent_managed: server.agent_managed !== false,
		datapath_on: server.datapath_on === true,
		ports: (server.ports ?? "").split(",").filter(Boolean).join(", "),
		note: server.note ?? "",
		role: (ROLES.includes(server.role) ? server.role : "other") as ServerFormValues["role"],
	};
	return (
		<>
			<Button variant="secondary" onPress={() => setEditing(true)}>
				<EditIcon aria-hidden />
				{t.common.edit}
			</Button>
			<Button variant="danger-soft" onPress={() => setDeleting(true)}>
				<TrashIcon aria-hidden />
				{t.common.delete}
			</Button>
			<Modal isOpen={editing} onOpenChange={setEditing} title={t.server.editTitle}>
				<ServerForm
					defaults={defaults}
					submitLabel={t.common.save}
					withQuota
					serverId={server.id}
					error={update.error}
					onSubmit={(values) => update.mutate({ serverId: server.id, data: toServerPatch(values) })}
				/>
			</Modal>
			<ConfirmDialog
				isOpen={deleting}
				onOpenChange={setDeleting}
				tone="danger"
				title={t.server.deleteTitle}
				description={t.server.deleteBody}
				confirmLabel={t.server.danger}
				isPending={remove.isPending}
				onConfirm={() => remove.mutate({ serverId: server.id })}
			/>
		</>
	);
}
