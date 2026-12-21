const CACHE = "downtimeless-cffde9f51c";
const FILES = ["/assets/ChoiceFields-DaneHjPr.js","/assets/Collapsible-f7cDQ8we.js","/assets/CopyButton-Cxr1SA1i.js","/assets/DataTable-B0Q5ibAT.js","/assets/Loadable-vUYyceOa.js","/assets/SelectField-C8YNSIek.js","/assets/StatusChip-CM1ZytvB.js","/assets/SwitchField-DznzLsPr.js","/assets/_app-CtUjIoxa.js","/assets/_app-Dcv9EZth.js","/assets/accent-Beb5rl29.js","/assets/account-CHvrduwS.js","/assets/api-keys-DiSjJ4Mm.js","/assets/assistant-DIqcbhZh.js","/assets/auth-BB4tPxhO.js","/assets/automation-CIrI56vX.js","/assets/bgp-CK9fPv6u.js","/assets/bgp-mpJ9qj0c.js","/assets/color-MwUzspQ2.js","/assets/credentials-CuBi6izb.js","/assets/index-BiKJn1if.css","/assets/index-NwAlyUyN.js","/assets/issues-DGvw3_s-.js","/assets/issues-wYLEKPox.js","/assets/lazyRouteComponent-Br33AVHQ.js","/assets/link-qvKFKg7H.js","/assets/login-Cy2x9ksd.js","/assets/members-DcKA1LyZ.js","/assets/members-P15prhEH.js","/assets/ping-matrix-BrjefOki.js","/assets/rolldown-runtime-WkwZ5CU-.js","/assets/servers-Cb5t-AyT.js","/assets/servers._serverId-De1itwpU.js","/assets/servers.index-I0XzBtMv.js","/assets/settings-DwxFUY41.js","/assets/tooltip-C4xZYQZv.js","/assets/useMatch-umR9_CPb.js","/assets/useRefreshAll-lBZg3JOj.js","/brand/icon-dark.png","/brand/icon-light.png","/brand/logo-dark.webp","/brand/logo-light.webp","/icons/apple-touch-icon.png","/icons/favicon-32.png","/icons/favicon-48.png","/icons/icon-192.png","/icons/icon-512.png","/icons/maskable-192.png","/icons/maskable-512.png","/manifest.webmanifest","/offline.html"];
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
