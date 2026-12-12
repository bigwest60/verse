import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
	parseEmbedOptions,
	buildVerseSharePageUrl,
	parseVisitLanguage,
	buildVerseUrl,
	chapterUrl,
	dayOfYearIndex,
	formatReference,
	listFavoriteVerses,
	listThemes,
	localizedReference,
	normalizeTranslation,
	parseFavorites,
	parseReference,
	parseVerseParams,
	pickVerseText,
	randomOtherIndex,
	removeFavorite,
	spokenReference,
	toggleFavorite,
	verseOfTheDayIndex,
	versesInTheme,
} from "../public/verse-logic.js";

// Local-time dates (month is 0-based).
const d = (y, m, day, h = 12) => new Date(y, m, day, h);

describe("dayOfYearIndex", () => {
	it("maps Jan 1 to 0 and Dec 31 to 364 in a common year", () => {
		expect(dayOfYearIndex(d(2026, 0, 1))).toBe(0);
		expect(dayOfYearIndex(d(2026, 1, 1))).toBe(31);
		expect(dayOfYearIndex(d(2026, 2, 1))).toBe(59);
		expect(dayOfYearIndex(d(2026, 11, 11))).toBe(344);
		expect(dayOfYearIndex(d(2026, 11, 31))).toBe(364);
	});

	it("gives every day of a common year a distinct index 0..364", () => {
		const seen = new Set();
		for (let t = d(2026, 0, 1); t.getFullYear() === 2026; t.setDate(t.getDate() + 1)) {
			seen.add(dayOfYearIndex(t));
		}
		expect(seen.size).toBe(365);
		expect(Math.min(...seen)).toBe(0);
		expect(Math.max(...seen)).toBe(364);
	});

	it("leap year: Feb 29 shares Feb 28's index and later dates match a common year", () => {
		expect(dayOfYearIndex(d(2028, 1, 28))).toBe(58);
		expect(dayOfYearIndex(d(2028, 1, 29))).toBe(58);
		expect(dayOfYearIndex(d(2028, 2, 1))).toBe(59);
		expect(dayOfYearIndex(d(2028, 11, 31))).toBe(364);
		for (let t = d(2028, 0, 1); t.getFullYear() === 2028; t.setDate(t.getDate() + 1)) {
			const i = dayOfYearIndex(t);
			expect(i).toBeGreaterThanOrEqual(0);
			expect(i).toBeLessThanOrEqual(364);
		}
	});

	it("uses local time at both ends of the day", () => {
		expect(dayOfYearIndex(d(2026, 11, 11, 0))).toBe(344);
		expect(dayOfYearIndex(new Date(2026, 11, 11, 23, 59, 59))).toBe(344);
	});
});

describe("verseOfTheDayIndex", () => {
	it("is the day index for 365 verses", () => {
		expect(verseOfTheDayIndex(d(2026, 11, 31), 365)).toBe(364);
	});
	it("wraps for shorter lists and handles empty ones", () => {
		expect(verseOfTheDayIndex(d(2026, 11, 31), 100)).toBe(64);
		expect(verseOfTheDayIndex(d(2026, 0, 1), 0)).toBe(-1);
	});
});

describe("randomOtherIndex", () => {
	it("never returns the excluded index", () => {
		for (const r of [0, 0.2, 0.5, 0.99]) {
			const i = randomOtherIndex(5, 2, () => r);
			expect(i).not.toBe(2);
			expect(i).toBeGreaterThanOrEqual(0);
			expect(i).toBeLessThan(5);
		}
		expect(randomOtherIndex(5, 0, () => 0)).toBe(1);
		expect(randomOtherIndex(5, 4, () => 0.999)).toBe(3);
	});
	it("handles single-item lists and no exclusion", () => {
		expect(randomOtherIndex(1, 0)).toBe(0);
		expect(randomOtherIndex(10, -1, () => 0.55)).toBe(5);
	});
});

describe("verse link params", () => {
	it("parses v and t", () => {
		expect(parseVerseParams("?v=john-3-16&t=KJV")).toEqual({
			id: "john-3-16",
			translation: "kjv",
		});
		expect(parseVerseParams("")).toEqual({ id: null, translation: null });
		expect(parseVerseParams("?v=")).toEqual({ id: null, translation: null });
	});

	it("builds absolute URLs under a sub-path and drops old query/hash", () => {
		const page = "https://bigwest60.github.io/verse/?v=old&x=1#top";
		expect(buildVerseUrl(page, "romans-8-28")).toBe(
			"https://bigwest60.github.io/verse/?v=romans-8-28",
		);
		expect(buildVerseUrl(page, null)).toBe("https://bigwest60.github.io/verse/");
		expect(buildVerseUrl("http://localhost:8080/index.html", "john-3-16", "kjv")).toBe(
			"http://localhost:8080/index.html?v=john-3-16&t=kjv",
		);
	});

	it("round-trips", () => {
		const url = new URL(buildVerseUrl("http://x/verse/", "1-john-4-7-8", "niv"));
		expect(parseVerseParams(url.search)).toEqual({
			id: "1-john-4-7-8",
			translation: "niv",
		});
	});
});

