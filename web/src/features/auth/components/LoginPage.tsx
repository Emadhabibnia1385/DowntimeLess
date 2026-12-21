import { zodResolver } from "@hookform/resolvers/zod";
import {
	Button,
	CopyField,
	FormRoot,
	LinkButton,
	Notice,
	Spinner,
	SubmitButton,
	Tabs,
	TextField,
	toast,
	useTheme,
} from "@nyxon/nasim";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { authTelegramWebapp, useAuthLogin, useAuthRegistration } from "@/api/generated/auth/auth";
import type { UserOut } from "@/api/generated/model";
import { errorMessage } from "@/api/transport";
import { brandLogo } from "@/shared/brand";
import { Footer } from "@/shared/Footer";
import { BoltIcon, ServerIcon, ShieldIcon, TelegramIcon } from "@/shared/icons";
import { QRCode } from "@/shared/QRCode";
import { useDocumentTitle } from "@/shared/useDocumentTitle";
import { t } from "@/strings";
import { miniAppInitData } from "../miniApp";
import { safeRedirect } from "../pending";
import { useStartSession } from "../session";
import { useOnceDone } from "../useOnceDone";
import { useTelegramLogin } from "../useTelegramLogin";
import { RegisterForm } from "./RegisterForm";

const schema = z.object({
	username: z.string().trim().min(1, { error: t.login.needBoth }),
	password: z.string().min(1, { error: t.login.needBoth }),
});
type Values = z.input<typeof schema>;

function Divider() {
	return (
		<div className="flex items-center gap-3 text-xs text-muted">
			<span className="h-px flex-1 bg-border" />
			<span>{t.login.or}</span>
			<span className="h-px flex-1 bg-border" />
		</div>
	);
}

// A Mini App signs in at once from its launch data; the query makes StrictMode ask only once.
function useMiniAppLogin(onDone: (user: UserOut) => void) {
	const initData = miniAppInitData();
	const query = useQuery({
		queryKey: ["telegram-webapp"],
		queryFn: () => authTelegramWebapp({ init_data: initData ?? "" }),
		enabled: initData !== null,
		retry: false,
		staleTime: Number.POSITIVE_INFINITY,
	});
	useOnceDone(query.data, onDone);
	return { isLoading: initData !== null && query.isPending, error: query.error };
}

const FEATURES = [
	{ icon: ServerIcon, title: t.login.featureFleet, text: t.login.featureFleetText },
	{ icon: BoltIcon, title: t.login.featureAgent, text: t.login.featureAgentText },
	{ icon: ShieldIcon, title: t.login.featureSafe, text: t.login.featureSafeText },
] as const;

// The brand side of the page: what the panel does, in three lines. Wide screens only.
function Showcase() {
	const { scheme } = useTheme();
	return (
		<aside className="relative hidden overflow-hidden rounded-3xl border border-border bg-surface p-10 lg:flex lg:flex-col lg:justify-between">
			<div
				aria-hidden
				className="pointer-events-none absolute -top-24 -end-24 size-72 rounded-full bg-accent-soft blur-3xl"
			/>
			<div
				aria-hidden
				className="pointer-events-none absolute -bottom-32 -start-16 size-80 rounded-full bg-accent-soft opacity-60 blur-3xl"
			/>
			<img
				src={brandLogo(scheme)}
				alt=""
				width={1200}
				height={339}
				className="relative h-auto w-56"
			/>
			<div className="relative flex flex-col gap-8">
				<div className="flex flex-col gap-3">
					<p className="text-3xl font-bold leading-snug">{t.login.headline}</p>
					<p className="max-w-md leading-8 text-muted">{t.login.subline}</p>
				</div>
				<ul className="flex flex-col gap-5">
					{FEATURES.map((f) => (
						<li key={f.title} className="flex items-start gap-4">
							<span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-accent-soft text-accent">
								<f.icon aria-hidden className="size-6" />
							</span>
							<span className="flex flex-col gap-1">
								<span className="font-semibold">{f.title}</span>
								<span className="text-sm leading-6 text-muted">{f.text}</span>
							</span>
						</li>
					))}
				</ul>
			</div>
			<p className="relative text-xs text-muted">{t.login.trust}</p>
		</aside>
	);
}

type Mode = "login" | "register";
const isMode = (id: string): id is Mode => id === "login" || id === "register";

