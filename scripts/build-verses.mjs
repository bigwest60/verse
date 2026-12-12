#!/usr/bin/env node
/**
 * Build public/verses.json as a multi-translation dataset.
 *
 *   node scripts/build-verses.mjs            # fetch (or reuse cache) and write
 *   node scripts/build-verses.mjs --dry-run  # fetch and validate, don't write
 *
 * Source: the Free Use Bible API, https://bible.helloao.org/api
 *   web -> ENGWEBP  (World English Bible, American spelling; ebible.org "engwebp")
 *   kjv -> eng_kjv  (King James Version; ebible.org "eng-kjv2006")
 *   bsb -> BSB      (Berean Standard Bible)
 *   asv -> eng_asv  (American Standard Version 1901; ebible.org "eng-asv")
 *   rvr -> spa_r09  (Reina-Valera 1909, public domain; ebible.org "spaRV1909")
 *
 * Raw chapter responses are cached in scripts/.verse-cache/ (gitignored), so a
 * re-run is offline once the cache is warm. Requests are sequential with a
 * small delay and retries.
 *
 * The NIV text is copyrighted and has no free API. It is carried over verbatim
 * from the existing verses.json; verses added here have no `niv` key.
 *
 * Input: public/verses.json in either the legacy shape ({reference, text, theme}
 * with NIV text) or the current multi-translation shape. When it is the legacy
 * shape, duplicates and overlapping ranges are replaced in place using
 * REPLACEMENTS below (each keeps the theme of the entry it replaces).
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const VERSES_PATH = path.join(ROOT, "public/verses.json");
const CACHE_DIR = path.join(__dirname, ".verse-cache");
const API = "https://bible.helloao.org/api";
const REQUEST_DELAY_MS = 250;
const MAX_ATTEMPTS = 4;

const SOURCES = {
	web: "ENGWEBP",
	kjv: "eng_kjv",
	bsb: "BSB",
	asv: "eng_asv",
	rvr: "spa_r09",
};

const TRANSLATIONS = {
	web: { name: "World English Bible", abbr: "WEB", notice: null, lang: "en" },
	kjv: { name: "King James Version", abbr: "KJV", notice: null, lang: "en" },
	bsb: { name: "Berean Standard Bible", abbr: "BSB", notice: null, lang: "en" },
	asv: { name: "American Standard Version", abbr: "ASV", notice: null, lang: "en" },
	niv: {
		name: "New International Version",
		abbr: "NIV",
		// Biblica's gratis-use notice, verbatim from the publisher's terms as shown at
		// https://www.biblegateway.com/versions/New-International-Version-NIV-Bible/#copy
		notice:
			"THE HOLY BIBLE, NEW INTERNATIONAL VERSION®, NIV® Copyright © 1973, 1978, 1984, 2011 by Biblica, Inc.® Used by permission. All rights reserved worldwide.",
		lang: "en",
	},
	rvr: { name: "Reina-Valera 1909", abbr: "RVR1909", notice: null, lang: "es" },
};

/**
 * Legacy-shape fix-ups: [index, reference being replaced, new reference].
 * Indexes are 0-based into the legacy verses array. 53 entries repeat an earlier
 * reference exactly; the other 23 overlap an earlier range (e.g. "Philippians
 * 4:6" after "Philippians 4:6-7").
 */
