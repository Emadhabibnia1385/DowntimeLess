const CACHE = "downtimeless-522592d92a";
const FILES = ["/assets/ChoiceFields-B2IA5Uso.js","/assets/Collapsible-DZcitjmn.js","/assets/CopyButton-CwZnHfHO.js","/assets/DataTable-N7qSfmDv.js","/assets/FilterChips-BUSIEjLX.js","/assets/Loadable-nK4ZRmD5.js","/assets/LtrText-o7V7xlPd.js","/assets/SelectField-BfNN8Jq0.js","/assets/StaticTable-DB6zTEDZ.js","/assets/StatusChip-KLulELLM.js","/assets/SwitchField-WP9B12lG.js","/assets/_app-B4LetIUW.js","/assets/_app-BLVfdwDN.js","/assets/accent-Beb5rl29.js","/assets/account-BWNNiNt2.js","/assets/api-keys-DH6ltGcx.js","/assets/assistant-CZOEQAll.js","/assets/auth-Dl5KOiEn.js","/assets/automation-4xUF8Fv7.js","/assets/bgp-BhyM0yRA.js","/assets/bgp-mtHJcHQh.js","/assets/cloudflare-sQEJpMq_.js","/assets/color-MwUzspQ2.js","/assets/credentials-36O2EKS9.js","/assets/digits-D0gBAlY0.js","/assets/index-CnaXWZp2.js","/assets/index-DUp6NqdW.css","/assets/issues-BQSaj0Rw.js","/assets/issues-BXnWl0Cl.js","/assets/lazyRouteComponent-Qxo6Kmj4.js","/assets/link-B_9Ct6BO.js","/assets/login-CvnwEn3z.js","/assets/members-CGQzA6Sa.js","/assets/members-DkTjlZW2.js","/assets/ping-matrix-gqlyIBAX.js","/assets/rolldown-runtime-WkwZ5CU-.js","/assets/servers-Be0DliXV.js","/assets/servers._serverId-D6tbqu8t.js","/assets/servers.index-D0imFtj0.js","/assets/settings-CMmI5feb.js","/assets/tooltip-BTU3Jaw7.js","/assets/useHighlightSelectionDescription-BajicQHY.js","/assets/useMatch-DXK5P9Fz.js","/assets/useRefreshAll-B2PT59AF.js","/brand/icon-dark.png","/brand/icon-light.png","/brand/logo-dark.webp","/brand/logo-light.webp","/icons/apple-touch-icon.png","/icons/favicon-32.png","/icons/favicon-48.png","/icons/icon-192.png","/icons/icon-512.png","/icons/maskable-192.png","/icons/maskable-512.png","/manifest.webmanifest","/offline.html"];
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
