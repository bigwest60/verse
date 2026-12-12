/**
 * Search the verses by words or by reference ("john 3", "1 cor 13", "ps 23",
 * "salmos 23" when the Spanish translation is shown).
 *
 * Matching ignores case, accents and punctuation. Words match by prefix
 * ("lov" finds "love" and "loved"). Results are ranked: reference matches,
 * then verses containing every word, then verses containing any word.
 *
 * Pure: the index is built in memory from verses.json; app.js renders results
 * with text nodes (highlightSegments), never HTML.
 */
import { pickVerseText } from "./verse-logic.js";

/**
 * Lower case without accents: "Éxodo" → "exodo".
 * @param {string} s
 * @returns {string}
 */
export function foldText(s) {
	return (s || "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

/**
 * Searchable words of a text: folded, apostrophes dropped ("doesn’t" →
 * "doesnt"), split on everything that is not a letter or digit.
 * @param {string} s
 * @returns {string[]}
 */
export function searchWords(s) {
	return (
		foldText(s)
			.replace(/['’]/g, "")
			.match(/[\p{L}\p{N}]+/gu) || []
	);
}

// Common abbreviations that are not a prefix of the book's name.
const BOOK_ALIASES = {
	jn: "john",
	jhn: "john",
	"1jn": "1john",
	"2jn": "2john",
	"3jn": "3john",
	mt: "matthew",
	mk: "mark",
	mrk: "mark",
	lk: "luke",
	rm: "romans",
	psalms: "psalm",
	pss: "psalm",
	dt: "deuteronomy",
	gn: "genesis",
	jas: "james",
	jm: "james",
	nm: "numbers",
	lv: "leviticus",
	revelations: "revelation",
};

/**
 * Book, chapter and verse range of a reference such as "1 Corinthians 13:4-7".
 * @param {string} reference
 * @returns {{ book: string, chapter: number, from: number | null, to: number | null } | null}
 *   `book` is folded with spaces removed ("1corinthians").
 */
export function splitReference(reference) {
	const match = /^\s*(.*?\S)\s+(\d+)(?::(\d+)(?:\s*[-–—]\s*(\d+))?)?/.exec(
		reference || "",
	);
	if (!match) return null;
	const from = match[3] ? Number(match[3]) : null;
	return {
		book: foldText(match[1]).replace(/[^\p{L}\p{N}]/gu, ""),
		chapter: Number(match[2]),
		from,
		to: match[4] ? Number(match[4]) : from,
	};
}

/**
 * Read a query as a reference: an optional 1–3, a book name or abbreviation,
 * then an optional chapter and verse ("1 cor 13", "ps 23:1", "Jn 3.16").
 * @param {string} query
 * @returns {{ book: string, chapter: number | null, verse: number | null } | null}
 */
export function parseReferenceQuery(query) {
	const q = foldText(query).replace(/\./g, " ").replace(/\s+/g, " ").trim();
	const match =
		/^([1-3]?\s?[\p{L}]+(?: [\p{L}]+)*)\s?(?:(\d+)(?:\s?[: ]\s?(\d+))?)?$/u.exec(
			q,
		);
	if (!match) return null;
	const book = match[1].replace(/\s/g, "");
	const letters = book.replace(/^\d/, "");
	const chapter = match[2] ? Number(match[2]) : null;
	// A bare word ("is", "jo") is a word search; a bare book name needs 3+
	// letters, and an abbreviation needs a chapter after it ("ps 23").
	if (letters.length < 2 || (chapter === null && letters.length < 3))
		return null;
	return { book, chapter, verse: match[3] ? Number(match[3]) : null };
}

/**
 * Whether a reference matches a parsed reference query.
 * @param {{ book: string, chapter: number | null, verse: number | null }} q
 * @param {string} reference
 * @returns {boolean}
 */
export function referenceMatches(q, reference) {
	const ref = splitReference(reference);
	if (!ref) return false;
	const alias = BOOK_ALIASES[q.book];
	if (!(ref.book.startsWith(q.book) || (alias && ref.book === alias)))
		return false;
	if (q.chapter !== null && q.chapter !== ref.chapter) return false;
	if (q.verse !== null) {
		if (ref.from === null) return false;
		if (q.verse < ref.from || q.verse > ref.to) return false;
	}
	return true;
}

/**
 * In-memory index of the verses in one translation (with the usual fallback
 * when a verse lacks it). Build once per translation.
 * @param {{ id: string, reference: string, referenceEs?: string, text: object }[]} verses
 * @param {string} translation
 * @param {{ fallback?: string, lang?: string }} [options] `lang: "es"` makes
 *   Spanish book names (`referenceEs`) searchable too
 */
export function buildSearchIndex(
	verses,
	translation,
	{ fallback = "web", lang = "en" } = {},
) {
	return verses.map((verse, index) => {
		const text = pickVerseText(verse, translation, fallback).text;
		const references = [verse.reference];
		if (lang === "es" && verse.referenceEs) references.push(verse.referenceEs);
		return { verse, index, text, words: searchWords(text), references };
	});
}

/**
 * Search an index.
 * @param {ReturnType<typeof buildSearchIndex>} index
 * @param {string} query
 * @returns {{ results: { verse: object, index: number, text: string,
 *   tier: 1 | 2 | 3 }[], terms: string[] }}
 *   tier 3 = reference match, 2 = every word, 1 = some words. `terms` are the
 *   words to highlight.
 */
export function searchVerses(index, query) {
	const refQuery = parseReferenceQuery(query);
	let terms = [...new Set(searchWords(query))];
	// "john 3" or "1 cor 13" is a reference, not words to look for.
	if (refQuery?.chapter) terms = [];
	if (!terms.length && !refQuery) return { results: [], terms: [] };

	const results = [];
	for (const entry of index) {
		let tier = 0;
		let hits = 0;
		if (
			refQuery &&
			entry.references.some((r) => referenceMatches(refQuery, r))
		) {
			tier = 3;
		}
		if (terms.length) {
			let matched = 0;
			for (const term of terms) {
				let found = false;
				for (const word of entry.words) {
					if (word.startsWith(term)) {
						hits++;
						found = true;
					}
				}
				if (found) matched++;
			}
			if (!tier && matched) tier = matched === terms.length ? 2 : 1;
		}
		if (tier)
			results.push({
				verse: entry.verse,
				index: entry.index,
				text: entry.text,
				tier,
				hits,
			});
	}
	results.sort(
		(a, b) => b.tier - a.tier || b.hits - a.hits || a.index - b.index,
	);
	return {
		results: results.map(({ hits, ...r }) => r),
		terms,
	};
}

/**
 * Split text into plain and highlighted runs: a word is highlighted when it
 * starts with one of the terms (compared folded, like the search).
 * @param {string} text
 * @param {string[]} terms folded search terms
 * @returns {{ text: string, match: boolean }[]}
 */
export function highlightSegments(text, terms) {
	const segments = [];
	const push = (s, match) => {
		if (!s) return;
		const last = segments[segments.length - 1];
		if (last && last.match === match) last.text += s;
		else segments.push({ text: s, match });
	};
	if (!terms.length) return text ? [{ text, match: false }] : [];
	let lastIndex = 0;
	for (const m of (text || "").matchAll(
		/[\p{L}\p{M}\p{N}]+(?:['’][\p{L}\p{M}\p{N}]+)*/gu,
	)) {
		const folded = searchWords(m[0]).join("");
		const match = terms.some((t) => folded.startsWith(t));
		push(text.slice(lastIndex, m.index), false);
		push(m[0], match);
		lastIndex = m.index + m[0].length;
	}
	push(text.slice(lastIndex), false);
	return segments;
}

/**
 * Shorten the plain text before the first highlighted word, so a match deep
 * in a long verse still shows in a clamped preview: the lead is cut at a word
 * boundary about `keep` characters before the match and starts with "…".
 * @param {{ text: string, match: boolean }[]} segments
 * @param {{ maxLead?: number, keep?: number }} [options]
 * @returns {{ text: string, match: boolean }[]}
 */
export function trimToFirstMatch(segments, { maxLead = 90, keep = 30 } = {}) {
	const first = segments[0];
	if (
		!first ||
		first.match ||
		segments.length < 2 ||
		first.text.length <= maxLead
	) {
		return segments;
	}
	const tail = first.text.slice(-keep);
	const space = tail.search(/\s/);
	const lead = space >= 0 ? tail.slice(space + 1) : tail;
	return [{ text: `…${lead}`, match: false }, ...segments.slice(1)];
}
