import { THEME_COLORS } from "./theme-colors.js";

const WIDTH = 1080;
const HEIGHT = 1350;
const SERIF = 'Georgia, "Times New Roman", serif';
const FOOTER = "bigwest60.github.io/verse";

/**
 * Break a string that is too wide into chunks that each fit maxWidth.
 */
function breakWord(word, measure, fontSize, maxWidth) {
	const parts = [];
	let current = "";
	for (const ch of word) {
		if (current && measure(current + ch, fontSize) > maxWidth) {
			parts.push(current);
			current = ch;
		} else {
			current += ch;
		}
	}
	if (current) parts.push(current);
	return parts;
}

function wrap(text, measure, fontSize, maxWidth) {
	const lines = [];
	let line = "";
	for (const word of text.split(/\s+/).filter(Boolean)) {
		const candidate = line ? `${line} ${word}` : word;
		if (measure(candidate, fontSize) <= maxWidth) {
			line = candidate;
			continue;
		}
		if (line) lines.push(line);
		line = "";
		if (measure(word, fontSize) <= maxWidth) {
			line = word;
		} else {
			const parts = breakWord(word, measure, fontSize, maxWidth);
			line = parts.pop();
			lines.push(...parts);
		}
	}
	if (line) lines.push(line);
	return lines;
}

/**
 * Pick the largest font size (within [minFont, maxFont]) at which the word-wrapped
 * text fits maxWidth x maxHeight. Pure: `measure(text, fontSize)` returns pixel width.
 * Words wider than maxWidth are hard-broken. If nothing fits even at minFont,
 * the minFont layout is returned (overflowing = true).
 * @returns {{lines: string[], fontSize: number, lineHeight: number, overflowing: boolean}}
 */
export function fitText(
	text,
	measure,
	{ maxWidth, maxHeight, maxFont, minFont, lineHeightRatio = 1.4 },
) {
	let result = null;
	for (let size = maxFont; size >= minFont; size -= 2) {
		const lines = wrap(text, measure, size, maxWidth);
		const lineHeight = Math.round(size * lineHeightRatio);
		result = { lines, fontSize: size, lineHeight, overflowing: false };
		if (lines.length * lineHeight <= maxHeight) return result;
	}
	if (!result) {
		const lines = wrap(text, measure, minFont, maxWidth);
		result = {
			lines,
			fontSize: minFont,
			lineHeight: Math.round(minFont * lineHeightRatio),
			overflowing: true,
		};
	}
	result.overflowing = true;
	return result;
}

function loadImage(src) {
	return new Promise((resolve, reject) => {
		const img = new Image();
		img.onload = () => resolve(img);
		img.onerror = () => reject(new Error(`Failed to load ${src}`));
		img.src = src;
	});
}

function drawBackground(ctx, img, theme, dark) {
	if (img) {
		const scale = Math.max(WIDTH / img.width, HEIGHT / img.height);
		const w = img.width * scale;
		const h = img.height * scale;
		ctx.drawImage(img, (WIDTH - w) / 2, (HEIGHT - h) / 2, w, h);
		return;
	}
	const [c1, c2] = (THEME_COLORS[theme] || THEME_COLORS.holiness)[
		dark ? "dark" : "light"
	];
	const g = ctx.createLinearGradient(0, 0, WIDTH, HEIGHT);
	g.addColorStop(0, c1);
	g.addColorStop(1, c2);
	ctx.fillStyle = g;
	ctx.fillRect(0, 0, WIDTH, HEIGHT);
}

function roundRect(ctx, x, y, w, h, r) {
	ctx.beginPath();
	ctx.moveTo(x + r, y);
	ctx.arcTo(x + w, y, x + w, y + h, r);
	ctx.arcTo(x + w, y + h, x, y + h, r);
	ctx.arcTo(x, y + h, x, y, r);
	ctx.arcTo(x, y, x + w, y, r);
	ctx.closePath();
}

