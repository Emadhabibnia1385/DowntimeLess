import { QueryClient } from "@tanstack/react-query";
import { createMemoryHistory, createRouter } from "@tanstack/react-router";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { AppProviders } from "@/app/providers";
import { routeTree } from "@/routeTree.gen";
import { t } from "@/strings";

const KEY = {
	id: 7,
	kind: "anthropic",
	label: "main-model",
	model: "model-1",
	hint: "wxyz",
	status: "ok",
	checked: 1700000000,
	created: 1700000000,
	updated: 1700000000,
	in_use: 0,
};

const ACTION = {
	id: 3,
	conversation_id: 5,
	server_id: 1,
	server_name: "edge-1",
	kind: "reboot",
	args: {},
	reason: "kernel update pending",
	rollback: "nothing to undo",
	status: "pending",
	auto: false,
	job_id: null,
	result: "",
	created: 1700000000,
	expires: 1700086400,
	decided_by: null,
	decided_at: null,
};
const DETAIL = {
	conversation: {
		id: 5,
		title: "status",
		source: "web",
		status: "idle",
		report: "",
		created: 1700000000,
		updated: 1700000000,
	},
	messages: [
		{ id: 1, role: "user", content: "status", ts: 1700000000 },
		{ id: 2, role: "tool", content: "list_servers: raw tool output", ts: 1700000001 },
		{ id: 3, role: "assistant", content: "Example reply", ts: 1700000002 },
	],
	actions: [ACTION],
};

const SERVER = { server_id: 1, server_name: "edge-1", state: "ok", blocked: "", error: "" };
const SSH = {
	public_key: "ssh-ed25519 example",
	servers: [
		{ ...SERVER, via: "edge-2", port: 22, checked: 1700000000 },
		{ ...SERVER, server_id: 2, server_name: "edge-2", state: "", via: "", port: null, checked: 0 },
		{
			...SERVER,
			server_id: 3,
			server_name: "host-1",
			state: "",
			blocked: "excluded",
			via: "",
			port: null,
			checked: 0,
		},
	],
};

