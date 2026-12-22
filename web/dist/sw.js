const CACHE = "downtimeless-3555b386d4";
const FILES = ["/assets/ChoiceFields-Zn_ZgQcv.js","/assets/Collapsible-uracLhDs.js","/assets/CopyButton-DMJCipTt.js","/assets/DataTable-CRka5RUR.js","/assets/FilterChips-CgIH0Dov.js","/assets/Loadable-BLSD8hcB.js","/assets/LtrText-BCkmZ5bm.js","/assets/SelectField-U1Pzpny8.js","/assets/StaticTable-DakuBw6w.js","/assets/StatusChip-CJB8GCml.js","/assets/SwitchField-UbOFAfop.js","/assets/_app-BuTcwyHa.js","/assets/_app-CSPHjUeI.js","/assets/accent-Beb5rl29.js","/assets/account-DMNdrxEA.js","/assets/api-keys-oXjGZoeK.js","/assets/assistant-DWR2Kxcj.js","/assets/auth-CLuiggAr.js","/assets/automation-DRo_UPZv.js","/assets/bgp-BufBEptk.js","/assets/bgp-CB4YWhuF.js","/assets/cloudflare-B-vh9BBR.js","/assets/color-MwUzspQ2.js","/assets/credentials-DXHmTwxy.js","/assets/digits-D0gBAlY0.js","/assets/index-BZySMUY6.js","/assets/index-eoHkDagA.css","/assets/issues-H00AvCdf.js","/assets/issues-dm4Q56R7.js","/assets/lazyRouteComponent-p1PR5W0I.js","/assets/link-BuefE0DQ.js","/assets/login-BzLnD_uw.js","/assets/members-Bh20CXeW.js","/assets/members-DuYPWdQ3.js","/assets/ping-matrix-DS-ZyBHV.js","/assets/rolldown-runtime-WkwZ5CU-.js","/assets/servers-CjcytYKY.js","/assets/servers._serverId-0PVUDc59.js","/assets/servers.index-3ajfjdQo.js","/assets/settings-BLLo7zkQ.js","/assets/tooltip-Cihnsa5z.js","/assets/useHighlightSelectionDescription-CsKCfoq4.js","/assets/useMatch-HGasd2K6.js","/assets/useNumberFormatter-D6UoZcK-.js","/assets/useRefreshAll-ObhvsqDh.js","/brand/icon-dark.png","/brand/icon-light.png","/brand/logo-dark.webp","/brand/logo-light.webp","/icons/apple-touch-icon.png","/icons/favicon-32.png","/icons/favicon-48.png","/icons/icon-192.png","/icons/icon-512.png","/icons/maskable-192.png","/icons/maskable-512.png","/manifest.webmanifest","/offline.html"];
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
