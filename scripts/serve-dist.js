#!/usr/bin/env node
/**
 * Serve the built site (dist/) under /verse/, the way GitHub Pages serves it,
 * for the end-to-end tests (playwright.config.js starts it) and local checks.
 *
 *   node scripts/serve-dist.js [--port 4173] [--host 127.0.0.1]
 *
 * /verse/<path>  → dist/<path>
 * /verse/<dir>/  → dist/<dir>/index.html
 * /verse/<dir>   → 301 to /verse/<dir>/ (as Pages does), / → 301 to /verse/
 * anything else  → 404
 *
 * No dependencies; never serves files outside dist/.
 */
import { createReadStream, existsSync, statSync } from "node:fs";
import { createServer } from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DIST = path.join(ROOT, "dist");
const BASE = "/verse/";

const TYPES = {
	".html": "text/html; charset=utf-8",
	".js": "text/javascript; charset=utf-8",
	".css": "text/css; charset=utf-8",
	".json": "application/json; charset=utf-8",
	".xml": "application/xml; charset=utf-8",
	".ics": "text/calendar; charset=utf-8",
	".txt": "text/plain; charset=utf-8",
	".svg": "image/svg+xml",
	".png": "image/png",
	".jpg": "image/jpeg",
	".jpeg": "image/jpeg",
	".webp": "image/webp",
	".ico": "image/x-icon",
	".ttf": "font/ttf",
	".woff2": "font/woff2",
	".webmanifest": "application/manifest+json",
};

function arg(name, fallback) {
	const i = process.argv.indexOf(`--${name}`);
	return i > -1 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
}

const port = Number(arg("port", process.env.PORT || 4173));
const host = arg("host", "127.0.0.1");

if (!existsSync(path.join(DIST, "index.html"))) {
	console.error(
		"serve-dist: dist/index.html is missing. Run `npm run build && npm run static` first.",
	);
	process.exit(1);
}

function send(res, status, body, headers = {}) {
	res.writeHead(status, {
		"Content-Type": "text/plain; charset=utf-8",
		...headers,
	});
	res.end(body);
}

const server = createServer((req, res) => {
	if (req.method !== "GET" && req.method !== "HEAD") {
		send(res, 405, "Method Not Allowed", { Allow: "GET, HEAD" });
		return;
	}
	const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);
	let pathname;
	try {
		pathname = decodeURIComponent(url.pathname);
	} catch {
		send(res, 400, "Bad Request");
		return;
	}
	if (pathname === "/" || pathname === "/verse") {
		res.writeHead(301, { Location: `${BASE}${url.search}` });
		res.end();
		return;
	}
	if (!pathname.startsWith(BASE)) {
		send(res, 404, "Not Found");
		return;
	}
	const file = path.join(DIST, pathname.slice(BASE.length));
	if (file !== DIST && !file.startsWith(DIST + path.sep)) {
		send(res, 404, "Not Found");
		return;
	}
	let target = file;
	let stat = existsSync(target) ? statSync(target) : null;
	if (stat?.isDirectory()) {
		if (!pathname.endsWith("/")) {
			res.writeHead(301, { Location: `${url.pathname}/${url.search}` });
			res.end();
			return;
		}
		target = path.join(target, "index.html");
		stat = existsSync(target) ? statSync(target) : null;
	}
	if (!stat?.isFile()) {
		send(res, 404, "Not Found");
		return;
	}
	res.writeHead(200, {
		"Content-Type":
			TYPES[path.extname(target).toLowerCase()] || "application/octet-stream",
		"Content-Length": stat.size,
		// GitHub Pages caches everything for 10 minutes.
		"Cache-Control": "max-age=600",
		"Last-Modified": stat.mtime.toUTCString(),
	});
	if (req.method === "HEAD") {
		res.end();
		return;
	}
	createReadStream(target).pipe(res);
});

server.listen(port, host, () => {
	console.log(`Serving dist/ at http://${host}:${port}${BASE}`);
});

for (const signal of ["SIGINT", "SIGTERM"]) {
	process.on(signal, () => server.close(() => process.exit(0)));
}