const REPLACEMENTS = [
	[31, "Isaiah 40:31", "Psalm 39:7"],
	[45, "Philippians 1:6", "2 Corinthians 4:16"],
	[48, "Lamentations 3:22-23", "Romans 6:4"],
	[49, "Revelation 21:5", "Psalm 40:3"],
	[66, "James 1:5", "Psalm 90:12"],
	[97, "Romans 15:13", "Psalm 118:24"],
	[102, "Philippians 4:7", "Numbers 6:24-26"],
	[104, "Isaiah 26:3", "Psalm 29:11"],
	[114, "Acts 1:8", "Psalm 105:1"],
	[139, "Matthew 28:19-20", "John 14:15"],
	[141, "Mark 16:15", "Matthew 10:32"],
	[142, "Romans 10:14-15", "Luke 19:10"],
	[144, "1 Peter 4:10", "Luke 6:38"],
	[147, "John 3:16", "John 14:6"],
	[153, "Philippians 4:6-7", "Jeremiah 33:3"],
	[173, "Colossians 3:23", "Ecclesiastes 3:1"],
	[179, "Romans 5:5", "Micah 7:7"],
	[181, "Philippians 1:6", "Romans 8:18"],
	[197, "Colossians 3:23-24", "Acts 20:35"],
	[206, "Philippians 4:6", "Hebrews 4:16"],
	[210, "Ephesians 4:1-3", "Galatians 3:28"],
	[214, "Matthew 28:20", "Galatians 2:20"],
	[215, "John 8:31", "John 10:27"],
	[221, "1 Peter 4:10-11", "Matthew 6:19-21"],
	[229, "1 Thessalonians 5:16-18", "2 Chronicles 7:14"],
	[233, "Romans 12:1", "Galatians 6:2"],
	[237, "Psalm 100:2", "Matthew 25:40"],
	[248, "Psalm 91:2", "Jeremiah 17:7"],
	[251, "1 John 4:16-17", "John 13:34"],
	[261, "Hebrews 11:1-2", "Mark 9:23"],
	[263, "2 Corinthians 5:17", "Isaiah 1:18"],
	[264, "Isaiah 43:18-19", "John 3:3"],
	[265, "Psalm 46:1-2", "Psalm 18:2"],
	[266, "John 15:4-5", "John 15:16"],
	[269, "Isaiah 41:10", "Psalm 31:24"],
	[270, "Acts 1:8", "John 20:21"],
	[273, "Psalm 16:11", "Psalm 126:3"],
	[274, "Isaiah 26:3", "John 16:33"],
	[275, "1 Peter 1:15-16", "Matthew 5:8"],
	[276, "Ephesians 4:3", "Ephesians 4:4-6"],
	[277, "Matthew 28:19-20", "Colossians 2:6-7"],
	[279, "1 Peter 4:10", "Hebrews 13:5"],
	[280, "Acts 4:12", "John 3:17"],
	[281, "Psalm 95:6", "Psalm 100:4"],
	[282, "Philippians 4:6", "Psalm 145:18"],
	[283, "Mark 10:45", "John 13:14"],
	[285, "Proverbs 3:5-6", "Proverbs 16:9"],
	[286, "Psalm 28:7", "Psalm 20:7"],
	[288, "Jeremiah 29:11", "Proverbs 16:3"],
	[289, "Matthew 11:28-29", "Psalm 116:7"],
	[290, "1 Peter 1:3", "Psalm 130:5"],
	[291, "Revelation 21:5", "Matthew 6:34"],
	[292, "2 Corinthians 3:18", "Psalm 40:2"],
	[293, "Lamentations 3:23", "Psalm 98:1"],
	[294, "Psalm 91:2", "Psalm 9:9"],
	[295, "Galatians 5:22-23", "Psalm 1:3"],
	[298, "1 Peter 5:7", "Psalm 34:18"],
	[299, "Joshua 1:9", "1 Chronicles 28:20"],
	[300, "Isaiah 6:8", "John 17:18"],
	[301, "Psalm 19:1", "Psalm 139:13-14"],
	[302, "John 14:2", "Colossians 3:1-2"],
	[303, "Nehemiah 8:10", "Psalm 5:11"],
	[304, "John 14:27", "2 Thessalonians 3:16"],
	[305, "2 Corinthians 7:1", "Isaiah 6:3"],
	[306, "Psalm 133:1", "Hebrews 10:24-25"],
	[307, "Luke 9:23", "John 12:26"],
	[308, "Romans 1:16", "1 Corinthians 9:22"],
	[309, "Matthew 25:21", "Proverbs 22:9"],
	[310, "Ephesians 2:8-9", "1 John 1:9"],
	[311, "John 4:24", "Psalm 103:1"],
	[312, "1 Thessalonians 5:17", "Matthew 21:22"],
	[313, "Galatians 5:13", "1 John 3:18"],
	[314, "Deuteronomy 31:6", "Psalm 118:6"],
	[315, "Mark 16:15", "Psalm 96:3"],
	[316, "Genesis 1:1", "Psalm 24:1"],
	[317, "Revelation 21:4", "2 Corinthians 5:1"],
];

