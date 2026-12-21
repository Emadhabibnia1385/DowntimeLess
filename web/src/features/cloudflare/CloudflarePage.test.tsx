import { QueryClient } from "@tanstack/react-query";
import { createMemoryHistory, createRouter } from "@tanstack/react-router";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type {
	CfLogEntry,
	CfRecord,
	CfRecordPage,
	CfZone,
	CredentialOut,
	UserOut,
} from "@/api/generated/model";
import { AppProviders } from "@/app/providers";
import { routeTree } from "@/routeTree.gen";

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

const token = (over: Partial<CredentialOut> = {}): CredentialOut => ({
	id: 5,
	kind: "cloudflare",
	label: "اصلی",
	model: "",
	hint: "ab12",
	created: 1,
	updated: 1,
	checked: 1,
	status: "ok",
	in_use: 0,
	...over,
});

const Z = "a".repeat(32);
const ZONES: CfZone[] = [{ id: Z, name: "example.com", status: "active", can_edit: true }];
const rec = (n: number, over: Partial<CfRecord>): CfRecord => ({
	id: n.toString(16).padStart(32, "0"),
	type: "A",
	name: "x.example.com",
	content: "192.0.2.1",
	proxied: false,
	proxiable: true,
	ttl: 1,
	priority: null,
	comment: "",
	editable: true,
	managed: false,
	server_id: null,
	...over,
});
const RECORDS = [
	rec(1, { name: "nl.example.com", content: "203.0.113.1", proxied: true, server_id: 3 }),
	rec(2, { name: "auto.example.com", content: "198.51.100.2", managed: true }),
	rec(3, { name: "stray.example.com", content: "192.0.2.77", ttl: 300 }),
	rec(4, { name: "sub.example.com", type: "NS", content: "ns1.other.net", editable: false }),
];
const PAGE: CfRecordPage = {
	zone_id: Z,
	zone: "example.com",
	records: RECORDS,
	page: 1,
	per_page: 25,
	total: 4,
	total_pages: 1,
};
const LOG: CfLogEntry[] = [
	{
		id: 40,
		ts: 1_700_000_000,
		kind: "cf_update",
		credential_id: 5,
		zone_id: Z,
		zone: "example.com",
		record_id: RECORDS[2].id,
		before: {
			type: "A",
			name: "stray.example.com",
			content: "192.0.2.70",
			proxied: false,
			ttl: 300,
		},
		after: {
			type: "A",
			name: "stray.example.com",
			content: "192.0.2.77",
			proxied: false,
			ttl: 300,
		},
		of: null,
		rolled_back: false,
	},
];

type Call = { method: string; url: string; body: unknown };
type Refusal = { status: number; code: string; message: string };

function boot(
	opts: { role?: string; tokens?: CredentialOut[]; path?: string; refuse?: Refusal } = {},
) {
	const { role = "owner", tokens = [token()], path = "/cloudflare", refuse } = opts;
	const calls: Call[] = [];
	vi.stubGlobal(
		"fetch",
		vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
			const url = String(input);
			const method = init?.method ?? "GET";
			calls.push({ method, url, body: init?.body ? JSON.parse(String(init.body)) : null });
			const json = (body: unknown, status = 200) =>
				new Response(JSON.stringify(body), {
					status,
					headers: { "Content-Type": "application/json" },
				});
			if (method !== "GET" && refuse && url.includes("/cloudflare/"))
				return json({ code: refuse.code, message: refuse.message }, refuse.status);
			if (method === "DELETE" || url.endsWith("/rollback"))
				return new Response(null, { status: 204 });
			if (url.endsWith("/auth/me")) return json(me(role));
			if (url.endsWith("/automation")) return json({ admins: [], max_rules: 10, rules: [] });
			if (url.endsWith("/credentials")) return json(tokens);
			if (url.endsWith("/credentials/5") && method === "PATCH") {
				tokens[0] = { ...tokens[0], hint: "cd34", status: "", checked: 0, updated: 2 };
				return json(tokens[0]);
			}
			if (url.endsWith("/credentials/5/test")) {
				tokens[0] = { ...tokens[0], status: "ok", checked: 3 };
				return json({ ok: true, status: "ok" });
			}
			if (url.endsWith("/zones")) return json(ZONES);
			if (url.includes("/records") && method === "GET") return json(PAGE);
			if (url.includes("/records")) return json(RECORDS[2], method === "POST" ? 201 : 200);
			if (url.includes("/cloudflare/log")) return json(LOG);
			if (url.includes("/servers")) return json([]);
			return json([]);
		}),
	);
	const router = createRouter({
		routeTree,
		history: createMemoryHistory({ initialEntries: [path] }),
	});
	render(
		<AppProviders
			queryClient={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
			router={router}
		/>,
	);
	return calls;
}

