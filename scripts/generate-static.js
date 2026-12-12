import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

// Helper function to ensure directory exists
const ensureDirExists = (filePath) => {
	const dirname = path.dirname(filePath);
	if (fs.existsSync(dirname)) {
		return true;
	}
	ensureDirExists(dirname);
	fs.mkdirSync(dirname);
};

// Get current directory
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// --- Configuration ---
const PUBLIC_DIR = path.join(__dirname, "../public");
const DIST_DIR = path.join(__dirname, "../dist");
const HTML_TEMPLATE_PATH = path.join(PUBLIC_DIR, "index.html");
const HELP_HTML_TEMPLATE_PATH = path.join(PUBLIC_DIR, "help.html");
const EMBED_HTML_TEMPLATE_PATH = path.join(PUBLIC_DIR, "embed.html");
const ESBUILD_META_PATH = path.join(__dirname, "../esbuild-meta.json");
const CSS_MANIFEST_PATH = path.join(__dirname, ".css-manifest.txt");

// Collect fatal problems; the script exits non-zero if any are found.
const errors = [];
const fail = (message) => {
	errors.push(message);
	console.error(`  ERROR: ${message}`);
};

// --- Main Function ---
function generateStaticSite() {
	console.log("Generating static site...");

	// 1. Clean and create dist directory
	console.log(`Cleaning and creating ${DIST_DIR}...`);
	if (fs.existsSync(DIST_DIR)) {
		fs.rmSync(DIST_DIR, { recursive: true, force: true });
	}
	fs.mkdirSync(DIST_DIR, { recursive: true });

	// 2. Read hashed asset filenames
	console.log("Reading asset manifests...");
	let jsFilename = "app.js"; // Default fallback
	let cssFilename = "styles.css"; // Default fallback
	let embedJsFilename = "embed.js"; // Default fallback

	try {
		if (fs.existsSync(ESBUILD_META_PATH)) {
			const meta = JSON.parse(fs.readFileSync(ESBUILD_META_PATH, "utf8"));
			const outputKey = Object.keys(meta.outputs).find(
				(key) => meta.outputs[key].entryPoint === "public/app.js",
			);
			if (outputKey) {
				// Get the filename relative to the public dir
				jsFilename = path
					.relative(PUBLIC_DIR, path.join(__dirname, "../", outputKey))
					.replace(/\\/g, "/");
				console.log(`  Found JS asset: ${jsFilename}`);
			} else {
				fail("Could not find JS entry point in esbuild-meta.json");
			}
			const embedKey = Object.keys(meta.outputs).find(
				(key) => meta.outputs[key].entryPoint === "public/embed.js",
			);
			if (embedKey) {
				embedJsFilename = path
					.relative(PUBLIC_DIR, path.join(__dirname, "../", embedKey))
					.replace(/\\/g, "/");
				console.log(`  Found embed JS asset: ${embedJsFilename}`);
			} else {
				fail("Could not find embed entry point in esbuild-meta.json");
			}
		} else {
			fail(`${ESBUILD_META_PATH} not found (run \`npm run build\` first)`);
		}
	} catch (e) {
		fail(`Could not read JS metafile: ${e.message}`);
	}

	try {
		if (fs.existsSync(CSS_MANIFEST_PATH)) {
			cssFilename = fs.readFileSync(CSS_MANIFEST_PATH, "utf8").trim();
			console.log(`  Found CSS asset: ${cssFilename}`);
		} else {
			fail(`${CSS_MANIFEST_PATH} not found (run \`npm run build\` first)`);
		}
	} catch (e) {
		fail(`Could not read CSS manifest: ${e.message}`);
	}

	// 3. Process and inject into index.html
	console.log(`Processing ${HTML_TEMPLATE_PATH}...`);
	try {
		const indexHtmlTemplate = fs.readFileSync(HTML_TEMPLATE_PATH, "utf8");
		const injectedIndexHtml = indexHtmlTemplate
			.replace(
				/<!-- CSS_FILENAME --><link[^>]+>/,
				`<link rel="stylesheet" href="${cssFilename}">`,
			)
			.replace(
				/<!-- JS_FILENAME --><script[^>]+><\/script>/,
				`<script src="${jsFilename}"></script>`,
			);
		fs.writeFileSync(path.join(DIST_DIR, "index.html"), injectedIndexHtml);
		console.log(`  Generated dist/index.html with injected assets.`);
	} catch (e) {
		fail(`Could not process index.html: ${e.message}`);
	}

	// 3b. Process and inject into help.html and its Spanish copy help.es.html
	for (const helpPath of [
		HELP_HTML_TEMPLATE_PATH,
		path.join(PUBLIC_DIR, "help.es.html"),
	]) {
		const helpName = path.basename(helpPath);
		console.log(`Processing ${helpPath}...`);
		try {
			const helpHtmlTemplate = fs.readFileSync(helpPath, "utf8");
			// Replace the specific link tag
			const injectedHelpHtml = helpHtmlTemplate.replace(
				'<link rel="stylesheet" href="styles.css">',
				`<link rel="stylesheet" href="${cssFilename}">`,
			);

			fs.writeFileSync(path.join(DIST_DIR, helpName), injectedHelpHtml);
			console.log(`  Generated dist/${helpName} with injected CSS asset.`);
		} catch (e) {
			fail(`Could not process ${helpName}: ${e.message}`);
		}
	}

	// 3c. Process and inject into embed.html (the embeddable widget; not precached)
	try {
		const embedHtml = fs
			.readFileSync(EMBED_HTML_TEMPLATE_PATH, "utf8")
			.replace(
				/<!-- JS_FILENAME --><script[^>]+><\/script>/,
				`<script src="${embedJsFilename}"></script>`,
			);
		fs.writeFileSync(path.join(DIST_DIR, "embed.html"), embedHtml);
		console.log(`  Generated dist/embed.html with injected JS asset.`);
	} catch (e) {
		fail(`Could not process embed.html: ${e.message}`);
	}

	// 4. Copy necessary static assets
	console.log("Copying static assets...");
	const assetsToCopy = [
		// Hashed files (relative to PUBLIC_DIR)
		jsFilename,
		cssFilename,
		embedJsFilename,
		// Other essential files (help.html is now generated, not copied)
		// 'help.html',
		"manifest.json",
		"verses.json",
		"sw.js",
		// Icons
		"icon-192.png",
		"icon-512.png",
		"icon.svg",
		"apple-touch-icon.png",
		"apple-touch-icon-precomposed.png",
		"favicon.ico",
		// Social preview image (generated by scripts/generate-og-image.js)
		"og-image.png",
	];

	assetsToCopy.forEach((file) => {
		const sourcePath = path.join(PUBLIC_DIR, file);
		const destPath = path.join(DIST_DIR, file);
		if (fs.existsSync(sourcePath)) {
			try {
				ensureDirExists(destPath); // Ensure destination directory exists
				fs.copyFileSync(sourcePath, destPath);
				console.log(`  Copied: ${file}`);
			} catch (copyError) {
				fail(`Could not copy ${file}: ${copyError.message}`);
			}
		} else {
			fail(`Required asset not found: ${sourcePath}`);
		}
	});

	// 4b. Inject the precache list and build version into dist/sw.js
	try {
		const precacheUrls = [
			"./",
			"index.html",
			"help.html",
			"help.es.html",
			jsFilename,
			cssFilename,
			"verses.json",
			"manifest.json",
			"icon-192.png",
			"icon-512.png",
			"icon.svg",
			"apple-touch-icon.png",
			"favicon.ico",
		].filter((u) => u === "./" || fs.existsSync(path.join(DIST_DIR, u)));
		// Version = hash of the list and the bytes of every file in it, so any
		// content change produces a new sw.js and a new cache.
		const hash = crypto.createHash("sha256");
		for (const u of precacheUrls) {
			hash.update(u);
			if (u !== "./") hash.update(fs.readFileSync(path.join(DIST_DIR, u)));
		}
		const version = hash.digest("hex").slice(0, 12);
		const swPath = path.join(DIST_DIR, "sw.js");
		const sw = fs
			.readFileSync(swPath, "utf8")
			.replace('"__BUILD_VERSION__"', () => JSON.stringify(version))
			.replace('"__PRECACHE_URLS__"', () => JSON.stringify(precacheUrls));
		fs.writeFileSync(swPath, sw);
		console.log(
			`  Injected service worker precache (${precacheUrls.length} files, version ${version})`,
		);
	} catch (e) {
		console.error("  Error injecting service worker precache:", e);
		process.exit(1);
	}

	// 5. Copy images directory
	const imagesSourceDir = path.join(PUBLIC_DIR, "images");
	const imagesDestDir = path.join(DIST_DIR, "images");
	const hasBackgrounds =
		fs.existsSync(imagesSourceDir) &&
		fs.readdirSync(imagesSourceDir).some((f) => /\.(jpe?g|webp|png)$/i.test(f));
	if (hasBackgrounds) {
		try {
			fs.cpSync(imagesSourceDir, imagesDestDir, { recursive: true });
			console.log(`  Copied: images/ directory`);
		} catch (copyError) {
			fail(`Could not copy images directory: ${copyError.message}`);
		}
	} else {
		fail(
			`No background images found in ${imagesSourceDir} (run \`node src/download-images.js\`)`,
		);
	}

	if (errors.length > 0) {
		console.error(
			`\nStatic site generation FAILED with ${errors.length} error(s):`,
		);
		for (const message of errors) {
			console.error(`  - ${message}`);
		}
		process.exit(1);
	}

	console.log("\nStatic site generation complete in dist/ directory.");
}

// --- Run Script ---
generateStaticSite();
