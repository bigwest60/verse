import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
	buildSearchIndex,
	foldText,
	highlightSegments,
	parseReferenceQuery,
	referenceMatches,
	searchVerses,
	trimToFirstMatch,
} from "../public/search.js";

const data = JSON.parse(
	readFileSync(path.resolve(__dirname, "../public/verses.json"), "utf8"),
);
const webIndex = buildSearchIndex(data.verses, "web");
const rvrIndex = buildSearchIndex(data.verses, "rvr", { lang: "es" });

const refs = (results) => results.map((r) => r.verse.reference);

describe("parseReferenceQuery", () => {
	it("reads book, chapter and verse", () => {
		expect(parseReferenceQuery("1 cor 13")).toEqual({
			book: "1cor",
			chapter: 13,
			verse: null,
		});
		expect(parseReferenceQuery("John 3:16")).toEqual({
			book: "john",
			chapter: 3,
			verse: 16,
		});
		expect(parseReferenceQuery("ps 23")).toEqual({
			book: "ps",
			chapter: 23,
			verse: null,
		});
		expect(parseReferenceQuery("1Cor13")).toEqual({
			book: "1cor",
			chapter: 13,
			verse: null,
		});
		expect(parseReferenceQuery("Éxodo 14")).toEqual({
			book: "exodo",
			chapter: 14,
			verse: null,
		});
		expect(parseReferenceQuery("romans")).toEqual({
			book: "romans",
			chapter: null,
			verse: null,
		});
	});

	it("leaves short words to the word search", () => {
		expect(parseReferenceQuery("is")).toBeNull();
		expect(parseReferenceQuery("jo")).toBeNull();
		expect(parseReferenceQuery("")).toBeNull();
		expect(parseReferenceQuery("love?")).toBeNull();
	});
});

describe("referenceMatches", () => {
	it("matches prefixes, aliases, chapters and verse ranges", () => {
		const q = (s) => parseReferenceQuery(s);
		expect(referenceMatches(q("1 cor 13"), "1 Corinthians 13:4-7")).toBe(true);
		expect(referenceMatches(q("1 cor 13:5"), "1 Corinthians 13:4-7")).toBe(
			true,
		);
		expect(referenceMatches(q("1 cor 13:8"), "1 Corinthians 13:4-7")).toBe(
			false,
		);
		expect(referenceMatches(q("cor 13"), "1 Corinthians 13:4-7")).toBe(false);
		expect(referenceMatches(q("john 3"), "1 John 3:1")).toBe(false);
		expect(referenceMatches(q("jn 3"), "John 3:16")).toBe(true);
		expect(referenceMatches(q("psalms 23"), "Psalm 23:1")).toBe(true);
		expect(referenceMatches(q("salmos 23"), "Salmos 23:1")).toBe(true);
		expect(referenceMatches(q("exodo 14"), "Éxodo 14:14")).toBe(true);
	});
});

describe("searchVerses", () => {
	it("finds references first, case-insensitive", () => {
		const { results } = searchVerses(webIndex, "john 3");
		expect(results.length).toBeGreaterThan(0);
		expect(results[0].tier).toBe(3);
		expect(refs(results)).toContain("John 3:16");
		expect(refs(results).every((r) => /^John 3:/.test(r))).toBe(true);
	});

	it("handles abbreviations", () => {
		expect(refs(searchVerses(webIndex, "1 cor 13").results)).toContain(
			"1 Corinthians 13:4-7",
		);
		const ps = searchVerses(webIndex, "PS 23").results;
		expect(ps.length).toBeGreaterThan(0);
		expect(
			ps.every((r) => r.tier === 3 && r.verse.reference.startsWith("Psalm 23")),
		).toBe(true);
	});

	it("ranks all-words matches above any-word matches", () => {
		const { results, terms } = searchVerses(webIndex, "shepherd lord");
		expect(terms).toEqual(["shepherd", "lord"]);
		const tiers = results.map((r) => r.tier);
		expect(tiers[0]).toBe(2);
		expect([...tiers].sort((a, b) => b - a)).toEqual(tiers);
		expect(tiers).toContain(1);
		const top = results.filter((r) => r.tier === 2);
		for (const r of top) {
			const t = foldText(r.text);
			expect(t).toContain("shepherd");
			expect(t).toMatch(/\blord/);
		}
	});

	it("matches word prefixes", () => {
		const { results } = searchVerses(webIndex, "lov");
		expect(results.length).toBeGreaterThan(10);
		expect(results.every((r) => /\blov/i.test(r.text))).toBe(true);
	});

	it("searches Spanish book names and text without accents in RVR", () => {
		const salmos = searchVerses(rvrIndex, "salmos 23").results;
		expect(salmos.length).toBeGreaterThan(0);
		expect(
			salmos.every((r) => r.verse.referenceEs.startsWith("Salmos 23")),
		).toBe(true);
		// "amo" finds "amó"; "corazon" finds "corazón".
		const amo = searchVerses(rvrIndex, "amo dios mundo").results;
		expect(amo[0].verse.id).toBe("john-3-16");
		expect(searchVerses(rvrIndex, "corazon").results.length).toBeGreaterThan(0);
		expect(searchVerses(rvrIndex, "corazón").results.length).toBe(
			searchVerses(rvrIndex, "corazon").results.length,
		);
	});

	it("doesn't match Spanish book names when English is shown", () => {
		expect(searchVerses(webIndex, "salmos 23").results).toEqual([]);
	});

	it("returns nothing for empty queries", () => {
		expect(searchVerses(webIndex, "   ").results).toEqual([]);
		expect(searchVerses(webIndex, "?!").results).toEqual([]);
	});

	it("is fast enough to run on every keystroke", () => {
		const start = performance.now();
		for (let i = 0; i < 50; i++)
			searchVerses(webIndex, "the lord is my shepherd");
		expect((performance.now() - start) / 50).toBeLessThan(20);
	});
});

describe("highlightSegments", () => {
	it("marks matching words, keeping the text intact", () => {
		const text = "He loves me; I love <b>him</b>.";
		const segments = highlightSegments(text, ["lov"]);
		expect(segments.map((s) => s.text).join("")).toBe(text);
		expect(segments.filter((s) => s.match).map((s) => s.text)).toEqual([
			"loves",
			"love",
		]);
	});

	it("matches accent-insensitively", () => {
		const segments = highlightSegments("de tal manera amó Dios", ["amo"]);
		expect(segments.filter((s) => s.match).map((s) => s.text)).toEqual(["amó"]);
	});

	it("returns plain text without terms", () => {
		expect(highlightSegments("abc", [])).toEqual([
			{ text: "abc", match: false },
		]);
	});
});

describe("trimToFirstMatch", () => {
	it("cuts a long lead before the first match at a word boundary", () => {
		const lead = "word ".repeat(40);
		const out = trimToFirstMatch([
			{ text: lead, match: false },
			{ text: "love", match: true },
			{ text: " end", match: false },
		]);
		expect(out[0].text.startsWith("…")).toBe(true);
		expect(out[0].text.length).toBeLessThanOrEqual(31);
		expect(out[0].text.slice(1, 5)).toBe("word");
		expect(out.slice(1)).toEqual([
			{ text: "love", match: true },
			{ text: " end", match: false },
		]);
	});

	it("leaves short leads and unmatched text alone", () => {
		const short = [
			{ text: "He ", match: false },
			{ text: "loves", match: true },
		];
		expect(trimToFirstMatch(short)).toBe(short);
		const none = [{ text: "x".repeat(200), match: false }];
		expect(trimToFirstMatch(none)).toBe(none);
	});
});
