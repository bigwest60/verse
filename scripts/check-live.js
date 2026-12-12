// Health check for the deployed site: is it showing today's (UTC) verse?
//
//   npm run check:live
//   npm run check:live -- --base http://localhost:8000/verse/ --date 2026-12-11
//
// Exits 1 if any check fails. Needs no dependencies, only Node.
import { pathToFileURL } from "node:url";
import {
	buildDay,
	isoDate,
	loadVerseData,
	SITE_URL,
	verseForDay,
} from "./lib/site.js";

const ATTEMPTS = 3;
const TIMEOUT_MS = 20_000;

const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const decodeEntities = (s) =>
	s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (match, name) => {
		if (name[0] !== "#") return ENTITIES[name] ?? match;
		const hex = name[1] === "x" || name[1] === "X";
		return String.fromCodePoint(
			Number.parseInt(name.slice(hex ? 2 : 1), hex ? 16 : 10),
		);
	});

/** `guid` and `link` of the first (newest) item of an RSS feed, or null. */
export function newestFeedItem(xml) {
	const item = /<item>([\s\S]*?)<\/item>/.exec(xml)?.[1];
	if (!item) return null;
	const tag = (name) =>
		decodeEntities(
			new RegExp(`<${name}[^>]*>([^<]*)</${name}>`).exec(item)?.[1] ?? "",
		).trim();
	return { guid: tag("guid"), link: tag("link") };
}

/** Content of the page's og:title tag, or null. */
export function ogTitle(html) {
	const value = /<meta property="og:title" content="([^"]*)"/.exec(html)?.[1];
	return value === undefined ? null : decodeEntities(value);
}

/** Problem with the feed, or null when its newest item is `verse` on `date`. */
export function feedProblem(xml, date, verse) {
	const item = newestFeedItem(xml);
	if (!item) return "feed has no <item>";
	if (item.guid !== `daily-verse-${date}`) {
		return `newest item is "${item.guid}", expected "daily-verse-${date}"`;
	}
	if (!item.link.endsWith(`/v/${verse.id}/`)) {
		return `newest item links to ${item.link}, expected verse ${verse.id}`;
	}
	return null;
}

/** Problem with the home page, or null when its og:title names `verse`. */
export function homeProblem(html, verse) {
	const title = ogTitle(html);
	if (title === null) return "home page has no og:title";
	// Delimited, so "John 3:1" doesn't match a title naming "John 3:16".
	if (!title.includes(`: ${verse.reference} ·`)) {
		return `og:title is "${title}", expected it to name ${verse.reference}`;
	}
	return null;
}

/** GET with a timeout; retries network errors and 5xx so a blip doesn't alert. */
async function get(url, { fetchImpl, retryDelayMs }) {
	for (let attempt = 1; ; attempt++) {
		try {
			const response = await fetchImpl(url, {
				cache: "no-store",
				signal: AbortSignal.timeout(TIMEOUT_MS),
			});
			const body = await response.text();
			if (response.status < 500 || attempt === ATTEMPTS) {
				return { status: response.status, body };
			}
		} catch (error) {
			if (attempt === ATTEMPTS) throw error;
		}
		await new Promise((resolve) => setTimeout(resolve, retryDelayMs));
	}
}

/**
 * Run every check against the site at `base` for the UTC day `day`.
 * @returns {Promise<{ url: string, problem: string | null }[]>}
 */
export async function checkSite({
	base,
	day,
	verses,
	fetchImpl = fetch,
	retryDelayMs = 5000,
}) {
	const root = base.endsWith("/") ? base : `${base}/`;
	const date = isoDate(day);
	const verse = verseForDay(verses, day);
	const checks = [
		["", (body) => homeProblem(body, verse)],
		["feed.xml", (body) => feedProblem(body, date, verse)],
		[`v/${verse.id}/og.png`],
		["verses.json"],
		["sw.js"],
	];
	return Promise.all(
		checks.map(async ([path, inspect]) => {
			const url = new URL(path, root).href;
			try {
				const { status, body } = await get(url, { fetchImpl, retryDelayMs });
				if (status !== 200) return { url, problem: `HTTP ${status}` };
				return { url, problem: inspect?.(body) ?? null };
			} catch (error) {
				const cause = error.cause?.message;
				return { url, problem: cause || error.message };
			}
		}),
	);
}

/** `--base <url>` and `--date YYYY-MM-DD`; anything else is an error. */
export function parseArgs(argv) {
	const options = { base: SITE_URL, date: undefined };
	for (let i = 0; i < argv.length; i += 2) {
		const name = argv[i].replace(/^--/, "");
		const value = argv[i + 1];
		if (!argv[i].startsWith("--") || !Object.hasOwn(options, name) || !value) {
			throw new Error("usage: check-live [--base <url>] [--date YYYY-MM-DD]");
		}
		options[name] = value;
	}
	return options;
}

async function main() {
	const { base, date } = parseArgs(process.argv.slice(2));
	const day = buildDay({ VERSE_BUILD_DATE: date });
	if (Number.isNaN(day.getTime())) throw new Error(`Invalid date: ${date}`);
	const { verses } = loadVerseData();
	const verse = verseForDay(verses, day);
	console.log(
		`Checking ${base} for ${isoDate(day)} (UTC): ${verse.reference} [${verse.id}]`,
	);
	const results = await checkSite({ base, day, verses });
	for (const { url, problem } of results) {
		console.log(problem ? `  FAIL ${url}\n       ${problem}` : `  ok   ${url}`);
	}
	const failed = results.filter((r) => r.problem).length;
	if (failed) {
		console.error(
			`${failed} of ${results.length} checks failed. The daily build runs at 05:00 UTC; ` +
				"if it hasn't run yet today, a stale verse is expected. Otherwise see README, Operations.",
		);
		process.exitCode = 1;
	} else {
		console.log("All checks passed.");
	}
}

if (
	process.argv[1] &&
	import.meta.url === pathToFileURL(process.argv[1]).href
) {
	main().catch((error) => {
		console.error(error.message);
		process.exit(1);
	});
}
