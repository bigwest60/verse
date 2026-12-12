/**
 * Pure helpers for the "Compare translations" panel: no DOM, no storage.
 * Unit-tested in test/compare-logic.test.js.
 */
import { localizedReference } from "./verse-logic.js";

/**
 * One row per translation for `verse`: the selected translation first, the
 * others in verses.json order. A translation without this verse gets
 * `text: null` (never another translation's words).
 * @param {{ reference?: string, referenceEs?: string, text: Record<string, string> }} verse
 * @param {Record<string, { abbr: string, name: string, lang?: string, notice?: string | null }>} translations
 * @param {string} selected translation key being read
 */
export function compareRows(verse, translations, selected) {
	const keys = Object.keys(translations);
	const ordered = keys.includes(selected)
		? [selected, ...keys.filter((k) => k !== selected)]
		: keys;
	return ordered.map((key) => {
		const { abbr, name, lang = "en", notice = null } = translations[key];
		return {
			key,
			abbr,
			name,
			lang,
			notice,
			text: verse.text?.[key] || null,
			reference: localizedReference(verse, lang),
			selected: key === selected,
		};
	});
}

/**
 * The row the other translations are compared against (the selected one), or
 * why there is none: its text isn't English, or it lacks this verse.
 * @param {ReturnType<typeof compareRows>} rows
 * @returns {{ base: ReturnType<typeof compareRows>[number] | null,
 *   reason: "language" | "missing" | null }}
 */
export function diffBaseline(rows) {
	const base = rows.find((row) => row.selected);
	if (base?.lang !== "en") return { base: null, reason: "language" };
	if (!base.text) return { base: null, reason: "missing" };
	return { base, reason: null };
}

/** A word as compared: case and punctuation (including apostrophes) ignored. */
export function normalizeWord(word) {
	return word
		.normalize("NFC")
		.toLowerCase()
		.replace(/[^\p{L}\p{N}]/gu, "");
}

// Words are separated by spaces, dashes and hyphens ("only-begotten").
const SEPARATORS = /([\s\-‐–—]+)/;

/** Which entries of `b` belong to a longest common subsequence with `a`. */
function commonWords(a, b) {
	// length[i][j]: LCS length of a[i…] and b[j…].
	const length = Array.from({ length: a.length + 1 }, () =>
		new Array(b.length + 1).fill(0),
	);
	for (let i = a.length - 1; i >= 0; i--) {
		for (let j = b.length - 1; j >= 0; j--) {
			length[i][j] =
				a[i] === b[j]
					? length[i + 1][j + 1] + 1
					: Math.max(length[i + 1][j], length[i][j + 1]);
		}
	}
	const common = new Set();
	for (let i = 0, j = 0; i < a.length && j < b.length; ) {
		if (a[i] === b[j]) {
			common.add(j);
			i++;
			j++;
		} else if (length[i + 1][j] >= length[i][j + 1]) {
			i++;
		} else {
			j++;
		}
	}
	return common;
}

/**
 * Split `text` into segments, flagging the words that are not in `baseline`
 * (word-level diff). Joining the segments' text gives `text` back; neighbouring
 * different words share one segment.
 * @param {string} baseline
 * @param {string} text
 * @returns {{ text: string, different: boolean }[]}
 */
export function diffWords(baseline, text) {
	const baseWords = baseline
		.split(SEPARATORS)
		.map(normalizeWord)
		.filter(Boolean);
	// Even indexes are words, odd ones the separators between them.
	const parts = text.split(SEPARATORS);
	const words = parts
		.map((part, index) => ({ index, word: normalizeWord(part) }))
		.filter((w) => w.word);
	const common = commonWords(
		baseWords,
		words.map((w) => w.word),
	);
	const different = new Set(
		words.filter((_, j) => !common.has(j)).map((w) => w.index),
	);
	// Plain spaces between two different words belong to the same highlight.
	for (const index of [...different]) {
		if (different.has(index + 2) && !parts[index + 1].trim()) {
			different.add(index + 1);
		}
	}
	const segments = [];
	parts.forEach((part, index) => {
		if (!part) return;
		const flag = different.has(index);
		const last = segments[segments.length - 1];
		if (last && last.different === flag) last.text += part;
		else segments.push({ text: part, different: flag });
	});
	return segments;
}
