import { zodResolver } from "@hookform/resolvers/zod";
import { FormRoot, Modal, Notice, SelectField, SubmitButton, toast } from "@nyxon/nasim";
import { useQueryClient } from "@tanstack/react-query";
import { type Resolver, useForm } from "react-hook-form";
import { z } from "zod";
import { getBgpMapQueryKey, useBgpAddLine } from "@/api/generated/bgp/bgp";
import type { BgpDomain, BgpNode } from "@/api/generated/model";
import { errorMessage } from "@/api/transport";
import { t } from "@/strings";

const c = t.bgp.lines.dialog;
const schema = z.object({ ip: z.string().min(1, { error: c.required }) });
type Values = z.input<typeof schema>;

// One more record for a domain: pick which server address it should point at.
export function AddLineDialog({
	domain,
	servers,
	isOpen,
	onClose,
}: {
	domain: BgpDomain;
	servers: readonly BgpNode[];
	isOpen: boolean;
	onClose: () => void;
}) {
	const queryClient = useQueryClient();
	const form = useForm<Values>({
		resolver: zodResolver(schema) as Resolver<Values>,
		values: { ip: "" },
	});
	const taken = new Set(domain.lines.map((line) => line.content));
	const options = servers.flatMap((node) =>
		node.ips
			.filter((entry) => !taken.has(entry.ip))
			.map((entry) => ({ value: entry.ip, label: `${node.name} — ${entry.ip}` })),
	);
	const add = useBgpAddLine({
		mutation: {
			onSuccess: () => {
				toast.success(t.bgp.lines.added);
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
			isOpen={isOpen}
			onOpenChange={(open) => !open && close()}
			title={c.title}
			isBusy={add.isPending}
		>
			<FormRoot
				form={form}
				className="flex flex-col gap-4"
				onSubmit={(values) => add.mutate({ data: { name: domain.name, ip: values.ip } })}
			>
				<p dir="ltr" className="self-start font-mono text-sm">
					{domain.name}
				</p>
				<SelectField name="ip" label={c.address} description={c.hint} options={options} />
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
