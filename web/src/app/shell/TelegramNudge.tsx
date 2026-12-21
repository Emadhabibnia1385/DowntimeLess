import { Button, LinkButton } from "@nyxon/nasim";
import { useRouterState } from "@tanstack/react-router";
import { useState } from "react";
import { useMe } from "@/features/auth";
import { TelegramIcon } from "@/shared/icons";
import { t } from "@/strings";

const KEY = "dl-tg-nudge-hidden";

// An account made with a username and password: one quiet line until Telegram is linked.
export function TelegramNudge() {
	const me = useMe();
	const pathname = useRouterState({ select: (state) => state.location.pathname });
	const [hidden, setHidden] = useState(() => sessionStorage.getItem(KEY) === "1");
	if (!me.data || me.data.tg_linked || hidden || pathname === "/account") return null;
	return (
		<div className="flex flex-wrap items-center gap-3 border-b border-border bg-accent-soft px-page py-2.5 text-sm">
			<TelegramIcon aria-hidden className="size-5 shrink-0 text-accent" />
			<span className="min-w-0 flex-1">{t.account.nudge}</span>
			<LinkButton size="sm" href="/account">
				{t.account.nudgeAction}
			</LinkButton>
			<Button
				size="sm"
				variant="ghost"
				onPress={() => {
					sessionStorage.setItem(KEY, "1");
					setHidden(true);
				}}
			>
				{t.account.nudgeLater}
			</Button>
		</div>
	);
}
