import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { ServerOut } from "@/api/generated/model";
import { formatNumber, formatPercent, t } from "@/strings";
import { ServerCard } from "./ServerCard";

vi.mock("./ServerNameCell", () => ({ ServerNameCell: () => <span>نام سرور</span> }));
vi.mock("./ServerRowActions", () => ({
	ServerRowActions: () => <button type="button">عملیات سرور</button>,
}));

const server = (latest: ServerOut["latest"]): ServerOut => ({
	id: 1,
	name: "de-1",
	alias: "",
	role: "exit",
	status: "online",
	permission: "admin",
	agent_version: "0.3.5",
	category_id: null,
	country: "DE",
	city: null,
	org: null,
	hostname: null,
	public_ip: "203.0.113.9",
	last_seen: 1,
	latest,
});

function show(latest: ServerOut["latest"], canManage = true) {
	render(
		<ul>
			<ServerCard
				server={server(latest)}
				uptime={undefined}
				category="اروپا"
				canManage={canManage}
			/>
		</ul>,
	);
}

// The value of a tile: the text after its label.
const valueOf = (scope: ReturnType<typeof within>, label: string) =>
	scope.getByText(label).nextElementSibling?.textContent ?? "";

const section = (title: string) => {
	const found = screen.getByRole("heading", { name: new RegExp(title) }).closest("section");
	if (!found) throw new Error(title);
	return within(found);
};

describe("ServerCard", () => {
	it("lays the network figures out as tiles with their total", () => {
		show({ rx_bps: 747e6, tx_bps: 781e6, steal_pct: 0, tcp_retrans_pct: 2.6 });
		const bandwidth = section(t.servers.bandwidth);
		expect(valueOf(bandwidth, t.servers.download)).toContain(formatNumber(747));
		expect(valueOf(bandwidth, t.servers.upload)).toContain(formatNumber(781));
		expect(valueOf(bandwidth, t.servers.total)).toContain(formatNumber(1528));
		const quality = section(t.servers.quality);
		expect(valueOf(quality, t.servers.steal)).toContain(formatPercent(0));
		expect(valueOf(quality, t.servers.retrans)).toContain(formatPercent(2.6));
	});

	it("shows the role and the group as chips", () => {
		show({});
		expect(screen.getByText("اروپا")).toBeTruthy();
		expect(screen.getByText(t.servers.expand)).toBeTruthy();
	});

	it("leaves the row actions out for those who cannot manage", () => {
		show({}, false);
		expect(screen.queryByRole("button", { name: "عملیات سرور" })).toBeNull();
	});

	it("offers the row actions to a manager", () => {
		show({});
		expect(screen.getByRole("button", { name: "عملیات سرور" })).toBeTruthy();
	});

	it("shows no total without any traffic", () => {
		show({});
		expect(valueOf(section(t.servers.bandwidth), t.servers.total)).toBe(t.common.none);
	});
});
