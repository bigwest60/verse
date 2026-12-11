/**
 * Embeddable "verse of the day" card (embed.html). No cookies, no storage, no tracking.
 * Options (query string): t=<translation>, theme=light|dark|auto, bg=0|1.
 * Posts {type: "verse-embed-height", height} to the parent window so hosts can auto-resize.
 */
import { THEME_COLORS } from "./theme-colors.js";
import {
	formatReference,
	parseEmbedOptions,
	pickVerseText,
	verseOfTheDayIndex,
} from "./verse-logic.js";

const SITE = "https://bigwest60.github.io/verse/";
const root = document.getElementById("embed");
const $ = (id) => document.getElementById(id);

function postHeight() {
	const height = Math.ceil(root.getBoundingClientRect().height);
	if (window.parent !== window) {
		window.parent.postMessage({ type: "verse-embed-height", height }, "*");
	}
}

function applyScheme(theme, verseTheme) {
	const dark =
		theme === "dark" || (theme === "auto" && matchMedia("(prefers-color-scheme: dark)").matches);
	root.dataset.scheme = dark ? "dark" : "light";
	const colors = THEME_COLORS[verseTheme]?.[dark ? "dark" : "light"];
	if (colors) {
		root.style.setProperty("--g1", colors[0]);
		root.style.setProperty("--g2", colors[1]);
	}
}

async function main() {
	let data;
	try {
		const res = await fetch("verses.json");
		if (!res.ok) throw new Error(String(res.status));
		data = await res.json();
	} catch {
		$("text").textContent = "Today's verse could not be loaded.";
		return;
	}
	const fallback = data.defaultTranslation || "web";
	const opts = parseEmbedOptions(location.search, data.translations, fallback);
	const verse = data.verses[verseOfTheDayIndex(new Date(), data.verses.length)];
	const picked = pickVerseText(verse, opts.translation, fallback);
	const info = (key) => data.translations?.[key] || {};
	const missing = picked.isFallback && picked.translation !== opts.translation;

	root.dataset.bg = opts.background ? "1" : "0";
	applyScheme(opts.theme, verse.theme);
	if (opts.theme === "auto") {
		matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () =>
			applyScheme("auto", verse.theme),
		);
	}

	$("text").textContent = picked.text;
	$("ref").textContent = formatReference(
		verse.reference,
		info(picked.translation).abbr || picked.translation.toUpperCase(),
		missing ? info(opts.translation).abbr || opts.translation.toUpperCase() : null,
	);
	const notice = info(picked.translation).notice;
	$("notice").textContent = notice || "";
	$("notice").hidden = !notice;
	const url = new URL(SITE);
	url.searchParams.set("v", verse.id);
	$("link").href = url.href;
}

new ResizeObserver(postHeight).observe(root);
main().finally(postHeight);
