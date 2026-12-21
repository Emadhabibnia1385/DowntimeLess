import type { ComponentType, SVGProps } from "react";
import {
	AccountIcon,
	BgpIcon,
	BoltIcon,
	CloudIcon,
	DashboardIcon,
	IssuesIcon,
	KeyIcon,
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
		| "/bgp"
		| "/api-keys"
		| "/assistant"
		| "/automation"
		| "/cloudflare"
		| "/members"
		| "/account";
	label: string;
	icon: Icon;
	/** Shown in the phone's bottom bar too. */
	primary?: boolean;
	ownerOnly?: boolean;
	/** The owner and admins. */
	staffOnly?: boolean;
};

export const NAV: readonly NavItem[] = [
	{ to: "/", label: t.nav.dashboard, icon: DashboardIcon, primary: true },
	{ to: "/servers", label: t.nav.servers, icon: ServerIcon, primary: true },
	{ to: "/issues", label: t.nav.issues, icon: IssuesIcon, primary: true },
	{ to: "/ping-matrix", label: t.nav.pingMatrix, icon: PingIcon, primary: true },
	{ to: "/bgp", label: t.bgp.title, icon: BgpIcon },
	{ to: "/members", label: t.nav.members, icon: UsersIcon, ownerOnly: true },
	{ to: "/assistant", label: t.assistant.title, icon: BoltIcon, staffOnly: true },
	{ to: "/automation", label: t.automation.title, icon: ShieldIcon, ownerOnly: true },
	{ to: "/cloudflare", label: t.cloudflare.title, icon: CloudIcon, ownerOnly: true },
	{ to: "/api-keys", label: t.nav.apiKeys, icon: KeyIcon, ownerOnly: true },
	{ to: "/account", label: t.nav.account, icon: AccountIcon, primary: true },
];

/** Whether the current address belongs to a nav item (the dashboard only on its own path). */
export function isCurrent(item: NavItem, pathname: string): boolean {
	return item.to === "/"
		? pathname === "/"
		: pathname === item.to || pathname.startsWith(`${item.to}/`);
}
