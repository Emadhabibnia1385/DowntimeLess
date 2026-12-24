const CACHE = "downtimeless-64fbcc399e";
const FILES = ["/assets/ChoiceFields-Br_CMlG3.js","/assets/Collapsible-BRUkV_NR.js","/assets/CopyButton-CKNdl6-9.js","/assets/DataTable-DQkWZqsL.js","/assets/FilterChips-1owqOZWQ.js","/assets/Loadable-CSCAQYut.js","/assets/LtrText-DYkD0L7z.js","/assets/SelectField-mwRLJ7o4.js","/assets/StaticTable-C-G9bbm_.js","/assets/StatusChip-CYUWedim.js","/assets/SwitchField-BI85k_vY.js","/assets/_app-CUP6nquA.js","/assets/_app-CXL0PF25.js","/assets/accent-Beb5rl29.js","/assets/account-CFqn0kmN.js","/assets/api-keys-C_dhnuHw.js","/assets/assistant-B5o8WvIy.js","/assets/auth-Bkf-tlAH.js","/assets/automation-Dx2S35jw.js","/assets/bgp-BVvTx77t.js","/assets/bgp-DXQHDcfZ.js","/assets/cloudflare-BdPG-yWm.js","/assets/color-MwUzspQ2.js","/assets/credentials-Dr4p1pwk.js","/assets/digits-D0gBAlY0.js","/assets/index-B3pWwhny.css","/assets/index-CYDRLrY3.js","/assets/issues-BMU3CmIf.js","/assets/issues-Bj7VPS0p.js","/assets/lazyRouteComponent-Dth7tNLK.js","/assets/link-BtV7PTZO.js","/assets/login-DTOCgg08.js","/assets/members-BDBCA5yF.js","/assets/members-CWbfvcCJ.js","/assets/ping-matrix-BS7AD9SS.js","/assets/rolldown-runtime-WkwZ5CU-.js","/assets/servers-CW-vb-dT.js","/assets/servers._serverId-D4iR7yOQ.js","/assets/servers.index-BEARj2rn.js","/assets/settings-DgqRiMAq.js","/assets/tooltip-DNc__aCu.js","/assets/useHighlightSelectionDescription-CTrdx1eQ.js","/assets/useMatch-AGq54433.js","/assets/useNumberFormatter-D5I9bAFT.js","/assets/useRefreshAll-B4MRtaB5.js","/brand/icon-dark.png","/brand/icon-light.png","/brand/logo-dark.webp","/brand/logo-light.webp","/icons/apple-touch-icon.png","/icons/favicon-32.png","/icons/favicon-48.png","/icons/icon-192.png","/icons/icon-512.png","/icons/maskable-192.png","/icons/maskable-512.png","/manifest.webmanifest","/offline.html"];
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