// Book names as written in our references -> USFM ids used by the API.
const BOOK_IDS = {
	Genesis: "GEN", Exodus: "EXO", Leviticus: "LEV", Numbers: "NUM", Deuteronomy: "DEU",
	Joshua: "JOS", Judges: "JDG", Ruth: "RUT", "1 Samuel": "1SA", "2 Samuel": "2SA",
	"1 Kings": "1KI", "2 Kings": "2KI", "1 Chronicles": "1CH", "2 Chronicles": "2CH",
	Ezra: "EZR", Nehemiah: "NEH", Esther: "EST", Job: "JOB", Psalm: "PSA", Psalms: "PSA",
	Proverbs: "PRO", Ecclesiastes: "ECC", "Song of Solomon": "SNG", Isaiah: "ISA",
	Jeremiah: "JER", Lamentations: "LAM", Ezekiel: "EZK", Daniel: "DAN", Hosea: "HOS",
	Joel: "JOL", Amos: "AMO", Obadiah: "OBA", Jonah: "JON", Micah: "MIC", Nahum: "NAM",
	Habakkuk: "HAB", Zephaniah: "ZEP", Haggai: "HAG", Zechariah: "ZEC", Malachi: "MAL",
	Matthew: "MAT", Mark: "MRK", Luke: "LUK", John: "JHN", Acts: "ACT", Romans: "ROM",
	"1 Corinthians": "1CO", "2 Corinthians": "2CO", Galatians: "GAL", Ephesians: "EPH",
	Philippians: "PHP", Colossians: "COL", "1 Thessalonians": "1TH", "2 Thessalonians": "2TH",
	"1 Timothy": "1TI", "2 Timothy": "2TI", Titus: "TIT", Philemon: "PHM", Hebrews: "HEB",
	James: "JAS", "1 Peter": "1PE", "2 Peter": "2PE", "1 John": "1JN", "2 John": "2JN",
	"3 John": "3JN", Jude: "JUD", Revelation: "REV",
};

// Spanish book names for `referenceEs`, from the spa_r09 book list
// (https://bible.helloao.org/api/spa_r09/books.json). The API names Matthew and
// Luke "San Mateo" / "San Lucas"; we use the plain "Mateo" / "Lucas" that readers
// and the other Spanish Bibles use in references.
const BOOK_NAMES_ES = {
	GEN: "Génesis", EXO: "Éxodo", LEV: "Levítico", NUM: "Números", DEU: "Deuteronomio",
	JOS: "Josué", JDG: "Jueces", RUT: "Rut", "1SA": "1 Samuel", "2SA": "2 Samuel",
	"1KI": "1 Reyes", "2KI": "2 Reyes", "1CH": "1 Crónicas", "2CH": "2 Crónicas",
	EZR: "Esdras", NEH: "Nehemías", EST: "Ester", JOB: "Job", PSA: "Salmos",
	PRO: "Proverbios", ECC: "Eclesiastés", SNG: "Cantar de los Cantares", ISA: "Isaías",
	JER: "Jeremías", LAM: "Lamentaciones", EZK: "Ezequiel", DAN: "Daniel", HOS: "Oseas",
	JOL: "Joel", AMO: "Amós", OBA: "Abdías", JON: "Jonás", MIC: "Miqueas", NAM: "Nahum",
	HAB: "Habacuc", ZEP: "Sofonías", HAG: "Hageo", ZEC: "Zacarías", MAL: "Malaquías",
	MAT: "Mateo", MRK: "Marcos", LUK: "Lucas", JHN: "Juan", ACT: "Hechos", ROM: "Romanos",
	"1CO": "1 Corintios", "2CO": "2 Corintios", GAL: "Gálatas", EPH: "Efesios",
	PHP: "Filipenses", COL: "Colosenses", "1TH": "1 Tesalonicenses", "2TH": "2 Tesalonicenses",
	"1TI": "1 Timoteo", "2TI": "2 Timoteo", TIT: "Tito", PHM: "Filemón", HEB: "Hebreos",
	JAS: "Santiago", "1PE": "1 Pedro", "2PE": "2 Pedro", "1JN": "1 Juan", "2JN": "2 Juan",
	"3JN": "3 Juan", JUD: "Judas", REV: "Apocalipsis",
};

