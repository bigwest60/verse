/**
 * Pure helpers for the verse page: no DOM, no storage, no globals.
 * Imported by app.js (esbuild bundles it) and unit-tested in test/verse-logic.test.js.
 */

// Days before the first of each month in a non-leap year.
const DAYS_BEFORE_MONTH = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];

/**
 * Day of the year in the date's local time, on a fixed 365-day calendar:
 * Jan 1 → 0 … Dec 31 → 364, in every year.
 *
 * Leap years: Feb 29 shares Feb 28's index (58), and every later date keeps the
 * index it has in a common year. So a calendar date always maps to the same
 * verse year after year, Dec 31 is always 364, and no verse is skipped; the only
 * cost is that Feb 28's verse shows on two days in a leap year.
 * @param {Date} date
 * @returns {number} 0–364
 */
export function dayOfYearIndex(date) {
	const month = date.getMonth();
	const day = Math.min(date.getDate(), month === 1 ? 28 : 31);
	return DAYS_BEFORE_MONTH[month] + day - 1;
}

/**
 * Index of the verse of the day for `date` in a list of `count` verses.
 * @param {Date} date
 * @param {number} count
 * @returns {number}
 */
export function verseOfTheDayIndex(date, count) {
	if (!(count > 0)) return -1;
	return dayOfYearIndex(date) % count;
}

/**
 * A random index in [0, count) that differs from `exclude` when possible.
 * @param {number} count
 * @param {number} exclude
 * @param {() => number} [random]
 * @returns {number}
 */
export function randomOtherIndex(count, exclude, random = Math.random) {
	if (count <= 1) return 0;
	if (exclude < 0 || exclude >= count) return Math.floor(random() * count);
	// Pick from the count-1 other slots, then skip over `exclude`.
	const i = Math.floor(random() * (count - 1));
	return i >= exclude ? i + 1 : i;
}

/**
 * Read the verse link parameters from a query string.
 * @param {string} search e.g. location.search ("?v=john-3-16&t=kjv")
 * @returns {{ id: string | null, translation: string | null }}
 */
export function parseVerseParams(search) {
	const params = new URLSearchParams(search || "");
	const id = params.get("v")?.trim() || null;
	const translation = params.get("t")?.trim().toLowerCase() || null;
	return { id, translation };
}

/**
 * Build the URL of a verse page.
 * @param {string} pageHref the page's own URL (location.href); its query and hash are dropped
 * @param {string | null} id verse id, or null for the clean (today's verse) URL
 * @param {string | null} [translation] adds `t=` when given
 * @returns {string} absolute URL
 */
export function buildVerseUrl(pageHref, id, translation = null) {
	const url = new URL(pageHref);
	url.search = "";
	url.hash = "";
	if (id) url.searchParams.set("v", id);
	if (id && translation) url.searchParams.set("t", translation);
	return url.href;
}

/** The translation the Spanish share pages, previews and feeds quote. */
export const SPANISH_TRANSLATION = "rvr";

/**
 * Build the shareable URL of a verse: its generated page (`v/<id>/`, which has
 * the link preview and sends people on to the app), resolved against the app's
 * own URL. A Spanish text gets the Spanish page (`es/v/<id>/`).
 * @param {string} pageHref the app's URL (location.href); its query and hash are dropped
 * @param {string} id verse id
 * @param {string | null} [translation] adds `t=` when given (the page passes it on
 *   to the app), except the one the page already implies
 * @param {string} [textLang] language of the text being shared
 * @returns {string} absolute URL
 */
export function buildVerseSharePageUrl(pageHref, id, translation = null, textLang = "en") {
	const spanish = textLang === "es";
	const path = `${spanish ? "es/" : ""}v/${encodeURIComponent(id)}/`;
	const url = new URL(path, pageHref);
	const implied = spanish && translation === SPANISH_TRANSLATION;
	if (translation && !implied) url.searchParams.set("t", translation);
	return url.href;
}

/**
 * The interface language a link asks for (`lang=es`), for that visit only.
 * @param {string} search e.g. location.search ("?v=john-3-16&lang=es")
 * @returns {"en" | "es" | null}
 */
export function parseVisitLanguage(search) {
	const lang = new URLSearchParams(search || "").get("lang")?.trim().toLowerCase();
	return lang === "en" || lang === "es" ? lang : null;
}

/**
 * The translation to use: `value` when it is a known key, else the default.
 * @param {unknown} value
 * @param {Record<string, unknown>} translations
 * @param {string} fallback
 * @returns {string}
 */
export function normalizeTranslation(value, translations, fallback) {
	if (typeof value === "string" && translations && Object.hasOwn(translations, value)) {
		return value;
	}
	return fallback;
}

/**
 * Text of a verse in the wanted translation, falling back when it is missing.
 * @param {{ text: Record<string, string> | string }} verse
 * @param {string} translation wanted translation key
 * @param {string} [fallback] key to use when the wanted one is missing
 * @returns {{ text: string, translation: string, isFallback: boolean }}
 */
