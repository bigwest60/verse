// dist/feed.xml (RSS) and dist/verse.ics (calendar subscription), plus the
// Spanish dist/es/feed.xml and dist/es/verse.ics.
// Runs after scripts/generate-static.js (see the `static` npm script).
import fs from "node:fs";
import path from "node:path";
import { buildIcs, buildRss } from "./lib/feeds.js";
import {
	buildDay,
	DIST_DIR,
	EDITIONS,
	isoDate,
	loadVerseData,
} from "./lib/site.js";

try {
	console.log("Generating feeds...");
	const today = buildDay();
	for (const { lang, dir } of Object.values(EDITIONS)) {
		const { verses, abbr } = loadVerseData(lang);
		fs.mkdirSync(path.join(DIST_DIR, dir), { recursive: true });
		fs.writeFileSync(
			path.join(DIST_DIR, dir, "feed.xml"),
			buildRss(verses, abbr, today, { lang }),
		);
		fs.writeFileSync(
			path.join(DIST_DIR, dir, "verse.ics"),
			buildIcs(verses, abbr, today, { lang }),
		);
		console.log(
			`  Wrote dist/${dir}feed.xml and dist/${dir}verse.ics (today = ${isoDate(today)} UTC)`,
		);
	}
} catch (e) {
	console.error(`Feed generation FAILED: ${e.stack || e.message}`);
	process.exit(1);
}