const REF_RE = /^((?:[1-3] )?[A-Za-z ]+?) (\d+):(\d+)(?:-(\d+))?$/;

export function parseReference(reference) {
	const m = REF_RE.exec(reference);
	if (!m) throw new Error(`Unsupported reference format: ${reference}`);
	const [, book, chapter, start, end] = m;
	const bookId = BOOK_IDS[book];
	if (!bookId) throw new Error(`Unknown book in reference: ${reference}`);
	const range = {
		book,
		bookId,
		chapter: Number(chapter),
		start: Number(start),
		end: Number(end ?? start),
	};
	if (range.end < range.start) throw new Error(`Backwards range: ${reference}`);
	return range;
}

/** "1 Corinthians 13:4-7" -> "1 Corintios 13:4-7" */
export function referenceEs(reference) {
	const { bookId, chapter, start, end } = parseReference(reference);
	const book = BOOK_NAMES_ES[bookId];
	if (!book) throw new Error(`No Spanish book name for ${reference}`);
	return `${book} ${chapter}:${start}${end > start ? `-${end}` : ""}`;
}

export function slugify(reference) {
	return reference
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, "-")
		.replace(/^-|-$/g, "");
}

function overlaps(a, b) {
	return (
		a.bookId === b.bookId &&
		a.chapter === b.chapter &&
		a.start <= b.end &&
		b.start <= a.end
	);
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

let lastRequestAt = 0;
async function fetchChapter(translationId, bookId, chapter) {
	const cacheFile = path.join(CACHE_DIR, translationId, bookId, `${chapter}.json`);
	if (fs.existsSync(cacheFile)) {
		return JSON.parse(fs.readFileSync(cacheFile, "utf8"));
	}
	const url = `${API}/${translationId}/${bookId}/${chapter}.json`;
	let lastError;
	for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
		const wait = lastRequestAt + REQUEST_DELAY_MS - Date.now();
		if (wait > 0) await sleep(wait);
		lastRequestAt = Date.now();
		try {
			const res = await fetch(url, { headers: { "User-Agent": "verse-build-script" } });
			if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
			const body = await res.text();
			const json = JSON.parse(body);
			fs.mkdirSync(path.dirname(cacheFile), { recursive: true });
			fs.writeFileSync(cacheFile, body);
			return json;
		} catch (err) {
			lastError = err;
			if (attempt < MAX_ATTEMPTS) {
				const backoff = 1000 * 2 ** (attempt - 1);
				console.warn(`  retry ${attempt}/${MAX_ATTEMPTS - 1} in ${backoff}ms: ${err.message}`);
				await sleep(backoff);
			}
		}
	}
	throw lastError;
}

