const CACHE = "downtimeless-4c437d959c";
const FILES = ["/assets/ChoiceFields-Dc0p_hwS.js","/assets/Collapsible-D58oBmIk.js","/assets/CopyButton-G1u-_2gg.js","/assets/DataTable-thPkqp61.js","/assets/FilterChips-CkKGTFcb.js","/assets/IpText-C6oPwaov.js","/assets/Loadable-Du8pisg9.js","/assets/LtrText-DD-4CTsN.js","/assets/SelectField-DCx7wYeB.js","/assets/StatusChip-DRTHj-Hp.js","/assets/SwitchField-CNaysKO-.js","/assets/_app-Cb7nnCdT.js","/assets/_app-Sr5g8YzV.js","/assets/accent-Beb5rl29.js","/assets/account-BUFWyQuZ.js","/assets/api-keys-DKhvEdCH.js","/assets/assistant-6EwiKmcX.js","/assets/auth-Bk-bHJmk.js","/assets/automation-DXX3oKHA.js","/assets/bgp-EwoUpCK8.js","/assets/checkbox-CdZL6Uq5.js","/assets/cloudflare-C8Qq5wAY.js","/assets/color-MwUzspQ2.js","/assets/credentials-DJDggnSI.js","/assets/index-At7G1M7-.css","/assets/index-BWXL0_ke.js","/assets/issues-D-YRdXt4.js","/assets/issues-TcQ5B-tb.js","/assets/lazyRouteComponent-8AqcYzNQ.js","/assets/link-BShaqITm.js","/assets/login-7riy8vSX.js","/assets/members-BOa8JOKY.js","/assets/members-BP8rR06N.js","/assets/ping-matrix-7OKysW8W.js","/assets/rolldown-runtime-WkwZ5CU-.js","/assets/servers-Bql7-3r4.js","/assets/servers._serverId-CVGyIxU6.js","/assets/servers.index-CZNhc5K1.js","/assets/settings-Dhi1zaj7.js","/assets/tooltip-BwP4coD7.js","/assets/useMatch-CynCopzD.js","/assets/useRefreshAll-DroL51Md.js","/brand/icon-dark.png","/brand/icon-light.png","/brand/logo-dark.webp","/brand/logo-light.webp","/icons/apple-touch-icon.png","/icons/favicon-32.png","/icons/favicon-48.png","/icons/icon-192.png","/icons/icon-512.png","/icons/maskable-192.png","/icons/maskable-512.png","/manifest.webmanifest","/offline.html"];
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
