import { QueryClient } from "@tanstack/react-query";
import { createMemoryHistory, createRouter } from "@tanstack/react-router";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { AppProviders } from "@/app/providers";
import { routeTree } from "@/routeTree.gen";
import { t } from "@/strings";

const KEY = {
	id: 7,
	kind: "openai",
	label: "main-model",
	model: "model-1",
	hint: "wxyz",
	status: "ok",
	checked: 1700000000,
	created: 1700000000,
	updated: 1700000000,
	in_use: 0,
};

function open(path: string, opts: { credentials?: unknown[]; role?: string } = {}) {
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
			"/assistant/chat": { reply: "Example reply" },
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

it("asks with a stored key chosen by id, never a typed secret, and clears the conversation", async () => {
	const user = userEvent.setup();
	const requests = open("/assistant");
	await user.type(await screen.findByLabelText(t.assistant.ask), "status");
	await user.click(screen.getByRole("button", { name: t.assistant.send }));
	expect(await screen.findByText("Example reply")).toBeTruthy();
	const sent = requests.find((r) => r.url === "/assistant/chat");
	expect(sent).toBeTruthy();
	const body = JSON.parse(String(sent?.init.body));
	expect(body.credential_id).toBe(KEY.id);
	expect(JSON.stringify(sent)).not.toContain("wxyz");
	expect(new Headers(sent?.init.headers).get("X-Model-Key")).toBeNull();
	await user.click(screen.getByRole("button", { name: t.assistant.reset }));
	expect(screen.queryByText("Example reply")).toBeNull();
});

it("points to the key vault when no model key is stored, and has no key field", async () => {
	open("/assistant", { credentials: [{ ...KEY, kind: "cloudflare", model: "" }] });
	expect(await screen.findByText(t.assistant.noCredential)).toBeTruthy();
	expect(screen.getByRole("link", { name: t.assistant.addCredential })).toBeTruthy();
	expect(screen.queryByLabelText(t.assistant.ask)).toBeNull();
});

it("keeps the assistant and the automation page from anyone but the owner", async () => {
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
