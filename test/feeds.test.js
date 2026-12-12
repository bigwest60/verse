import { describe, expect, it } from "vitest";
import {
	buildIcs,
	buildRss,
	icsEscape,
	icsFold,
	rfc822,
} from "../scripts/lib/feeds.js";
import { addDays, verseForDay } from "../scripts/lib/site.js";
import { renderSitemap, renderVersePage } from "../scripts/lib/verse-page.js";
import { dayOfYearIndex } from "../public/verse-logic.js";

// 365 stand-in verses; text has characters that need escaping.
const verses = Array.from({ length: 365 }, (_, i) => ({
	id: `book-${i + 1}-1`,
	reference: `Book ${i + 1}:1`,
	theme: "love",
	text: `Text ${i} with <tags> & "quotes", semi;colon \\ and “curly” — dash`,
}));
const today = new Date("2026-12-11T00:00:00Z");

describe("verseForDay", () => {
	it("uses the app's day-of-year logic on the UTC date", () => {
		const day = new Date("2026-12-11T00:00:00Z");
		expect(verseForDay(verses, day)).toBe(verses[dayOfYearIndex(new Date(2026, 11, 11))]);
		expect(verseForDay(verses, day)).toBe(verses[344]);
		expect(verseForDay(verses, new Date("2024-02-29T00:00:00Z"))).toBe(verses[58]);
		expect(verseForDay(verses, new Date("2024-12-31T00:00:00Z"))).toBe(verses[364]);
	});
});

describe("buildRss", () => {
	const xml = buildRss(verses, "WEB", today, { generatedAt: new Date("2026-12-11T05:00:00Z") });
	const doc = new DOMParser().parseFromString(xml, "application/xml");

	it("is well-formed RSS 2.0", () => {
		expect(doc.querySelector("parsererror")).toBeNull();
		expect(doc.documentElement.tagName).toBe("rss");
		expect(doc.documentElement.getAttribute("version")).toBe("2.0");
		const channel = doc.querySelector("channel");
		for (const tag of ["title", "link", "description"]) {
			expect(channel.querySelector(`:scope > ${tag}`)?.textContent).toBeTruthy();
		}
	});

	it("lists 30 days ending today, newest first, with unique guids", () => {
		const items = [...doc.querySelectorAll("item")];
		expect(items).toHaveLength(30);
		expect(items[0].querySelector("pubDate").textContent).toBe("Fri, 11 Dec 2026 00:00:00 GMT");
		expect(items[0].querySelector("guid").textContent).toBe("daily-verse-2026-12-11");
		expect(items[29].querySelector("guid").textContent).toBe("daily-verse-2026-11-12");
		expect(new Set(items.map((i) => i.querySelector("guid").textContent)).size).toBe(30);
		expect(items[0].querySelector("link").textContent).toBe(
			"https://bigwest60.github.io/verse/v/book-345-1/",
		);
		expect(items[0].querySelector("description").textContent).toBe(
			`${verses[344].text} — Book 345:1 (WEB)`,
		);
	});

	it("formats RFC 822 dates", () => {
		expect(rfc822(new Date("2026-01-05T00:00:00Z"))).toBe("Mon, 05 Jan 2026 00:00:00 GMT");
	});
});

