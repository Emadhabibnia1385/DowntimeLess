import { QueryClient } from "@tanstack/react-query";
import { createMemoryHistory, createRouter } from "@tanstack/react-router";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { BgpDns, BgpMap, BgpNode, CredentialOut, UserOut } from "@/api/generated/model";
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

const NO_DNS: BgpDns = {
	credential_id: null,
	label: "",
	synced_at: 0,
	error: "",
	zones: 0,
	failed_zones: 0,
	records: 0,
};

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
	unassigned: [{ ip: "46.225.32.106", server_ids: [1], ports: [21001], domains: [] }],
	domains: [],
	dns: NO_DNS,
	summary: { relays: 1, exits: 1, edges: 1, broken: 1, unassigned: 1 },
	traffic: {
		basis: null,
		total_mbps: null,
		total_conns_per_min: null,
		edges_with_data: 0,
		edges: 1,
	},
};

// iran-sepehr splits 30 and 10 new connections a minute; iran-mobin has no counter yet.
const TRAFFIC_MAP: BgpMap = {
	...MAP,
	relays: [
		{ ...(MAP.relays[0] as BgpNode), traffic_conns_per_min: 40, traffic_share_pct: 100 },
		node(2, "iran-mobin", {
			role: "relay",
			country: "IR",
			public_ip: "203.0.113.2",
			peer_ids: [4],
		}),
	],
	exits: [
		{ ...MAP.exits[0], traffic_share_pct: 75, traffic_conns_per_min: 30 },
		node(4, "de-1", {
			country: "DE",
			public_ip: "198.51.100.3",
			peer_ids: [1, 2],
			traffic_share_pct: 25,
		}),
	],
	edges: [
		{
			...MAP.edges[0],
			state: "ok",
			traffic_basis: "conns",
			traffic_conns_per_min: 30,
			traffic_share_pct: 75,
		},
		{
			...MAP.edges[0],
			exit_id: 4,
			ips: ["198.51.100.3"],
			ports: [22001],
			state: "ok",
			traffic_basis: "conns",
			traffic_conns_per_min: 10,
			traffic_share_pct: 25,
		},
		{
			...MAP.edges[0],
			relay_id: 2,
			exit_id: 4,
			ips: ["198.51.100.3"],
			ports: [23001],
			state: "unknown",
		},
	],
	summary: { relays: 2, exits: 2, edges: 3, broken: 0, unassigned: 1 },
	traffic: {
		basis: "conns",
		total_mbps: null,
		total_conns_per_min: 40,
		edges_with_data: 2,
		edges: 3,
	},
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

const FOLLOWED: BgpDns = {
	credential_id: 5,
	label: "اصلی",
	synced_at: 1_700_000_000,
	error: "",
	zones: 2,
	failed_zones: 0,
	records: 8,
};

const line = (id: number, content: string, serverId: number | null) => ({
	id,
	type: "A" as const,
	content,
	proxied: true,
	ttl: 1,
	server_id: serverId,
	ip: serverId === null ? null : content,
});

// two relays behind one domain, the first reaching the foreign server
const WITH_DOMAINS: BgpMap = {
	...MAP,
	relays: [
		...MAP.relays,
		node(2, "iran-arno", { role: "relay", country: "IR", public_ip: "203.0.113.2", peer_ids: [] }),
	],
	unassigned: [
		{ ip: "46.225.32.106", server_ids: [1], ports: [21001], domains: ["nl.example.com"] },
	],
	domains: [
		{
			name: "nl.example.com",
			zone: "example.com",
			proxied: true,
			lines: [line(11, "203.0.113.1", 1), line(12, "203.0.113.2", 2)],
			relay_ids: [1, 2],
			exit_ids: [3],
		},
	],
	dns: FOLLOWED,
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
			if (method === "DELETE") return new Response(null, { status: 204 });
			const body = url.endsWith("/auth/me")
				? me(role)
				: url.endsWith("/bgp/ips") && method === "POST"
					? { id: 10, server_id: 3, ip: "46.225.32.106", label: "" }
					: url.endsWith("/bgp/dns/lines")
						? { ...line(13, "198.51.100.2", 3), name: "nl.example.com", zone: "example.com" }
						: url.includes("/bgp/dns/")
							? FOLLOWED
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
		await userEvent.click(screen.getByRole("tab", { name: "اتصال‌ها" }));
		const table = await screen.findByRole("table", { name: /اتصال رله‌های ایران/ });
		expect(within(table).getByText("خراب")).toBeTruthy();
		expect(within(table).getByText("DNAT")).toBeTruthy();
		expect(within(table).getByText([21001, 21002].map(formatNumber).join("، "))).toBeTruthy();
	});

	it("lists each relay with its exits, their share of its traffic, and says when there is no data yet", async () => {
		boot("viewer", TRAFFIC_MAP);
		const relays = await screen.findByRole("list", { name: /رله‌های ایران و سرورهای خارجی/ });
		const cards = within(relays).getAllByTestId("route-card");
		expect(cards).toHaveLength(2);
		const sepehr = cards[0] as HTMLElement;
		const rows = within(sepehr).getAllByTestId("route-row");
		expect(within(rows[0] as HTMLElement).getByText("nl-1")).toBeTruthy();
		expect(
			within(rows[0] as HTMLElement)
				.getByRole("meter")
				.getAttribute("aria-valuenow"),
		).toBe("75");
		expect(within(rows[1] as HTMLElement).getByText("de-1")).toBeTruthy();
		expect(within(sepehr).getByText(/۴۰ اتصال تازه در دقیقه/)).toBeTruthy();
		const mobin = cards[1] as HTMLElement;
		expect(within(mobin).getByText("هنوز داده‌ای نیست")).toBeTruthy();
		expect(screen.getByText(/۲ از ۳ اتصال داده دارد/)).toBeTruthy();

		await userEvent.click(screen.getByRole("radio", { name: "از دید سرورهای خارج" }));
		const exits = await screen.findByRole("list", { name: /سرورهای خارج و رله‌هایی/ });
		const de = within(exits)
			.getAllByTestId("route-card")
			.find((card) => within(card).queryByText("de-1")) as HTMLElement;
		expect(within(de).getAllByTestId("route-row")).toHaveLength(2);
		expect(within(de).getByText("iran-sepehr")).toBeTruthy();
		expect(within(de).getByText("هنوز داده‌ای نیست")).toBeTruthy();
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
	});

	it("draws a domain next to its relays and opens its lines when it is picked", async () => {
		boot("viewer", WITH_DOMAINS);
		const figure = await screen.findByRole("figure", { name: /نمودار اتصال/ });
		const box = within(figure).getByRole("button", { name: /nl\.example\.com/ });
		await userEvent.click(box);
		const panel = await screen.findByRole("region", { name: /خط‌های nl\.example\.com/ });
		expect(within(panel).getByText("203.0.113.2")).toBeTruthy();
		expect(within(panel).getByText("iran-arno")).toBeTruthy();
		expect(within(panel).queryByRole("button", { name: "حذف خط" })).toBeNull();
		expect(within(panel).queryByRole("button", { name: "افزودن خط" })).toBeNull();
		expect(within(panel).getByText(/فقط برای مالک/)).toBeTruthy();
	});

	it("lets the owner remove one line of a domain only after confirming", async () => {
		const calls = boot("owner", WITH_DOMAINS);
		await userEvent.click(await screen.findByRole("button", { name: /nl\.example\.com/ }));
		const panel = await screen.findByRole("region", { name: /خط‌های nl\.example\.com/ });
		await userEvent.click(
			within(panel).getAllByRole("button", { name: "حذف خط" })[1] as HTMLElement,
		);
		const dialog = await screen.findByRole("alertdialog", { name: /این خط از Cloudflare/ });
		expect(within(dialog).getByText(/203\.0\.113\.2/)).toBeTruthy();
		expect(calls.some((c) => c.method === "DELETE")).toBe(false);
		await userEvent.click(within(dialog).getByRole("button", { name: "حذف خط" }));
		await waitFor(() =>
			expect(calls.some((c) => c.method === "DELETE" && c.url.endsWith("/bgp/dns/lines/12"))).toBe(
				true,
			),
		);
	});

	it("never offers to remove the only line of a domain", async () => {
		const single: BgpMap = {
			...WITH_DOMAINS,
			domains: [
				{
					name: "nl.example.com",
					zone: "example.com",
					proxied: true,
					lines: [line(11, "203.0.113.1", 1)],
					relay_ids: [1],
					exit_ids: [3],
				},
			],
		};
		boot("owner", single);
		await userEvent.click(await screen.findByRole("button", { name: /nl\.example\.com/ }));
		const panel = await screen.findByRole("region", { name: /خط‌های nl\.example\.com/ });
		const remove = within(panel).getByRole("button", { name: "حذف خط" }) as HTMLButtonElement;
		expect(remove.disabled).toBe(true);
		expect(within(panel).getByText("آخرین خط است و حذف نمی‌شود")).toBeTruthy();
	});

	it("adds a line by picking a server address and sends the domain and the address", async () => {
		const calls = boot("owner", WITH_DOMAINS);
		await userEvent.click(await screen.findByRole("button", { name: /nl\.example\.com/ }));
		const panel = await screen.findByRole("region", { name: /خط‌های nl\.example\.com/ });
		await userEvent.click(within(panel).getByRole("button", { name: "افزودن خط" }));
		const dialog = await screen.findByRole("dialog");
		await userEvent.click(within(dialog).getByRole("button", { name: /آدرس سرور/ }));
		await userEvent.click(await screen.findByRole("option", { name: /198\.51\.100\.2$/ }));
		await userEvent.click(within(dialog).getByRole("button", { name: "ساخت رکورد" }));
		await waitFor(() =>
			expect(
				calls.find((c) => c.method === "POST" && c.url.endsWith("/bgp/dns/lines"))?.body,
			).toEqual({
				name: "nl.example.com",
				ip: "198.51.100.2",
			}),
		);
	});

	it("lets the owner follow a Cloudflare account and read it now", async () => {
		const calls = boot("owner");
		await userEvent.click(await screen.findByRole("tab", { name: /دامنه‌ها و Cloudflare/ }));
		await userEvent.click(await screen.findByRole("button", { name: /دنبال کردن «اصلی»/ }));
		await waitFor(() =>
			expect(
				calls.find((c) => c.method === "PUT" && c.url.endsWith("/bgp/dns/source"))?.body,
			).toEqual({
				credential_id: 5,
			}),
		);
	});

	it("shows everyone the followed account, its domains and when it was read", async () => {
		const calls = boot("viewer", WITH_DOMAINS);
		await userEvent.click(await screen.findByRole("tab", { name: /دامنه‌ها و Cloudflare/ }));
		expect(await screen.findByText("حساب دنبال‌شده: «اصلی»")).toBeTruthy();
		const table = await screen.findByRole("table", { name: /دامنه‌های ناوگان/ });
		expect(within(table).getByText("nl.example.com")).toBeTruthy();
		expect(within(table).getByText("iran-sepehr، iran-arno")).toBeTruthy();
		expect(screen.queryByRole("button", { name: "همگام‌سازی حالا" })).toBeNull();
		expect(screen.queryByRole("button", { name: /دنبال کردن «/ })).toBeNull();
		expect(calls.some((c) => c.method === "POST" || c.method === "PUT")).toBe(false);
	});

	it("reads the account again when the owner presses sync, and warns when Cloudflare refused the token", async () => {
		const calls = boot("owner", { ...WITH_DOMAINS, dns: { ...FOLLOWED, error: "auth" } });
		await userEvent.click(await screen.findByRole("tab", { name: /دامنه‌ها و Cloudflare/ }));
		expect(await screen.findByText(/توکن رد شد/)).toBeTruthy();
		await userEvent.click(screen.getByRole("button", { name: "همگام‌سازی حالا" }));
		await waitFor(() =>
			expect(calls.some((c) => c.method === "POST" && c.url.endsWith("/bgp/dns/sync"))).toBe(true),
		);
	});

	it("names the domains that point at an address no server owns", async () => {
		boot("admin", WITH_DOMAINS);
		await userEvent.click(await screen.findByRole("tab", { name: /سرورهای خارج و آدرس‌ها/ }));
		expect(await screen.findByText(/در دامنه‌های: nl\.example\.com/)).toBeTruthy();
	});

	it("points the owner without a Cloudflare token to the keys", async () => {
		boot("owner", MAP, []);
		await userEvent.click(await screen.findByRole("tab", { name: /دامنه‌ها و Cloudflare/ }));
		expect(await screen.findByText("توکن Cloudflare ذخیره نشده")).toBeTruthy();
		expect(screen.getByRole("link", { name: "رفتن به کلیدها" })).toBeTruthy();
	});
});
