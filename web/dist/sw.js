const CACHE = "downtimeless-70354b1169";
const FILES = ["/assets/ChoiceFields-C1ZWAnsE.js","/assets/Collapsible-C_VubMZE.js","/assets/DataTable-CbMT0HRS.js","/assets/StatusChip-wZqA5aRM.js","/assets/SwitchField-BsGC3l86.js","/assets/_app-DaF8elC_.js","/assets/_app-hl09BNbP.js","/assets/accent-Beb5rl29.js","/assets/account-C_UoCtwU.js","/assets/api-keys-kJl7xc5f.js","/assets/assistant-w7lmmwNd.js","/assets/auth-BXWaufOV.js","/assets/automation--G9D2cEH.js","/assets/color-MwUzspQ2.js","/assets/credentials-DZxZvj5A.js","/assets/index-B0cCiYvr.js","/assets/index-CtmAn2sG.css","/assets/issues-BvjVbI5Q.js","/assets/issues-DFAVg_Nd.js","/assets/lazyRouteComponent-fqoAmNYr.js","/assets/link-DFTIqIbf.js","/assets/login-CpyJCiBq.js","/assets/members-BgesKkU7.js","/assets/members-Cyf2aZl3.js","/assets/ping-matrix-CFj6dyWB.js","/assets/rolldown-runtime-WkwZ5CU-.js","/assets/servers-aIEjCeV5.js","/assets/servers._serverId-VD_8DvpD.js","/assets/servers.index-Adwe3oTK.js","/assets/settings-CUkc7GzK.js","/assets/tooltip-DfikrkZ6.js","/assets/useMatch-SodlZ99V.js","/assets/useRefreshAll-BMu-tuUq.js","/brand/icon-dark.png","/brand/icon-light.png","/brand/logo-dark.webp","/brand/logo-light.webp","/icons/apple-touch-icon.png","/icons/favicon-32.png","/icons/favicon-48.png","/icons/icon-192.png","/icons/icon-512.png","/icons/maskable-192.png","/icons/maskable-512.png","/manifest.webmanifest","/offline.html"];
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
