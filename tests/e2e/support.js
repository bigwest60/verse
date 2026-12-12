/**
 * Shared fixtures and helpers for the end-to-end suite.
 *
 * - Every page gets a frozen clock (page.clock.setFixedTime) so "verse of the
 *   day" is deterministic; the browser runs in UTC (playwright.config.js) and
 *   dates here are built from calendar components so Node and the browser
 *   agree on the day whatever the machine's time zone.
 * - Every page fails its test on console.error or an uncaught page error,
 *   unless the test allow-lists the message (allowedConsoleErrors).
 * - The Web Share API is removed so Share falls back to the clipboard and
 *   Save image / Export download a file on every platform (macOS Chromium and
 *   WebKit expose navigator.share; Linux CI doesn't).
 * - Expected verses are computed from dist/verses.json with the app's own
 *   public/verse-logic.js, never hard-coded.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { test as base, expect } from "@playwright/test";
import { translate } from "../../public/i18n.js";
import {
	formatReference,
	localizedReference,
	pickVerseText,
	verseOfTheDayIndex,
} from "../../public/verse-logic.js";

export { expect };

const ROOT = path.resolve(
	path.dirname(fileURLToPath(import.meta.url)),
	"../..",
);
const VERSES_PATH = path.join(ROOT, "dist", "verses.json");
if (!fs.existsSync(VERSES_PATH)) {
	throw new Error(
		"dist/verses.json is missing: run `npm run build && npm run static` before the e2e tests.",
	);
}

/** dist/verses.json, as served. */
export const data = JSON.parse(fs.readFileSync(VERSES_PATH, "utf8"));
export const DEFAULT_TRANSLATION = data.defaultTranslation || "web";

/** The date every test runs on unless it says otherwise. */
export const DEFAULT_DATE = { year: 2027, month: 3, day: 15 };

/** Noon UTC on a calendar date: what the frozen browser clock is set to. */
export function browserTime({ year, month, day }) {
	return new Date(Date.UTC(year, month - 1, day, 12));
}

/** The verse of the day for a calendar date, by the app's own rule. */
export function verseOfDay({ year, month, day }) {
	// Local-time Date with the same calendar components as the browser's UTC one.
	const local = new Date(year, month - 1, day, 12);
	return data.verses[verseOfTheDayIndex(local, data.verses.length)];
}

export const TODAY = verseOfDay(DEFAULT_DATE);

/** A verse other than `exclude`, optionally matching `predicate`. */
export function otherVerse(predicate = () => true, exclude = TODAY) {
	const verse = data.verses.find((v) => v.id !== exclude.id && predicate(v));
	if (!verse) throw new Error("No verse matches");
	return verse;
}

/**
 * What the card shows for `verse` in translation `key`: text, reference line
 * (with the "not available" note on a fallback) and the abbreviation shown.
 */
export function expectedDisplay(verse, key, uiLang = "en") {
	const picked = pickVerseText(verse, key, DEFAULT_TRANSLATION);
	const info = data.translations[picked.translation];
	const textLang = info.lang || "en";
	const reference = localizedReference(verse, textLang);
	let referenceLine = formatReference(reference, info.abbr);
	if (picked.isFallback && key !== picked.translation) {
		referenceLine += ` ${translate(uiLang, "verse.unavailable", {
			abbr: data.translations[key].abbr,
		})}`;
	}
	return {
		text: picked.text,
		translation: picked.translation,
		abbr: info.abbr,
		reference,
		referenceLine,
		notice: info.notice || "",
		textLang,
	};
}

/** UI string from the app's catalogue. */
export const ui = (key, params, lang = "en") => translate(lang, key, params);

/**
 * Collect console errors and page errors on `page`. Returns the live list.
 * @param {import("@playwright/test").Page} page
 * @param {RegExp[]} allowed messages to ignore
 */
export function watchConsole(page, allowed = []) {
	const errors = [];
	const keep = (text) => !allowed.some((re) => re.test(text));
	page.on("console", (msg) => {
		if (msg.type() !== "error") return;
		const text = msg.text();
		if (keep(text)) errors.push(`console.error: ${text} (${page.url()})`);
	});
	page.on("pageerror", (error) => {
		const text = String(error?.stack || error);
		if (keep(text)) errors.push(`pageerror: ${text} (${page.url()})`);
	});
	return errors;
}

