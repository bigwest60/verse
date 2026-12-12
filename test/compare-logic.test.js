import fs from "node:fs";
import { describe, expect, it } from "vitest";
import {
	compareRows,
	diffBaseline,
	diffWords,
	normalizeWord,
} from "../public/compare-logic.js";

const data = JSON.parse(fs.readFileSync("public/verses.json", "utf8"));
const john = data.verses.find((v) => v.id === "john-3-16");
const noNiv = data.verses.find((v) => !v.text.niv);

const marked = (segments) =>
	segments.filter((s) => s.different).map((s) => s.text);

describe("compareRows", () => {
	it("lists all six translations, the selected one first", () => {
		const rows = compareRows(john, data.translations, "bsb");
		expect(rows.map((r) => r.key)).toEqual([
			"bsb",
			"web",
			"kjv",
			"asv",
			"niv",
			"rvr",
		]);
		expect(rows.map((r) => r.selected)).toEqual([
			true,
			false,
			false,
			false,
			false,
			false,
		]);
	});

	it("gives each row the reference in its own language", () => {
		const rows = compareRows(john, data.translations, "web");
		const byKey = Object.fromEntries(rows.map((r) => [r.key, r.reference]));
		expect(byKey.web).toBe("John 3:16");
		expect(byKey.rvr).toBe("Juan 3:16");
	});

	it("leaves a missing translation empty instead of borrowing WEB", () => {
		const rows = compareRows(noNiv, data.translations, "niv");
		expect(rows[0].key).toBe("niv");
		expect(rows[0].text).toBeNull();
		expect(rows.filter((r) => r.text)).toHaveLength(5);
	});

	it("keeps data order when the selection is unknown", () => {
		const rows = compareRows(john, data.translations, "nope");
		expect(rows.map((r) => r.key)).toEqual(Object.keys(data.translations));
		expect(rows.some((r) => r.selected)).toBe(false);
	});
});

describe("diffBaseline", () => {
	const base = (verse, key) =>
		diffBaseline(compareRows(verse, data.translations, key));

	it("is the selected English translation", () => {
		expect(base(john, "kjv").base.key).toBe("kjv");
		expect(base(john, "kjv").reason).toBeNull();
	});

	it("is absent for a Spanish selection", () => {
		expect(base(john, "rvr")).toEqual({ base: null, reason: "language" });
	});

	it("is absent when the selected translation lacks the verse", () => {
		expect(base(noNiv, "niv")).toEqual({ base: null, reason: "missing" });
	});
});

describe("normalizeWord", () => {
	it("ignores case and punctuation, including both apostrophes", () => {
		expect(normalizeWord("Son,")).toBe("son");
		expect(normalizeWord("God’s")).toBe(normalizeWord("god's"));
		expect(normalizeWord("“—”")).toBe("");
	});
});

describe("diffWords", () => {
	it("marks nothing for the same words with other punctuation and case", () => {
		expect(marked(diffWords("Be still, and know.", "be still and know!"))).toEqual(
			[],
		);
	});

	it("marks replaced and added words, merging neighbours", () => {
		const segments = diffWords(
			"he gave his only born Son, that whoever believes",
			"he gave his only begotten Son, that whosoever truly believeth",
		);
		expect(marked(segments)).toEqual(["begotten", "whosoever truly believeth"]);
	});

	it("rebuilds the original text exactly", () => {
		for (const verse of data.verses) {
			for (const key of ["kjv", "bsb", "asv"]) {
				const joined = diffWords(verse.text.web, verse.text[key])
					.map((s) => s.text)
					.join("");
				expect(joined).toBe(verse.text[key]);
			}
		}
	});

	it("treats hyphens and dashes as word breaks", () => {
		expect(
			marked(diffWords("only begotten Son", "only-begotten—Son")),
		).toEqual([]);
	});

	it("copes with empty input", () => {
		expect(diffWords("", "a b")).toEqual([{ text: "a b", different: true }]);
		expect(diffWords("a b", "")).toEqual([]);
	});
});
