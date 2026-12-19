const CACHE = "downtimeless-82210a7ba1";
const FILES = ["/assets/ChoiceFields-BXiWKQrq.js","/assets/Collapsible-BupPubWi.js","/assets/CopyButton-Df7-Ptrx.js","/assets/DataTable-DU7m4gHf.js","/assets/IpText-C6i90kjr.js","/assets/Loadable-DFvlIkkx.js","/assets/SelectField-CQdCYtov.js","/assets/StatusChip-iSFw8y6W.js","/assets/SwitchField-CR9TpFzu.js","/assets/_app-Cas3EwI8.js","/assets/_app-DKRA7thy.js","/assets/accent-Beb5rl29.js","/assets/account-CeRlruoe.js","/assets/api-keys-BfIC-Fsd.js","/assets/assistant-mFSBAYbx.js","/assets/auth-BuQjelTA.js","/assets/automation-C2VROavj.js","/assets/bgp-CCl9uYsH.js","/assets/checkbox-CvnQiESG.js","/assets/color-MwUzspQ2.js","/assets/credentials-DjZv_Uiw.js","/assets/index-BIdRXIQe.css","/assets/index-Dt_pBQnH.js","/assets/issues-DFBj5REp.js","/assets/issues-esjwVf6f.js","/assets/lazyRouteComponent-Dw8JZwEz.js","/assets/link-BJWKcLIv.js","/assets/login-7-ii-EsU.js","/assets/members-CFBWRU62.js","/assets/members-DubBtAmE.js","/assets/ping-matrix-Bvfu8_dg.js","/assets/rolldown-runtime-WkwZ5CU-.js","/assets/servers-D0XMLXsX.js","/assets/servers._serverId-BvILBvOv.js","/assets/servers.index-9c2pqEAm.js","/assets/settings-BeAR24Wh.js","/assets/tooltip-BHSUjLSr.js","/assets/useMatch-C8e_g8Ol.js","/assets/useRefreshAll-C-51W-Yp.js","/brand/icon-dark.png","/brand/icon-light.png","/brand/logo-dark.webp","/brand/logo-light.webp","/icons/apple-touch-icon.png","/icons/favicon-32.png","/icons/favicon-48.png","/icons/icon-192.png","/icons/icon-512.png","/icons/maskable-192.png","/icons/maskable-512.png","/manifest.webmanifest","/offline.html"];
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
