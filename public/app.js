import { setupCompare } from "./compare.js";
import {
	dateKey,
	emptyHistory,
	HISTORY_KEY,
	parseHistory,
	recordDay,
	recordView,
	streakLength,
} from "./history.js";
import {
	applyTranslations,
	bindLanguageRadios,
	formatDate,
	getLanguage,
	helpPage,
	initLanguage,
	onLanguageChange,
	t,
	themeName,
} from "./i18n.js";
import { setupLibrary } from "./library.js";
import { setupMemorize } from "./memorize.js";
import { setupReadAloud } from "./read-aloud.js";
import { setupReadingSettings } from "./reading-settings.js";
import { createVerseImage } from "./share-image.js";
import {
	buildVerseSharePageUrl,
	buildVerseUrl,
	chapterUrl,
	formatReference,
	listFavoriteVerses,
	listThemes,
	localizedReference,
	normalizeTranslation,
	parseFavorites,
	parseVerseParams,
	parseVisitLanguage,
	pickVerseText,
	randomOtherIndex,
	removeFavorite,
	toggleFavorite,
	verseOfTheDayIndex,
	versesInTheme,
} from "./verse-logic.js";

// Configuration
const config = {
	fadeDelay: 300,
	debug: false,
	transitionDuration: 500,
};

// Keep track of current background state
let isLoadingBackground = false;
let pendingThemeChange = null;
let currentBackgroundImage = "";
let activeLayer = 1;
let serviceWorker = null; // the active service worker, once registered

// Cache for preloaded images
const imageCache = new Map();

// State
let currentVerse = null; // verses.json entry being shown
let currentIndex = -1;
let isLoading = false;
let versesCache = null;
// Translation shown; saved under "translation" when the visitor picks one.
let currentTranslation = null;
let renderToken = 0;
// Interface language asked for by the link (lang=), if any.
let visitLanguage = null;

// DOM Elements
let verseCard;
let verseText;
let verseReference;
let newVerseBtn;
let shareBtn;
let themeToggle;
let translationSelect;
let translationAbbr;
let translationNotice;
let dayLabel;
let todayBtn;
let themeBtn;
let themeDialog;
let favoriteBtn;
let favoritesDialog;
let chapterLink;
// Speaker button controller (stop() on verse change, page hidden, panel open).
let readAloud = { toggle() {}, stop() {}, supported: false };
// Saved verse ids, newest first; stored as a JSON array under "favorites".
let favorites = [];
// Verse ids marked memorized; JSON array under "memorized".
let memorized = [];
// Library panel (favorites, history, search) and memorize dialog controllers.
let library = { open() {}, refresh() {} };
let memorize = { open() {} };
// Compare-translations panel (compare.js).
let compare = { open() {}, show() {} };

// Theme handling
const prefersDark = window.matchMedia("(prefers-color-scheme: dark)");
const theme =
	localStorage.getItem("theme") || (prefersDark.matches ? "dark" : "light");
document.documentElement.setAttribute("data-theme", theme);

// Define available image sizes (must match optimize-images.js)
const IMAGE_SIZES = [480, 768, 1080, 1920];

/**
 * Check browser support for WebP format.
 * @returns {Promise<boolean>} Promise resolving to true if WebP is supported, false otherwise.
 */
const supportsWebP = (() => {
	let memoizedResult = null;
	return async () => {
		if (memoizedResult !== null) {
			return memoizedResult;
		}
		return new Promise((resolve) => {
			const img = new Image();
			img.onload = () => {
				memoizedResult = img.width > 0 && img.height > 0;
				resolve(memoizedResult);
			};
			img.onerror = () => {
				memoizedResult = false;
				resolve(memoizedResult);
			};
			// A small, representative WebP image data URL
			img.src =
				"data:image/webp;base64,UklGRhoAAABXRUJQVlA4TA0AAAAvAAAAEAcQERGIiP4HAA==";
		});
	};
})();

/**
 * Get the best image size suffix based on screen width.
 * @returns {number} The optimal image width suffix (e.g., 480, 768, 1080, 1920).
 */
function getOptimalImageSize() {
	const screenWidth = window.innerWidth;
	// Find the smallest size that's >= screen width, or use the largest size
	return (
		IMAGE_SIZES.find((size) => size >= screenWidth) ||
		IMAGE_SIZES[IMAGE_SIZES.length - 1]
	);
}

/**
 * Preload an image and cache it
 * @param {string} src Image source URL
 * @returns {Promise} Promise that resolves when image is loaded
 */
function preloadImage(src) {
	if (imageCache.has(src)) {
		return Promise.resolve(imageCache.get(src));
	}

	return new Promise((resolve, reject) => {
		const img = new Image();
		img.onload = () => {
			imageCache.set(src, img);
			resolve(img);
		};
		img.onerror = reject;
		img.src = src;
	});
}

/**
 * Update theme text and background
 * @param {string} theme
 */
