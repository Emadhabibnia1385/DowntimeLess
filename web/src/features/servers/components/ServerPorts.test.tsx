import { QueryClient } from "@tanstack/react-query";
import { createMemoryHistory, createRouter } from "@tanstack/react-router";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AppProviders } from "@/app/providers";
import { routeTree } from "@/routeTree.gen";
import { noUptime } from "@/test/uptimeFixture";

const NOW = Math.floor(Date.now() / 1000);
const SERVER = {
	id: 1,
	name: "de-1",
	alias: "",
	role: "exit",
	status: "online",
	permission: "read",
	agent_version: "0.3.3",
	agent_outdated: false,
	category_id: null,
	country: "DE",
	city: "Falkenstein",
	org: null,
	hostname: "de-1",
	public_ip: "203.0.113.5",
	last_seen: NOW - 20,
	ports: "19647",
	note: "",
	system: {},
	latest: { failed_units: [], reboot_required: false },
};
const USER = {
	id: 1,
	name: "T",
	username: null,
	role: "owner",
	has_password: false,
	workspace: { id: 1, name: "فضای کار اصلی", role: "owner", is_personal: true },
	tg_username: null,
};
const EDGE = { relay_id: 9, exit_id: 1, ips: [], via: ["dnat"], state: "ok", verdict: null };

function stub() {
	const sent: { method: string; url: string; body: unknown }[] = [];
	vi.stubGlobal(
		"fetch",
		vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
			const url = String(input);
			const method = init?.method ?? "GET";
			if (method !== "GET")
				sent.push({ method, url, body: JSON.parse(String(init?.body ?? "null")) });
			const path = url.replace(/^.*\/api\/v1/, "").replace(/\?.*$/, "");
			const body: unknown =
				path === "/auth/me"
					? USER
					: path === "/servers/1"
						? method === "PATCH"
							? { ...SERVER, ...(JSON.parse(String(init?.body)) as object) }
							: SERVER
						: path === "/servers/1/uptime"
							? noUptime
							: path === "/servers/1/metrics"
								? { points: [], range: "24h", rx_total: 0, tx_total: 0 }
								: path === "/bgp"
									? {
											edges: [
												{ ...EDGE, ports: [19647, 19444] },
												{ ...EDGE, exit_id: 5, ports: [2222] },
											],
											chains: [],
										}
									: [];
			return new Response(JSON.stringify(body), {
				status: 200,
				headers: { "Content-Type": "application/json" },
			});
		}),
	);
	return sent;
}

async function openEdit() {
	const sent = stub();
	const router = createRouter({
		routeTree,
		history: createMemoryHistory({ initialEntries: ["/servers/1"] }),
	});
	const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
	render(<AppProviders queryClient={queryClient} router={router} />);
	await screen.findByRole("heading", { level: 1 });
	await userEvent.click(screen.getAllByRole("button", { name: "ویرایش" })[0]);
	const dialog = await screen.findByRole("dialog");
	return { sent, dialog };
}

describe("server ports and note", () => {
	beforeEach(() => {
		window.scrollTo = () => {};
	});
	afterEach(() => vi.unstubAllGlobals());

	it("offers the ports the agents saw for this server and saves only on submit", async () => {
		const { sent, dialog } = await openEdit();
		const ports = within(dialog).getByRole("textbox", { name: /پورت تانل/ }) as HTMLInputElement;
		expect(ports.value).toBe("19647");
		const add = await within(dialog).findByRole("button", { name: "افزودن پورت 19444" });
		expect(within(dialog).queryByRole("button", { name: "افزودن پورت 2222" })).toBeNull();
		await userEvent.click(add);
		expect(ports.value).toBe("19647, 19444");
		expect(sent).toEqual([]);
		await userEvent.type(within(dialog).getByRole("textbox", { name: /توضیحات/ }), "تانل آلمان");
		await userEvent.click(within(dialog).getByRole("button", { name: "ذخیره" }));
		await waitFor(() => expect(sent.length).toBe(1));
		expect(sent[0].body).toMatchObject({ ports: "19647, 19444", note: "تانل آلمان" });
	});

	it("refuses a secret in the note before it reaches the master", async () => {
		const { sent, dialog } = await openEdit();
		await userEvent.type(
			within(dialog).getByRole("textbox", { name: /توضیحات/ }),
			"vless://abc@1.2.3.4:443",
		);
		await userEvent.click(within(dialog).getByRole("button", { name: "ذخیره" }));
		expect(
			await within(dialog).findByText("توضیحات نباید رمز، کلید یا لینک اشتراک داشته باشد."),
		).toBeTruthy();
		expect(sent).toEqual([]);
	});
});
