const CACHE = "downtimeless-4303393425";
const FILES = ["/assets/ChoiceFields-4TtqUkoW.js","/assets/Collapsible-DznRlF3X.js","/assets/CopyButton-BWMSBvS1.js","/assets/DataTable-CrANoCUf.js","/assets/Loadable-5KhDY7BP.js","/assets/SelectField-C0uWuTm7.js","/assets/StaticTable-DOW1JwBF.js","/assets/StatusChip-BYrcWyU7.js","/assets/SwitchField-DSGpwZg5.js","/assets/_app-C4u5Pyrd.js","/assets/_app-DhWVUTrx.js","/assets/accent-Beb5rl29.js","/assets/account-CXyG4QB1.js","/assets/api-keys-B_vfjFlu.js","/assets/assistant-DR1eZ8X5.js","/assets/auth-CvooICjn.js","/assets/automation-DOV6SgGM.js","/assets/bgp-DNPGnQMO.js","/assets/bgp-V7icyIMe.js","/assets/color-MwUzspQ2.js","/assets/credentials-CbffQ34F.js","/assets/digits-D0gBAlY0.js","/assets/index-B4LjZNem.css","/assets/index-BXbmcyYf.js","/assets/issues-I1Fjr2JO.js","/assets/issues-WrMtccbd.js","/assets/lazyRouteComponent-DIhK3-I2.js","/assets/link-DLkP_ptr.js","/assets/login-KJI-HKds.js","/assets/members-BoO9Cqw5.js","/assets/members-ChPTeRSR.js","/assets/ping-matrix-5SfXuTiC.js","/assets/rolldown-runtime-WkwZ5CU-.js","/assets/servers-BCxoW6d-.js","/assets/servers._serverId-DaHNDQbC.js","/assets/servers.index-BhlIqNgq.js","/assets/settings-Cda8PymC.js","/assets/tooltip-UNMu5d_a.js","/assets/useHighlightSelectionDescription-BVxxgEUP.js","/assets/useMatch-Br3cuWc9.js","/assets/useRefreshAll-BI7ftWbU.js","/brand/icon-dark.png","/brand/icon-light.png","/brand/logo-dark.webp","/brand/logo-light.webp","/icons/apple-touch-icon.png","/icons/favicon-32.png","/icons/favicon-48.png","/icons/icon-192.png","/icons/icon-512.png","/icons/maskable-192.png","/icons/maskable-512.png","/manifest.webmanifest","/offline.html"];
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
