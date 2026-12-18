import type { ComponentType, SVGProps } from "react";
import {
	AccountIcon,
	BoltIcon,
	ChartIcon,
	DashboardIcon,
	IssuesIcon,
	KeyIcon,
	PanelIcon,
	PingIcon,
	ServerIcon,
	ShieldIcon,
	UsersIcon,
} from "@/shared/icons";
import { t } from "@/strings";

type Icon = ComponentType<SVGProps<SVGSVGElement>>;

export type NavItem = {
	to:
		| "/"
		| "/servers"
		| "/issues"
		| "/ping-matrix"
		| "/traffic"
		| "/ssl"
		| "/panel"
		| "/api-keys"
		| "/assistant"
		| "/automation"
		| "/members"
		| "/account";
	label: string;
	icon: Icon;
	/** Shown in the phone's bottom bar too. */
	primary?: boolean;
	ownerOnly?: boolean;
	/** Only while some server of the workspace reports a PasarGuard panel. */
	panelOnly?: boolean;
};

export const NAV: readonly NavItem[] = [
	{ to: "/", label: t.nav.dashboard, icon: DashboardIcon, primary: true },
	{ to: "/servers", label: t.nav.servers, icon: ServerIcon, primary: true },
	{ to: "/issues", label: t.nav.issues, icon: IssuesIcon, primary: true },
	{ to: "/ping-matrix", label: t.nav.pingMatrix, icon: PingIcon, primary: true },
	{ to: "/traffic", label: t.nav.traffic, icon: ChartIcon, primary: true },
	{ to: "/ssl", label: t.nav.ssl, icon: ShieldIcon },
	{ to: "/panel", label: t.nav.panel, icon: PanelIcon, panelOnly: true },
	{ to: "/members", label: t.nav.members, icon: UsersIcon, ownerOnly: true },
	{ to: "/assistant", label: t.assistant.title, icon: BoltIcon, ownerOnly: true },
	{ to: "/automation", label: t.automation.title, icon: ShieldIcon, ownerOnly: true },
	{ to: "/api-keys", label: t.nav.apiKeys, icon: KeyIcon, ownerOnly: true },
	{ to: "/account", label: t.nav.account, icon: AccountIcon },
];

/** Whether the current address belongs to a nav item (the dashboard only on its own path). */
export function isCurrent(item: NavItem, pathname: string): boolean {
	return item.to === "/"
		? pathname === "/"
		: pathname === item.to || pathname.startsWith(`${item.to}/`);
}