async function setThemeText(theme) {
	const themeElement = verseCard.querySelector(".verse-theme");
	if (!themeElement) return;

	themeElement.classList.add("fade-out");

	// Only show loading text if theme is explicitly undefined
	const text =
		theme === undefined
			? t("theme.loading")
			: theme === ""
				? t("theme.error")
				: themeName(theme.toLowerCase());

	themeElement.textContent = text;
	themeElement.classList.remove("fade-out");

	// Set background image based on theme
	if (theme && theme !== "") {
		const isDarkMode =
			document.documentElement.getAttribute("data-theme") === "dark";
		const themeSlug = theme.toLowerCase();
		const optimalSize = getOptimalImageSize();
		const useWebP = await supportsWebP();
		const extension = useWebP ? "webp" : "jpg";
		const imagePath = `images/bg-${themeSlug}${isDarkMode ? "-dark" : ""}-${optimalSize}.${extension}`;

		// Don't transition to the same image
		if (currentBackgroundImage === imagePath) return;

		// Queue theme changes during active transition instead of dropping them
		if (isLoadingBackground) {
			pendingThemeChange = theme;
			return;
		}

		isLoadingBackground = true;

		try {
			// Preload the CHOSEN sized image before starting transition
			await preloadImage(imagePath);

			// Get the next background layer
			const nextLayer = document.getElementById(
				`bg-layer-${activeLayer === 1 ? "2" : "1"}`,
			);
			const currentLayer = document.getElementById(`bg-layer-${activeLayer}`);

			if (!nextLayer || !currentLayer) {
				throw new Error("Background layers not found");
			}

			// Set up the next layer with the new image
			nextLayer.style.opacity = "0";
			nextLayer.style.backgroundImage = `url("${imagePath}")`;
			nextLayer.classList.remove("active");

			// Force a reflow
			void nextLayer.offsetWidth;

			// Start transition
			nextLayer.style.opacity = "1";
			nextLayer.classList.add("active");

			// Hide current layer
			currentLayer.classList.remove("active");
			currentLayer.style.opacity = "0";

			// Update tracking variables
			currentBackgroundImage = imagePath;
			activeLayer = activeLayer === 1 ? 2 : 1;
			cacheBackgroundOffline();

			// Wait for transition to complete
			await new Promise((resolve) =>
				setTimeout(resolve, config.transitionDuration),
			);

			// Clean up old layer
			currentLayer.style.backgroundImage = "none";

			// If we have a current background, keep it (ensure it uses the correct path format too)
			if (currentBackgroundImage) {
				try {
					if (
						currentLayer &&
						!currentLayer.style.backgroundImage.includes(currentBackgroundImage)
					) {
						await preloadImage(currentBackgroundImage);
						currentLayer.style.backgroundImage = `url("${currentBackgroundImage}")`;
						currentLayer.classList.add("active");
					}
				} catch (_e) {
					// Silently fail if restore fails
				}
			}
		} catch (_error) {
			// If we have a current background, keep it
			if (currentBackgroundImage) {
				try {
					// Try to restore the previous background if needed
					const currentLayer = document.getElementById(
						`bg-layer-${activeLayer}`,
					);
					if (
						currentLayer &&
						!currentLayer.style.backgroundImage.includes(currentBackgroundImage)
					) {
						await preloadImage(currentBackgroundImage);
						currentLayer.style.backgroundImage = `url("${currentBackgroundImage}")`;
						currentLayer.classList.add("active");
					}
				} catch (_e) {
					// Silently fail if restore fails
				}
			}
		} finally {
			isLoadingBackground = false;
			// Process queued theme change if one was requested during transition
			if (pendingThemeChange) {
				const queued = pendingThemeChange;
				pendingThemeChange = null;
				setThemeText(queued);
			}
		}
	}
}

/**
 * Load verses.json once (the service worker serves it offline).
 * @returns {Promise<object>}
 */
async function loadVerses() {
	if (versesCache) return versesCache;
	const response = await fetch("verses.json");
	if (!response.ok) {
		throw new Error(`HTTP error! status: ${response.status}`);
	}
	const data = await response.json();
	if (!data || !Array.isArray(data.verses) || data.verses.length === 0) {
		throw new Error("Invalid or empty verses data received in verses.json");
	}
	versesCache = data;
	return data;
}

function defaultTranslation() {
	return versesCache?.defaultTranslation || "web";
}

function translationInfo(key) {
	return (
		versesCache?.translations?.[key] || { abbr: key.toUpperCase(), name: key }
	);
}

function readStorage(key) {
	try {
		return localStorage.getItem(key);
	} catch {
		return null;
	}
}

function writeStorage(key, value) {
	try {
		localStorage.setItem(key, value);
	} catch {
		// Storage can be unavailable (private mode, quota); the choice just won't persist.
	}
}

/**
 * The current verse as displayed: text in the chosen translation (or the
 * fallback), the abbreviation actually shown and the full reference line.
 */
function displayedVerse(verse = currentVerse) {
	const fallback = defaultTranslation();
	const picked = pickVerseText(verse, currentTranslation, fallback);
	const abbr = translationInfo(picked.translation).abbr;
	const missingAbbr =
		picked.isFallback && currentTranslation !== picked.translation
			? translationInfo(currentTranslation).abbr
			: null;
	// References follow the language of the text shown (referenceEs for RVR).
	const lang = translationInfo(picked.translation).lang || "en";
	const reference = localizedReference(verse, lang);
	const referenceLine = formatReference(reference, abbr);
	return {
		text: picked.text,
		translation: picked.translation,
		abbr,
		lang,
		reference,
		referenceEn: verse.reference || "",
		referenceLine: missingAbbr
			? `${referenceLine} ${t("verse.unavailable", { abbr: missingAbbr })}`
			: referenceLine,
	};
}