export function pickVerseText(verse, translation, fallback = "web") {
	const texts = verse?.text;
	if (typeof texts === "string") {
		return { text: texts, translation: fallback, isFallback: translation !== fallback };
	}
	if (texts?.[translation]) {
		return { text: texts[translation], translation, isFallback: false };
	}
	if (texts?.[fallback]) {
		return { text: texts[fallback], translation: fallback, isFallback: true };
	}
	const first = texts ? Object.keys(texts).find((k) => texts[k]) : undefined;
	return first
		? { text: texts[first], translation: first, isFallback: true }
		: { text: "", translation: fallback, isFallback: true };
}

/**
 * Reference line, e.g. "Romans 8:28 · KJV" or
 * "Romans 6:4 · WEB (NIV not available for this verse)".
 * @param {string} reference
 * @param {string} shownAbbr abbreviation of the text actually shown
 * @param {string | null} [missingAbbr] abbreviation that was wanted but missing
 * @returns {string}
 */
export function formatReference(reference, shownAbbr, missingAbbr = null) {
	const base = shownAbbr ? `${reference} · ${shownAbbr}` : reference;
	return missingAbbr ? `${base} (${missingAbbr} not available for this verse)` : base;
}

/**
 * Parse the stored favorites value into a clean list of known ids.
 * Corrupt JSON, non-arrays, non-strings, unknown ids and duplicates are dropped.
 * @param {string | null} raw value from localStorage
 * @param {Iterable<string>} [knownIds] when given, only these ids are kept
 * @returns {string[]}
 */
export function parseFavorites(raw, knownIds) {
	let list;
	try {
		list = JSON.parse(raw ?? "[]");
	} catch {
		return [];
	}
	if (!Array.isArray(list)) return [];
	const known = knownIds ? new Set(knownIds) : null;
	const seen = new Set();
	const out = [];
	for (const id of list) {
		if (typeof id !== "string" || seen.has(id)) continue;
		if (known && !known.has(id)) continue;
		seen.add(id);
		out.push(id);
	}
	return out;
}

/**
 * Add `id` to the favorites (newest first) or remove it if already there.
 * @param {string[]} favorites
 * @param {string} id
 * @returns {{ favorites: string[], added: boolean }}
 */
export function toggleFavorite(favorites, id) {
	if (favorites.includes(id)) {
		return { favorites: favorites.filter((f) => f !== id), added: false };
	}
	return { favorites: [id, ...favorites], added: true };
}

/**
 * Remove `id` from the favorites.
 * @param {string[]} favorites
 * @param {string} id
 * @returns {string[]}
 */
export function removeFavorite(favorites, id) {
	return favorites.filter((f) => f !== id);
}

/**
 * Verses for the favorites list, in favorites order, skipping unknown ids.
 * @template {{ id: string }} V
 * @param {string[]} favorites
 * @param {V[]} verses
 * @returns {V[]}
 */
export function listFavoriteVerses(favorites, verses) {
	const byId = new Map(verses.map((v) => [v.id, v]));
	return favorites.map((id) => byId.get(id)).filter(Boolean);
}

/**
 * Themes in order of first appearance.
 * @param {{ theme: string }[]} verses
 * @returns {string[]}
 */
export function listThemes(verses) {
	return [...new Set(verses.map((v) => v.theme).filter(Boolean))];
}

/**
 * Verses in a theme, in data order.
 * @template {{ theme: string }} V
 * @param {V[]} verses
 * @param {string} theme
 * @returns {V[]}
 */
export function versesInTheme(verses, theme) {
	return verses.filter((v) => v.theme === theme);
}

/**
 * Book and chapter a reference starts in. The verse part is ignored, so
 * "1 Corinthians 13:4-7", "Psalm 23:1" and a cross-chapter range like
 * "John 3:16-4:2" give 13, 23 and 3.
 * @param {string} reference
 * @returns {{ book: string, chapter: number } | null}
 */
export function parseReference(reference) {
	const match = /^\s*(.*?\S)\s+(\d+)(?::\d+(?:\s*[-–—]\s*\d+(?::\d+)?)?)?\s*$/.exec(
		reference || "",
	);
	if (!match) return null;
	return { book: match[1].replace(/\s+/g, " "), chapter: Number(match[2]) };
}

// Bible Gateway's version code for each translation key in verses.json.
const GATEWAY_VERSIONS = {
	web: "WEB",
	kjv: "KJV",
	bsb: "BSB",
	asv: "ASV",
	niv: "NIV",
	rvr: "RVR1909",
};

/**
 * Bible Gateway link to the whole chapter a verse is in.
 * @param {string} reference e.g. "1 Corinthians 13:4-7"
 * @param {string} translation translation key actually being shown (web, kjv, ...)
 * @returns {string | null} null when the reference or translation is unknown
 */
