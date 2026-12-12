/* Daily Verse service worker.
 *
 * `scripts/generate-static.js` replaces the two quoted tokens below with the real
 * precache list and a build version. In an un-built copy (e.g. the Express dev
 * server) the tokens stay as strings, and this worker does nothing.
 */
const BUILD_VERSION = "__BUILD_VERSION__";
const PRECACHE_URLS = "__PRECACHE_URLS__";

const CACHE_PREFIX = "verse-";
const PRECACHE = `${CACHE_PREFIX}precache-${BUILD_VERSION}`;
// Not tied to a build: backgrounds you've seen stay available across deploys.
const IMAGE_CACHE = `${CACHE_PREFIX}images`;
const MAX_IMAGES = 40;
const NETWORK_TIMEOUT_MS = 5000;

const BUILT = Array.isArray(PRECACHE_URLS);
const scopeUrl = new URL(self.registration.scope);

self.addEventListener("install", (event) => {
	if (!BUILT) return;
	event.waitUntil(
		(async () => {
			const cache = await caches.open(PRECACHE);
			// "reload" bypasses the HTTP cache so a new build never precaches stale files.
			await cache.addAll(
				PRECACHE_URLS.map((u) => new Request(u, { cache: "reload" })),
			);
			// Update-on-deploy: activate right away instead of waiting for every tab to
			// close. Safe here because every versioned asset has its own hashed name,
			// navigations/verses are network-first, and the page only loads one bundle.
			await self.skipWaiting();
		})(),
	);
});

self.addEventListener("activate", (event) => {
	if (!BUILT) return;
	event.waitUntil(
		(async () => {
			const keep = new Set([PRECACHE, IMAGE_CACHE]);
			const names = await caches.keys();
			await Promise.all(
				names
					.filter((n) => n.startsWith(CACHE_PREFIX) && !keep.has(n))
					.map((n) => caches.delete(n)),
			);
			await self.clients.claim();
		})(),
	);
});

self.addEventListener("fetch", (event) => {
	if (!BUILT) return;
	const { request } = event;
	if (request.method !== "GET") return;
	const url = new URL(request.url);
	if (url.origin !== self.location.origin) return;
	if (!url.pathname.startsWith(scopeUrl.pathname)) return;

	if (request.mode === "navigate") {
		event.respondWith(networkFirst(event, request, true));
		return;
	}

	const rel = url.pathname.slice(scopeUrl.pathname.length);
	if (rel === "verses.json" || rel === "manifest.json") {
		event.respondWith(networkFirst(event, request, false));
	} else if (rel.startsWith("images/")) {
		event.respondWith(staleWhileRevalidate(event, request));
	} else if (PRECACHE_URLS.includes(rel)) {
		event.respondWith(cacheFirst(request));
	}
});

// On the very first visit the page loads its background before this worker
// controls it, so the fetch handler never sees that image. The page posts the
// background URL(s) once the worker is active and we cache them here.
self.addEventListener("message", (event) => {
	if (!BUILT) return;
	const data = event.data;
	if (data?.type !== "cache-images" || !Array.isArray(data.urls)) return;
	event.waitUntil(cacheImages(data.urls.slice(0, 4)));
});

async function cacheImages(urls) {
	const cache = await caches.open(IMAGE_CACHE);
	for (const raw of urls) {
		try {
			const url = new URL(raw, scopeUrl);
			const rel = url.pathname.slice(scopeUrl.pathname.length);
			// Only our own background images.
			if (url.origin !== self.location.origin) continue;
			if (!url.pathname.startsWith(scopeUrl.pathname)) continue;
			if (!rel.startsWith("images/")) continue;
			url.search = "";
			url.hash = "";
			if (await cache.match(url.href)) continue;
			const response = await fetch(url.href);
			// Only whole 200 responses, like the fetch handler.
			if (response.status === 200) await cache.put(url.href, response);
		} catch {
			// Offline or a bad URL: nothing to cache.
		}
	}
	await trimCache(cache, MAX_IMAGES);
}

/** Key used for page navigations: ignore query string and hash. */
function pageKey(url) {
	const u = new URL(url);
	u.search = "";
	u.hash = "";
	return u.href;
}

async function networkFirst(event, request, isPage) {
	const cache = await caches.open(PRECACHE);
	const key = isPage ? pageKey(request.url) : request;
	const ctrl = new AbortController();
	const timer = setTimeout(() => ctrl.abort(), NETWORK_TIMEOUT_MS);
	try {
		// "no-cache" revalidates with the server so deploys show up promptly even
		// though GitHub Pages sends max-age.
		const response = await fetch(
			isPage ? request : new Request(request, { cache: "no-cache" }),
			{ signal: ctrl.signal },
		);
		clearTimeout(timer);
		if (response.ok) {
			event.waitUntil(cache.put(key, response.clone()));
		}
		return response;
	} catch (err) {
		clearTimeout(timer);
		const cached = await cache.match(key, { ignoreSearch: !isPage });
		if (cached) return cached;
		if (isPage) {
			// Share page (v/<id>/ or es/v/<id>/) or the Spanish home page (es/)
			// while offline: each only redirects to the app, so send the visitor
			// there directly (the shell can't load from this path).
			const url = new URL(request.url);
			const sub = url.pathname.slice(scopeUrl.pathname.length);
			if (/^es(\/(index\.html)?)?$/.test(sub)) {
				const target = new URL(scopeUrl.href);
				target.searchParams.set("t", url.searchParams.get("t") || "rvr");
				target.searchParams.set("lang", "es");
				return Response.redirect(target.href, 302);
			}
			const shared = sub.match(/^(es\/)?v\/([a-z0-9-]+)\/?$/);
			if (shared) {
				const [, spanish, id] = shared;
				const target = new URL(scopeUrl.href);
				target.searchParams.set("v", id);
				// Same parameters as the page's own redirect.
				const t = url.searchParams.get("t") || (spanish ? "rvr" : "");
				if (t) target.searchParams.set("t", t);
				if (spanish) target.searchParams.set("lang", "es");
				return Response.redirect(target.href, 302);
			}
			// Unknown page while offline: fall back to the app shell.
			const shell = await cache.match(scopeUrl.href);
			if (shell) return shell;
		}
		throw err;
	}
}

async function cacheFirst(request) {
	const cache = await caches.open(PRECACHE);
	const cached = await cache.match(request);
	if (cached) return cached;
	const response = await fetch(request);
	if (response.ok) await cache.put(request, response.clone());
	return response;
}

async function staleWhileRevalidate(event, request) {
	const cache = await caches.open(IMAGE_CACHE);
	const cached = await cache.match(request);
	const refresh = fetch(request)
		.then(async (response) => {
			// Only whole 200 responses; skip partial (206) and errors.
			if (response.status === 200) {
				await cache.put(request, response.clone());
				await trimCache(cache, MAX_IMAGES);
			}
			return response;
		})
		.catch((err) => {
			if (!cached) throw err;
			return cached;
		});
	if (cached) {
		event.waitUntil(refresh.catch(() => {}));
		return cached;
	}
	return refresh;
}

/** Drop the oldest entries (cache keys are in insertion order) beyond `max`. */
async function trimCache(cache, max) {
	const keys = await cache.keys();
	const excess = keys.slice(0, Math.max(0, keys.length - max));
	await Promise.all(excess.map((k) => cache.delete(k)));
}