describe("buildVerseSharePageUrl", () => {
	it("points at the verse's generated page under the app's path", () => {
		const page = "https://bigwest60.github.io/verse/?v=old&x=1#top";
		expect(buildVerseSharePageUrl(page, "john-3-16")).toBe(
			"https://bigwest60.github.io/verse/v/john-3-16/",
		);
		expect(buildVerseSharePageUrl("http://localhost:8080/index.html", "psalm-23-1")).toBe(
			"http://localhost:8080/v/psalm-23-1/",
		);
	});

	it("adds t= only when a translation is given", () => {
		const page = "https://bigwest60.github.io/verse/";
		expect(buildVerseSharePageUrl(page, "john-3-16", "kjv")).toBe(
			"https://bigwest60.github.io/verse/v/john-3-16/?t=kjv",
		);
		expect(buildVerseSharePageUrl(page, "john-3-16", null)).toBe(
			"https://bigwest60.github.io/verse/v/john-3-16/",
		);
	});
});

describe("Spanish share links and visit-only language", () => {
	const page = "https://bigwest60.github.io/verse/?v=old&lang=es";

	it("shares Spanish text from the Spanish page", () => {
		expect(buildVerseSharePageUrl(page, "john-3-16", "rvr", "es")).toBe(
			"https://bigwest60.github.io/verse/es/v/john-3-16/",
		);
	});

	it("keeps t= for anything the page would not show by itself", () => {
		expect(buildVerseSharePageUrl(page, "john-3-16", "other", "es")).toBe(
			"https://bigwest60.github.io/verse/es/v/john-3-16/?t=other",
		);
		expect(buildVerseSharePageUrl(page, "john-3-16", "rvr", "en")).toBe(
			"https://bigwest60.github.io/verse/v/john-3-16/?t=rvr",
		);
	});

	it("reads lang= only when it names a supported language", () => {
		expect(parseVisitLanguage("?v=john-3-16&t=rvr&lang=es")).toBe("es");
		expect(parseVisitLanguage("?lang=EN")).toBe("en");
		expect(parseVisitLanguage("?lang=fr")).toBeNull();
		expect(parseVisitLanguage("?v=john-3-16")).toBeNull();
		expect(parseVisitLanguage("")).toBeNull();
	});
});

describe("translations", () => {
	const translations = { web: {}, kjv: {}, niv: {} };
	it("normalizes unknown values to the default", () => {
		expect(normalizeTranslation("kjv", translations, "web")).toBe("kjv");
		expect(normalizeTranslation("xyz", translations, "web")).toBe("web");
		expect(normalizeTranslation(null, translations, "web")).toBe("web");
		expect(normalizeTranslation("toString", translations, "web")).toBe("web");
	});

	const verse = { text: { web: "W", kjv: "K", niv: "N" } };
	const noNiv = { text: { web: "W", kjv: "K" } };
	it("picks the wanted translation", () => {
		expect(pickVerseText(verse, "niv")).toEqual({
			text: "N",
			translation: "niv",
			isFallback: false,
		});
	});
	it("falls back to WEB when the wanted one is missing", () => {
		expect(pickVerseText(noNiv, "niv")).toEqual({
			text: "W",
			translation: "web",
			isFallback: true,
		});
	});
	it("copes with legacy string text and empty text", () => {
		expect(pickVerseText({ text: "Old" }, "web").text).toBe("Old");
		expect(pickVerseText({ text: { kjv: "K" } }, "niv")).toEqual({
			text: "K",
			translation: "kjv",
			isFallback: true,
		});
		expect(pickVerseText({}, "web").text).toBe("");
	});

	it("formats the reference line", () => {
		expect(formatReference("Romans 8:28", "KJV")).toBe("Romans 8:28 · KJV");
		expect(formatReference("Romans 6:4", "WEB", "NIV")).toBe(
			"Romans 6:4 · WEB (NIV not available for this verse)",
		);
	});
});

