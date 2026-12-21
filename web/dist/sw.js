const CACHE = "downtimeless-b14eee4a7e";
const FILES = ["/assets/ChoiceFields-DbZD6CBj.js","/assets/Collapsible-Q6_EhEgC.js","/assets/CopyButton-BjztVvy_.js","/assets/DataTable-BqXeWHXW.js","/assets/FilterChips-DZsbj39m.js","/assets/Loadable-DuraK3ra.js","/assets/LtrText-BQ_Qy7un.js","/assets/SelectField-DMeSzxcB.js","/assets/StaticTable-ISTyxfX0.js","/assets/StatusChip-673O8nkp.js","/assets/SwitchField-qqrmv3Xm.js","/assets/_app-CDyri_HL.js","/assets/_app-Cf946Eba.js","/assets/accent-Beb5rl29.js","/assets/account-BybRp7-a.js","/assets/api-keys-C5hB8HY4.js","/assets/assistant-Ddi24z9W.js","/assets/auth--VqUPHG8.js","/assets/automation-DIZKgndM.js","/assets/bgp-CqfL-1JG.js","/assets/bgp-CrqMhEjN.js","/assets/cloudflare-rQ8XNwhX.js","/assets/color-MwUzspQ2.js","/assets/credentials-CobPy7BC.js","/assets/digits-D0gBAlY0.js","/assets/index-D6AqMIJg.css","/assets/index-DmXkAla_.js","/assets/issues-CLOukEmv.js","/assets/issues-D2IDvW4u.js","/assets/lazyRouteComponent-CeJdmrQl.js","/assets/link-EpCz4JdI.js","/assets/login-CNDU070N.js","/assets/members-CvzpX-vo.js","/assets/members-DjxL3sO_.js","/assets/ping-matrix-BZBG-GAf.js","/assets/rolldown-runtime-WkwZ5CU-.js","/assets/servers-mv4VElAU.js","/assets/servers._serverId-CscRLqU-.js","/assets/servers.index-B1p_k4ek.js","/assets/settings-DTxX4ujP.js","/assets/tooltip-BEcAoyyF.js","/assets/useHighlightSelectionDescription-BCF2l5Jf.js","/assets/useMatch-DuEGJDXB.js","/assets/useRefreshAll-ugpqhfWP.js","/brand/icon-dark.png","/brand/icon-light.png","/brand/logo-dark.webp","/brand/logo-light.webp","/icons/apple-touch-icon.png","/icons/favicon-32.png","/icons/favicon-48.png","/icons/icon-192.png","/icons/icon-512.png","/icons/maskable-192.png","/icons/maskable-512.png","/manifest.webmanifest","/offline.html"];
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
