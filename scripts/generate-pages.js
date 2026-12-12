// Per-verse share pages + preview images, sitemap, and today's home-page tags.
// Runs after scripts/generate-static.js (see the `static` npm script) and writes
// into dist/. Preview PNGs are cached in .cache/og, keyed by content hash.
import fs from "node:fs";
import path from "node:path";
import { imageCacheKey, renderVerseImage } from "./lib/og-image.js";
import {
	buildDay,
	DIST_DIR,
	EDITIONS,
	isoDate,
	loadVerseData,
	PUBLIC_DIR,
	ROOT_DIR,
	verseForDay,
} from "./lib/site.js";
import {
	personalizeHomeHtml,
	renderSitemap,
	renderSpanishHome,
	renderVersePage,
} from "./lib/verse-page.js";

const CACHE_DIR = path.join(ROOT_DIR, ".cache/og");
const CONCURRENCY = 4;

async function main() {
	const started = Date.now();
	if (!fs.existsSync(path.join(DIST_DIR, "index.html"))) {
		throw new Error("dist/index.html not found (run `npm run static` first)");
	}
	const { verses, abbr } = loadVerseData();
	fs.mkdirSync(CACHE_DIR, { recursive: true });

	// 1. A page and a preview image for every verse, in each language.
	const jobs = Object.values(EDITIONS).flatMap((edition) => {
		const data =
			edition.lang === "en" ? { verses, abbr } : loadVerseData(edition.lang);
		return data.verses.map((verse) => ({ edition, verse, abbr: data.abbr }));
	});
	const used = new Set();
	let rendered = 0;
	let queue = 0;
	const worker = async () => {
		while (queue < jobs.length) {
			const { edition, verse, abbr } = jobs[queue++];
			const image = { ...verse, abbr, brand: edition.brand };
			const cacheFile = path.join(CACHE_DIR, `${imageCacheKey(image)}.png`);
			used.add(path.basename(cacheFile));
			if (!fs.existsSync(cacheFile)) {
				fs.writeFileSync(cacheFile, await renderVerseImage(image));
				rendered++;
			}
			const dir = path.join(DIST_DIR, edition.dir, "v", verse.id);
			fs.mkdirSync(dir, { recursive: true });
			fs.writeFileSync(
				path.join(dir, "index.html"),
				renderVersePage(verse, abbr, edition.lang),
			);
			fs.copyFileSync(cacheFile, path.join(dir, "og.png"));
		}
	};
	await Promise.all(Array.from({ length: CONCURRENCY }, worker));
	for (const f of fs.readdirSync(CACHE_DIR)) {
		if (!used.has(f)) fs.rmSync(path.join(CACHE_DIR, f), { force: true });
	}
	console.log(
		`  Wrote ${jobs.length} verse pages and previews (${rendered} rendered, ${jobs.length - rendered} from cache)`,
	);

	// 2. Sitemap (the committed one lists the site's own pages) and robots.txt.
	const baseSitemap = fs.readFileSync(
		path.join(PUBLIC_DIR, "sitemap.xml"),
		"utf8",
	);
	fs.writeFileSync(
		path.join(DIST_DIR, "sitemap.xml"),
		renderSitemap(baseSitemap, verses),
	);
	fs.copyFileSync(
		path.join(PUBLIC_DIR, "robots.txt"),
		path.join(DIST_DIR, "robots.txt"),
	);
	console.log("  Wrote dist/sitemap.xml and dist/robots.txt");

	// 3. The home page previews today's verse; any failure keeps the generic tags.
	const day = buildDay();
	const today = verseForDay(verses, day);
	try {
		const indexPath = path.join(DIST_DIR, "index.html");
		fs.writeFileSync(
			indexPath,
			personalizeHomeHtml(fs.readFileSync(indexPath, "utf8"), today, abbr),
		);
		console.log(`  Home page previews ${isoDate(day)}: ${today.reference}`);
	} catch (e) {
		console.warn(
			`  WARNING: home page keeps the generic preview: ${e.message}`,
		);
	}

	// 4. The Spanish home page, on today's verse in Spanish (its preview image
	// is the share page's, written above).
	const es = loadVerseData("es");
	const todayEs = verseForDay(es.verses, day);
	fs.mkdirSync(path.join(DIST_DIR, EDITIONS.es.dir), { recursive: true });
	fs.writeFileSync(
		path.join(DIST_DIR, EDITIONS.es.dir, "index.html"),
		renderSpanishHome(todayEs, es.abbr),
	);
	console.log(`  Wrote dist/es/index.html: ${todayEs.reference}`);

	console.log(
		`  Verse pages done in ${((Date.now() - started) / 1000).toFixed(1)}s`,
	);
}

console.log("Generating verse pages...");
main().catch((e) => {
	console.error(`Verse page generation FAILED: ${e.stack || e.message}`);
	process.exit(1);
});
