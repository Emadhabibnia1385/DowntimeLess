const CACHE = "downtimeless-018d35a8d1";
const FILES = ["/assets/ChoiceFields-DPxBzusV.js","/assets/Collapsible-DwdnksYe.js","/assets/CopyButton-Cly-Zf24.js","/assets/DataTable-B5ofisyf.js","/assets/IpText-Bu8WtLDQ.js","/assets/Loadable-DiqozlbC.js","/assets/SelectField-DuTDcUGS.js","/assets/StaticTable-acccF7L1.js","/assets/StatusChip-DmYTZ9e2.js","/assets/SwitchField-YvL4Md5W.js","/assets/_app-B3PaPTeJ.js","/assets/_app-CEObsvkY.js","/assets/accent-Beb5rl29.js","/assets/account-G0tM7ptG.js","/assets/api-keys-CMhYE4Dq.js","/assets/assistant-o-l_2866.js","/assets/auth-D53EoP_E.js","/assets/automation-DFepnkcn.js","/assets/bgp-BPXwWBFg.js","/assets/checkbox-BPHj63CX.js","/assets/color-MwUzspQ2.js","/assets/credentials-wTlMHR6F.js","/assets/digits-D0gBAlY0.js","/assets/index-BnwWWg59.js","/assets/index-CFreeoJI.css","/assets/issues-Ch-GZqvS.js","/assets/issues-CnU00_89.js","/assets/lazyRouteComponent-CSNP6WL0.js","/assets/link-C5AC4qgs.js","/assets/login-DdAEX6Qp.js","/assets/members-BQxmvCdn.js","/assets/members-Cq0SlrCR.js","/assets/ping-matrix-BjwNSqUN.js","/assets/rolldown-runtime-WkwZ5CU-.js","/assets/servers-C8FNeOzU.js","/assets/servers._serverId-BFkeWafv.js","/assets/servers.index-CIHhPFRe.js","/assets/settings-NChurPpz.js","/assets/tooltip-dMNlGhEH.js","/assets/useMatch-Bk7PfO83.js","/assets/useRefreshAll-CzNWhBxa.js","/brand/icon-dark.png","/brand/icon-light.png","/brand/logo-dark.webp","/brand/logo-light.webp","/icons/apple-touch-icon.png","/icons/favicon-32.png","/icons/favicon-48.png","/icons/icon-192.png","/icons/icon-512.png","/icons/maskable-192.png","/icons/maskable-512.png","/manifest.webmanifest","/offline.html"];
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
