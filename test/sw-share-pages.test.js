// Offline, a share page (v/<id>/ or es/v/<id>/) redirects to the app the way the
// page's own script would.
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { describe, expect, it } from "vitest";

const SOURCE = fs
	.readFileSync(path.join("public", "sw.js"), "utf8")
	.replace('"__BUILD_VERSION__"', '"test"')
	.replace('"__PRECACHE_URLS__"', '["./"]');

async function navigateOffline(url) {
	const listeners = {};
	const sandbox = {
		URL,
		Request,
		Response,
		AbortController,
		setTimeout,
		clearTimeout,
		caches: { open: async () => ({ match: async () => undefined }) },
		fetch: async () => {
			throw new TypeError("offline");
		},
		self: {
			registration: { scope: "https://example.com/verse/" },
			location: { origin: "https://example.com" },
			addEventListener: (type, fn) => {
				listeners[type] = fn;
			},
		},
	};
	vm.runInNewContext(SOURCE, sandbox);
	let response;
	listeners.fetch({
		request: { method: "GET", mode: "navigate", url },
		respondWith: (r) => {
			response = r;
		},
	});
	return (await response).headers.get("location");
}

describe("service worker offline share pages", () => {
	it("sends an English page to the app", async () => {
		expect(await navigateOffline("https://example.com/verse/v/john-3-16/")).toBe(
			"https://example.com/verse/?v=john-3-16",
		);
		expect(await navigateOffline("https://example.com/verse/v/john-3-16/?t=kjv")).toBe(
			"https://example.com/verse/?v=john-3-16&t=kjv",
		);
	});

	it("sends a Spanish page to the app in Spanish", async () => {
		expect(await navigateOffline("https://example.com/verse/es/v/john-3-16/")).toBe(
			"https://example.com/verse/?v=john-3-16&t=rvr&lang=es",
		);
	});

	it("sends the Spanish home page to the app in Spanish", async () => {
		for (const path of ["es", "es/", "es/index.html"]) {
			expect(await navigateOffline(`https://example.com/verse/${path}`)).toBe(
				"https://example.com/verse/?t=rvr&lang=es",
			);
		}
		expect(await navigateOffline("https://example.com/verse/es/?t=kjv")).toBe(
			"https://example.com/verse/?t=kjv&lang=es",
		);
	});
});
