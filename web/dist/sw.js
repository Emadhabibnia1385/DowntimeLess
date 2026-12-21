const CACHE = "downtimeless-77f17b3917";
const FILES = ["/assets/ChoiceFields-DaneHjPr.js","/assets/Collapsible-f7cDQ8we.js","/assets/CopyButton-Cxr1SA1i.js","/assets/DataTable-B0Q5ibAT.js","/assets/Loadable-vUYyceOa.js","/assets/SelectField-C8YNSIek.js","/assets/StatusChip-CM1ZytvB.js","/assets/SwitchField-DznzLsPr.js","/assets/_app-BUjCbsAm.js","/assets/_app-C_ghfCO_.js","/assets/accent-Beb5rl29.js","/assets/account-sYhwSiv9.js","/assets/api-keys-DiSjJ4Mm.js","/assets/assistant-BklvG-qc.js","/assets/auth-BB4tPxhO.js","/assets/automation-BQUqMIm7.js","/assets/bgp-CK9fPv6u.js","/assets/bgp-mpJ9qj0c.js","/assets/color-MwUzspQ2.js","/assets/credentials-CuBi6izb.js","/assets/index-BBNLruHD.css","/assets/index-Do8MWG24.js","/assets/issues-CWKqj67V.js","/assets/issues-QJNTIzOj.js","/assets/lazyRouteComponent-Br33AVHQ.js","/assets/link-qvKFKg7H.js","/assets/login-B6hgCAWQ.js","/assets/members-DcKA1LyZ.js","/assets/members-P15prhEH.js","/assets/ping-matrix-BF9pk8p-.js","/assets/rolldown-runtime-WkwZ5CU-.js","/assets/servers-CemQ7BQB.js","/assets/servers._serverId-Chnw4OAf.js","/assets/servers.index-AeIvRfgv.js","/assets/settings-La_Gk5be.js","/assets/tooltip-C4xZYQZv.js","/assets/useMatch-umR9_CPb.js","/assets/useRefreshAll-lBZg3JOj.js","/brand/icon-dark.png","/brand/icon-light.png","/brand/logo-dark.webp","/brand/logo-light.webp","/icons/apple-touch-icon.png","/icons/favicon-32.png","/icons/favicon-48.png","/icons/icon-192.png","/icons/icon-512.png","/icons/maskable-192.png","/icons/maskable-512.png","/manifest.webmanifest","/offline.html"];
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
