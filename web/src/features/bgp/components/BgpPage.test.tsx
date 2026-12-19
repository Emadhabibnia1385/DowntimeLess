import { QueryClient } from "@tanstack/react-query";
import { createMemoryHistory, createRouter } from "@tanstack/react-router";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { BgpMap, BgpNode, CredentialOut, DomainsOut, UserOut } from "@/api/generated/model";
import { AppProviders } from "@/app/providers";
import { routeTree } from "@/routeTree.gen";
import { formatNumber } from "@/strings";

const me = (role: string): UserOut => ({
	is_panel_owner: role === "owner",
	id: 1,
	name: "امید",
	username: null,
	role,
	has_password: false,
	tg_username: null,
	tg_linked: true,
	workspace: { id: 1, name: "فضای کار اصلی", role, is_personal: role === "owner" },
});

const node = (id: number, name: string, over: Partial<BgpNode> = {}): BgpNode => ({
	id,
	name,
	role: "exit",
	status: "online",
	country: null,
	public_ip: null,
	last_seen: 1,
	ips: [],
	peer_ids: [],
	...over,
});

const MAP: BgpMap = {
	generated_at: 1,
	note: "",
	relays: [
		node(1, "iran-sepehr", {
			role: "relay",
			country: "IR",
			public_ip: "203.0.113.1",
			peer_ids: [3],
		}),
	],
	exits: [
		node(3, "nl-1", {
			country: "NL",
			public_ip: "198.51.100.2",
			peer_ids: [1],
			ips: [
				{ id: null, ip: "198.51.100.2", kind: "main", label: "", peer_ids: [1] },
				{ id: 9, ip: "198.51.100.77", kind: "extra", label: "کارت دوم", peer_ids: [] },
			],
		}),
	],
	edges: [
		{
			relay_id: 1,
			exit_id: 3,
			ips: ["198.51.100.2"],
			via: ["dnat"],
			ports: [21001, 21002],
			state: "broken",
			verdict: "relay_egress",
			loss_pct: 0,
			rtt_ms: 42,
			tcp_fail_pct: 100,
			tunnel_active: null,
		},
	],
	chains: [],
	unassigned: [{ ip: "46.225.32.106", server_ids: [1], ports: [21001] }],
	summary: { relays: 1, exits: 1, edges: 1, broken: 1, unassigned: 1 },
};

const CLOUD: CredentialOut = {
	id: 5,
	kind: "cloudflare",
	label: "اصلی",
	model: "",
	hint: "…1234",
	created: 1,
	updated: 1,
	checked: 1,
	status: "ok",
	in_use: 0,
};

const DOMAINS: DomainsOut = {
	generated_at: 1,
	credential_id: 5,
	zones: 2,
	records: [
		{
			name: "a.example.com",
			type: "A",
			content: "198.51.100.2",
			proxied: true,
			zone: "example.com",
			server_id: 3,
			server_name: "nl-1",
			ip: "198.51.100.2",
			ip_label: null,
		},
		{
			name: "b.example.net",
			type: "A",
			content: "192.0.2.77",
			proxied: false,
			zone: "example.net",
			server_id: null,
			server_name: null,
			ip: null,
			ip_label: null,
		},
	],
	by_server: [{ server_id: 3, records: 1, proxied: 1 }],
	unmapped: 1,
	truncated: false,
	cached: false,
	errors: {},
};

type Call = { method: string; url: string; body: unknown };

function boot(role = "owner", map: BgpMap = MAP, tokens: CredentialOut[] = [CLOUD]) {
	const calls: Call[] = [];
	vi.stubGlobal(
		"fetch",
		vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
			const url = String(input);
			const method = init?.method ?? "GET";
			calls.push({ method, url, body: init?.body ? JSON.parse(String(init.body)) : null });
			const body = url.endsWith("/auth/me")
				? me(role)
				: url.endsWith("/bgp/ips") && method === "POST"
					? { id: 10, server_id: 3, ip: "46.225.32.106", label: "" }
					: url.includes("/bgp/domains/")
						? DOMAINS
						: url.endsWith("/bgp")
							? map
							: url.endsWith("/credentials")
								? tokens
								: [];
			return new Response(JSON.stringify(body), {
				status: method === "POST" ? 201 : 200,
				headers: { "Content-Type": "application/json" },
			});
		}),
	);
	const router = createRouter({
		routeTree,
		history: createMemoryHistory({ initialEntries: ["/bgp"] }),
	});
	render(
		<AppProviders
			queryClient={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
			router={router}
		/>,
	);
	return calls;
}

