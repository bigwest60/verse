// The service worker's "cache-images" message: caches the background the page
// already loaded before the worker took control (first visit), same-origin
// images/ only, and keeps the image cache at MAX_IMAGES entries.
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { describe, expect, it } from "vitest";

const SOURCE = fs
	.readFileSync(path.join("public", "sw.js"), "utf8")
	.replace('"__BUILD_VERSION__"', '"test"')
	.replace('"__PRECACHE_URLS__"', '["./"]');

function loadWorker() {
	const listeners = {};
	const store = new Map(); // url -> response (insertion ordered)
	const fetched = [];
	const cache = {
		match: async (u) => store.get(String(u)),
		put: async (u, r) => {
			store.set(String(u), r);
		},
		keys: async () => [...store.keys()].map((url) => ({ url })),
		delete: async (k) => store.delete(k.url),
	};
	const sandbox = {
		URL,
		Request,
		Response,
		AbortController,
		setTimeout,
		clearTimeout,
		caches: { open: async () => cache, keys: async () => [], delete: async () => {} },
		fetch: async (u) => {
			fetched.push(String(u));
			return { status: 200, ok: true, clone: () => ({}) };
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
	const send = async (data) => {
		const waits = [];
		listeners.message({ data, waitUntil: (p) => waits.push(p) });
		await Promise.all(waits);
	};
	return { send, store, fetched };
}

describe("service worker cache-images message", () => {
	it("caches a background image the page already showed", async () => {
		const sw = loadWorker();
		await sw.send({
			type: "cache-images",
			urls: ["https://example.com/verse/images/bg-love-1920.webp"],
		});
		expect([...sw.store.keys()]).toEqual([
			"https://example.com/verse/images/bg-love-1920.webp",
		]);
	});

	it("does not refetch what is already cached", async () => {
		const sw = loadWorker();
		const msg = {
			type: "cache-images",
			urls: ["https://example.com/verse/images/bg-love-1920.webp"],
		};
		await sw.send(msg);
		await sw.send(msg);
		expect(sw.fetched).toHaveLength(1);
	});

	it("ignores other origins, other paths and other messages", async () => {
		const sw = loadWorker();
		await sw.send({
			type: "cache-images",
			urls: [
				"https://evil.example/verse/images/a.webp",
				"https://example.com/other/images/a.webp",
				"https://example.com/verse/verses.json",
			],
		});
		await sw.send({ type: "nope", urls: ["https://example.com/verse/images/a.webp"] });
		await sw.send({ type: "cache-images", urls: "not-a-list" });
		expect(sw.fetched).toEqual([]);
	});

	it("keeps the image cache at 40 entries", async () => {
		const sw = loadWorker();
		for (let i = 0; i < 44; i++) {
			await sw.send({
				type: "cache-images",
				urls: [`https://example.com/verse/images/bg-${i}-1920.webp`],
			});
		}
		expect(sw.store.size).toBe(40);
		expect(sw.store.has("https://example.com/verse/images/bg-0-1920.webp")).toBe(false);
		expect(sw.store.has("https://example.com/verse/images/bg-43-1920.webp")).toBe(true);
	});
});