function open(
	path: string,
	opts: {
		credentials?: unknown[];
		role?: string;
		noModel?: boolean;
		detail?: unknown;
		actions?: unknown[];
	} = {},
) {
	const requests: { url: string; init: RequestInit }[] = [];
	vi.stubGlobal("fetch", async (input: RequestInfo | URL, init: RequestInit = {}) => {
		const url = new URL(String(input), "http://localhost").pathname.replace("/api/v1", "");
		const role = opts.role ?? "owner";
		const data: Record<string, unknown> = {
			"/auth/me": { id: 1, name: "Test", role, workspace: { id: 1, role, name: "Test" } },
			"/servers": [
				{ id: 1, name: "edge-1", alias: "", status: "online", public_ip: "192.0.2.1", latest: {} },
			],
			"/credentials": opts.credentials ?? [KEY],
			"/automation": { rules: [], admins: [] },
			"/automation/approvals": [],
			"/ai/settings": {
				credential_id: opts.noModel ? null : 7,
				schedule_on: false,
				interval_s: 3600,
				checklist: ["issues"],
				auto_apply: false,
				auto_kinds: [],
				telegram_report: true,
				intervals: [1800, 3600],
				checklist_options: ["issues", "tunnels"],
				auto_options: ["vacuum_logs", "tunnel_restart"],
				next_run: 0,
				updated: 0,
			},
			"/ai/conversations": init.method === "POST" ? (opts.detail ?? DETAIL) : [],
			"/ai/conversations/5": opts.detail ?? DETAIL,
			"/ai/conversations/5/stop": DETAIL.conversation,
			"/ssh": SSH,
			"/ssh/install": SSH,
			"/ai/actions": opts.actions ?? [ACTION],
			"/ai/actions/3/decide": { ...ACTION, status: "queued", job_id: 9 },
		};
		if (init.method && init.method !== "GET") requests.push({ url, init });
		return Response.json(data[url] ?? []);
	});
	const router = createRouter({
		routeTree,
		history: createMemoryHistory({ initialEntries: [path] }),
	});
	render(
		<AppProviders
			router={router}
			queryClient={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
		/>,
	);
	return requests;
}

beforeEach(() => {
	window.scrollTo = () => {};
});
afterEach(() => vi.unstubAllGlobals());

it("chats through the stored settings, hides tool output and asks before a proposed change runs", async () => {
	const user = userEvent.setup();
	const requests = open("/assistant");
	await user.type(await screen.findByLabelText(t.assistant.ask), "status");
	await user.click(screen.getByRole("button", { name: t.assistant.send }));
	expect(await screen.findByText("Example reply")).toBeTruthy();
	expect(screen.queryByText(/raw tool output/)).toBeNull();
	const sent = requests.find((r) => r.url === "/ai/conversations");
	expect(JSON.parse(String(sent?.init.body))).toEqual({ message: "status" });
	expect(JSON.stringify(requests)).not.toContain("wxyz");
	await user.click(screen.getByRole("button", { name: t.assistant.approve }));
	expect(requests.some((r) => r.url.includes("/decide"))).toBe(false); // a dialog first
	const dialog = await screen.findByRole("alertdialog");
	await user.click(within(dialog).getByRole("button", { name: t.assistant.approve }));
	await waitFor(() => expect(requests.some((r) => r.url === "/ai/actions/3/decide")).toBe(true));
	const decided = requests.find((r) => r.url === "/ai/actions/3/decide");
	expect(JSON.parse(String(decided?.init.body))).toEqual({ approve: true });
});

it("points to the settings when no model key is chosen", async () => {
	open("/assistant", { noModel: true });
	expect(await screen.findByText(t.assistant.noCredential)).toBeTruthy();
	expect(screen.queryByLabelText(t.assistant.ask)).toBeNull();
});

it("keeps auto-apply off and its kinds locked until the owner turns it on", async () => {
	const user = userEvent.setup();
	open("/assistant?tab=settings");
	const auto = await screen.findByRole("switch", { name: t.assistant.autoApply });
	expect((auto as HTMLInputElement).checked).toBe(false);
	const kind = screen.getByRole("checkbox", { name: t.assistant.kinds.vacuum_logs });
	expect((kind as HTMLInputElement).disabled).toBe(true);
	expect(screen.queryByRole("checkbox", { name: t.assistant.kinds.reboot })).toBeNull();
	await user.click(auto);
	expect(
		(screen.getByRole("checkbox", { name: t.assistant.kinds.vacuum_logs }) as HTMLInputElement)
			.disabled,
	).toBe(false);
});

it("keeps the assistant and the automation page from viewers", async () => {
	open("/assistant", { role: "viewer" });
	expect(await screen.findByText(t.automation.ownerOnlyTitle)).toBeTruthy();
	expect(screen.queryByLabelText(t.assistant.ask)).toBeNull();
});

it("shows a stored key as its last characters only and offers no way to read it back", async () => {
	open("/automation");
	const tab = await screen.findByRole("tab", { name: t.automation.tabCredentials });
	await userEvent.setup().click(tab);
	expect(await screen.findByText(KEY.label)).toBeTruthy();
	expect(screen.getByText(/wxyz/)).toBeTruthy();
	expect(document.body.textContent).not.toMatch(/secret/i);
	await waitFor(() =>
		expect(screen.getByRole("button", { name: t.automation.credentialTest })).toBeTruthy(),
	);
});

it("needs a DNS preview before a DNS rule can be saved and sends nothing without one", async () => {
	const user = userEvent.setup();
	const requests = open("/automation", {
		credentials: [{ ...KEY, id: 9, kind: "cloudflare", label: "cf", model: "" }],
	});
	await user.click(await screen.findByRole("button", { name: t.automation.addDns }));
	const save = await screen.findByRole("button", { name: t.automation.save });
	expect((save as HTMLButtonElement).disabled).toBe(true);
	expect(requests.filter((r) => r.url.includes("/dns"))).toHaveLength(0);
});

it("shows the exact command of a change before it is approved", async () => {
	const change = {
		...ACTION,
		kind: "server_change",
		rollback: "",
		args: {
			title: "Tunnel",
			command: "systemctl enable --now bp-x",
			verify: "nc -z 127.0.0.1 9500",
		},
	};
	open("/assistant?tab=reports", { actions: [change] });
	expect(await screen.findByText("systemctl enable --now bp-x")).toBeTruthy();
	expect(screen.getByText("nc -z 127.0.0.1 9500")).toBeTruthy();
	expect(screen.getByText(t.assistant.noRollback)).toBeTruthy();
});

it("stops a running turn", async () => {
	const user = userEvent.setup();
	const running = { ...DETAIL, conversation: { ...DETAIL.conversation, status: "running" } };
	const requests = open("/assistant", { detail: running });
	await user.type(await screen.findByLabelText(t.assistant.ask), "status");
	await user.click(screen.getByRole("button", { name: t.assistant.send }));
	await user.click(await screen.findByRole("button", { name: t.assistant.stop }));
	await waitFor(() =>
		expect(requests.some((r) => r.url === "/ai/conversations/5/stop")).toBe(true),
	);
});

it("puts the panel's key on servers only after the owner confirms", async () => {
	const user = userEvent.setup();
	const requests = open("/assistant?tab=settings");
	await user.click(await screen.findByText(t.assistant.ssh.installAll, {}, { timeout: 4000 }));
	expect(requests).toHaveLength(0);
	const dialog = await screen.findByRole("alertdialog", {}, { timeout: 4000 });
	await user.click(within(dialog).getByRole("button", { name: t.assistant.ssh.install }));
	await waitFor(() => expect(requests.some((r) => r.url === "/ssh/install")).toBe(true));
	expect(screen.getByText(t.assistant.ssh.via("edge-2"))).toBeTruthy();
	expect(screen.getByText(t.assistant.ssh.blocked.excluded)).toBeTruthy();
});

it("shows an admin the SSH state but no way to change it", async () => {
	open("/assistant?tab=settings", { role: "admin" });
	expect(await screen.findByText(t.assistant.ssh.title)).toBeTruthy();
	expect(await screen.findByText("host-1")).toBeTruthy();
	expect(screen.queryByRole("button", { name: t.assistant.ssh.installAll })).toBeNull();
});