const table = () => screen.findByRole("table", { name: "رکوردهای DNS این زون" });

describe("the Cloudflare page", () => {
	beforeEach(() => {
		window.scrollTo = () => {};
	});
	afterEach(() => vi.unstubAllGlobals());

	it("is the owner's alone", async () => {
		const calls = boot({ role: "admin" });
		expect(await screen.findByRole("heading", { name: "فقط برای مالک فضای کار" })).toBeTruthy();
		expect(calls.some((c) => c.url.includes("/cloudflare/"))).toBe(false);
	});

	it("sends an owner without a token to the keys", async () => {
		boot({ tokens: [token({ kind: "openai", model: "gpt" })] });
		expect(await screen.findByText("هنوز توکن کلادفلری ذخیره نشده")).toBeTruthy();
		expect(screen.getByRole("link", { name: "رفتن به کلیدها" }).getAttribute("href")).toBe(
			"/automation",
		);
	});

	it("lists a zone's records with what is managed, ours and read-only", async () => {
		boot();
		const grid = await table();
		expect(within(grid).getByText("nl.example.com")).toBeTruthy();
		expect(within(grid).getByText("سرور #3")).toBeTruthy();
		expect(within(grid).getByText("زیر قانون خودکار")).toBeTruthy();
		expect(within(grid).getByText("از اینجا تغییر نمی‌کند")).toBeTruthy();
		expect(within(grid).getByText("پروکسی‌شده")).toBeTruthy();
		expect(within(grid).getByText("۵ دقیقه")).toBeTruthy();
		expect(within(grid).queryByRole("button", { name: /ویرایش auto/ })).toBeNull();
	});

	it("searches by name and filters by type", async () => {
		const calls = boot();
		await table();
		await userEvent.type(screen.getByRole("searchbox", { name: "جست‌وجوی نام رکورد" }), "nl");
		await waitFor(() =>
			expect(calls.some((c) => c.url.includes("/records?") && c.url.includes("name=nl"))).toBe(
				true,
			),
		);
		await userEvent.click(screen.getByRole("radio", { name: "TXT" }));
		await waitFor(() => expect(calls.some((c) => c.url.includes("type=TXT"))).toBe(true));
	});

	it("shows the exact before and after, then sends what the owner saw", async () => {
		const calls = boot();
		await userEvent.click(await screen.findByRole("button", { name: "ویرایش stray.example.com" }));
		const dialog = await screen.findByRole("dialog");
		const content = within(dialog).getByRole("textbox", { name: /مقدار/ });
		await userEvent.clear(content);
		await userEvent.type(content, "192.0.2.78");
		await userEvent.click(within(dialog).getByRole("button", { name: "بازبینی تغییر" }));
		const diff = await within(dialog).findByRole("table", { name: "حالت رکورد پیش و پس از تغییر" });
		expect(within(diff).getByText("192.0.2.77")).toBeTruthy();
		expect(within(diff).getByText("192.0.2.78")).toBeTruthy();
		expect(within(diff).getAllByText("تغییر می‌کند")).toHaveLength(1);
		expect(calls.some((c) => c.method === "PATCH")).toBe(false);
		await userEvent.click(within(dialog).getByRole("button", { name: "اعمال در کلادفلر" }));
		await waitFor(() =>
			expect(calls.find((c) => c.method === "PATCH")?.body).toEqual({
				expected: {
					type: "A",
					name: "stray.example.com",
					content: "192.0.2.77",
					proxied: false,
					ttl: 300,
					priority: null,
					comment: "",
				},
				record: {
					type: "A",
					name: "stray.example.com",
					content: "192.0.2.78",
					ttl: 300,
					proxied: false,
					priority: null,
				},
			}),
		);
	});

	it("refuses a malformed address before anything is sent", async () => {
		const calls = boot();
		await userEvent.click(await screen.findByRole("button", { name: "رکورد جدید" }));
		const dialog = await screen.findByRole("dialog");
		await userEvent.type(within(dialog).getByRole("textbox", { name: /نام/ }), "edge");
		await userEvent.type(within(dialog).getByRole("textbox", { name: /مقدار/ }), "300.1.1.1");
		await userEvent.click(within(dialog).getByRole("button", { name: "بازبینی تغییر" }));
		expect(await within(dialog).findByText("یک نشانی IPv4 درست بنویسید.")).toBeTruthy();
		expect(calls.some((c) => c.method === "POST")).toBe(false);
	});

	it("keeps the review open with the guard's words when the master refuses", async () => {
		const calls = boot({
			refuse: {
				status: 409,
				code: "cloudflare.last_line",
				message: "این آخرین رکورد A/AAAA این نام است که به سرورهای شما می‌رسد.",
			},
		});
		await userEvent.click(await screen.findByRole("button", { name: "حذف nl.example.com" }));
		const dialog = await screen.findByRole("dialog");
		const diff = within(dialog).getByRole("table", { name: "حالت رکورد پیش و پس از تغییر" });
		expect(within(diff).getAllByText("نیست").length).toBeGreaterThan(0);
		await userEvent.click(within(dialog).getByRole("button", { name: "حذف از کلادفلر" }));
		expect(await within(dialog).findByRole("alert")).toBeTruthy();
		expect(within(dialog).getByText(/آخرین رکورد A\/AAAA/)).toBeTruthy();
		expect(calls.find((c) => c.method === "DELETE")?.body).toEqual({
			expected: {
				type: "A",
				name: "nl.example.com",
				content: "203.0.113.1",
				proxied: true,
				ttl: 1,
				priority: null,
				comment: "",
			},
		});
	});

	it("rolls a logged change back after showing it", async () => {
		const calls = boot();
		await userEvent.click(await screen.findByRole("button", { name: "بازگردانی" }));
		const dialog = await screen.findByRole("dialog");
		const diff = within(dialog).getByRole("table", { name: "حالت رکورد پیش و پس از تغییر" });
		const rows = within(diff).getAllByRole("row");
		const content = rows.find((row) => row.textContent?.includes("مقدار"));
		expect(content?.textContent).toMatch(/192\.0\.2\.77.*192\.0\.2\.70/);
		await userEvent.click(within(dialog).getByRole("button", { name: "بازگردانی در کلادفلر" }));
		await waitFor(() =>
			expect(
				calls.some((c) => c.method === "POST" && c.url.endsWith("/cloudflare/log/40/rollback")),
			).toBe(true),
		);
	});

	it("tells the owner how to fix a refused token on its card", async () => {
		boot({ path: "/automation", tokens: [token({ status: "rejected" })] });
		await userEvent.click(await screen.findByRole("tab", { name: "کلیدها" }));
		expect(
			await screen.findByText(
				"توکن را کلادفلر رد کرد؛ توکن تازه بسازید و با «ویرایش» جایگزین کنید",
			),
		).toBeTruthy();
		expect(screen.getByText("ab12", { exact: false })).toBeTruthy();
	});

	it("drops a refused verdict once the token is replaced, and tests the new one at once", async () => {
		const calls = boot({ path: "/automation", tokens: [token({ status: "rejected" })] });
		await userEvent.click(await screen.findByRole("tab", { name: "کلیدها" }));
		await userEvent.click(await screen.findByRole("button", { name: "ویرایش" }));
		const dialog = await screen.findByRole("dialog");
		await userEvent.type(
			within(dialog).getByLabelText(/کلید جدید/),
			"cf-new-token-0123456789abcdefghij0123cd34",
		);
		await userEvent.click(within(dialog).getByRole("button", { name: "ذخیره" }));
		await waitFor(() =>
			expect(calls.some((c) => c.url.endsWith("/credentials/5/test"))).toBe(true),
		);
		expect(await screen.findByText("توکن سالم است")).toBeTruthy();
		expect(screen.queryByText(/توکن را کلادفلر رد کرد/)).toBeNull();
		expect(calls.find((c) => c.method === "PATCH")?.body).toEqual({
			label: "اصلی",
			model: "",
			secret: "cf-new-token-0123456789abcdefghij0123cd34",
		});
	});
});