/** Fill the translation <select> from verses.json. */
function setupTranslationPicker() {
	if (!translationSelect || !versesCache?.translations) return;
	translationSelect.textContent = "";
	for (const [key, info] of Object.entries(versesCache.translations)) {
		const option = document.createElement("option");
		option.value = key;
		option.textContent = `${info.abbr} · ${info.name}`;
		translationSelect.append(option);
	}
	translationSelect.value = currentTranslation;
	updateTranslationControl();
	translationSelect.disabled = false;
}

function updateTranslationControl() {
	if (translationAbbr) {
		translationAbbr.textContent = translationInfo(currentTranslation).abbr;
		fitHeader();
	}
	if (translationSelect && translationSelect.value !== currentTranslation) {
		translationSelect.value = currentTranslation;
	}
}

function setTranslation(key, { save = true } = {}) {
	currentTranslation = normalizeTranslation(
		key,
		versesCache?.translations,
		defaultTranslation(),
	);
	if (save) writeStorage("translation", currentTranslation);
	updateTranslationControl();
	readAloud.stop();
	if (currentVerse) {
		renderVerse({ animate: false });
		updateTitle();
	}
}

/** "Juan 3:16 · Versículo diario": reference in the text's language. */
function updateTitle() {
	if (!currentVerse) return;
	document.title = `${displayedVerse().reference} · ${t("brand")}`;
}

/** Index of today's verse, by the visitor's local date. */
function todayIndex() {
	return verseOfTheDayIndex(new Date(), versesCache?.verses?.length ?? 0);
}

/** Index of the verse with this id, or -1. */
function indexOfId(id) {
	if (!id || !versesCache) return -1;
	return versesCache.verses.findIndex((v) => v.id === id);
}

/**
 * Address-bar URL for a verse: today's verse keeps the clean page URL, any
 * other verse gets ?v=<id>.
 */
function pageUrlFor(index) {
	const id = index === todayIndex() ? null : versesCache.verses[index].id;
	return buildVerseUrl(location.href, id);
}

/**
 * Absolute link to share for the current verse: its generated page (v/<id>/, or
 * es/v/<id>/ for Spanish text, which has the link preview and opens the app on
 * this verse on any day), plus t= when that page wouldn't show this translation.
 */
function shareUrl() {
	const shown = displayedVerse();
	const t =
		shown.translation === defaultTranslation() ? null : shown.translation;
	return buildVerseSharePageUrl(location.href, currentVerse.id, t, shown.lang);
}

/**
 * Show the verse at `index` of verses.json.
 * @param {number} index
 * @param {{ history?: "push" | "replace" | "none" }} [options]
 *   push: a new history entry (in-app navigation); replace: fix up the current
 *   entry (initial load); none: the URL already matches (popstate).
 */
function showVerse(index, { history = "push" } = {}) {
	const verse = versesCache?.verses?.[index];
	if (!verse) return;
	currentIndex = index;
	currentVerse = verse;
	readAloud.stop();
	setThemeText(typeof verse.theme === "string" ? verse.theme : "");
	renderVerse({ animate: true });
	updateDayLabel();
	updateTitle();
	updateThemeButtonLabel();
	updateFavoriteButton();
	updateHistory((h) => recordView(h, verse.id, dateKey(new Date())));

	if (history !== "none") {
		const url = pageUrlFor(index);
		const state = { verseId: verse.id };
		if (history === "replace") {
			window.history.replaceState(state, "", url);
		} else if (url !== location.href) {
			window.history.pushState(state, "", url);
		} else {
			window.history.replaceState(state, "", url);
		}
	}
}

function updateThemeButtonLabel() {
	if (!currentVerse) return;
	themeBtn?.setAttribute(
		"aria-label",
		t("theme.browse", { theme: themeName(currentVerse.theme) }),
	);
}

/** "Verse of the day · Dec 11" on today's verse, a way back to it otherwise. */
function updateDayLabel() {
	if (!dayLabel || !todayBtn) return;
	const isToday = currentIndex === todayIndex();
	const date = formatDate(new Date(), { month: "short", day: "numeric" });
	dayLabel.textContent = t("day.label", { date });
	dayLabel.hidden = !isToday;
	todayBtn.hidden = isToday;
}

/** Show the verse the current URL points to (?v=), else today's verse. */
function showVerseFromLocation({ history }) {
	const { id } = parseVerseParams(location.search);
	const index = indexOfId(id);
	if (index >= 0) {
		showVerse(index, { history });
	} else {
		// No or unknown id: today's verse, and drop the bad param from the URL.
		showVerse(todayIndex(), {
			history: history === "none" ? "replace" : history,
		});
	}
}

function showToday() {
	if (!versesCache) return;
	showVerse(todayIndex());
}

/**
 * Write the current verse into the card.
 * @param {{ animate: boolean }} options fade the text out and in when true
 */
