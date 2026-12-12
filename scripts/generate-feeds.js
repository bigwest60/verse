// dist/feed.xml (RSS) and dist/verse.ics (calendar subscription).
// Runs after scripts/generate-static.js (see the `static` npm script).
import fs from "node:fs";
import path from "node:path";
import { buildIcs, buildRss } from "./lib/feeds.js";
import { buildDay, DIST_DIR, isoDate, loadVerseData } from "./lib/site.js";

try {
	console.log("Generating feeds...");
	const { verses, abbr } = loadVerseData();
	const today = buildDay();
	fs.mkdirSync(DIST_DIR, { recursive: true });
	fs.writeFileSync(
		path.join(DIST_DIR, "feed.xml"),
		buildRss(verses, abbr, today),
	);
	fs.writeFileSync(
		path.join(DIST_DIR, "verse.ics"),
		buildIcs(verses, abbr, today),
	);
	console.log(
		`  Wrote dist/feed.xml and dist/verse.ics (today = ${isoDate(today)} UTC)`,
	);
} catch (e) {
	console.error(`Feed generation FAILED: ${e.stack || e.message}`);
	process.exit(1);
}