describe("favorites", () => {
	const ids = ["a", "b", "c"];
	it("parses stored values defensively", () => {
		expect(parseFavorites(null, ids)).toEqual([]);
		expect(parseFavorites("not json", ids)).toEqual([]);
		expect(parseFavorites('{"a":1}', ids)).toEqual([]);
		expect(parseFavorites('["b", 3, "zzz", "a", "b", null]', ids)).toEqual(["b", "a"]);
		expect(parseFavorites('["zzz"]')).toEqual(["zzz"]);
	});

	it("toggles newest-first", () => {
		let r = toggleFavorite([], "a");
		expect(r).toEqual({ favorites: ["a"], added: true });
		r = toggleFavorite(r.favorites, "b");
		expect(r).toEqual({ favorites: ["b", "a"], added: true });
		r = toggleFavorite(r.favorites, "a");
		expect(r).toEqual({ favorites: ["b"], added: false });
	});

	it("removes and lists in favorites order", () => {
		expect(removeFavorite(["a", "b"], "a")).toEqual(["b"]);
		const verses = ids.map((id) => ({ id }));
		expect(listFavoriteVerses(["c", "x", "a"], verses)).toEqual([{ id: "c" }, { id: "a" }]);
	});
});

describe("themes", () => {
	const verses = [
		{ id: "1", theme: "love" },
		{ id: "2", theme: "hope" },
		{ id: "3", theme: "love" },
	];
	it("lists themes in first-seen order", () => {
		expect(listThemes(verses)).toEqual(["love", "hope"]);
	});
	it("lists verses in a theme", () => {
		expect(versesInTheme(verses, "love").map((v) => v.id)).toEqual(["1", "3"]);
	});
});

describe("against the real data", () => {
	const data = JSON.parse(
		fs.readFileSync(path.resolve(__dirname, "../public/verses.json"), "utf8"),
	);
	it("every date of a leap year maps to a real verse", () => {
		for (let t = d(2028, 0, 1); t.getFullYear() === 2028; t.setDate(t.getDate() + 1)) {
			expect(data.verses[verseOfTheDayIndex(t, data.verses.length)]).toBeTruthy();
		}
	});
	it("verses without NIV fall back to WEB", () => {
		const v = data.verses.find((x) => !x.text.niv);
		const picked = pickVerseText(v, "niv", data.defaultTranslation);
		expect(picked.translation).toBe("web");
		expect(picked.isFallback).toBe(true);
	});
});

describe("parseReference", () => {
	it("reads book and chapter, ignoring the verses", () => {
		expect(parseReference("John 3:16")).toEqual({ book: "John", chapter: 3 });
		expect(parseReference("Psalm 23:1")).toEqual({ book: "Psalm", chapter: 23 });
		expect(parseReference("1 Corinthians 13:4-7")).toEqual({
			book: "1 Corinthians",
			chapter: 13,
		});
		expect(parseReference("Song of Solomon 2:4")).toEqual({
			book: "Song of Solomon",
			chapter: 2,
		});
	});

	it("uses the first chapter of a cross-chapter range", () => {
		expect(parseReference("John 3:16-4:2")).toEqual({ book: "John", chapter: 3 });
		expect(parseReference("John 3:16–4:2")).toEqual({ book: "John", chapter: 3 });
	});

	it("returns null for anything it can't read", () => {
		expect(parseReference("")).toBeNull();
		expect(parseReference(undefined)).toBeNull();
		expect(parseReference("Amen")).toBeNull();
		expect(parseReference("3:16")).toBeNull();
	});

	it("parses every reference in verses.json", () => {
		const data = JSON.parse(
			fs.readFileSync(path.resolve("public/verses.json"), "utf8"),
		);
		for (const verse of data.verses) {
			expect(parseReference(verse.reference), verse.reference).not.toBeNull();
		}
	});
});

describe("chapterUrl", () => {
	it("links the chapter in the shown translation", () => {
		expect(chapterUrl("1 Corinthians 13:4-7", "kjv")).toBe(
			"https://www.biblegateway.com/passage/?search=1%20Corinthians%2013&version=KJV",
		);
		expect(chapterUrl("Psalm 23:1", "web")).toContain("version=WEB");
		expect(chapterUrl("Psalm 23:1", "bsb")).toContain("version=BSB");
		expect(chapterUrl("Psalm 23:1", "asv")).toContain("version=ASV");
		expect(chapterUrl("Psalm 23:1", "niv")).toContain("version=NIV");
		expect(chapterUrl("Psalm 23:1", "rvr")).toContain("version=RVR1909");
	});

	it("encodes multi-word books", () => {
		expect(chapterUrl("Song of Solomon 2:4", "web")).toContain(
			"search=Song%20of%20Solomon%202&",
		);
	});

	it("is null for an unknown translation or reference", () => {
		expect(chapterUrl("John 3:16", "xyz")).toBeNull();
		expect(chapterUrl("nonsense", "web")).toBeNull();
	});
});