function renderVerse({ animate }) {
	if (!currentVerse) return;
	const token = ++renderToken;
	const shown = displayedVerse();

	const paint = () => {
		if (token !== renderToken) return;
		verseCard.removeAttribute("data-pending");
		verseText.textContent = shown.text || t("verse.noText");
		verseText.lang = shown.lang;
		verseReference.lang = shown.lang;
		verseReference.textContent = shown.referenceLine;
		updateChapterLink(shown);
		compare.show();
		verseText.classList.remove("fade-out");
		verseReference.classList.remove("fade-out");
	};

	// NIV text must carry Biblica's notice wherever it is displayed.
	const notice = translationInfo(shown.translation).notice;
	if (translationNotice) {
		translationNotice.textContent = notice || "";
		translationNotice.hidden = !notice;
	}

	if (!animate) {
		paint();
		return;
	}

	verseCard.classList.add("loading");
	verseText.classList.add("fade-out");
	verseReference.classList.add("fade-out");
	setTimeout(paint, config.fadeDelay);
	setTimeout(() => {
		if (token === renderToken) verseCard.classList.remove("loading");
	}, config.fadeDelay + config.transitionDuration);
}

/** "Read the chapter" link: the whole chapter in the translation shown. */
function updateChapterLink(shown) {
	if (!chapterLink) return;
	const url = chapterUrl(shown.referenceEn, shown.translation);
	chapterLink.hidden = !url;
	if (url) chapterLink.href = url;
}

function showError(error) {
	console.error("Error fetching verse:", error);
	verseCard?.removeAttribute("data-pending");
	if (verseText) verseText.textContent = t("verse.error");
	if (verseReference) verseReference.textContent = "";
	setThemeText("");
}

/**
 * Show a random verse other than the current one.
 */
async function fetchVerse() {
	if (!verseCard || isLoading) {
		return;
	}
	isLoading = true;
	if (newVerseBtn) {
		newVerseBtn.disabled = true;
		newVerseBtn.classList.add("loading");
	}
	try {
		const data = await loadVerses();
		showVerse(randomOtherIndex(data.verses.length, currentIndex));
	} catch (error) {
		showError(error);
	} finally {
		isLoading = false;
		setTimeout(() => {
			if (newVerseBtn) {
				newVerseBtn.disabled = false;
				newVerseBtn.classList.remove("loading");
			}
		}, config.fadeDelay);
	}
}

// Panels (<dialog> with showModal: focus trap, Esc and focus return are native)

/**
 * Open a panel dialog and move focus into it.
 * @param {HTMLDialogElement} dialog
 * @param {HTMLElement | null} [focusTarget]
 */
function openPanel(dialog, focusTarget) {
	readAloud.stop();
	if (!dialog.open) dialog.showModal();
	(focusTarget || dialog.querySelector(".panel-close"))?.focus();
}

function setupPanel(dialog) {
	if (!dialog) return;
	dialog.querySelector(".panel-close")?.addEventListener("click", () => {
		dialog.close();
	});
	// A click on the backdrop lands on the <dialog> itself: close.
	dialog.addEventListener("click", (event) => {
		if (event.target === dialog) dialog.close();
	});
}

function isPanelOpen() {
	return Boolean(document.querySelector("dialog[open]"));
}

/**
 * Build one row of a verse list: a button showing the reference and a
 * one-line preview in the current translation.
 * @param {object} verse
 * @param {(index: number) => void} onChoose
 * @returns {HTMLLIElement}
 */
function verseListItem(verse, onChoose) {
	const index = versesCache.verses.indexOf(verse);
	const shown = displayedVerse(verse);
	const li = document.createElement("li");
	li.className = "panel-row";
	const button = document.createElement("button");
	button.type = "button";
	button.className = "panel-item";
	if (index === currentIndex) button.setAttribute("aria-current", "true");
	const ref = document.createElement("span");
	ref.className = "panel-ref";
	ref.dataset.showing = t("list.showing");
	// Mark previews that fell back (e.g. no NIV text) with the abbr shown.
	ref.textContent =
		shown.translation === currentTranslation
			? shown.reference
			: `${shown.reference} · ${shown.abbr}`;
	if (memorized.includes(verse.id)) {
		const badge = document.createElement("span");
		badge.className = "panel-badge";
		badge.textContent = t("badge.memorized");
		ref.append(" ", badge);
	}
	const preview = document.createElement("span");
	preview.className = "panel-preview";
	preview.textContent = shown.text;
	button.append(ref, preview);
	button.addEventListener("click", () => onChoose(index));
	li.append(button);
	return li;
}

/** Choose a verse from a panel: show it (new history entry) and close. */
function chooseFromPanel(dialog, index) {
	dialog.close();
	if (index !== currentIndex) showVerse(index);
}

function renderThemePanel(theme) {
	const select = document.getElementById("themeDialogSelect");
	const list = document.getElementById("themeDialogList");
	const count = document.getElementById("themeDialogCount");
	const title = document.getElementById("themeDialogTitle");
	const verses = versesInTheme(versesCache.verses, theme);
	if (select) select.value = theme;
	if (title)
		title.textContent = t("themePanel.title", { theme: themeName(theme) });
	if (count) count.textContent = t("count.verses", { count: verses.length });
	list.textContent = "";
	for (const verse of verses) {
		list.append(verseListItem(verse, (i) => chooseFromPanel(themeDialog, i)));
	}
	list.scrollTop = 0;
}

