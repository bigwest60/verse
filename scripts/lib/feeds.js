// Pure builders for dist/feed.xml (RSS 2.0) and dist/verse.ics (iCalendar, RFC
// 5545), and their Spanish copies under dist/es/.
import {
	addDays,
	EDITIONS,
	escapeXml as esc,
	isoDate,
	SITE_URL,
	verseForDay,
	verseUrl,
} from "./site.js";

export const CALENDAR_URL = `${SITE_URL}verse.ics`;
export const FEED_DAYS = 30;

// The wording and identifiers of each edition's feeds. The ids differ so that
// subscribing to both languages never merges their entries.
const FEEDS = {
	en: {
		description: "A Bible verse every day (World English Bible).",
		language: "en-us",
		home: SITE_URL,
		guid: "daily-verse-",
		uid: "verse-",
		prodid: "EN",
	},
	es: {
		description: "Un versículo de la Biblia cada día (Reina-Valera 1909).",
		language: "es",
		// No Spanish home page: the app, in Spanish, for that visit.
		home: `${SITE_URL}?t=${EDITIONS.es.translation}&lang=es`,
		guid: "versiculo-diario-",
		uid: "verse-es-",
		prodid: "ES",
	},
};
export const CAL_DAYS_BACK = 7;
export const CAL_DAYS_AHEAD = 60;

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = [
	"Jan",
	"Feb",
	"Mar",
	"Apr",
	"May",
	"Jun",
	"Jul",
	"Aug",
	"Sep",
	"Oct",
	"Nov",
	"Dec",
];
const pad2 = (n) => String(n).padStart(2, "0");

/** RFC 822 date at 00:00 GMT for a UTC day. */
export const rfc822 = (day) =>
	`${WEEKDAYS[day.getUTCDay()]}, ${pad2(day.getUTCDate())} ${MONTHS[day.getUTCMonth()]} ${day.getUTCFullYear()} 00:00:00 GMT`;

/** RFC 822 date-time (GMT) for an instant. */
const rfc822Instant = (d) =>
	`${WEEKDAYS[d.getUTCDay()]}, ${pad2(d.getUTCDate())} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()} ${pad2(d.getUTCHours())}:${pad2(d.getUTCMinutes())}:${pad2(d.getUTCSeconds())} GMT`;

const compactDate = (day) => isoDate(day).replaceAll("-", "");

/**
 * RSS 2.0 feed of the verse of the day for the last FEED_DAYS days up to `today`
 * (newest first).
 */
export function buildRss(
	verses,
	abbr,
	today,
	{ generatedAt = new Date(), lang = "en" } = {},
) {
	const { brand, dir } = EDITIONS[lang];
	const feed = FEEDS[lang];
	const items = [];
	for (let i = 0; i < FEED_DAYS; i++) {
		const day = addDays(today, -i);
		const verse = verseForDay(verses, day);
		items.push(`    <item>
      <title>${esc(`${verse.reference} (${abbr})`)}</title>
      <link>${esc(verseUrl(verse.id, lang))}</link>
      <guid isPermaLink="false">${esc(`${feed.guid}${isoDate(day)}`)}</guid>
      <pubDate>${rfc822(day)}</pubDate>
      <category>${esc(verse.themeLabel ?? verse.theme)}</category>
      <description>${esc(`${verse.text} — ${verse.reference} (${abbr})`)}</description>
    </item>`);
	}
	return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${esc(brand)}</title>
    <link>${esc(feed.home)}</link>
    <description>${esc(feed.description)}</description>
    <language>${feed.language}</language>
    <lastBuildDate>${rfc822Instant(generatedAt)}</lastBuildDate>
    <ttl>720</ttl>
    <atom:link href="${esc(`${SITE_URL}${dir}feed.xml`)}" rel="self" type="application/rss+xml"/>
${items.join("\n")}
  </channel>
</rss>
`;
}

/** Escape a TEXT value (RFC 5545 §3.3.11). */
export const icsEscape = (s) =>
	String(s)
		.replace(/\\/g, "\\\\")
		.replace(/;/g, "\\;")
		.replace(/,/g, "\\,")
		.replace(/\r\n|\r|\n/g, "\\n");

/** Fold a content line to at most 75 octets per line (RFC 5545 §3.1), never inside a UTF-8 character. */
export function icsFold(line) {
	const out = [];
	let current = "";
	let bytes = 0;
	// Continuation lines start with one space, which counts toward the 75 octets.
	let limit = 75;
	for (const ch of line) {
		const size = Buffer.byteLength(ch, "utf8");
		if (bytes + size > limit) {
			out.push(current);
			current = " ";
			bytes = 1;
			limit = 75;
		}
		current += ch;
		bytes += size;
	}
	out.push(current);
	return out.join("\r\n");
}

/**
 * iCalendar feed with an all-day event per day from CAL_DAYS_BACK days ago to
 * CAL_DAYS_AHEAD days ahead of `today`.
 */
export function buildIcs(verses, abbr, today, { lang = "en" } = {}) {
	const { brand } = EDITIONS[lang];
	const feed = FEEDS[lang];
	const lines = [
		"BEGIN:VCALENDAR",
		"VERSION:2.0",
		`PRODID:-//Daily Verse//bigwest60.github.io/verse//${feed.prodid}`,
		"CALSCALE:GREGORIAN",
		"METHOD:PUBLISH",
		`X-WR-CALNAME:${icsEscape(brand)}`,
		`X-WR-CALDESC:${icsEscape(feed.description)}`,
		"REFRESH-INTERVAL;VALUE=DURATION:PT12H",
		"X-PUBLISHED-TTL:PT12H",
	];
	for (let i = -CAL_DAYS_BACK; i <= CAL_DAYS_AHEAD; i++) {
		const day = addDays(today, i);
		const verse = verseForDay(verses, day);
		const url = verseUrl(verse.id, lang);
		lines.push(
			"BEGIN:VEVENT",
			`UID:${feed.uid}${compactDate(day)}@bigwest60.github.io`,
			`DTSTAMP:${compactDate(day)}T000000Z`,
			`DTSTART;VALUE=DATE:${compactDate(day)}`,
			`DTEND;VALUE=DATE:${compactDate(addDays(day, 1))}`,
			`SUMMARY:${icsEscape(verse.reference)}`,
			`DESCRIPTION:${icsEscape(`${verse.text}\n\n— ${verse.reference} (${abbr})\n${url}`)}`,
			`URL:${url}`,
			"TRANSP:TRANSPARENT",
			"END:VEVENT",
		);
	}
	lines.push("END:VCALENDAR");
	return `${lines.map(icsFold).join("\r\n")}\r\n`;
}
