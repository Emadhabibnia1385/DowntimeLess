const CACHE = "downtimeless-ed4c313394";
const FILES = ["/assets/ChoiceFields-D0Ndf02z.js","/assets/Collapsible-kG6Qjzb0.js","/assets/CopyButton-JlGhpnb2.js","/assets/DataTable-D5ATYrVq.js","/assets/FilterChips-BGwpm_CF.js","/assets/Loadable-emzp5jK7.js","/assets/LtrText-DVtuBV-K.js","/assets/SelectField-DsQvgJMm.js","/assets/StaticTable-CMSKqnga.js","/assets/StatusChip-B6crfeCQ.js","/assets/SwitchField-dJtfM-D-.js","/assets/_app-DF3NTrHj.js","/assets/_app-DpiA0Seu.js","/assets/accent-Beb5rl29.js","/assets/account-CL8YY668.js","/assets/api-keys-7qiPGNFx.js","/assets/assistant-DE6oEI6G.js","/assets/auth-AVsPJAoz.js","/assets/automation-C3bjf5dv.js","/assets/bgp-5cCksA0t.js","/assets/bgp-VBfgykmC.js","/assets/cloudflare-BOLPoMur.js","/assets/color-MwUzspQ2.js","/assets/credentials-CWERZgAt.js","/assets/digits-D0gBAlY0.js","/assets/index-3eu6rseo.js","/assets/index-DUp6NqdW.css","/assets/issues-Fo-ia4IR.js","/assets/issues-nQpGTc-v.js","/assets/lazyRouteComponent-C98APEvF.js","/assets/link-BKCDcEAo.js","/assets/login-CwNIJgj9.js","/assets/members-CIaQ1q7T.js","/assets/members-ZuoQryN4.js","/assets/ping-matrix-AybUcuIx.js","/assets/rolldown-runtime-WkwZ5CU-.js","/assets/servers-DBCAn6dL.js","/assets/servers._serverId-CaMja_3T.js","/assets/servers.index-Ctz7bK2K.js","/assets/settings-CuA4hpjD.js","/assets/tooltip-B7tdZBkr.js","/assets/useHighlightSelectionDescription-BghnKQf0.js","/assets/useMatch-CIIP_u-K.js","/assets/useNumberFormatter-Cgp0j-GW.js","/assets/useRefreshAll-CUbVfWtA.js","/brand/icon-dark.png","/brand/icon-light.png","/brand/logo-dark.webp","/brand/logo-light.webp","/icons/apple-touch-icon.png","/icons/favicon-32.png","/icons/favicon-48.png","/icons/icon-192.png","/icons/icon-512.png","/icons/maskable-192.png","/icons/maskable-512.png","/manifest.webmanifest","/offline.html"];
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
