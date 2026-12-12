// Per-verse 1200x630 preview images. The verse is laid out with opentype.js and
// drawn as SVG paths, so the result never depends on system fonts or on the
// platform's fontconfig: the committed Lora font (OFL) is the only font used.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import opentype from "opentype.js";
import sharp from "sharp";
import { THEME_COLORS } from "../../public/theme-colors.js";

const __filename = fileURLToPath(import.meta.url);
const FONT_PATH = path.join(
	path.dirname(__filename),
	"../../assets/fonts/Lora.ttf",
);

export const WIDTH = 1200;
export const HEIGHT = 630;

const MARGIN = 88;
const TEXT_WIDTH = WIDTH - MARGIN * 2;
const TEXT_TOP = 128;
const TEXT_BOTTOM = 484;
const MAX_FONT = 58;
const MIN_FONT = 26;
const LINE_HEIGHT = 1.36;
const INK = "#1a202c";
const MUTED = "#4a5568";

let fontCache = null;
function loadFont() {
	if (!fontCache) {
		const bytes = fs.readFileSync(FONT_PATH);
		const font = opentype.parse(
			bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
		);
		fontCache = {
			font,
			hash: crypto.createHash("sha1").update(bytes).digest("hex"),
		};
	}
	return fontCache.font;
}

/** Glyphs for `text`; throws on characters the font cannot draw. */
function glyphsOf(text) {
	const font = loadFont();
	return Array.from(text, (ch) => {
		const glyph = font.charToGlyph(ch);
		if (glyph.index === 0) {
			throw new Error(`Lora has no glyph for ${JSON.stringify(ch)}`);
		}
		return glyph;
	});
}

/** Width in px of `text` at `size`, with `tracking` px between letters. */
function measure(text, size, tracking = 0) {
	const scale = size / loadFont().unitsPerEm;
	let width = 0;
	for (const g of glyphsOf(text)) width += g.advanceWidth * scale + tracking;
	return width - (text ? tracking : 0);
}

/** SVG path data for one line of text; `anchor` is "start", "middle" or "end". */
function textPath(text, x, y, size, { tracking = 0, anchor = "start" } = {}) {
	const scale = size / loadFont().unitsPerEm;
	const width = measure(text, size, tracking);
	let cursor =
		anchor === "end" ? x - width : anchor === "middle" ? x - width / 2 : x;
	const parts = [];
	for (const g of glyphsOf(text)) {
		const d = g.getPath(cursor, y, size).toPathData(2);
		if (d) parts.push(d);
		cursor += g.advanceWidth * scale + tracking;
	}
	return parts.join("");
}

function wrap(text, size, maxWidth) {
	const lines = [];
	let line = "";
	for (const word of text.split(/\s+/).filter(Boolean)) {
		const candidate = line ? `${line} ${word}` : word;
		if (!line || measure(candidate, size) <= maxWidth) line = candidate;
		else {
			lines.push(line);
			line = word;
		}
	}
	if (line) lines.push(line);
	return lines;
}

/**
 * Largest font size at which the verse fits the text box.
 * @returns {{ lines: string[], size: number, lineHeight: number }}
 */
export function fitVerse(text, maxHeight = TEXT_BOTTOM - TEXT_TOP) {
	for (let size = MAX_FONT; size >= MIN_FONT; size -= 1) {
		const lines = wrap(text, size, TEXT_WIDTH);
		const lineHeight = size * LINE_HEIGHT;
		if (lines.length * lineHeight <= maxHeight)
			return { lines, size, lineHeight };
	}
	throw new Error(`Verse does not fit the preview image even at ${MIN_FONT}px`);
}

const num = (n) => Math.round(n * 100) / 100;

/**
 * The preview as an SVG string. `theme` picks the colours; `themeLabel` (the
 * theme's name in the image's language) and `brand` are what is written.
 */
export function verseImageSvg({
	reference,
	text,
	theme,
	abbr,
	themeLabel = theme,
	brand = "Daily Verse",
}) {
	const [c1, c2] = (THEME_COLORS[theme] || THEME_COLORS.holiness).light;
	const { lines, size, lineHeight } = fitVerse(text);

	// Centre the block in the text box; baseline of line i.
	const blockHeight = lines.length * lineHeight;
	const top = TEXT_TOP + (TEXT_BOTTOM - TEXT_TOP - blockHeight) / 2;
	const ascent = size * 0.96;
	const verseD = lines
		.map((line, i) =>
			textPath(line, MARGIN, num(top + ascent + i * lineHeight), size),
		)
		.join("");

	const label = (themeLabel || "").toUpperCase();
	const markD = textPath(brand.toUpperCase(), MARGIN + 60, 78, 24, {
		tracking: 5,
	});
	const themeD = label
		? textPath(label, WIDTH - MARGIN, 78, 20, { tracking: 4, anchor: "end" })
		: "";
	const referenceD = textPath(`${reference} · ${abbr}`, MARGIN, 576, 36);
	const siteD = textPath("bigwest60.github.io/verse", WIDTH - MARGIN, 574, 22, {
		anchor: "end",
	});
	// Small opening-quote mark in the header, left of the wordmark: nothing in the
	// text block can run into it.
	const quoteD = textPath("\u201C", MARGIN - 6, 150, 128);

	return `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}">
<defs>
<linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient>
<radialGradient id="glow" cx="0.3" cy="0.25" r="0.8"><stop offset="0" stop-color="#fff" stop-opacity="0.55"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
</defs>
<rect width="${WIDTH}" height="${HEIGHT}" fill="url(#bg)"/>
<rect width="${WIDTH}" height="${HEIGHT}" fill="url(#glow)"/>
<path d="${quoteD}" fill="${MUTED}" fill-opacity="0.6"/>
<path d="${markD}" fill="${MUTED}"/>
<path d="${themeD}" fill="${MUTED}" fill-opacity="0.8"/>
<rect x="${MARGIN}" y="106" width="64" height="3" rx="1.5" fill="${MUTED}" fill-opacity="0.45"/>
<path d="${verseD}" fill="${INK}"/>
<rect x="${MARGIN}" y="520" width="${TEXT_WIDTH}" height="2" fill="${MUTED}" fill-opacity="0.25"/>
<path d="${referenceD}" fill="${INK}"/>
<path d="${siteD}" fill="${MUTED}"/>
</svg>`;
}

/** Render the preview as a PNG buffer. */
export function renderVerseImage(verse) {
	return sharp(Buffer.from(verseImageSvg(verse)))
		.png({
			// 256-colour palette with dithering: visually identical on these soft
			// gradients and about 45% smaller.
			palette: true,
			quality: 100,
			colours: 256,
			dither: 1,
			compressionLevel: 9,
		})
		.toBuffer();
}

/**
 * Cache key for a verse's image: changes with the verse, the font and this
 * file's own source, so editing the design invalidates every cached image.
 */
let sourceHash = null;
export function imageCacheKey(verse) {
	loadFont();
	sourceHash ??= crypto
		.createHash("sha1")
		.update(fs.readFileSync(__filename))
		.update(fontCache.hash)
		.update(JSON.stringify(THEME_COLORS))
		.digest("hex");
	return crypto
		.createHash("sha1")
		.update(sourceHash)
		.update(
			JSON.stringify([
				verse.reference,
				verse.text,
				verse.theme,
				verse.abbr,
				verse.themeLabel,
				verse.brand,
			]),
		)
		.digest("hex")
		.slice(0, 20);
}