describe("the BGP page", () => {
	beforeEach(() => {
		window.scrollTo = () => {};
	});
	afterEach(() => vi.unstubAllGlobals());

	it("draws both sides, every address of a foreign server and the state of each connection", async () => {
		boot();
		expect(await screen.findByRole("heading", { level: 1, name: "BGP" })).toBeTruthy();
		const figure = await screen.findByRole("figure", { name: /نمودار اتصال/ });
		expect(within(figure).getByText("iran-sepehr")).toBeTruthy();
		expect(within(figure).getByText("nl-1")).toBeTruthy();
		expect(within(figure).getByText("198.51.100.77")).toBeTruthy();
		expect(within(figure).getByText("کارت دوم")).toBeTruthy();
		const table = await screen.findByRole("table", { name: /اتصال رله‌های ایران/ });
		expect(within(table).getByText("خراب")).toBeTruthy();
		expect(within(table).getByText("DNAT")).toBeTruthy();
		expect(within(table).getByText([21001, 21002].map(formatNumber).join("، "))).toBeTruthy();
	});

	it("keeps only the lines of the picked server lit", async () => {
		boot();
		const button = await screen.findByRole("button", { name: /iran-sepehr/ });
		expect(button.getAttribute("aria-pressed")).toBe("false");
		await userEvent.click(button);
		expect(button.getAttribute("aria-pressed")).toBe("true");
		await userEvent.click(button);
		expect(button.getAttribute("aria-pressed")).toBe("false");
	});

	it("lets an admin assign a stray address to a foreign server", async () => {
		const calls = boot("admin");
		await userEvent.click(await screen.findByRole("tab", { name: /سرورهای خارج و آدرس‌ها/ }));
		expect(await screen.findByText("آدرس‌های بدون سرور")).toBeTruthy();
		await userEvent.click(screen.getByRole("button", { name: "اختصاص به سرور" }));
		const dialog = await screen.findByRole("dialog");
		const ip = within(dialog).getByRole("textbox", { name: /آدرس IP/ }) as HTMLInputElement;
		expect(ip.value).toBe("46.225.32.106");
		await userEvent.click(within(dialog).getByRole("button", { name: "افزودن" }));
		expect(await within(dialog).findByText("یک سرور انتخاب کنید.")).toBeTruthy();
		expect(calls.some((c) => c.method === "POST")).toBe(false);
	});

	it("adds an address to the foreign server whose card was used, refusing a malformed one first", async () => {
		const calls = boot("admin");
		await userEvent.click(await screen.findByRole("tab", { name: /سرورهای خارج و آدرس‌ها/ }));
		await userEvent.click(await screen.findByRole("button", { name: "افزودن آدرس" }));
		const dialog = await screen.findByRole("dialog");
		const ip = within(dialog).getByRole("textbox", { name: /آدرس IP/ });
		await userEvent.type(ip, "not-an-ip");
		await userEvent.click(within(dialog).getByRole("button", { name: "افزودن" }));
		expect(await within(dialog).findByText("یک آدرس IPv4 یا IPv6 معتبر بنویسید.")).toBeTruthy();
		expect(calls.some((c) => c.method === "POST")).toBe(false);
		await userEvent.clear(ip);
		await userEvent.type(ip, "198.51.100.88");
		await userEvent.type(within(dialog).getByRole("textbox", { name: /برچسب/ }), "شبکهٔ دوم");
		await userEvent.click(within(dialog).getByRole("button", { name: "افزودن" }));
		await waitFor(() =>
			expect(calls.find((c) => c.method === "POST" && c.url.endsWith("/bgp/ips"))?.body).toEqual({
				server_id: 3,
				ip: "198.51.100.88",
				label: "شبکهٔ دوم",
			}),
		);
	});

	it("names the hop between two foreign servers on both of their cards", async () => {
		const de = node(4, "de-3", { country: "DE", public_ip: "198.51.100.30" });
		boot("viewer", {
			...MAP,
			exits: [...MAP.exits, de],
			chains: [{ from_id: 4, to_id: 3, ips: ["198.51.100.2"], via: ["dnat"], ports: [21005] }],
		});
		await userEvent.click(await screen.findByRole("tab", { name: /سرورهای خارج و آدرس‌ها/ }));
		const nl = await screen.findByRole("region", { name: /nl-1/ });
		const germany = await screen.findByRole("region", { name: /de-3/ });
		expect(within(nl).getByText(/می‌گیرد از de-3/)).toBeTruthy();
		expect(within(germany).getByText(/می‌فرستد به nl-1/)).toBeTruthy();
	});

	it("shows a viewer the addresses without any button that changes them", async () => {
		boot("viewer");
		await userEvent.click(await screen.findByRole("tab", { name: /سرورهای خارج و آدرس‌ها/ }));
		const card = await screen.findByRole("region", { name: /nl-1/ });
		expect(within(card).getByText("198.51.100.77")).toBeTruthy();
		expect(screen.queryByRole("button", { name: "افزودن آدرس" })).toBeNull();
		expect(screen.queryByRole("button", { name: "حذف آدرس" })).toBeNull();
		expect(screen.queryByRole("button", { name: "اختصاص به سرور" })).toBeNull();
		expect(screen.queryByRole("tab", { name: /Cloudflare/ })).toBeNull();
	});

	it("loads the Cloudflare records only when the owner asks, and filters those behind Cloudflare", async () => {
		const calls = boot();
		await userEvent.click(await screen.findByRole("tab", { name: /Cloudflare/ }));
		expect(calls.some((c) => c.url.includes("/bgp/domains/"))).toBe(false);
		await userEvent.click(await screen.findByRole("button", { name: /بارگیری با «اصلی»/ }));
		const table = await screen.findByRole("table", { name: /رکوردهای DNS/ });
		expect(within(table).getByText("a.example.com")).toBeTruthy();
		expect(within(table).getByText("b.example.net")).toBeTruthy();
		await userEvent.click(screen.getByRole("tab", { name: "پشت Cloudflare" }));
		await waitFor(() => expect(screen.queryByText("b.example.net")).toBeNull());
		expect(screen.getByText("a.example.com")).toBeTruthy();
	});

	it("points the owner without a Cloudflare token to the keys", async () => {
		boot("owner", MAP, []);
		await userEvent.click(await screen.findByRole("tab", { name: /Cloudflare/ }));
		expect(await screen.findByText("توکن Cloudflare ذخیره نشده")).toBeTruthy();
		expect(screen.getByRole("link", { name: "رفتن به کلیدها" })).toBeTruthy();
	});
});
