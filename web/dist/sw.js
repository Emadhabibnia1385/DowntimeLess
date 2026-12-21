const CACHE = "downtimeless-862098ec2b";
const FILES = ["/assets/ChoiceFields-CqMNNfHb.js","/assets/Collapsible-BVIa8hxy.js","/assets/CopyButton-CcfXQzuH.js","/assets/DataTable-8zdV6K40.js","/assets/FilterChips-Bo7XtQzQ.js","/assets/Loadable-s3Aud7OS.js","/assets/LtrText-Bw9NAfgW.js","/assets/SelectField-DXHH-iSr.js","/assets/StaticTable-CpaFH-db.js","/assets/StatusChip-YK-HkJ1a.js","/assets/SwitchField-CLS_dkpD.js","/assets/_app-DSE2kuuF.js","/assets/_app-mwHlilvF.js","/assets/accent-Beb5rl29.js","/assets/account-C3T72qFo.js","/assets/api-keys-BDJVsY9u.js","/assets/assistant-DBnP48Y7.js","/assets/auth-DVOJtcIG.js","/assets/automation-DkOx7ojf.js","/assets/bgp-BhisTXcb.js","/assets/bgp-DpQAJYPw.js","/assets/cloudflare-ClXADNmE.js","/assets/color-MwUzspQ2.js","/assets/credentials-DvT2ym51.js","/assets/digits-D0gBAlY0.js","/assets/index-CNLCxovY.js","/assets/index-DUp6NqdW.css","/assets/issues-BVNQZ5v1.js","/assets/issues-r5l2k55S.js","/assets/lazyRouteComponent-CkbvoqEY.js","/assets/link-BZ0mPHaf.js","/assets/login-CqbujQKw.js","/assets/members-1IJV3hGE.js","/assets/members-BxrzI5K7.js","/assets/ping-matrix-BklZ06Jt.js","/assets/rolldown-runtime-WkwZ5CU-.js","/assets/servers-oNdi2cAT.js","/assets/servers._serverId-hJu7fLt8.js","/assets/servers.index-uo79e5S9.js","/assets/settings-9Dcw6Rok.js","/assets/tooltip-CPKWnCRG.js","/assets/useHighlightSelectionDescription-BZm_P5-O.js","/assets/useMatch-I_62vcNC.js","/assets/useNumberFormatter-DDaHQOSF.js","/assets/useRefreshAll-CVZOQ0-O.js","/brand/icon-dark.png","/brand/icon-light.png","/brand/logo-dark.webp","/brand/logo-light.webp","/icons/apple-touch-icon.png","/icons/favicon-32.png","/icons/favicon-48.png","/icons/icon-192.png","/icons/icon-512.png","/icons/maskable-192.png","/icons/maskable-512.png","/manifest.webmanifest","/offline.html"];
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
