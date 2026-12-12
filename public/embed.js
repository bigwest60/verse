/**
 * Embeddable "verse of the day" card (embed.html). No cookies, no storage, no tracking.
 * Options (query string): t=<translation>, theme=light|dark|auto, bg=0|1,
 * lang=en|es (labels; default: the translation's language). The reference
 * always follows the language of the text shown.
 * Posts {type: "verse-embed-height", height} to the parent window so hosts can auto-resize.
 */
import { EMBED_MESSAGES, translateFrom } from "./i18n.js";
import { THEME_COLORS } from "./theme-colors.js";
import {
	formatReference,
	localizedReference,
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
		$("text").textContent = translate(earlyLang(), "embed.error");
		return;
	}
	const fallback = data.defaultTranslation || "web";
	const opts = parseEmbedOptions(location.search, data.translations, fallback);
	setLanguage(opts.lang);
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

	const textLang = info(picked.translation).lang || "en";
	$("text").textContent = picked.text;
	$("text").lang = textLang;
	// As in the app, the reference follows the text's language (referenceEs for
	// RVR); labels, like the missing-translation note, follow lang=.
	const reference = formatReference(
		localizedReference(verse, textLang),
		info(picked.translation).abbr || picked.translation.toUpperCase(),
	);
	$("ref").textContent = missing
		? `${reference} ${translate(opts.lang, "verse.unavailable", {
				abbr: info(opts.translation).abbr || opts.translation.toUpperCase(),
			})}`
		: reference;
	$("ref").lang = textLang;
	const notice = info(picked.translation).notice;
	$("notice").textContent = notice || "";
	$("notice").hidden = !notice;
	const url = new URL(SITE);
	url.searchParams.set("v", verse.id);
	$("link").href = url.href;
}

const translate = (lang, key, params) =>
	translateFrom(EMBED_MESSAGES, lang, key, params);

/** Language before verses.json is read: lang= when given, else English. */
function earlyLang() {
	const lang = new URLSearchParams(location.search).get("lang")?.trim().toLowerCase();
	return lang === "es" ? "es" : "en";
}

/** Labels, title and <html lang> in the widget's language. */
function setLanguage(lang) {
	document.documentElement.lang = lang;
	document.title = translate(lang, "brand");
	$("link").textContent = translate(lang, "brand");
	// Named so the landmark stays distinguishable from a host page's <main>.
	root.setAttribute("aria-label", translate(lang, "brand"));
}

setLanguage(earlyLang());
$("text").textContent = translate(earlyLang(), "embed.loading");
new ResizeObserver(postHeight).observe(root);
main().finally(postHeight);