describe("iCalendar", () => {
	it("escapes TEXT values", () => {
		expect(icsEscape("a,b;c\\d\ne")).toBe("a\\,b\\;c\\\\d\\ne");
	});

	it("folds at 75 octets without splitting characters", () => {
		const line = `DESCRIPTION:${"é—“".repeat(60)}`;
		const folded = icsFold(line).split("\r\n");
		expect(folded.length).toBeGreaterThan(1);
		for (const [i, part] of folded.entries()) {
			expect(Buffer.byteLength(part)).toBeLessThanOrEqual(75);
			if (i > 0) expect(part.startsWith(" ")).toBe(true);
		}
		expect(folded.map((p, i) => (i ? p.slice(1) : p)).join("")).toBe(line);
	});

	const ics = buildIcs(verses, "WEB", today);
	// Unfold, then split into content lines.
	const lines = ics.replace(/\r\n /g, "").split("\r\n");

	it("uses CRLF everywhere and ends with a CRLF", () => {
		expect(ics.endsWith("\r\n")).toBe(true);
		expect(ics.replace(/\r\n/g, "")).not.toMatch(/[\r\n]/);
		for (const l of ics.split("\r\n")) expect(Buffer.byteLength(l)).toBeLessThanOrEqual(75);
	});

	it("has one all-day event per day, 7 days back to 60 ahead, with stable unique UIDs", () => {
		expect(lines[0]).toBe("BEGIN:VCALENDAR");
		expect(lines.at(-2)).toBe("END:VCALENDAR");
		const uids = lines.filter((l) => l.startsWith("UID:"));
		expect(uids).toHaveLength(68);
		expect(new Set(uids).size).toBe(68);
		expect(uids[0]).toBe("UID:verse-20261204@bigwest60.github.io");
		expect(uids.at(-1)).toBe("UID:verse-20270209@bigwest60.github.io");
		expect(lines.filter((l) => l === "BEGIN:VEVENT")).toHaveLength(68);
		expect(lines.filter((l) => l === "END:VEVENT")).toHaveLength(68);
		expect(lines).toContain("DTSTART;VALUE=DATE:20261211");
		expect(lines).toContain("DTEND;VALUE=DATE:20261212");
		expect(lines).toContain("DTEND;VALUE=DATE:20270101");
		expect(lines).toContain("SUMMARY:Book 345:1");
	});

	it("escapes the description and includes the text and link", () => {
		const desc = lines.find((l) => l.startsWith("DESCRIPTION:Text 344 "));
		expect(desc).toContain("semi\\;colon \\\\ and");
		expect(desc).toContain("\\n\\n— Book 345:1 (WEB)\\nhttps://bigwest60.github.io/verse/v/book-345-1/");
	});

	it("is the same on a rebuild (stable output)", () => {
		expect(buildIcs(verses, "WEB", today)).toBe(ics);
		expect(buildIcs(verses, "WEB", addDays(today, 1))).not.toBe(ics);
	});
});

describe("verse pages", () => {
	const v = verses[0];
	const html = renderVersePage(v, "WEB");

	it("has per-verse title, description, canonical and large-image tags", () => {
		const doc = new DOMParser().parseFromString(html, "text/html");
		const meta = (sel) => doc.querySelector(sel)?.getAttribute("content");
		expect(doc.title).toBe("Book 1:1 · Daily Verse");
		expect(meta('meta[name="description"]')).toBe(`${v.text} — Book 1:1 (WEB)`);
		expect(doc.querySelector('link[rel="canonical"]').href).toBe(
			"https://bigwest60.github.io/verse/v/book-1-1/",
		);
		expect(meta('meta[property="og:image"]')).toBe(
			"https://bigwest60.github.io/verse/v/book-1-1/og.png",
		);
		expect(meta('meta[name="twitter:card"]')).toBe("summary_large_image");
		expect(meta('meta[property="og:image:width"]')).toBe("1200");
	});

	it("redirects to the app with the verse, the translation and the hash", () => {
		// No meta refresh: crawlers that follow it would scrape the app's generic tags.
		expect(html).not.toMatch(/http-equiv=["']?refresh/i);
		expect(html).toContain('<a href="../../?v=book-1-1">');
		expect(html).toContain('location.replace("../../?v=book-1-1"');
		expect(html).toContain("<blockquote>");
	});

	it("adds every verse to the sitemap", () => {
		const out = renderSitemap("<urlset>\n</urlset>", verses);
		expect(out.match(/<loc>/g)).toHaveLength(365);
		expect(out).toContain("<loc>https://bigwest60.github.io/verse/v/book-365-1/</loc>");
	});
});
