const CACHE = "downtimeless-53244dfbad";
const FILES = ["/assets/ChoiceFields-DGw0r9u5.js","/assets/CopyButton-Du_aVwRT.js","/assets/DataTable-DtGjkabj.js","/assets/Loadable-BKbUz1Tu.js","/assets/Modal-DTJW-NvP.js","/assets/NumberField-B3sxH8yo.js","/assets/StaticTable-DcUkPiGV.js","/assets/StatusChip-83ddzAJl.js","/assets/SwitchField-CFTmcEvc.js","/assets/_app-B3qrgbxx.js","/assets/_app-BjxSsfOo.js","/assets/accent-9pZLV5-s.js","/assets/account-uTwTmZWI.js","/assets/api-keys-DmWn_RVF.js","/assets/auth-pL8zijJD.js","/assets/color-MwUzspQ2.js","/assets/index-CZPOkKhv.css","/assets/index-DVjzx1l1.js","/assets/issues-DUuh6NGR.js","/assets/issues-EAfGI3Wm.js","/assets/lazyRouteComponent-B6hVJCwF.js","/assets/link-CkO16CCo.js","/assets/login-D1jhUFOH.js","/assets/members-Cr5Dehia.js","/assets/members-TBKY1pPW.js","/assets/panel-DrO9MYdI.js","/assets/panel-nxDTutmO.js","/assets/ping-matrix-BLbeKLJY.js","/assets/rolldown-runtime-WkwZ5CU-.js","/assets/servers-CTQB6lKj.js","/assets/servers._serverId-0TXXU8VU.js","/assets/servers.index-CDvaM2XJ.js","/assets/settings-BlcW5Df1.js","/assets/ssl-B5NBnNkW.js","/assets/ssl-D2-Df1mQ.js","/assets/tooltip-CcryXXm7.js","/assets/traffic-Dw6PwHEw.js","/assets/traffic-DyFbL1uX.js","/assets/useMatch-BlKCnV8D.js","/assets/useRefreshAll-ChQRGcJN.js","/brand/icon-dark.png","/brand/icon-light.png","/brand/logo-dark.webp","/brand/logo-light.webp","/icons/apple-touch-icon.png","/icons/favicon-32.png","/icons/favicon-48.png","/icons/icon-192.png","/icons/icon-512.png","/icons/maskable-192.png","/icons/maskable-512.png","/manifest.webmanifest","/offline.html"];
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
