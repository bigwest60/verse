import { describe, expect, it } from "vitest";
import {
	checkAttempt,
	hiddenWords,
	LEVELS,
	normalizeWord,
	tokenize,
	wordHint,
} from "../public/memorize.js";

describe("tokenize", () => {
	it("keeps words (with inner apostrophes) apart from punctuation", () => {
		const tokens = tokenize("Love doesn’t envy. Well-pleased!");
		expect(tokens.filter((t) => t.word).map((t) => t.text)).toEqual([
			"Love",
			"doesn’t",
			"envy",
			"Well-pleased",
		]);
		expect(tokens.map((t) => t.text).join("")).toBe(
			"Love doesn’t envy. Well-pleased!",
		);
	});

	it("handles accented Spanish words and leading punctuation", () => {
		const tokens = tokenize(
			"«Porque de tal manera amó Dios al mundo, que ha dado á su Hijo»",
		);
		const words = tokens.filter((t) => t.word).map((t) => t.text);
		expect(words).toContain("amó");
		expect(words).toContain("á");
		expect(tokens[0]).toEqual({ text: "«", word: false });
	});
});

describe("hiddenWords", () => {
	it("hides 0%, 25%, 50%, 75% and 100% of the words", () => {
		expect(LEVELS).toEqual([0, 25, 50, 75, 100]);
		expect(LEVELS.map((l) => hiddenWords(20, l, "john-3-16:web").size)).toEqual(
			[0, 5, 10, 15, 20],
		);
	});

	it("is repeatable for a verse and nested from level to level", () => {
		const a = hiddenWords(30, 50, "ps-23-1:web");
		const b = hiddenWords(30, 50, "ps-23-1:web");
		expect([...a]).toEqual([...b]);
		const quarter = hiddenWords(30, 25, "ps-23-1:web");
		const most = hiddenWords(30, 75, "ps-23-1:web");
		for (const i of quarter) expect(a.has(i)).toBe(true);
		for (const i of a) expect(most.has(i)).toBe(true);
	});

	it("differs between verses", () => {
		const a = [...hiddenWords(30, 50, "a")].sort();
		const b = [...hiddenWords(30, 50, "b")].sort();
		expect(a).not.toEqual(b);
	});
});

describe("normalizeWord", () => {
	it("ignores case, punctuation and (by default) accents", () => {
		expect(normalizeWord("Doesn’t")).toBe("doesnt");
		expect(normalizeWord("doesn't")).toBe("doesnt");
		expect(normalizeWord("Amó")).toBe("amo");
		expect(normalizeWord("Señor")).toBe("senor");
		expect(normalizeWord("Amó", { ignoreAccents: false })).toBe("amó");
		// Decomposed input compares equal to precomposed.
		expect(normalizeWord("amó", { ignoreAccents: false })).toBe("amó");
	});
});

describe("checkAttempt", () => {
	const verse = "Jesus wept.";

	it("accepts a perfect answer regardless of case, punctuation and spacing", () => {
		const r = checkAttempt(
			"For God so loved the world,",
			"  for god   SO loved the world ",
		);
		expect(r.perfect).toBe(true);
		expect(r.correct).toBe(6);
		expect(r.total).toBe(6);
		expect(checkAttempt(verse, "jesus wept").perfect).toBe(true);
	});

	it("marks wrong, missing and extra words without shifting the rest", () => {
		const r = checkAttempt(
			"For God so loved the world, that he gave",
			"For God so much loved a world that he gave",
		);
		expect(r.words.map((w) => w.status)).toEqual([
			"ok",
			"ok",
			"ok",
			"ok",
			"wrong",
			"ok",
			"ok",
			"ok",
			"ok",
		]);
		expect(r.words[4]).toEqual({ text: "the", status: "wrong", typed: "a" });
		expect(r.extra).toEqual(["much"]);
		expect(r.correct).toBe(8);
		expect(r.perfect).toBe(false);
	});

	it("reports missing words at the end", () => {
		const r = checkAttempt("The Lord is my shepherd", "The Lord is");
		expect(r.words.slice(3).map((w) => w.status)).toEqual([
			"missing",
			"missing",
		]);
	});

	it("matches Spanish accents only when asked to ignore them", () => {
		const rvr = "Porque de tal manera amó Dios al mundo";
		expect(
			checkAttempt(rvr, "porque de tal manera amo dios al mundo").perfect,
		).toBe(true);
		const strict = checkAttempt(rvr, "porque de tal manera amo dios al mundo", {
			ignoreAccents: false,
		});
		expect(strict.perfect).toBe(false);
		expect(strict.words[4]).toEqual({
			text: "amó",
			status: "wrong",
			typed: "amo",
		});
	});

	it("handles an empty attempt", () => {
		const r = checkAttempt(verse, "");
		expect(r.correct).toBe(0);
		expect(r.words.every((w) => w.status === "missing")).toBe(true);
	});
});

describe("wordHint", () => {
	it("shows the first letter", () => {
		expect(wordHint("shepherd")).toBe("s·······");
		expect(wordHint("á")).toBe("á");
	});
});
