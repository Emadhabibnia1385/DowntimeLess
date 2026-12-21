import { AppShell, OfflineBanner } from "@nyxon/nasim";
import { Outlet, useRouterState } from "@tanstack/react-router";
import { AuthGate, useRole } from "@/features/auth";
import { Footer } from "@/shared/Footer";
import { t } from "@/strings";
import { BottomBar } from "./BottomBar";
import { Brand } from "./Brand";
import { isCurrent, NAV } from "./nav";
import { SidebarAccount } from "./SidebarAccount";
import { TelegramNudge } from "./TelegramNudge";
import { TopClock } from "./TopClock";
import { WorkspaceSwitcher } from "./WorkspaceSwitcher";

function Shell() {
	const pathname = useRouterState({ select: (state) => state.location.pathname });
	const role = useRole();
	const items = NAV.filter(
		(item) =>
			(!item.ownerOnly || role === "owner") &&
			(!item.staffOnly || role === "owner" || role === "admin"),
	);
	return (
		<AppShell
			brand={<Brand />}
			navLabel={t.nav.label}
			nav={items.map((item) => ({
				href: item.to,
				label: item.label,
				icon: <item.icon className="size-5" />,
				isCurrent: isCurrent(item, pathname),
			}))}
			banner={
				<>
					<OfflineBanner />
					<TelegramNudge />
				</>
			}
			topbar={
				<>
					<TopClock />
					<WorkspaceSwitcher />
				</>
			}
			sidebarFooter={<SidebarAccount />}
		>
			<div className="flex min-h-full flex-col">
				<div className="flex-1">
					<Outlet />
				</div>
				<Footer />
				<div aria-hidden className="h-24 lg:hidden" />
			</div>
			<BottomBar />
		</AppShell>
	);
}

// The pathless layout every signed-in screen lives in: the auth gate, then the app frame.
export function AppLayout() {
	return (
		<AuthGate>
			<Shell />
		</AuthGate>
	);
}
