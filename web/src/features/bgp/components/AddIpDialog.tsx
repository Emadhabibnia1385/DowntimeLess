import { zodResolver } from "@hookform/resolvers/zod";
import { FormRoot, Modal, Notice, SelectField, SubmitButton, TextField, toast } from "@nyxon/nasim";
import { useQueryClient } from "@tanstack/react-query";
import { type Resolver, useForm } from "react-hook-form";
import { z } from "zod";
import { getBgpMapQueryKey, useBgpAddIp } from "@/api/generated/bgp/bgp";
import type { BgpNode } from "@/api/generated/model";
import { errorMessage } from "@/api/transport";
import { t } from "@/strings";

const c = t.bgp.dialog;
const ADDRESS = /^[0-9a-fA-F:.]{3,45}$/;
const schema = z.object({
	server: z.string().min(1, { error: c.serverRequired }),
	ip: z.string().trim().regex(ADDRESS, { error: c.ipInvalid }),
	label: z.string().trim().max(40),
});
type Values = z.input<typeof schema>;

export type AddIpTarget = { serverId?: number; ip?: string };

// One more address for a foreign server, so its DNAT targets, peers and DNS records map to it.
export function AddIpDialog({
	target,
	servers,
	onClose,
}: {
	target: AddIpTarget | null;
	servers: readonly BgpNode[];
	onClose: () => void;
}) {
	const queryClient = useQueryClient();
	const form = useForm<Values>({
		resolver: zodResolver(schema) as Resolver<Values>,
		values: {
			server: target?.serverId === undefined ? "" : String(target.serverId),
			ip: target?.ip ?? "",
			label: "",
		},
	});
	const add = useBgpAddIp({
		mutation: {
			onSuccess: () => {
				toast.success(c.added);
				void queryClient.invalidateQueries({ queryKey: getBgpMapQueryKey() });
				close();
			},
		},
	});
	function close() {
		add.reset();
		onClose();
	}
	return (
		<Modal
			isOpen={target !== null}
			onOpenChange={(open) => !open && close()}
			title={c.title}
			isBusy={add.isPending}
		>
			<FormRoot
				form={form}
				className="flex flex-col gap-4"
				onSubmit={(values) =>
					add.mutate({
						data: {
							server_id: Number(values.server),
							ip: values.ip.trim(),
							label: values.label.trim(),
						},
					})
				}
			>
				<SelectField
					name="server"
					label={c.server}
					options={servers.map((node) => ({ value: String(node.id), label: node.name }))}
					isDisabled={target?.serverId !== undefined}
				/>
				<TextField
					name="ip"
					label={c.ip}
					description={c.ipHint}
					dir="ltr"
					autoComplete="off"
					spellCheck={false}
					maxLength={45}
					isRequired
				/>
				<TextField name="label" label={c.label} description={c.labelHint} maxLength={40} />
				{add.error ? (
					<Notice tone="danger" role="alert">
						{errorMessage(add.error)}
					</Notice>
				) : null}
				<SubmitButton>{c.submit}</SubmitButton>
			</FormRoot>
		</Modal>
	);
}
