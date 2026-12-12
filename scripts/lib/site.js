// Shared helpers for the build-time generators (pages, feeds, sitemap).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { verseOfTheDayIndex } from "../../public/verse-logic.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export const ROOT_DIR = path.join(__dirname, "../..");
export const PUBLIC_DIR = path.join(ROOT_DIR, "public");
export const DIST_DIR = path.join(ROOT_DIR, "dist");
export const SITE_URL = "https://bigwest60.github.io/verse/";
/** The translation every generated page, feed and image quotes. */
export const TRANSLATION = "web";
const ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function loadVerseData() {
	const data = JSON.parse(
		fs.readFileSync(path.join(PUBLIC_DIR, "verses.json"), "utf8"),
	);
	const abbr =
		data.translations?.[TRANSLATION]?.abbr ?? TRANSLATION.toUpperCase();
	const verses = data.verses.map((v) => {
		if (!ID_PATTERN.test(v.id)) throw new Error(`Unsafe verse id: ${v.id}`);
		const text = v.text?.[TRANSLATION];
		if (!text) throw new Error(`Verse ${v.id} has no ${TRANSLATION} text`);
		return { id: v.id, reference: v.reference, theme: v.theme, text };
	});
	return { verses, abbr };
}

/** URL of a verse's share page, e.g. https://…/verse/v/john-3-16/ */
export const verseUrl = (id) => `${SITE_URL}v/${id}/`;
/** URL of a verse's preview image. */
export const verseImageUrl = (id) => `${SITE_URL}v/${id}/og.png`;

/**
 * The calendar day the build runs for, as UTC parts. `VERSE_BUILD_DATE=YYYY-MM-DD`
 * overrides "now" (for testing and reproducible builds).
 * @returns {Date} midnight UTC of that day
 */
export function buildDay(env = process.env, now = new Date()) {
	const override = env.VERSE_BUILD_DATE;
	if (override) {
		if (!/^\d{4}-\d{2}-\d{2}$/.test(override)) {
			throw new Error(`VERSE_BUILD_DATE must be YYYY-MM-DD, got "${override}"`);
		}
		return new Date(`${override}T00:00:00Z`);
	}
	return new Date(
		Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
	);
}

/** `day` shifted by `offset` whole days (UTC midnight to UTC midnight). */
export const addDays = (day, offset) =>
	new Date(day.getTime() + offset * 86_400_000);

/**
 * The verse of the day for a UTC calendar day, using the app's own day-of-year
 * logic (which reads local-time getters, so feed it a local date with the same
 * year/month/day).
 */
export function verseForDay(verses, day) {
	const local = new Date(
		day.getUTCFullYear(),
		day.getUTCMonth(),
		day.getUTCDate(),
	);
	return verses[verseOfTheDayIndex(local, verses.length)];
}

/** YYYY-MM-DD of a UTC day. */
export const isoDate = (day) => day.toISOString().slice(0, 10);

export const escapeXml = (s) =>
	String(s)
		.replace(/&/g, "&amp;")
		.replace(/</g, "&lt;")
		.replace(/>/g, "&gt;")
		.replace(/"/g, "&quot;")
		.replace(/'/g, "&apos;");
