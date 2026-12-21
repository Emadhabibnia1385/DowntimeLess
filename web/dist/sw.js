const CACHE = "downtimeless-6bbba2ba73";
const FILES = ["/assets/ChoiceFields-C3632idT.js","/assets/Collapsible-Drm4Z9ZF.js","/assets/CopyButton-DH83V5RZ.js","/assets/DataTable-Cj_gjs7r.js","/assets/FilterChips-B8j6840_.js","/assets/Loadable-CTbwAB0T.js","/assets/LtrText-1TqegSFE.js","/assets/SelectField-C37PPuj0.js","/assets/StaticTable-DbG2KLAr.js","/assets/StatusChip-BJyABFJb.js","/assets/SwitchField-bIt4ckLc.js","/assets/_app-B9Flp7DL.js","/assets/_app-uu_riWYm.js","/assets/accent-Beb5rl29.js","/assets/account-ia8iFSv3.js","/assets/api-keys-D0O0TvBp.js","/assets/assistant-CalyuJCo.js","/assets/auth-_6yJvuLr.js","/assets/automation-BMzNGdhD.js","/assets/bgp-BRQePB-t.js","/assets/bgp-DUQa14bN.js","/assets/cloudflare-B9OjMPDR.js","/assets/color-MwUzspQ2.js","/assets/credentials-C41b4_7A.js","/assets/digits-D0gBAlY0.js","/assets/index-D5hSqRtV.js","/assets/index-DUp6NqdW.css","/assets/issues-Jc_jQmxg.js","/assets/issues-YOclRiV_.js","/assets/lazyRouteComponent-ChURMqKy.js","/assets/link-BMjSSx6f.js","/assets/login-2QzuGAll.js","/assets/members-C1Hca-rn.js","/assets/members-InUPkELt.js","/assets/ping-matrix-D2FiSZca.js","/assets/rolldown-runtime-WkwZ5CU-.js","/assets/servers-CedZsnJF.js","/assets/servers._serverId-DD9746mu.js","/assets/servers.index-dZZD96VN.js","/assets/settings-Binj9jsG.js","/assets/tooltip-Bm_2Xa9p.js","/assets/useHighlightSelectionDescription-BHA3w1z-.js","/assets/useMatch-BwplUUV1.js","/assets/useRefreshAll-BWr7PZQe.js","/brand/icon-dark.png","/brand/icon-light.png","/brand/logo-dark.webp","/brand/logo-light.webp","/icons/apple-touch-icon.png","/icons/favicon-32.png","/icons/favicon-48.png","/icons/icon-192.png","/icons/icon-512.png","/icons/maskable-192.png","/icons/maskable-512.png","/manifest.webmanifest","/offline.html"];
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