describe("spokenReference", () => {
	it("words chapter and verse", () => {
		expect(spokenReference("John 3:16")).toBe("John 3, verse 16");
		expect(spokenReference("Psalm 23:1-3")).toBe("Psalm 23, verses 1 to 3");
	});

	it("spells out numbered books", () => {
		expect(spokenReference("1 Corinthians 13:4-7")).toBe(
			"First Corinthians 13, verses 4 to 7",
		);
		expect(spokenReference("2 Timothy 1:7")).toBe("Second Timothy 1, verse 7");
	});

	it("words a cross-chapter range", () => {
		expect(spokenReference("John 3:16-4:2")).toBe(
			"John 3, verse 16 to chapter 4, verse 2",
		);
	});

	it("leaves unparseable text alone", () => {
		expect(spokenReference("Amen")).toBe("Amen");
		expect(spokenReference("")).toBe("");
	});
});

describe("parseEmbedOptions", () => {
	const translations = { web: {}, kjv: {} };
	it("defaults", () => {
		expect(parseEmbedOptions("", translations, "web")).toEqual({
			translation: "web",
			theme: "auto",
			background: true,
			lang: "en",
		});
	});
	it("reads valid options", () => {
		expect(parseEmbedOptions("?t=KJV&theme=dark&bg=0", translations, "web")).toEqual({
			translation: "kjv",
			theme: "dark",
			background: false,
			lang: "en",
		});
	});
	it("ignores unknown values", () => {
		expect(parseEmbedOptions("?t=nope&theme=pink&bg=x", translations, "web")).toEqual({
			translation: "web",
			theme: "auto",
			background: true,
			lang: "en",
		});
	});
	it("lang follows the translation's language unless lang= is en or es", () => {
		const withLang = { web: { lang: "en" }, rvr: { lang: "es" } };
		expect(parseEmbedOptions("?t=rvr", withLang, "web").lang).toBe("es");
		expect(parseEmbedOptions("?t=web", withLang, "web").lang).toBe("en");
		expect(parseEmbedOptions("?t=rvr&lang=en", withLang, "web").lang).toBe("en");
		expect(parseEmbedOptions("?t=web&lang=ES", withLang, "web").lang).toBe("es");
		expect(parseEmbedOptions("?t=rvr&lang=fr", withLang, "web").lang).toBe("es");
	});
});

describe("spokenReference in Spanish", () => {
	it("says capítulo and versículo", () => {
		expect(spokenReference("Juan 3:16", "es")).toBe("Juan, capítulo 3, versículo 16");
		expect(spokenReference("Romanos 8:28", "es-MX")).toBe(
			"Romanos, capítulo 8, versículo 28",
		);
	});
	it("reads verse ranges and cross-chapter ranges", () => {
		expect(spokenReference("Proverbios 3:5-6", "es")).toBe(
			"Proverbios, capítulo 3, versículos 5 al 6",
		);
		expect(spokenReference("Juan 3:16-4:2", "es")).toBe(
			"Juan, capítulo 3, versículo 16, al capítulo 4, versículo 2",
		);
	});
	it("words numbered books as ordinals with the right gender", () => {
		expect(spokenReference("1 Corintios 13:4-7", "es")).toBe(
			"Primera de Corintios, capítulo 13, versículos 4 al 7",
		);
		expect(spokenReference("2 Timoteo 1:7", "es")).toBe(
			"Segunda de Timoteo, capítulo 1, versículo 7",
		);
		expect(spokenReference("1 Samuel 16:7", "es")).toBe(
			"Primero de Samuel, capítulo 16, versículo 7",
		);
		expect(spokenReference("2 Crónicas 7:14", "es")).toBe(
			"Segundo de Crónicas, capítulo 7, versículo 14",
		);
	});
	it("says Salmo for the Psalms", () => {
		expect(spokenReference("Salmos 23:1", "es")).toBe("Salmo 23, versículo 1");
		expect(spokenReference("Salmos 23:2-3", "es")).toBe("Salmo 23, versículos 2 al 3");
	});
	it("keeps English wording by default and for en", () => {
		expect(spokenReference("John 3:16")).toBe("John 3, verse 16");
		expect(spokenReference("John 3:16", "en")).toBe("John 3, verse 16");
		expect(spokenReference("Amén", "es")).toBe("Amén");
	});
});

describe("localizedReference", () => {
	const verse = { reference: "John 3:16", referenceEs: "Juan 3:16" };
	it("uses referenceEs for Spanish text", () => {
		expect(localizedReference(verse, "es")).toBe("Juan 3:16");
	});
	it("uses the English reference otherwise, or when referenceEs is missing", () => {
		expect(localizedReference(verse, "en")).toBe("John 3:16");
		expect(localizedReference(verse)).toBe("John 3:16");
		expect(localizedReference({ reference: "John 3:16" }, "es")).toBe("John 3:16");
	});
});
