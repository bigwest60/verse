import { describe, expect, it } from "vitest";
import {
	checkSite,
	feedProblem,
	homeProblem,
	newestFeedItem,
	ogTitle,
	parseArgs,
} from "../scripts/check-live.js";
import { buildRss } from "../scripts/lib/feeds.js";
import { SITE_URL, verseForDay } from "../scripts/lib/site.js";

const verses = Array.from({ length: 365 }, (_, i) => ({
	id: `book-${i + 1}-1`,
	reference: `Book ${i + 1}:1`,
	theme: "love",
	text: `Text ${i}`,
}));
const day = new Date("2026-12-11T00:00:00Z");
const verse = verseForDay(verses, day);
const feed = buildRss(verses, "WEB", day);
const home = (reference) =>
	`<meta property="og:title" content="Today&#39;s verse: ${reference} · Daily Verse">`;

describe("feed", () => {
	it("reads the newest item of the generated feed", () => {
		expect(newestFeedItem(feed)).toEqual({
			guid: "daily-verse-2026-12-11",
			link: `${SITE_URL}v/${verse.id}/`,
		});
		expect(feedProblem(feed, "2026-12-11", verse)).toBeNull();
	});

	it("rejects a stale date, the wrong verse and an empty feed", () => {
		expect(feedProblem(feed, "2026-12-12", verse)).toContain("daily-verse-2026-12-11");
		expect(feedProblem(feed, "2026-12-11", verses[0])).toContain(verses[0].id);
		expect(feedProblem("<rss></rss>", "2026-12-11", verse)).toBe("feed has no <item>");
	});
});

describe("home page", () => {
	it("decodes the og:title", () => {
		expect(ogTitle(home("John 3:16"))).toBe("Today's verse: John 3:16 · Daily Verse");
		expect(homeProblem(home("John 3:16"), { reference: "John 3:16" })).toBeNull();
	});

	it("rejects a missing tag and a reference that only shares a prefix", () => {
		expect(homeProblem("<title>Daily Verse</title>", verse)).toBe("home page has no og:title");
		expect(homeProblem(home("John 3:16"), { reference: "John 3:1" })).toContain("John 3:16");
	});
});

describe("checkSite", () => {
	const pages = {
		"/verse/": home(verse.reference),
		"/verse/feed.xml": feed,
		[`/verse/v/${verse.id}/og.png`]: "png",
		"/verse/verses.json": "{}",
		"/verse/sw.js": "//",
	};
	const serve = (files) => async (url) => {
		const body = files[new URL(url).pathname];
		return new Response(body ?? "", { status: body === undefined ? 404 : 200 });
	};
	const run = (fetchImpl, base = "http://localhost/verse") =>
		checkSite({ base, day, verses, fetchImpl, retryDelayMs: 0 });

	it("passes a fresh site, with or without a trailing slash on base", async () => {
		for (const base of ["http://localhost/verse", "http://localhost/verse/"]) {
			const results = await run(serve(pages), base);
			expect(results).toHaveLength(5);
			expect(results.filter((r) => r.problem)).toEqual([]);
		}
	});

	it("reports each missing file", async () => {
		const results = await run(serve({ ...pages, "/verse/sw.js": undefined }));
		expect(results.filter((r) => r.problem)).toEqual([
			{ url: "http://localhost/verse/sw.js", problem: "HTTP 404" },
		]);
	});

	it("retries a network error or 5xx before failing", async () => {
		const calls = new Map();
		const flaky = async (url) => {
			const n = (calls.get(url) ?? 0) + 1;
			calls.set(url, n);
			if (n === 1) throw new TypeError("fetch failed");
			if (n === 2) return new Response("", { status: 503 });
			return serve(pages)(url);
		};
		expect((await run(flaky)).filter((r) => r.problem)).toEqual([]);

		const down = async () => {
			throw new TypeError("fetch failed");
		};
		expect((await run(down)).every((r) => r.problem === "fetch failed")).toBe(true);
	});
});

describe("parseArgs", () => {
	it("defaults to the live site and accepts --base and --date", () => {
		expect(parseArgs([])).toEqual({ base: SITE_URL, date: undefined });
		expect(parseArgs(["--date", "2026-01-02", "--base", "http://x/"])).toEqual({
			base: "http://x/",
			date: "2026-01-02",
		});
	});

	it("rejects unknown options and missing values", () => {
		expect(() => parseArgs(["--nope", "1"])).toThrow("usage");
		expect(() => parseArgs(["--date"])).toThrow("usage");
		expect(() => parseArgs(["date", "2026-01-02"])).toThrow("usage");
	});
});
