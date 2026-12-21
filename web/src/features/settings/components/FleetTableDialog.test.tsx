import { QueryClient } from "@tanstack/react-query";
import { createMemoryHistory, createRouter } from "@tanstack/react-router";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AppProviders } from "@/app/providers";
import { routeTree } from "@/routeTree.gen";
import { DEFAULT_SETTINGS } from "../lib/rules";

const owner = {
	id: 1,
	name: "T",
	username: null,
	role: "owner",
	has_password: false,
	workspace: { id: 1, name: "فضای کار اصلی", role: "owner", is_personal: true },
	tg_username: null,
};
const CHANNELS = [{ id: 7, name: "کانال ناوگان", chat_id: "-1001234567890", created_at: 1 }];
const COLUMNS = [
	"name",
	"ipv4",
	"ports",
	"role",
	"location",
	"category",
	"status",
	"uptime",
	"issues",
	"agent_version",
	"last_report",
	"note",
];
const DEFAULTS = ["name", "ipv4", "ports", "role", "location", "status"];
const CONF = {
	channel_id: 7,
	enabled: false,
	categories: [],
	columns: DEFAULTS,
	every_h: 0,
	edit_previous: false,
	posted_at: 0,
	next_at: 0,
	last_error: "",
	format: "",
	messages: 0,
	available_columns: COLUMNS,
	default_columns: DEFAULTS,
	schedules: [0, 1, 6, 12, 24],
};
const PREVIEW = {
	title: "📊 وضعیت ناوگان · فضای کار اصلی",
	stamp: "🕒 ۱۴۰۵/۰۹/۳۰ ساعت ۱۴:۰۵ به وقت تهران",
	summary: "🟢 آنلاین ۱ · 🔴 آفلاین ۰ · ⚪ در انتظار نصب ۰ · مجموع ۱",
	totals: { online: 1, offline: 0, pending: 0, total: 1 },
	columns: ["name", "ipv4", "status"],
	headers: ["نام", "IP", "وضعیت"],
	rows: [["de-1", "203.0.113.5", "🟢 آنلاین"]],
	messages: 1,
};

type Call = { method: string; url: string; body: unknown };

function stub() {
	const calls: Call[] = [];
	vi.stubGlobal(
		"fetch",
		vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
			const url = String(input);
			const method = init?.method ?? "GET";
			const body = init?.body ? JSON.parse(String(init.body)) : undefined;
			calls.push({ method, url, body });
			const json = (data: unknown, status = 200) =>
				new Response(status === 204 ? null : JSON.stringify(data), {
					status,
					headers: { "Content-Type": "application/json" },
				});
			if (url.endsWith("/auth/me")) return json(owner);
			if (url.endsWith("/settings")) return json(DEFAULT_SETTINGS);
			if (url.endsWith("/telegram/routes")) return json({});
			if (url.endsWith("/telegram/channels")) return json(CHANNELS);
			if (url.includes("/fleet-table/preview")) return json(PREVIEW);
			if (url.endsWith("/fleet-table/send")) {
				return json({
					status: "ok",
					messages: 1,
					format: "rich",
					edited: false,
					servers: 1,
					settings: { ...CONF, posted_at: 1797849300, format: "rich" },
				});
			}
			if (url.endsWith("/fleet-table") && method === "PUT") return json({ ...CONF, ...body });
			if (url.endsWith("/fleet-table")) return json(CONF);
			if (url.endsWith("/categories")) return json([{ id: 3, name: "آلمان", server_count: 1 }]);
			return json([]);
		}),
	);
	return calls;
}

async function openDialog() {
	const calls = stub();
	const router = createRouter({
		routeTree,
		history: createMemoryHistory({ initialEntries: ["/account?tab=notifications"] }),
	});
	const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
	render(<AppProviders queryClient={queryClient} router={router} />);
	await userEvent.click(await screen.findByRole("button", { name: "جدول ناوگان کانال ناوگان" }));
	const dialog = await screen.findByRole("dialog");
	await within(dialog).findByRole("switch", { name: /انتشار خودکار/ });
	return { calls, dialog };
}

describe("FleetTableDialog", () => {
	beforeEach(() => {
		window.scrollTo = () => {};
	});
	afterEach(() => vi.unstubAllGlobals());

	it("shows every allowlisted column with the defaults ticked, and no secret column", async () => {
		const { dialog } = await openDialog();
		const boxes = within(dialog).getAllByRole("checkbox");
		const names = boxes.map((box) => box.closest("label")?.textContent ?? "");
		expect(names.join("|")).toContain("پورت");
		expect(names.join("|")).toContain("توضیحات");
		expect(names.join("|")).not.toMatch(/رمز|توکن|کلید|لینک/);
		const ticked = boxes.filter((box) => (box as HTMLInputElement).checked);
		expect(ticked).toHaveLength(DEFAULTS.length);
	});

	it("renders the preview as a table", async () => {
		const { dialog } = await openDialog();
		const preview = await within(dialog).findByRole("region", { name: "پیش‌نمایش" });
		expect(within(preview).getByRole("region", { name: "پیش‌نمایش جدول ناوگان" })).toBeTruthy();
		expect(within(preview).getByText("de-1")).toBeTruthy();
		expect(within(preview).getByText("🟢 آنلاین")).toBeTruthy();
		expect(within(dialog).getByText(PREVIEW.summary, { exact: false })).toBeTruthy();
	});

	it("saves the switch, schedule and columns as ids", async () => {
		const { calls, dialog } = await openDialog();
		await userEvent.click(within(dialog).getByRole("switch", { name: /انتشار خودکار/ }));
		await userEvent.click(within(dialog).getByRole("checkbox", { name: "توضیحات" }));
		await userEvent.click(within(dialog).getByRole("button", { name: "ذخیرهٔ جدول" }));
		await waitFor(() =>
			expect(calls.some((c) => c.method === "PUT" && c.url.endsWith("/fleet-table"))).toBe(true),
		);
		const put = calls.find((c) => c.method === "PUT" && c.url.endsWith("/fleet-table"));
		expect(put?.body).toEqual({
			enabled: true,
			categories: [],
			columns: [...DEFAULTS, "note"],
			every_h: 0,
			edit_previous: false,
		});
	});

	it("posts now, saving unsaved choices first", async () => {
		const { calls, dialog } = await openDialog();
		await userEvent.click(within(dialog).getByRole("checkbox", { name: "نقش" }));
		await userEvent.click(within(dialog).getByRole("button", { name: "ارسال الان" }));
		await waitFor(() =>
			expect(calls.some((c) => c.method === "POST" && c.url.endsWith("/fleet-table/send"))).toBe(
				true,
			),
		);
		const order = calls
			.filter((c) => c.method !== "GET" && c.url.includes("/fleet-table"))
			.map((c) => c.method);
		expect(order).toEqual(["PUT", "POST"]);
		expect(await screen.findByText("جدول در ۱ پیام منتشر شد")).toBeTruthy();
	});

	it("refuses to save a table with no column", async () => {
		const { calls, dialog } = await openDialog();
		for (const label of ["نام", "IP", "پورت", "نقش", "مکان", "وضعیت"]) {
			await userEvent.click(within(dialog).getByRole("checkbox", { name: label }));
		}
		await userEvent.click(within(dialog).getByRole("button", { name: "ذخیرهٔ جدول" }));
		expect(await within(dialog).findByText("دست‌کم یک ستون انتخاب کنید.")).toBeTruthy();
		expect(calls.some((c) => c.method === "PUT" && c.url.endsWith("/fleet-table"))).toBe(false);
	});
});