/** Theme <select> options, named and sorted in the UI language. */
function fillThemeSelect(select) {
	const value = select.value;
	select.textContent = "";
	const named = listThemes(versesCache.verses).map((theme) => ({
		theme,
		name: themeName(theme),
	}));
	named.sort((a, b) => a.name.localeCompare(b.name, getLanguage()));
	for (const { theme, name } of named) {
		const option = document.createElement("option");
		option.value = theme;
		option.textContent = name.charAt(0).toLocaleUpperCase() + name.slice(1);
		select.append(option);
	}
	if (value) select.value = value;
}

function openThemePanel() {
	if (!themeDialog || !versesCache || !currentVerse) return;
	const select = document.getElementById("themeDialogSelect");
	if (select && select.options.length === 0) {
		fillThemeSelect(select);
		select.addEventListener("change", () => renderThemePanel(select.value));
	}
	renderThemePanel(currentVerse.theme);
	openPanel(themeDialog, themeDialog.querySelector('[aria-current="true"]'));
}

// Favorites

function loadFavorites() {
	favorites = parseFavorites(
		readStorage("favorites"),
		versesCache?.verses.map((v) => v.id),
	);
}

function saveFavorites() {
	writeStorage("favorites", JSON.stringify(favorites));
}

function updateFavoriteButton() {
	if (!favoriteBtn || !currentVerse) return;
	const saved = favorites.includes(currentVerse.id);
	favoriteBtn.setAttribute("aria-pressed", String(saved));
	favoriteBtn.setAttribute(
		"aria-label",
		saved ? t("action.favoriteRemove") : t("action.favoriteAdd"),
	);
}

function toggleCurrentFavorite() {
	if (!currentVerse) return;
	const result = toggleFavorite(favorites, currentVerse.id);
	favorites = result.favorites;
	saveFavorites();
	updateFavoriteButton();
	const reference = displayedVerse().reference;
	showToast(
		result.added
			? t("favorites.added", { reference })
			: t("favorites.removed", { reference }),
		result.added ? "success" : "",
	);
}

function renderFavoritesPanel() {
	const list = document.getElementById("favoritesList");
	const empty = document.getElementById("favoritesEmpty");
	const verses = listFavoriteVerses(favorites, versesCache.verses);
	const count = document.getElementById("favoritesCount");
	if (count) {
		count.textContent = verses.length
			? t("favorites.count", { count: verses.length })
			: "";
	}
	list.textContent = "";
	empty.hidden = verses.length > 0;
	list.hidden = verses.length === 0;
	for (const verse of verses) {
		const li = verseListItem(verse, (i) => chooseFromPanel(favoritesDialog, i));
		const remove = document.createElement("button");
		remove.type = "button";
		remove.className = "panel-remove";
		remove.setAttribute(
			"aria-label",
			t("favorites.removeAria", { reference: displayedVerse(verse).reference }),
		);
		remove.innerHTML =
			'<svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>';
		remove.addEventListener("click", () => removeFromFavoritesPanel(verse));
		li.append(remove);
		list.append(li);
	}
}

function removeFromFavoritesPanel(verse) {
	const list = document.getElementById("favoritesList");
	const position = favorites.indexOf(verse.id);
	favorites = removeFavorite(favorites, verse.id);
	saveFavorites();
	updateFavoriteButton();
	renderFavoritesPanel();
	showToast(
		t("favorites.removed", { reference: displayedVerse(verse).reference }),
	);
	// Keep keyboard focus in the list: the row that took its place, else the
	// one above, else the close button.
	const removeButtons = list.querySelectorAll(".panel-remove");
	const next =
		removeButtons[Math.min(position, removeButtons.length - 1)] ||
		favoritesDialog.querySelector(".panel-close");
	next?.focus();
}

function openFavoritesPanel() {
	if (!favoritesDialog || !versesCache) return;
	library.open("favorites");
}

// Memorized verses, history and streak (history.js, memorize.js, library.js)

function loadMemorized() {
	memorized = parseFavorites(
		readStorage("memorized"),
		versesCache?.verses.map((v) => v.id),
	);
}

function setMemorized(id, value) {
	memorized = value
		? [id, ...memorized.filter((m) => m !== id)]
		: memorized.filter((m) => m !== id);
	writeStorage("memorized", JSON.stringify(memorized));
	showToast(
		value
			? t("memorize.marked", {
					reference: currentVerse
						? displayedVerse().reference
						: t("verse.fallbackName"),
				})
			: t("memorize.unmarked"),
		value ? "success" : "",
	);
}

/** History from storage (read fresh each time, so other tabs aren't overwritten). */
function loadHistory() {
	return parseHistory(
		readStorage(HISTORY_KEY),
		versesCache?.verses.map((v) => v.id),
	);
}

/** Apply `change` to the stored history, save it and refresh the streak. */
function updateHistory(change) {
	if (!versesCache) return;
	writeStorage(HISTORY_KEY, JSON.stringify(change(loadHistory())));
	updateStreakBadge();
}

/** "🔥 5-day streak" next to the day label, from 2 days on. */
function updateStreakBadge() {
	const badge = document.getElementById("streakBadge");
	if (!badge || !versesCache) return;
	const streak = streakLength(loadHistory().days, dateKey(new Date()));
	badge.hidden = streak < 2;
	badge.textContent = t("streak.badge", { count: streak });
	badge.setAttribute("aria-label", t("streak.aria", { count: streak }));
}

