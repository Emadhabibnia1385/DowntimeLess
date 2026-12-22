const CACHE = "downtimeless-d37758ae3e";
const FILES = ["/assets/ChoiceFields-D2FLXM8Q.js","/assets/Collapsible-BzRHtUkx.js","/assets/CopyButton-C-f-N2Op.js","/assets/DataTable-LZ1J99S_.js","/assets/FilterChips-DlrZNzR2.js","/assets/Loadable-7dBCa5u7.js","/assets/LtrText-C4ywWpQt.js","/assets/SelectField-fkyQziWP.js","/assets/StaticTable-BGQZY5fY.js","/assets/StatusChip-CRAXbX7k.js","/assets/SwitchField-Bx4rdcGA.js","/assets/_app-BprnOogP.js","/assets/_app-hb2Ll-DY.js","/assets/accent-Beb5rl29.js","/assets/account-Kwkbe4Rs.js","/assets/api-keys-CCLTTk4W.js","/assets/assistant-23Nvr6Cp.js","/assets/auth-I8XTv4ls.js","/assets/automation-CWnbFzGQ.js","/assets/bgp-Db5jbET0.js","/assets/bgp-i3E9qZ4d.js","/assets/cloudflare-DnS5tVkI.js","/assets/color-MwUzspQ2.js","/assets/credentials-GQ1Xz4S9.js","/assets/digits-D0gBAlY0.js","/assets/index-DHuggngW.js","/assets/index-eoHkDagA.css","/assets/issues-DpP2C89Z.js","/assets/issues-wb3EpDq4.js","/assets/lazyRouteComponent-Jca-dnBU.js","/assets/link-gUuMzJYD.js","/assets/login-D2ML93MU.js","/assets/members-DVG4T8xT.js","/assets/members-DYRtebUW.js","/assets/ping-matrix-gPYNERf9.js","/assets/rolldown-runtime-WkwZ5CU-.js","/assets/servers-h61ct_TY.js","/assets/servers._serverId-AYCwI5XE.js","/assets/servers.index-CAagjJhB.js","/assets/settings-40Ihii3j.js","/assets/tooltip-e4BFxTk2.js","/assets/useHighlightSelectionDescription-CqGtUMX4.js","/assets/useMatch-Cge0HNB8.js","/assets/useNumberFormatter-I0_VyLXS.js","/assets/useRefreshAll-CcIHHWE2.js","/brand/icon-dark.png","/brand/icon-light.png","/brand/logo-dark.webp","/brand/logo-light.webp","/icons/apple-touch-icon.png","/icons/favicon-32.png","/icons/favicon-48.png","/icons/icon-192.png","/icons/icon-512.png","/icons/maskable-192.png","/icons/maskable-512.png","/manifest.webmanifest","/offline.html"];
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
