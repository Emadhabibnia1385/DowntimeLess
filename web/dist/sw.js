const CACHE = "downtimeless-8c51af4d4f";
const FILES = ["/assets/ChoiceFields-d-Pey6nD.js","/assets/Collapsible-BvCk1Ekn.js","/assets/CopyButton-Cfz7u6cz.js","/assets/DataTable-CUN2Bs0H.js","/assets/IpText-DaGM5yAu.js","/assets/Loadable-BA7CyjS_.js","/assets/SelectField-CS03Q9hK.js","/assets/StatusChip-CjS6fqCr.js","/assets/SwitchField-rsNKWwcz.js","/assets/_app-BhkCqOIR.js","/assets/_app-DIaYxDpv.js","/assets/accent-Beb5rl29.js","/assets/account-DHB3legQ.js","/assets/api-keys-BLt11Rn6.js","/assets/assistant-CzIY9lLX.js","/assets/auth-CoQcbihf.js","/assets/automation-D5giUQPN.js","/assets/bgp-DHHGALh3.js","/assets/checkbox-BlvqhMj8.js","/assets/color-MwUzspQ2.js","/assets/credentials-kmYFLywn.js","/assets/index-CGK-DKrD.js","/assets/index-CnT8ULSX.css","/assets/issues-B5pRxJC1.js","/assets/issues-CVnCJdGx.js","/assets/lazyRouteComponent-Dscic01S.js","/assets/link-wX4-ewl8.js","/assets/login-CxEG8XBB.js","/assets/members-BjanuCnm.js","/assets/members-CXwqdlXA.js","/assets/ping-matrix-C1RKCP0d.js","/assets/rolldown-runtime-WkwZ5CU-.js","/assets/servers-DX79sUJR.js","/assets/servers._serverId-7HVui11h.js","/assets/servers.index-CoVfEy_Q.js","/assets/settings-Bnd3FyJf.js","/assets/tooltip-CGC5erRX.js","/assets/useMatch-slRuQOBw.js","/assets/useRefreshAll-BDA4Xnj1.js","/brand/icon-dark.png","/brand/icon-light.png","/brand/logo-dark.webp","/brand/logo-light.webp","/icons/apple-touch-icon.png","/icons/favicon-32.png","/icons/favicon-48.png","/icons/icon-192.png","/icons/icon-512.png","/icons/maskable-192.png","/icons/maskable-512.png","/manifest.webmanifest","/offline.html"];
const NEVER = ["/api/","/agent/","/llms.txt"];
const OFFLINE = "/offline.html";
self.addEventListener("install", (event) => {
	event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (event) => {
	const old = (keys) => keys.filter((key) => key.startsWith("downtimeless-") && key !== CACHE);
	event.waitUntil(
		caches.keys()
			.then((keys) => Promise.all(old(keys).map((key) => caches.delete(key))))
			.then(() => self.clients.claim()),
	);
});
self.addEventListener("fetch", (event) => {
	const { request } = event;
	const { origin, pathname } = new URL(request.url);
	if (request.method !== "GET" || origin !== location.origin) return;
	if (NEVER.some((prefix) => pathname.startsWith(prefix))) return;
	if (request.mode === "navigate") {
		event.respondWith(
			fetch(request).catch(() => caches.open(CACHE).then((cache) => cache.match(OFFLINE))),
		);
		return;
	}
	if (!FILES.includes(pathname)) return;
	event.respondWith(
		caches.open(CACHE).then((cache) => cache.match(request)).then((hit) => hit || fetch(request)),
	);
});