function libraryData() {
	return { favorites, memorized, history: loadHistory() };
}

function setLibraryData(data) {
	favorites = data.favorites;
	memorized = data.memorized;
	saveFavorites();
	writeStorage("memorized", JSON.stringify(memorized));
	writeStorage(HISTORY_KEY, JSON.stringify(data.history));
	updateFavoriteButton();
	updateStreakBadge();
}

// Functions
function toggleTheme() {
	const currentTheme = document.documentElement.getAttribute("data-theme");
	const newTheme = currentTheme === "dark" ? "light" : "dark";

	document.documentElement.setAttribute("data-theme", newTheme);
	localStorage.setItem("theme", newTheme);

	// Remove focus from the theme toggle button
	document.getElementById("themeToggle").blur();

	// Update background for current verse theme
	if (currentVerse?.theme) {
		setThemeText(currentVerse.theme);
	}
}

async function shareVerse() {
	if (!currentVerse) return;

	const shown = displayedVerse();
	const shareText = `${shown.text}\n\n— ${shown.reference} (${shown.abbr})`;
	const url = shareUrl();

	if (navigator.share) {
		try {
			await navigator.share({
				title: `${shown.reference} · ${t("brand")}`,
				text: shareText,
				url,
			});
		} catch (error) {
			if (error.name !== "AbortError") {
				fallbackShare(`${shareText}\n${url}`);
			}
		}
	} else {
		fallbackShare(`${shareText}\n${url}`);
	}
}

async function saveVerseImage() {
	if (!currentVerse) return;
	try {
		const shown = displayedVerse();
		const blob = await createVerseImage({
			text: shown.text,
			reference: shown.reference,
			theme: currentVerse.theme,
			dark: document.documentElement.getAttribute("data-theme") === "dark",
			translationAbbr: shown.abbr,
		});
		const name = `${shown.reference
			.normalize("NFD")
			.replace(/\p{M}/gu, "")
			.toLowerCase()
			.replace(/[^a-z0-9]+/g, "-")
			.replace(/^-|-$/g, "")}.png`;
		const file = new File([blob], name, { type: "image/png" });
		if (navigator.canShare?.({ files: [file] })) {
			try {
				await navigator.share({ files: [file], title: t("brand") });
			} catch (error) {
				if (error.name !== "AbortError") throw error;
			}
			return;
		}
		const url = URL.createObjectURL(blob);
		const a = document.createElement("a");
		a.href = url;
		a.download = name;
		document.body.appendChild(a);
		a.click();
		a.remove();
		setTimeout(() => URL.revokeObjectURL(url), 1000);
		showToast(t("image.saved"), "success");
	} catch {
		showToast(t("image.error"), "error");
	}
}

async function fallbackShare(text) {
	// Try modern Clipboard API first
	if (navigator.clipboard?.writeText) {
		try {
			await navigator.clipboard.writeText(text);
			showToast(t("share.copied"), "success");
			return;
		} catch {
			// Fall through to execCommand
		}
	}

	// Legacy fallback
	const textarea = document.createElement("textarea");
	textarea.value = text;
	textarea.style.position = "fixed";
	textarea.style.opacity = "0";

	document.body.appendChild(textarea);
	textarea.select();

	try {
		document.execCommand("copy");
		showToast(t("share.copied"), "success");
	} catch {
		showToast(t("share.copyError"), "error");
	}

	document.body.removeChild(textarea);
}