/** Text of one verse object from the API, without notes, headings or superscriptions. */
function verseItemText(verse, where) {
	const parts = [];
	for (const item of verse.content) {
		if (typeof item === "string") {
			parts.push(item);
		} else if (item.noteId !== undefined || item.lineBreak) {
			// footnote marker / line break: nothing to keep
		} else if (typeof item.text === "string") {
			// `descriptive` marks a psalm superscription folded into verse 1
			if (!item.descriptive) parts.push(item.text);
		} else {
			throw new Error(`Unexpected content item in ${where}: ${JSON.stringify(item)}`);
		}
	}
	return parts.join(" ");
}

export function cleanText(text) {
	return text
		.replace(/¶/g, " ") // KJV paragraph marks
		.replace(/[[\]]/g, "") // ASV brackets, e.g. "[Selah"
		.replace(/\s+/g, " ")
		.replace(/\s+([,.;:!?”’)])/g, "$1")
		.replace(/([“(])\s+/g, "$1")
		.trim();
}

// spa_r09 is plain strings: unlike the English sources it does not mark psalm
// superscriptions as `descriptive`, and it prints the first word of every chapter
// in capitals (and Psalm 119's Hebrew letter names, e.g. "NUN."). Strip the
// superscriptions and letter names (the English texts omit them too) and put the
// capitalised words back in sentence case.
const SPANISH_SOURCE = "spa_r09";
const CAPS_WORD = "(?<![\\p{L}])\\p{Lu}{2,}(?![\\p{L}])";
const KEEP_CAPS = new Set(["JAH"]); // a name of God, printed in capitals throughout

const HEBREW_LETTER_HEADING =
	/^(?:ALEPH|BETH|GIMEL|DALETH|HE|VAU|ZAIN|HETH|TETH|JOD|CAPH|LAMED|MEM|NUN|SAMECH|AIN|PE|TSADDI|KOPH|RESH|SIN|TAU)\.?\s+/;

function spanishVerseFixups(text, range, verseNumber, where) {
	let out = text;
	if (range.bookId === "PSA" && verseNumber === 1) {
		// "Al Músico principal: Salmo de David. LOS cielos…" -> "LOS cielos…"
		const caps = new RegExp(`[¡¿]?${CAPS_WORD}`, "u").exec(out);
		if (caps) out = out.slice(caps.index);
	}
	if (range.bookId === "PSA" && range.chapter === 119) {
		// section heading: "NUN. Lámpara es…" -> "Lámpara es…"
		out = out.replace(HEBREW_LETTER_HEADING, "");
	}
	if (!out) throw new Error(`Empty verse after fix-ups in ${where}`);
	return out;
}

function sentenceCaseSpanish(text) {
	return text.replace(new RegExp(CAPS_WORD, "gu"), (w, offset) => {
		if (KEEP_CAPS.has(w)) return w;
		// "Y VI un cielo nuevo": the capitalised word follows a one-letter first word
		if (/^\p{Lu} $/u.test(text.slice(0, offset))) return w.toLowerCase();
		return w[0] + w.slice(1).toLowerCase();
	});
}

async function passageText(source, range, reference) {
	const data = await fetchChapter(source, range.bookId, range.chapter);
	const verses = new Map();
	for (const item of data.chapter.content) {
		if (item.type === "verse") verses.set(item.number, item);
	}
	const parts = [];
	for (let n = range.start; n <= range.end; n++) {
		const verse = verses.get(n);
		if (!verse) throw new Error(`${source}: ${reference} has no verse ${n}`);
		const where = `${source} ${reference}`;
		let part = verseItemText(verse, where);
		if (source === SPANISH_SOURCE) part = spanishVerseFixups(part, range, n, where);
		parts.push(part);
	}
	let text = cleanText(parts.join(" "));
	if (source === SPANISH_SOURCE) text = sentenceCaseSpanish(text);
	if (!text) throw new Error(`${source}: empty text for ${reference}`);
	return text;
}