/**
 * Render the verse as a 1080x1350 PNG.
 * @returns {Promise<Blob>}
 */
export async function createVerseImage({
	text,
	reference,
	theme,
	dark = false,
	translationAbbr,
}) {
	const verseText = typeof text === "string" ? text : (text?.web ?? "");
	const slug = String(theme || "").toLowerCase();

	if (document.fonts?.ready) await document.fonts.ready;

	let img = null;
	try {
		img = await loadImage(`images/bg-${slug}${dark ? "-dark" : ""}-1920.jpg`);
	} catch {
		img = null;
	}

	const canvas = document.createElement("canvas");
	canvas.width = WIDTH;
	canvas.height = HEIGHT;
	const ctx = canvas.getContext("2d");

	drawBackground(ctx, img, slug, dark);

	const ink = dark ? "#f5f1e8" : "#222222";
	const muted = dark ? "rgba(245,241,232,0.75)" : "rgba(34,34,34,0.7)";

	// Card
	const cardX = 70;
	const cardW = WIDTH - cardX * 2;
	const cardY = 150;
	const cardH = HEIGHT - 150 - 190;
	const pad = 70;
	ctx.save();
	ctx.shadowColor = "rgba(0,0,0,0.25)";
	ctx.shadowBlur = 40;
	ctx.shadowOffsetY = 12;
	// Opaque so the theme word baked into the background never shows through.
	ctx.fillStyle = dark ? "#18181c" : "#faf8f4";
	roundRect(ctx, cardX, cardY, cardW, cardH, 36);
	ctx.fill();
	ctx.restore();

	// Reference line space at the bottom of the card
	const refSize = 40;
	const refBlock = 120;
	const textArea = {
		x: cardX + pad,
		y: cardY + pad,
		w: cardW - pad * 2,
		h: cardH - pad * 2 - refBlock,
	};

	const measure = (s, size) => {
		ctx.font = `${size}px ${SERIF}`;
		return ctx.measureText(s).width;
	};
	const fit = fitText(verseText, measure, {
		maxWidth: textArea.w,
		maxHeight: textArea.h,
		maxFont: 72,
		minFont: 26,
	});

	ctx.fillStyle = ink;
	ctx.textAlign = "center";
	ctx.textBaseline = "alphabetic";
	ctx.font = `${fit.fontSize}px ${SERIF}`;
	const blockH = fit.lines.length * fit.lineHeight;
	let y =
		textArea.y +
		(textArea.h - blockH) / 2 +
		fit.lineHeight * 0.5 +
		fit.fontSize * 0.35;
	for (const line of fit.lines) {
		ctx.fillText(line, WIDTH / 2, y);
		y += fit.lineHeight;
	}

	// Divider + reference
	const refY = cardY + cardH - pad - 20;
	ctx.fillStyle = muted;
	ctx.fillRect(WIDTH / 2 - 40, refY - refSize - 26, 80, 2);
	ctx.fillStyle = ink;
	ctx.font = `italic ${refSize}px ${SERIF}`;
	ctx.fillText(
		translationAbbr ? `${reference} · ${translationAbbr}` : reference,
		WIDTH / 2,
		refY,
	);

	// Footer on a soft pill for legibility over any background
	ctx.font = `28px ${SERIF}`;
	const fw = ctx.measureText(FOOTER).width + 56;
	ctx.fillStyle = dark ? "rgba(20,20,24,0.65)" : "rgba(255,255,255,0.7)";
	roundRect(ctx, (WIDTH - fw) / 2, HEIGHT - 150, fw, 56, 28);
	ctx.fill();
	ctx.fillStyle = ink;
	ctx.fillText(FOOTER, WIDTH / 2, HEIGHT - 150 + 38);

	return new Promise((resolve, reject) => {
		canvas.toBlob(
			(b) => (b ? resolve(b) : reject(new Error("PNG encoding failed"))),
			"image/png",
		);
	});
}