// Initialize
function init() {
	// Initialize DOM elements
	verseCard = document.getElementById("verseCard");
	if (!verseCard) {
		return;
	}
	// Interface language first, so nothing renders in the wrong one. A link's
	// lang= applies to this visit only (read before the URL is tidied).
	visitLanguage = parseVisitLanguage(location.search);
	initLanguage(visitLanguage);
	applyTranslations();
	updateHelpLinks();
	fitHeader();
	window.addEventListener("resize", fitHeader);

	verseText = verseCard.querySelector(".verse-text");
	verseReference = verseCard.querySelector(".verse-reference");
	newVerseBtn = document.getElementById("newVerseBtn");
	shareBtn = document.getElementById("shareBtn");
	themeToggle = document.getElementById("themeToggle");
	translationSelect = document.getElementById("translationSelect");
	translationAbbr = document.getElementById("translationAbbr");
	translationNotice = document.getElementById("translationNotice");
	dayLabel = document.getElementById("dayLabel");
	todayBtn = document.getElementById("todayBtn");
	themeBtn = document.getElementById("themeBtn");
	themeDialog = document.getElementById("themeDialog");
	favoriteBtn = document.getElementById("favoriteBtn");
	favoritesDialog = document.getElementById("favoritesDialog");
	chapterLink = document.getElementById("chapterLink");

	// Verify all required elements exist
	if (
		!verseText ||
		!verseReference ||
		!newVerseBtn ||
		!shareBtn ||
		!themeToggle
	) {
		return;
	}

	// Add event listeners
	newVerseBtn.addEventListener("click", fetchVerse);
	shareBtn.addEventListener("click", shareVerse);
	themeToggle.addEventListener("click", toggleTheme);
	translationSelect?.addEventListener("change", () => {
		setTranslation(translationSelect.value);
	});
	todayBtn?.addEventListener("click", showToday);
	themeBtn?.addEventListener("click", openThemePanel);
	setupPanel(themeDialog);
	favoriteBtn?.addEventListener("click", toggleCurrentFavorite);
	document
		.getElementById("favoritesBtn")
		?.addEventListener("click", openFavoritesPanel);
	setupPanel(favoritesDialog);
	const settingsDialog = document.getElementById("settingsDialog");
	setupPanel(settingsDialog);
	setupReadingSettings({
		dialog: settingsDialog,
		button: document.getElementById("settingsBtn"),
		open: openPanel,
	});
	bindLanguageRadios(settingsDialog, keepTranslationChoice);
	onLanguageChange(rerenderForLanguage);
	library = setupLibrary({
		dialog: favoritesDialog,
		open: openPanel,
		getVersesData: () => versesCache,
		getTranslation: () => currentTranslation,
		verseListItem,
		choose: (i) => chooseFromPanel(favoritesDialog, i),
		renderFavorites: renderFavoritesPanel,
		getData: libraryData,
		setData: setLibraryData,
		clearHistory: () => updateHistory(() => emptyHistory()),
		toast: showToast,
	});
	document
		.getElementById("streakBadge")
		?.addEventListener("click", () => library.open("history"));
	const memorizeDialog = document.getElementById("memorizeDialog");
	setupPanel(memorizeDialog);
	memorize = setupMemorize({
		dialog: memorizeDialog,
		button: document.getElementById("memorizeBtn"),
		open: openPanel,
		getVerse: () => {
			if (!currentVerse) return null;
			const shown = displayedVerse();
			return {
				id: currentVerse.id,
				text: shown.text,
				reference: shown.referenceLine,
				translation: shown.translation,
				lang: shown.lang,
			};
		},
		isMemorized: (id) => memorized.includes(id),
		setMemorized,
	});
	const compareDialog = document.getElementById("compareDialog");
	setupPanel(compareDialog);
	compare = setupCompare({
		dialog: compareDialog,
		button: document.getElementById("compareBtn"),
		open: openPanel,
		getVersesData: () => versesCache,
		getVerse: () => currentVerse,
		getTranslation: () => currentTranslation,
		setTranslation,
		toast: showToast,
	});
	readAloud = setupReadAloud({
		button: document.getElementById("readAloudBtn"),
		getSpeech: () => {
			if (!currentVerse) return null;
			const shown = displayedVerse();
			return {
				text: shown.text,
				reference: shown.reference,
				lang: shown.lang,
			};
		},
	});
	// Keep favorites in step with other open tabs.
	window.addEventListener("storage", (event) => {
		if (!versesCache) return;
		if (event.key === "memorized") {
			loadMemorized();
			library.refresh();
		}
		if (event.key === HISTORY_KEY) {
			updateStreakBadge();
			library.refresh();
		}
		if (event.key !== "favorites") return;
		loadFavorites();
		updateFavoriteButton();
		if (favoritesDialog?.open) renderFavoritesPanel();
	});
	window.addEventListener("popstate", () => {
		if (versesCache) showVerseFromLocation({ history: "none" });
	});
	document
		.getElementById("saveImageBtn")
		?.addEventListener("click", saveVerseImage);

	// Add keyboard shortcuts
	document.addEventListener("keydown", (event) => {
		// Ignore key events when typing in input fields
		if (
			event.target.tagName === "INPUT" ||
			event.target.tagName === "TEXTAREA" ||
			event.target.tagName === "SELECT"
		) {
			return;
		}
		// Leave browser shortcuts (Cmd/Ctrl+F, Cmd+S, ...) alone, and let an
		// open panel handle its own keys (Esc closes it natively).
		if (event.metaKey || event.ctrlKey || event.altKey || isPanelOpen()) {
			return;
		}

		switch (event.key) {
			case " ":
				// Space on a focused button or link activates it natively.
				if (event.target.closest?.("button, a")) break;
				event.preventDefault();
				if (!isLoading) {
					newVerseBtn.click();
				}
				break;
			case "t":
			case "T":
				event.preventDefault();
				themeToggle.click();
				break;
			case "s":
			case "S":
				event.preventDefault();
				shareBtn.click();
				break;
			case "i":
			case "I":
				event.preventDefault();
				document.getElementById("saveImageBtn")?.click();
				break;
			case "f":
			case "F":
				event.preventDefault();
				toggleCurrentFavorite();
				break;
			case "r":
			case "R":
				event.preventDefault();
				readAloud.toggle();
				break;
			case "m":
			case "M":
				event.preventDefault();
				memorize.open();
				break;
			case "c":
			case "C":
				event.preventDefault();
				compare.open();
				break;
			case "/":
				event.preventDefault();
				if (versesCache) library.open("search");
				break;
			case "?":
			case "h":
			case "H":
				event.preventDefault();
				window.location.href = helpPage();
				break;
		}
	});

	// Add dark mode listener
	const darkModeMediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
	darkModeMediaQuery.addEventListener("change", () => {
		// The label is translated; the verse's own theme names the image.
		if (currentVerse?.theme) setThemeText(currentVerse.theme);
	});

	// Load the verses, then show the first one
	start();
}