// Telegram or a password; a new account lands on its account page to link Telegram.
export function LoginPage({ redirect }: { redirect: string | undefined }) {
	useDocumentTitle(t.login.title);
	const navigate = useNavigate();
	const startSession = useStartSession();
	const done = (user: UserOut) => {
		startSession(user);
		void navigate({ to: safeRedirect(redirect), replace: true });
	};
	const registered = (user: UserOut) => {
		startSession(user);
		toast.success(t.login.welcome, { description: t.login.welcomeLink });
		void navigate({ to: "/account", replace: true });
	};
	const telegram = useTelegramLogin(done);
	const miniApp = useMiniAppLogin(done);
	const login = useAuthLogin({ mutation: { onSuccess: done } });
	const form = useForm<Values>({
		resolver: zodResolver(schema),
		defaultValues: { username: "", password: "" },
	});
	const problem = telegram.failure ?? (miniApp.error ? errorMessage(miniApp.error) : null);
	const link = telegram.deepLink;
	const { scheme } = useTheme();
	const registration = useAuthRegistration();
	const [mode, setMode] = useState<Mode>("login");
	const canSignUp = registration.data?.open === true;

	const signIn = (
		<div className="flex flex-col gap-5 pt-2">
			{miniApp.isLoading ? (
				<div className="flex items-center justify-center gap-2 text-sm">
					<Spinner size="sm" />
					{t.login.miniApp}
				</div>
			) : link ? (
				<div className="flex flex-col items-center gap-4 text-center">
					<div className="flex items-center gap-2 font-medium">
						<Spinner size="sm" />
						{t.login.waitingTitle}
					</div>
					<p className="text-sm leading-7 text-muted">{t.login.waiting}</p>
					<LinkButton href={link} target="_blank" size="lg" fullWidth>
						<TelegramIcon aria-hidden />
						{t.login.openInTelegram}
					</LinkButton>
					<QRCode value={link} label={t.login.qrLabel} />
					<p className="text-xs text-muted">{t.login.scan}</p>
					<div className="w-full min-w-0">
						<CopyField label={t.login.linkLabel} value={link} />
					</div>
					<Button variant="ghost" onPress={telegram.cancel}>
						{t.login.cancel}
					</Button>
				</div>
			) : (
				<div className="flex flex-col gap-2">
					<Button size="lg" fullWidth isPending={telegram.isStarting} onPress={telegram.begin}>
						<TelegramIcon aria-hidden />
						{telegram.isStarting ? t.login.opening : t.login.telegram}
					</Button>
					<p className="text-center text-xs leading-6 text-muted">{t.login.telegramHint}</p>
				</div>
			)}

			<Divider />

			<FormRoot
				form={form}
				className="flex flex-col gap-3 text-start"
				onSubmit={(values) =>
					login.mutate({
						data: { username: values.username.trim(), password: values.password },
					})
				}
			>
				<TextField
					name="username"
					dir="ltr"
					label={t.login.username}
					autoComplete="username"
					spellCheck={false}
				/>
				<TextField
					name="password"
					dir="ltr"
					type="password"
					label={t.login.password}
					autoComplete="current-password"
				/>
				{login.error ? (
					<Notice tone="danger" role="alert">
						{errorMessage(login.error)}
					</Notice>
				) : null}
				<SubmitButton size="lg" fullWidth>
					{t.login.submit}
				</SubmitButton>
			</FormRoot>
			{canSignUp ? (
				<p className="flex flex-wrap items-center justify-center gap-1 text-sm text-muted">
					{t.login.noAccount}
					<Button variant="ghost" size="sm" onPress={() => setMode("register")}>
						{t.login.toRegister}
					</Button>
				</p>
			) : null}
		</div>
	);

	const signUp = (
		<div className="flex flex-col gap-4 pt-2">
			<RegisterForm onDone={registered} />
			<ol className="flex flex-col gap-2 rounded-2xl bg-surface-secondary p-4 text-sm leading-6 text-muted">
				<li>{t.login.stepAccount}</li>
				<li>{t.login.stepTelegram}</li>
				<li>{t.login.stepServers}</li>
			</ol>
			<p className="flex flex-wrap items-center justify-center gap-1 text-sm text-muted">
				{t.login.haveAccount}
				<Button variant="ghost" size="sm" onPress={() => setMode("login")}>
					{t.login.toLogin}
				</Button>
			</p>
		</div>
	);

	return (
		<div className="flex min-h-dvh flex-col bg-background px-page text-foreground">
			<div className="mx-auto grid w-full max-w-6xl flex-1 items-stretch gap-8 py-8 lg:grid-cols-[minmax(0,1fr)_28rem] lg:py-12">
				<Showcase />
				<div className="flex flex-col justify-center gap-6">
					<div className="flex flex-col items-center gap-3 text-center lg:hidden">
						<h1>
							<img
								src={brandLogo(scheme)}
								alt={t.brand.logoAlt}
								width={1200}
								height={339}
								className="mx-auto h-auto w-60 max-w-full"
							/>
						</h1>
						<p className="max-w-xs text-sm leading-6 text-muted">{t.login.subline}</p>
					</div>
					<section className="flex flex-col gap-4 rounded-3xl border border-border bg-surface p-5 shadow-surface sm:p-7">
						<div className="hidden flex-col gap-1 lg:flex">
							<h1 className="text-2xl font-bold">
								{mode === "register" && canSignUp ? t.register.title : t.login.welcomeBack}
							</h1>
							<p className="text-sm leading-6 text-muted">
								{mode === "register" && canSignUp ? t.login.registerLead : t.login.lead}
							</p>
						</div>
						{problem ? (
							<Notice tone="danger" role="alert">
								{problem}
							</Notice>
						) : null}
						{canSignUp ? (
							<Tabs
								label={t.login.modes}
								selectedKey={mode}
								onSelectionChange={(id) => isMode(id) && setMode(id)}
								isFlush
								items={[
									{ id: "login", label: t.login.tabLogin, content: signIn },
									{ id: "register", label: t.login.tabRegister, content: signUp },
								]}
							/>
						) : (
							signIn
						)}
					</section>
				</div>
			</div>
			<Footer />
		</div>
	);
}
