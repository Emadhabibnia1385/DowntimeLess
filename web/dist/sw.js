const CACHE = "downtimeless-3571ae09a3";
const FILES = ["/assets/ChoiceFields-xhv6k_pr.js","/assets/Collapsible-DJYj-ZPz.js","/assets/CopyButton-DUOkyefA.js","/assets/DataTable-BocythDw.js","/assets/Loadable-C_lbdyig.js","/assets/Modal-CvuVUe3z.js","/assets/NumberField-lCDXB09A.js","/assets/StaticTable-BZEsF9LG.js","/assets/StatusChip-DFxj28ok.js","/assets/SwitchField-BSpYvSKg.js","/assets/_app-BVg5agyP.js","/assets/_app-OImGf5vf.js","/assets/accent-Beb5rl29.js","/assets/account-Bmf3b5Ce.js","/assets/api-keys-DgvDRtPN.js","/assets/assistant-BB1yxAw5.js","/assets/auth-DpP3nVuw.js","/assets/automation-DOz9edDy.js","/assets/color-MwUzspQ2.js","/assets/credentials-BgD3WWV5.js","/assets/index-BmunSTcZ.js","/assets/index-DamZr7uy.css","/assets/issues-e5_RmGJ1.js","/assets/issues-zaJcWTAu.js","/assets/lazyRouteComponent-DI_6oTQw.js","/assets/link-Ch8Rt2aJ.js","/assets/login-MohxNu_p.js","/assets/members-COtRqlsx.js","/assets/members-Cu0ZZvqO.js","/assets/panel-DCmVcoTp.js","/assets/panel-DjbC6xZ-.js","/assets/ping-matrix-DYTA89bq.js","/assets/rolldown-runtime-WkwZ5CU-.js","/assets/servers-Denis-My.js","/assets/servers._serverId-B_Iv8-NE.js","/assets/servers.index-DDyXQQUP.js","/assets/settings-CP8k_lST.js","/assets/ssl-gzSRxtUv.js","/assets/ssl-lcXTopvW.js","/assets/tooltip-B85hTzLn.js","/assets/traffic-BOTfg9Hu.js","/assets/traffic-DRUfz1I9.js","/assets/useFilter-DNK25cHV.js","/assets/useMatch-Bxw3bXQQ.js","/assets/useRefreshAll-DqPyIAW5.js","/brand/icon-dark.png","/brand/icon-light.png","/brand/logo-dark.webp","/brand/logo-light.webp","/icons/apple-touch-icon.png","/icons/favicon-32.png","/icons/favicon-48.png","/icons/icon-192.png","/icons/icon-512.png","/icons/maskable-192.png","/icons/maskable-512.png","/manifest.webmanifest","/offline.html"];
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