/** Init script: drop the Web Share API so downloads and the clipboard path run. */
function disableWebShare() {
	for (const name of ["share", "canShare"]) {
		try {
			delete Navigator.prototype[name];
		} catch {}
		try {
			Object.defineProperty(navigator, name, { value: undefined });
		} catch {}
	}
}

/**
 * Prepare a page the way every test wants it: frozen clock, no Web Share,
 * console watch. Use for pages in extra contexts too.
 * @returns {Promise<string[]>} the console error list
 */
export async function preparePage(
	page,
	{ date = DEFAULT_DATE, allowed = [] } = {},
) {
	const errors = watchConsole(page, allowed);
	await page.addInitScript(disableWebShare);
	if (date) await page.clock.setFixedTime(browserTime(date));
	return errors;
}

/** Options for a fresh context that matches the running project's device. */
export function contextOptions(testInfo) {
	const use = testInfo.project.use;
	const keys = [
		"baseURL",
		"viewport",
		"userAgent",
		"deviceScaleFactor",
		"isMobile",
		"hasTouch",
		"locale",
		"timezoneId",
		"colorScheme",
		"acceptDownloads",
	];
	return Object.fromEntries(
		keys.filter((k) => k in use).map((k) => [k, use[k]]),
	);
}

export const test = base.extend({
	/** Calendar date the page clock is frozen to ({year, month, day}). */
	date: [DEFAULT_DATE, { option: true }],
	/** Console messages a test expects (e.g. offline network errors). */
	allowedConsoleErrors: [[], { option: true }],
	page: async ({ page, date, allowedConsoleErrors }, use) => {
		const errors = await preparePage(page, {
			date,
			allowed: allowedConsoleErrors,
		});
		await use(page);
		expect(errors, "no console errors or page errors").toEqual([]);
	},
});

/** Open the app and wait until the first verse is on the card. */
export async function openApp(page, query = "") {
	await page.goto(query);
	await expect(page.locator("#verseCard")).not.toHaveAttribute("data-pending");
	await expect(page.locator("#translationSelect")).toBeEnabled();
}

/**
 * Wait until the card has finished fading in (no "loading" class, no running
 * transitions), for checks that read colours or take screenshots.
 */
export async function settle(page) {
	await expect(page.locator("#verseCard")).not.toHaveClass(/\bloading\b/);
	await page.waitForFunction(() =>
		document.getAnimations().every((a) => a.playState !== "running"),
	);
}

/**
 * CSS background-image of the background layer on screen. (After a crossfade
 * app.js leaves the "active" class on both layers and hides the old one with
 * an inline opacity of 0, so the class alone doesn't say which is visible.)
 */
export function visibleBackground(page) {
	return page.evaluate(() => {
		const layer = [...document.querySelectorAll(".background-layer")].find(
			(el) => el.style.opacity === "1",
		);
		return layer ? getComputedStyle(layer).backgroundImage : "";
	});
}

/** Assert the card shows `verse` in translation `key`. */
export async function expectVerse(
	page,
	verse,
	key = DEFAULT_TRANSLATION,
	uiLang = "en",
) {
	const shown = expectedDisplay(verse, key, uiLang);
	await expect(page.locator("#verse-text")).toHaveText(shown.text);
	await expect(page.locator("#verse-reference")).toHaveText(
		shown.referenceLine,
	);
	return shown;
}

/**
 * Open `dialog` from the keyboard: focus `button` and press Enter. Retried
 * because WebKit on macOS sometimes drops programmatic focus when many
 * browsers run in parallel (the page then has no focused element, and Enter
 * does nothing). Keyboard activation also makes the button the element focus
 * returns to when the dialog closes, which a click doesn't in WebKit.
 */
export async function openWithKeyboard(button, dialog) {
	await expect(async () => {
		if (!(await dialog.isVisible())) {
			await button.focus();
			await expect(button).toBeFocused({ timeout: 500 });
			await button.press("Enter");
		}
		await expect(dialog).toBeVisible({ timeout: 1000 });
	}).toPass();
}

/**
 * Press a keyboard shortcut on the page body (shortcuts ignore keys typed in
 * form fields, so move focus off them first).
 */
export async function pressShortcut(page, key) {
	await page.evaluate(() => {
		if (document.activeElement && document.activeElement !== document.body) {
			document.activeElement.blur();
		}
	});
	await page.keyboard.press(key);
}