function loadEntries() {
	const data = JSON.parse(fs.readFileSync(VERSES_PATH, "utf8"));
	if (!Array.isArray(data.verses)) throw new Error("verses.json has no verses array");
	const legacy = typeof data.verses[0]?.text === "string";
	if (!legacy) {
		return data.verses.map((v) => ({
			reference: v.reference,
			theme: v.theme,
			niv: v.text?.niv,
		}));
	}

	// Legacy shape: keep the first occurrence of each range, replace later
	// duplicates/overlaps in place. Recompute which entries need replacing and
	// make sure REPLACEMENTS covers exactly those.
	const kept = [];
	const toReplace = [];
	data.verses.forEach((v, i) => {
		const r = parseReference(v.reference);
		if (kept.some((k) => overlaps(k, r))) toReplace.push(i);
		else kept.push(r);
	});
	const planned = REPLACEMENTS.map(([i]) => i);
	if (JSON.stringify(planned) !== JSON.stringify(toReplace)) {
		throw new Error(
			`REPLACEMENTS indexes do not match the duplicates found.\n  found:   ${toReplace}\n  planned: ${planned}`,
		);
	}
	const byIndex = new Map(REPLACEMENTS.map(([i, oldRef, newRef]) => [i, { oldRef, newRef }]));
	return data.verses.map((v, i) => {
		const rep = byIndex.get(i);
		if (!rep) return { reference: v.reference, theme: v.theme, niv: v.text };
		if (rep.oldRef !== v.reference) {
			throw new Error(`Entry ${i} is "${v.reference}", REPLACEMENTS expects "${rep.oldRef}"`);
		}
		return { reference: rep.newRef, theme: v.theme, niv: undefined };
	});
}

function checkDistinct(entries) {
	const ranges = entries.map((e) => ({ ...parseReference(e.reference), ref: e.reference }));
	for (let i = 0; i < ranges.length; i++) {
		for (let j = i + 1; j < ranges.length; j++) {
			if (overlaps(ranges[i], ranges[j])) {
				throw new Error(
					`Overlapping references at ${i} and ${j}: ${ranges[i].ref} / ${ranges[j].ref}`,
				);
			}
		}
	}
}

async function main() {
	const dryRun = process.argv.includes("--dry-run");
	const entries = loadEntries();
	if (entries.length !== 365) throw new Error(`Expected 365 verses, got ${entries.length}`);
	checkDistinct(entries);

	const verses = [];
	for (const [i, entry] of entries.entries()) {
		const range = parseReference(entry.reference);
		const text = {};
		for (const [key, source] of Object.entries(SOURCES)) {
			text[key] = await passageText(source, range, entry.reference);
		}
		if (typeof entry.niv === "string" && entry.niv.length > 0) text.niv = entry.niv;
		verses.push({
			id: slugify(entry.reference),
			reference: entry.reference,
			referenceEs: referenceEs(entry.reference),
			theme: entry.theme,
			text,
		});
		if ((i + 1) % 25 === 0) console.log(`  ${i + 1}/${entries.length}`);
	}

	const out = {
		translations: TRANSLATIONS,
		defaultTranslation: "web",
		meta: {
			version: "2.0.0",
			totalVerses: verses.length,
			themes: [...new Set(verses.map((v) => v.theme))],
			sources: Object.fromEntries(
				Object.entries(SOURCES).map(([key, id]) => [key, `${API}/${id}`]),
			),
			nivNote: "NIV text is carried over verbatim from the original dataset; verses without it fall back to WEB.",
		},
		verses,
	};

	const withNiv = verses.filter((v) => v.text.niv).length;
	console.log(`${verses.length} verses, ${withNiv} with NIV text, ${verses.length - withNiv} without.`);
	if (dryRun) {
		console.log("Dry run: verses.json not written.");
		return;
	}
	fs.writeFileSync(VERSES_PATH, `${JSON.stringify(out, null, 2)}\n`);
	console.log(`Wrote ${path.relative(ROOT, VERSES_PATH)} (${fs.statSync(VERSES_PATH).size} bytes)`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
	main().catch((err) => {
		console.error(err.message);
		process.exit(1);
	});
}