export function chapterUrl(reference, translation) {
	const parsed = parseReference(reference);
	const version = GATEWAY_VERSIONS[translation];
	if (!parsed || !version) return null;
	const search = encodeURIComponent(`${parsed.book} ${parsed.chapter}`);
	return `https://www.biblegateway.com/passage/?search=${search}&version=${version}`;
}

const ORDINALS = { 1: "First", 2: "Second", 3: "Third" };
// Spanish: "Primera de Juan" (letters, feminine), "Primero de Samuel" (books).
const ORDINALS_ES = {
	f: { 1: "Primera", 2: "Segunda", 3: "Tercera" },
	m: { 1: "Primero", 2: "Segundo", 3: "Tercero" },
};
const MASCULINE_BOOKS_ES = new Set(["samuel", "reyes", "cronicas"]);

const foldBook = (book) =>
	book
		.normalize("NFD")
		.replace(/\p{M}/gu, "")
		.toLowerCase();

/** Spanish wording of a parsed reference. */
function spokenReferenceEs(ordinal, book, chapter, from, to, toVerse) {
	const gender = MASCULINE_BOOKS_ES.has(foldBook(book)) ? "m" : "f";
	const name = ordinal ? `${ORDINALS_ES[gender][ordinal]} de ${book}` : book;
	// "Salmo 23" reads better than "Salmos, capítulo 23".
	const head = /^salmos?$/i.test(book)
		? `Salmo ${chapter}`
		: `${name}, capítulo ${chapter}`;
	if (toVerse)
		return `${head}, versículo ${from}, al capítulo ${to}, versículo ${toVerse}`;
	if (to) return `${head}, versículos ${from} al ${to}`;
	return `${head}, versículo ${from}`;
}

/**
 * A reference worded for a speech engine, which would otherwise read
 * "John 3:16" as "John three colon sixteen": "John 3, verse 16",
 * "1 Corinthians 13:4-7" → "First Corinthians 13, verses 4 to 7". With
 * `lang` "es": "Juan 3:16" → "Juan, capítulo 3, versículo 16",
 * "1 Corintios 13:4-7" → "Primera de Corintios, capítulo 13, versículos 4 al 7".
 * Falls back to the reference unchanged when it can't be parsed.
 * @param {string} reference
 * @param {string} [lang] language of the reference ("en" or "es")
 * @returns {string}
 */
export function spokenReference(reference, lang = "en") {
	const match =
		/^\s*(?:([123])\s+)?(.*?\S)\s+(\d+):(\d+)(?:\s*[-–—]\s*(\d+)(?::(\d+))?)?\s*$/.exec(
			reference || "",
		);
	if (!match) return reference || "";
	const [, ordinal, book, chapter, from, to, toVerse] = match;
	if (String(lang).toLowerCase().startsWith("es")) {
		return spokenReferenceEs(ordinal, book, chapter, from, to, toVerse);
	}
	const name = ordinal ? `${ORDINALS[ordinal]} ${book}` : book;
	if (toVerse) return `${name} ${chapter}, verse ${from} to chapter ${to}, verse ${toVerse}`;
	if (to) return `${name} ${chapter}, verses ${from} to ${to}`;
	return `${name} ${chapter}, verse ${from}`;
}

/**
 * The reference to show with a verse's text: the Spanish one (`referenceEs`)
 * when the text shown is in Spanish, else the English one.
 * @param {{ reference?: string, referenceEs?: string }} verse
 * @param {string} [textLang] language of the translation shown
 * @returns {string}
 */
export function localizedReference(verse, textLang = "en") {
	if (textLang === "es" && verse?.referenceEs) return verse.referenceEs;
	return verse?.reference || "";
}

/**
 * Options of the embeddable widget (`embed.html`), read from its query string.
 * Unknown or missing values fall back to the defaults.
 * @param {string} search e.g. location.search ("?t=kjv&theme=dark&bg=0")
 * @param {Record<string, unknown>} translations known translation keys
 * @param {string} fallbackTranslation
 * @returns {{ translation: string, theme: "light" | "dark" | "auto", background: boolean,
 *   lang: "en" | "es" }} `lang` (the widget's labels) is `lang=` when it is en
 *   or es, else the chosen translation's `lang`, else "en"
 */
export function parseEmbedOptions(search, translations, fallbackTranslation) {
	const params = new URLSearchParams(search || "");
	const t = params.get("t")?.trim().toLowerCase();
	const theme = params.get("theme")?.trim().toLowerCase();
	const translation = normalizeTranslation(t, translations, fallbackTranslation);
	const wanted = params.get("lang")?.trim().toLowerCase();
	const lang =
		wanted === "en" || wanted === "es"
			? wanted
			: translations?.[translation]?.lang === "es"
				? "es"
				: "en";
	return {
		translation,
		theme: theme === "light" || theme === "dark" ? theme : "auto",
		background: params.get("bg")?.trim() !== "0",
		lang,
	};
}