async function start() {
	try {
		await loadVerses();
	} catch (error) {
		showError(error);
		return;
	}
	currentTranslation = normalizeTranslation(
		readStorage("translation"),
		versesCache.translations,
		defaultTranslation(),
	);
	// First visit with a Spanish interface: read the Spanish Bible, and keep it
	// as the visitor's choice so UI language and translation stay independent.
	// (Not when a link chose the language: that must not outlast the visit.)
	if (
		visitLanguage === null &&
		readStorage("translation") === null &&
		getLanguage() === "es" &&
		versesCache.translations.rvr
	) {
		currentTranslation = "rvr";
		writeStorage("translation", currentTranslation);
	}
	// A shared link's t= shows that translation for this visit only; the
	// visitor's saved choice is untouched unless they pick one themselves.
	const { translation: linkTranslation } = parseVerseParams(location.search);
	if (linkTranslation && versesCache.translations[linkTranslation]) {
		currentTranslation = linkTranslation;
	}
	setupTranslationPicker();
	loadFavorites();
	loadMemorized();
	updateHistory((h) => recordDay(h, dateKey(new Date())));
	showVerseFromLocation({ history: "replace" });
}

/**
 * Hide the decorative wordmark when the header can't fit every control on one
 * line (the header row's width depends on the language and translation).
 */
function fitHeader() {
	const header = document.querySelector("header");
	if (!header) return;
	header.classList.remove("header-compact");
	if (header.scrollWidth > header.clientWidth + 1) {
		header.classList.add("header-compact");
	}
}

/** Help link and shortcut go to the help page in the UI language. */
function updateHelpLinks() {
	for (const link of document.querySelectorAll("a.help-button")) {
		link.href = helpPage();
	}
}

/**
 * Before the first language switch, pin the translation being read by
 * default, so a later visit doesn't re-derive it from the new interface
 * language. (A shared link's t= is for one visit only and is not saved.)
 */
function keepTranslationChoice() {
	if (readStorage("translation") !== null || !versesCache) return;
	writeStorage(
		"translation",
		normalizeTranslation(null, versesCache.translations, defaultTranslation()),
	);
}

/** Re-render every piece of dynamic text after a language switch. */
function rerenderForLanguage() {
	readAloud.stop();
	updateHelpLinks();
	fitHeader();
	const themeSelect = document.getElementById("themeDialogSelect");
	if (themeSelect?.options.length && versesCache) fillThemeSelect(themeSelect);
	if (!currentVerse) return;
	setThemeText(currentVerse.theme);
	renderVerse({ animate: false });
	updateDayLabel();
	updateTitle();
	updateThemeButtonLabel();
	updateFavoriteButton();
	updateStreakBadge();
	if (themeDialog?.open) renderThemePanel(themeSelect.value);
	library.refresh();
}

// Run initialization
if (document.readyState === "loading") {
	document.addEventListener("DOMContentLoaded", init);
} else {
	init();
}

// Register the offline service worker (relative URL: site is served under /verse/)
function registerServiceWorker() {
	if (!("serviceWorker" in navigator)) return;
	const register = () =>
		navigator.serviceWorker.register("sw.js").catch((err) => {
			console.warn("Service worker registration failed:", err);
		});
	if (document.readyState === "complete") register();
	else window.addEventListener("load", register);
	// First visit: the background loaded before the worker controlled the page,
	// so it isn't cached yet. Hand it over once the worker is active.
	navigator.serviceWorker.ready
		.then((reg) => {
			serviceWorker = reg.active;
			cacheBackgroundOffline();
		})
		.catch(() => {});
}
registerServiceWorker();

/** Ask the service worker to keep the current background for offline visits. */
function cacheBackgroundOffline() {
	if (!serviceWorker || !currentBackgroundImage) return;
	serviceWorker.postMessage({
		type: "cache-images",
		urls: [new URL(currentBackgroundImage, document.baseURI).href],
	});
}

/**
 * Displays a toast notification.
 * @param {string} message The message to display.
 * @param {string} type Optional type ('success', 'error', etc.) for styling.
 * @param {number} duration How long the toast stays visible (in ms).
 */
function showToast(message, type = "", duration = 3000) {
	let container = document.getElementById("toast-container");

	// Create container if it doesn't exist
	if (!container) {
		container = document.createElement("div");
		container.id = "toast-container";
	}
	// Inside an open modal <dialog> (the top layer), else it shows behind it.
	const host = document.querySelector("dialog[open]") || document.body;
	if (container.parentNode !== host) host.appendChild(container);

	// Create toast element
	const toast = document.createElement("div");
	toast.className = "toast";
	if (type) {
		toast.classList.add(type);
	}
	toast.textContent = message;

	// Add to container
	container.appendChild(toast);

	// Trigger reflow to enable animation
	void toast.offsetWidth;

	// Add 'show' class to animate in
	toast.classList.add("show");

	// Set timeout to remove the toast
	setTimeout(() => {
		toast.classList.remove("show");
		// Remove element after transition finishes
		toast.addEventListener("transitionend", () => {
			if (toast.parentNode === container) {
				// Check if it hasn't been removed already
				container.removeChild(toast);
				// Optional: Remove container if it's empty
				if (container.children.length === 0) {
					container.remove();
				}
			}
		});
	}, duration);
}
