/**
 * Interface language (English / Spanish): message catalogue, `t()` with
 * interpolation and plurals, and date, number and list formatting.
 *
 * The UI language is the saved choice (`localStorage.uiLanguage`), else the
 * first English or Spanish entry of `navigator.languages`, else English. It is
 * independent of the Bible translation shown: references follow the text's
 * language, everything else follows the UI language.
 *
 * Messages are plain strings with `{name}` placeholders, or plural objects
 * `{ one, other }` chosen by `Intl.PluralRules` on the `count` parameter.
 * Numbers passed as parameters are formatted for the language. Messages whose
 * key ends in `Html` contain markup (only <kbd>); they come from this file,
 * never from user data, and are the only ones set with innerHTML.
 *
 * The pure parts (resolveLanguage, translate, formatters) are unit-tested in
 * test/i18n.test.js, which also fails when a key exists in one language only.
 */

export const LANGUAGES = ["en", "es"];
export const DEFAULT_LANGUAGE = "en";
export const STORAGE_KEY = "uiLanguage";

/** Locale used by Intl for each language (Spanish: Latin America). */
export const LOCALES = { en: "en-US", es: "es-419" };

const THEMES_EN = {
	love: "love",
	guidance: "guidance",
	trust: "trust",
	strength: "strength",
	purpose: "purpose",
	rest: "rest",
	hope: "hope",
	future: "future",
	transformation: "transformation",
	newness: "newness",
	refuge: "refuge",
	fruit: "fruit",
	faith: "faith",
	wisdom: "wisdom",
	care: "care",
	courage: "courage",
	mission: "mission",
	creation: "creation",
	heaven: "heaven",
	joy: "joy",
	peace: "peace",
	unity: "unity",
	discipleship: "discipleship",
	evangelism: "evangelism",
	stewardship: "stewardship",
	salvation: "salvation",
	worship: "worship",
	prayer: "prayer",
	service: "service",
	holiness: "holiness",
};

const THEMES_ES = {
	love: "amor",
	guidance: "guía",
	trust: "confianza",
	strength: "fortaleza",
	purpose: "propósito",
	rest: "descanso",
	hope: "esperanza",
	future: "futuro",
	transformation: "transformación",
	newness: "vida nueva",
	refuge: "refugio",
	fruit: "fruto",
	faith: "fe",
	wisdom: "sabiduría",
	care: "cuidado",
	courage: "valentía",
	mission: "misión",
	creation: "creación",
	heaven: "cielo",
	joy: "gozo",
	peace: "paz",
	unity: "unidad",
	discipleship: "discipulado",
	evangelism: "evangelismo",
	stewardship: "mayordomía",
	salvation: "salvación",
	worship: "adoración",
	prayer: "oración",
	service: "servicio",
	holiness: "santidad",
};

const prefixed = (prefix, map) =>
	Object.fromEntries(Object.entries(map).map(([k, v]) => [`${prefix}${k}`, v]));

/**
 * The few messages the embed widget needs, kept apart so embed.js can bundle
 * them without the whole catalogue. MESSAGES includes them.
 */
export const EMBED_MESSAGES = {
	en: {
		brand: "Daily Verse",
		"verse.unavailable": "({abbr} not available for this verse)",
		"embed.loading": "Loading…",
		"embed.error": "Today's verse could not be loaded.",
	},
	es: {
		brand: "Versículo diario",
		"verse.unavailable": "({abbr} no disponible para este versículo)",
		"embed.loading": "Cargando…",
		"embed.error": "No se pudo cargar el versículo de hoy.",
	},
};

// Built by a call marked pure, so bundles that only use EMBED_MESSAGES
// (embed.js) can drop the full catalogue.
export const MESSAGES = /* @__PURE__ */ buildMessages();

function buildMessages() {
	return {
	en: {
		...EMBED_MESSAGES.en,
		wordmark: "Verses",
		skipLink: "Skip to content",
		pageHeading: "Daily Bible Verse",

		"header.translation": "Bible translation",
		"header.darkMode": "Toggle dark mode",
		"header.share": "Share verse",
		"header.saveImage": "Save verse as image",
		"header.library": "Library: favorites, history and search",
		"header.settings": "Reading settings",
		"header.help": "Help",

		"day.label": "Verse of the day · {date}",
		"day.labelPlain": "Verse of the day",
		"day.today": "Today's verse",
		"streak.badge": { one: "🔥 {count}-day streak", other: "🔥 {count}-day streak" },
		"streak.aria": {
			one: "{count}-day reading streak. Open history",
			other: "{count}-day reading streak. Open history",
		},

		"theme.loading": "loading",
		"theme.error": "error",
		"theme.browse": "Browse verses about {theme}",
		"verse.loading": "Loading verse...",
		"verse.error": "Error fetching verse.",
		"verse.noText": "Error: No verse text",
		"verse.chapter": "Read the chapter",
		"verse.chapterHint": " (opens Bible Gateway in a new tab)",
		"verse.fallbackName": "Verse",

		"action.readAloud": "Read aloud",
		"action.stopReading": "Stop reading",
		"action.memorize": "Memorize this verse",
		"action.favoriteAdd": "Save to favorites",
		"action.favoriteRemove": "Remove from favorites",
		"action.newVerse": "New Verse",
		"panel.close": "Close",

		"themePanel.heading": "Browse by theme",
		"themePanel.title": "Verses about {theme}",
		"themePanel.label": "Theme",
		"count.verses": { one: "{count} verse", other: "{count} verses" },

		"favorites.added": "{reference} saved to favorites",
		"favorites.removed": "{reference} removed from favorites",
		"favorites.count": { one: "{count} favorite", other: "{count} favorites" },
		"favorites.removeAria": "Remove {reference} from favorites",
		"favorites.emptyHtml":
			"No favorites yet. Tap the heart on a verse, or press <kbd>F</kbd>, to save it here.",
		"badge.memorized": "Memorized",
		"list.showing": "showing",

		"library.title": "Library",
		"library.tabFavorites": "Favorites",
		"library.tabHistory": "History",
		"library.tabSearch": "Search",
		"library.export": "Export",
		"library.import": "Import",
		"library.cancel": "Cancel",

		"history.clear": "Clear history",
		"history.empty":
			"No history yet. Verses you read show up here, grouped by day. History stays on this device.",
		"history.daysRead": { one: "{count} day read", other: "{count} days read" },
		"history.streak": {
			one: "{count}-day streak",
			other: "{count}-day streak",
		},
		"history.today": "Today",
		"history.yesterday": "Yesterday",
		"history.confirmClear":
			"Clear your reading history and streak? Favorites and memorized verses are kept.",
		"history.cleared": "History cleared",

		"search.label": "Search verses",
		"search.placeholder": "Words or a reference, e.g. john 3",
		"search.hint": 'Search all {count} verses by words, or by reference like "ps 23".',
		"search.none": "No verses found",

		"backup.shareTitle": "Daily Verse backup",
		"backup.filePrefix": "daily-verse-backup",
		"backup.saved": "Saved {name}",
		"backup.exportError": "Could not export.",
		"backup.tooLarge": "That file is too large to be a Daily Verse backup.",
		"backup.readError": "Could not read that file.",
		"backup.skipped": {
			one: "{count} unknown entry was skipped.",
			other: "{count} unknown entries were skipped.",
		},
		"backup.nothingNew":
			"Nothing new to import: you already have everything in that backup.",
		"backup.confirm":
			"This backup adds {summary}. Nothing you have now is removed.",
		"backup.imported": "Imported {summary}.",
		"backup.addedFavorites": {
			one: "{count} favorite",
			other: "{count} favorites",
		},
		"backup.addedMemorized": {
			one: "{count} memorized verse",
			other: "{count} memorized verses",
		},
		"backup.addedViews": {
			one: "{count} history entry",
			other: "{count} history entries",
		},
		"backup.addedDays": { one: "{count} visit day", other: "{count} visit days" },
		"backup.error.json":
			"That file isn't a Daily Verse backup (not valid JSON).",
		"backup.error.app": "That file isn't a Daily Verse backup.",
		"backup.error.version": "That backup has no valid version number.",
		"backup.error.newer":
			"That backup was made by a newer version of Daily Verse. Reload the page and try again.",
		"backup.error.list": "That backup is damaged ({field} is not a list).",
		"backup.error.history": "That backup is damaged (history is not valid).",
		"backup.field.favorites": "favorites",
		"backup.field.memorized": "memorized",

		"share.copied": "Verse copied to clipboard!",
		"share.copyError": "Could not copy verse.",
		"image.saved": "Image saved!",
		"image.error": "Could not create image.",

		"memorize.title": "Memorize",
		"memorize.marked": "{reference} marked as memorized",
		"memorize.unmarked": "No longer marked as memorized",
		"memorize.wordsHidden": "Words hidden",
		"memorize.all": "All",
		"memorize.hints": "First-letter hints",
		"memorize.showAll": "Show all",
		"memorize.tip": "Tap a hidden word to peek at it.",
		"memorize.typeLabel": "Type it from memory",
		"memorize.ignoreAccents": "Ignore accents",
		"memorize.check": "Check",
		"memorize.mark": "Mark as memorized",
		"memorize.isMemorized": "✓ Memorized",
		"memorize.hiddenWordHint": "Hidden word {n}, starts with {letter}. Reveal",
		"memorize.hiddenWord": "Hidden word {n}. Reveal",
		"memorize.perfect": {
			one: "Perfect! {count} word correct.",
			other: "Perfect! All {count} words correct.",
		},
		"memorize.score": {
			one: "{correct} of {count} word correct.",
			other: "{correct} of {count} words correct.",
		},
		"memorize.youTypedTitle": "You typed “{word}”",
		"memorize.youTyped": " (you typed {word})",
		"memorize.missing": " (missing)",
		"memorize.extra": "Extra words: {words}",
		"memorize.typeFirst": "Type the verse first, then check.",

		"settings.title": "Reading settings",
		"settings.preview": "The Lord is my shepherd; I shall not want.",
		"settings.textSize": "Text size",
		"settings.small": "Small",
		"settings.medium": "Medium",
		"settings.large": "Large",
		"settings.extraLarge": "Extra large",
		"settings.lineSpacing": "Line spacing",
		"settings.normal": "Normal",
		"settings.relaxed": "Relaxed",
		"settings.font": "Font",
		"settings.serif": "Serif",
		"settings.sans": "Sans",
		"settings.reset": "Reset to defaults",

		"compare.button": "Compare translations",
		"compare.title": "Compare translations",
		"compare.selected": "Selected",
		"compare.use": "Use this translation",
		"compare.useAria": "Use this translation: {abbr}",
		"compare.copy": "Copy",
		"compare.copyAria": "Copy: {abbr}",
		"compare.unavailable": "Not available in {abbr} for this verse",
		"compare.showDiff": "Show differences",
		"compare.diffHint": "Highlighted words differ from {abbr}.",
		"compare.diffNeedsEnglish":
			"Differences need an English translation selected.",
		"compare.diffNoBase": "{abbr} has no text for this verse to compare with.",
		"compare.diffEnglishOnly":
			"Differences are only shown between English translations.",

		...prefixed("themeName.", THEMES_EN),
	},

	es: {
		...EMBED_MESSAGES.es,
		wordmark: "Versículos",
		skipLink: "Saltar al contenido",
		pageHeading: "Versículo bíblico diario",

		"header.translation": "Traducción de la Biblia",
		"header.darkMode": "Cambiar el modo oscuro",
		"header.share": "Compartir versículo",
		"header.saveImage": "Guardar versículo como imagen",
		"header.library": "Biblioteca: favoritos, historial y búsqueda",
		"header.settings": "Ajustes de lectura",
		"header.help": "Ayuda",

		"day.label": "Versículo del día · {date}",
		"day.labelPlain": "Versículo del día",
		"day.today": "Versículo de hoy",
		"streak.badge": {
			one: "🔥 Racha de {count} día",
			other: "🔥 Racha de {count} días",
		},
		"streak.aria": {
			one: "Racha de lectura de {count} día. Abrir historial",
			other: "Racha de lectura de {count} días. Abrir historial",
		},

		"theme.loading": "cargando",
		"theme.error": "error",
		"theme.browse": "Ver versículos sobre {theme}",
		"verse.loading": "Cargando versículo…",
		"verse.error": "No se pudo cargar el versículo.",
		"verse.noText": "Error: falta el texto del versículo",
		"verse.chapter": "Leer el capítulo",
		"verse.chapterHint": " (abre Bible Gateway en una pestaña nueva)",
		"verse.fallbackName": "Versículo",

		"action.readAloud": "Leer en voz alta",
		"action.stopReading": "Dejar de leer",
		"action.memorize": "Memorizar este versículo",
		"action.favoriteAdd": "Guardar en favoritos",
		"action.favoriteRemove": "Quitar de favoritos",
		"action.newVerse": "Otro versículo",
		"panel.close": "Cerrar",

		"themePanel.heading": "Explorar por tema",
		"themePanel.title": "Versículos sobre {theme}",
		"themePanel.label": "Tema",
		"count.verses": { one: "{count} versículo", other: "{count} versículos" },

		"favorites.added": "{reference} guardado en favoritos",
		"favorites.removed": "{reference} quitado de favoritos",
		"favorites.count": { one: "{count} favorito", other: "{count} favoritos" },
		"favorites.removeAria": "Quitar {reference} de favoritos",
		"favorites.emptyHtml":
			"Aún no tienes favoritos. Toca el corazón de un versículo, o presiona <kbd>F</kbd>, para guardarlo aquí.",
		"badge.memorized": "Memorizado",
		"list.showing": "en pantalla",

		"library.title": "Biblioteca",
		"library.tabFavorites": "Favoritos",
		"library.tabHistory": "Historial",
		"library.tabSearch": "Buscar",
		"library.export": "Exportar",
		"library.import": "Importar",
		"library.cancel": "Cancelar",

		"history.clear": "Borrar historial",
		"history.empty":
			"Aún no hay historial. Los versículos que leas aparecerán aquí, agrupados por día. El historial se queda en este dispositivo.",
		"history.daysRead": {
			one: "{count} día de lectura",
			other: "{count} días de lectura",
		},
		"history.streak": {
			one: "racha de {count} día",
			other: "racha de {count} días",
		},
		"history.today": "Hoy",
		"history.yesterday": "Ayer",
		"history.confirmClear":
			"¿Borrar tu historial de lectura y tu racha? Tus favoritos y versículos memorizados se conservan.",
		"history.cleared": "Historial borrado",

		"search.label": "Buscar versículos",
		"search.placeholder": "Palabras o una cita, p. ej. juan 3",
		"search.hint":
			"Busca entre los {count} versículos por palabras o por cita, como «sal 23».",
		"search.none": "No se encontraron versículos",

		"backup.shareTitle": "Respaldo de Versículo diario",
		"backup.filePrefix": "versiculo-diario-respaldo",
		"backup.saved": "Se guardó {name}",
		"backup.exportError": "No se pudo exportar.",
		"backup.tooLarge":
			"Ese archivo es demasiado grande para ser un respaldo de Versículo diario.",
		"backup.readError": "No se pudo leer ese archivo.",
		"backup.skipped": {
			one: "Se omitió {count} entrada desconocida.",
			other: "Se omitieron {count} entradas desconocidas.",
		},
		"backup.nothingNew":
			"No hay nada nuevo que importar: ya tienes todo lo de ese respaldo.",
		"backup.confirm":
			"Este respaldo agrega {summary}. No se borrará nada de lo que ya tienes.",
		"backup.imported": "Importación lista: {summary}.",
		"backup.addedFavorites": {
			one: "{count} favorito",
			other: "{count} favoritos",
		},
		"backup.addedMemorized": {
			one: "{count} versículo memorizado",
			other: "{count} versículos memorizados",
		},
		"backup.addedViews": {
			one: "{count} entrada del historial",
			other: "{count} entradas del historial",
		},
		"backup.addedDays": {
			one: "{count} día de visita",
			other: "{count} días de visita",
		},
		"backup.error.json":
			"Ese archivo no es un respaldo de Versículo diario (no es JSON válido).",
		"backup.error.app": "Ese archivo no es un respaldo de Versículo diario.",
		"backup.error.version": "Ese respaldo no tiene un número de versión válido.",
		"backup.error.newer":
			"Ese respaldo se hizo con una versión más reciente de Versículo diario. Vuelve a cargar la página e inténtalo de nuevo.",
		"backup.error.list": "Ese respaldo está dañado ({field} no es una lista).",
		"backup.error.history":
			"Ese respaldo está dañado (el historial no es válido).",
		"backup.field.favorites": "los favoritos",
		"backup.field.memorized": "los memorizados",

		"share.copied": "¡Versículo copiado al portapapeles!",
		"share.copyError": "No se pudo copiar el versículo.",
		"image.saved": "¡Imagen guardada!",
		"image.error": "No se pudo crear la imagen.",

		"memorize.title": "Memorizar",
		"memorize.marked": "{reference} marcado como memorizado",
		"memorize.unmarked": "Ya no está marcado como memorizado",
		"memorize.wordsHidden": "Palabras ocultas",
		"memorize.all": "Todas",
		"memorize.hints": "Pistas con la primera letra",
		"memorize.showAll": "Mostrar todo",
		"memorize.tip": "Toca una palabra oculta para verla.",
		"memorize.typeLabel": "Escríbelo de memoria",
		"memorize.ignoreAccents": "Ignorar acentos",
		"memorize.check": "Comprobar",
		"memorize.mark": "Marcar como memorizado",
		"memorize.isMemorized": "✓ Memorizado",
		"memorize.hiddenWordHint":
			"Palabra oculta {n}, empieza con {letter}. Mostrar",
		"memorize.hiddenWord": "Palabra oculta {n}. Mostrar",
		"memorize.perfect": {
			one: "¡Perfecto! {count} palabra correcta.",
			other: "¡Perfecto! Las {count} palabras son correctas.",
		},
		"memorize.score": {
			one: "{correct} de {count} palabra correcta.",
			other: "{correct} de {count} palabras correctas.",
		},
		"memorize.youTypedTitle": "Escribiste “{word}”",
		"memorize.youTyped": " (escribiste {word})",
		"memorize.missing": " (falta)",
		"memorize.extra": "Palabras de más: {words}",
		"memorize.typeFirst": "Primero escribe el versículo y luego compruébalo.",

		"settings.title": "Ajustes de lectura",
		"settings.preview": "Jehová es mi pastor; nada me faltará.",
		"settings.textSize": "Tamaño del texto",
		"settings.small": "Pequeño",
		"settings.medium": "Mediano",
		"settings.large": "Grande",
		"settings.extraLarge": "Muy grande",
		"settings.lineSpacing": "Interlineado",
		"settings.normal": "Normal",
		"settings.relaxed": "Amplio",
		"settings.font": "Fuente",
		"settings.serif": "Serif",
		"settings.sans": "Sans",
		"settings.reset": "Restablecer ajustes",

		"compare.button": "Comparar traducciones",
		"compare.title": "Comparar traducciones",
		"compare.selected": "Seleccionada",
		"compare.use": "Usar esta traducción",
		"compare.useAria": "Usar esta traducción: {abbr}",
		"compare.copy": "Copiar",
		"compare.copyAria": "Copiar: {abbr}",
		"compare.unavailable": "No disponible en {abbr} para este versículo",
		"compare.showDiff": "Mostrar diferencias",
		"compare.diffHint": "Las palabras resaltadas difieren de {abbr}.",
		"compare.diffNeedsEnglish":
			"Para ver diferencias, elige una traducción en inglés.",
		"compare.diffNoBase":
			"{abbr} no tiene texto de este versículo para comparar.",
		"compare.diffEnglishOnly":
			"Las diferencias solo se muestran entre traducciones en inglés.",

		...prefixed("themeName.", THEMES_ES),
	},
	};
}

/**
 * A supported language code from anything ("es-MX" → "es"), or null.
 * @param {unknown} value
 * @returns {string | null}
 */
export function normalizeLanguage(value) {
	if (typeof value !== "string") return null;
	const base = value.trim().toLowerCase().replace("_", "-").split("-")[0];
	return LANGUAGES.includes(base) ? base : null;
}

/**
 * The UI language: the saved choice when valid, else the first English or
 * Spanish browser language, else English.
 * @param {string | null | undefined} saved localStorage value
 * @param {readonly string[] | string | null | undefined} browserLanguages
 *   navigator.languages (or navigator.language)
 * @returns {"en" | "es"}
 */
export function resolveLanguage(saved, browserLanguages) {
	const chosen = normalizeLanguage(saved);
	if (chosen) return chosen;
	const list = Array.isArray(browserLanguages)
		? browserLanguages
		: [browserLanguages];
	for (const lang of list) {
		const match = normalizeLanguage(lang);
		if (match) return match;
	}
	return DEFAULT_LANGUAGE;
}

/** Intl locale for a language. */
export function localeFor(lang) {
	return LOCALES[lang] || LOCALES[DEFAULT_LANGUAGE];
}

const pluralRules = new Map();
function pluralCategory(lang, count) {
	if (!pluralRules.has(lang)) {
		pluralRules.set(lang, new Intl.PluralRules(localeFor(lang)));
	}
	return pluralRules.get(lang).select(count);
}

/**
 * A number formatted for the language ("1,234" / "1,234" in es-419).
 * @param {number} n
 * @param {string} [lang]
 */
export function formatNumber(n, lang = currentLanguage) {
	return new Intl.NumberFormat(localeFor(lang)).format(n);
}

/**
 * A date formatted for the language, e.g. formatDate(d, { month: "short",
 * day: "numeric" }) → "Dec 11" / "11 dic".
 * @param {Date} date
 * @param {Intl.DateTimeFormatOptions} [options]
 * @param {string} [lang]
 */
export function formatDate(date, options = {}, lang = currentLanguage) {
	return new Intl.DateTimeFormat(localeFor(lang), options).format(date);
}

/**
 * "a, b and c" / "a, b y c".
 * @param {string[]} items
 * @param {string} [lang]
 */
export function formatList(items, lang = currentLanguage) {
	if (typeof Intl.ListFormat === "function") {
		return new Intl.ListFormat(localeFor(lang), {
			style: "long",
			type: "conjunction",
		}).format(items);
	}
	const and = lang === "es" ? "y" : "and";
	if (items.length <= 1) return items.join("");
	return `${items.slice(0, -1).join(", ")} ${and} ${items[items.length - 1]}`;
}

/**
 * The message `key` in `lang`, with `{name}` placeholders filled from
 * `params`. Plural messages pick their form from `params.count`. A key
 * missing in `lang` falls back to English, then to the key itself.
 * @param {string} lang
 * @param {string} key
 * @param {Record<string, string | number>} [params]
 * @returns {string}
 */
export function translate(lang, key, params = {}) {
	return translateFrom(MESSAGES, lang, key, params);
}

/**
 * translate() over another catalogue with the same shape (EMBED_MESSAGES).
 * @param {Record<string, Record<string, string | object>>} catalogue
 * @param {string} lang
 * @param {string} key
 * @param {Record<string, string | number>} [params]
 * @returns {string}
 */
export function translateFrom(catalogue, lang, key, params = {}) {
	let message =
		catalogue[lang]?.[key] ?? catalogue[DEFAULT_LANGUAGE]?.[key] ?? key;
	if (message && typeof message === "object") {
		const count = Number(params.count);
		message =
			message[pluralCategory(lang, count)] ??
			(count === 1 ? message.one : message.other) ??
			message.other;
	}
	return String(message).replace(/\{(\w+)\}/g, (match, name) => {
		if (!Object.hasOwn(params, name)) return match;
		const value = params[name];
		return typeof value === "number" ? formatNumber(value, lang) : String(value);
	});
}

// Current language (browser state)

let currentLanguage = DEFAULT_LANGUAGE;
const listeners = new Set();

/** The current UI language. */
export function getLanguage() {
	return currentLanguage;
}

/**
 * The message `key` in the current UI language.
 * @param {string} key
 * @param {Record<string, string | number>} [params]
 */
export function t(key, params) {
	return translate(currentLanguage, key, params);
}

/** A theme slug ("love") in the current language ("amor"). */
export function themeName(theme, lang = currentLanguage) {
	const key = `themeName.${theme}`;
	return MESSAGES[lang]?.[key] ?? MESSAGES.en[key] ?? theme;
}

function readSaved() {
	try {
		return localStorage.getItem(STORAGE_KEY);
	} catch {
		return null;
	}
}

/** Whether the visitor has picked a UI language themselves. */
export function hasSavedLanguage() {
	return normalizeLanguage(readSaved()) !== null;
}

/**
 * Set the language from storage and the browser, and mark up <html lang>.
 * Call once before rendering.
 * @param {string | null} [visit] language a link asked for: used for this visit,
 *   not saved
 * @returns {string} the language
 */
export function initLanguage(visit = null) {
	currentLanguage = normalizeLanguage(visit) || resolveLanguage(
		readSaved(),
		typeof navigator === "undefined"
			? []
			: navigator.languages?.length
				? navigator.languages
				: [navigator.language],
	);
	document.documentElement.lang = currentLanguage;
	return currentLanguage;
}

/**
 * Switch the UI language: save it, update <html lang>, translate the static
 * markup and tell the listeners (which re-render their dynamic text).
 * @param {string} lang
 */
export function setLanguage(lang) {
	const next = normalizeLanguage(lang) || DEFAULT_LANGUAGE;
	try {
		localStorage.setItem(STORAGE_KEY, next);
	} catch {
		// Storage unavailable: the choice lasts until the page closes.
	}
	if (next === currentLanguage) return;
	currentLanguage = next;
	document.documentElement.lang = next;
	applyTranslations();
	for (const listener of listeners) listener(next);
}

/**
 * Call `listener(lang)` after every language switch.
 * @param {(lang: string) => void} listener
 */
export function onLanguageChange(listener) {
	listeners.add(listener);
}

/**
 * Translate the static markup under `root`:
 *   data-i18n="key"            → textContent
 *   data-i18n-html="key"       → innerHTML (catalogue "…Html" keys only)
 *   data-i18n-label="key"      → aria-label
 *   data-i18n-placeholder="key"→ placeholder
 * @param {ParentNode} [root]
 */
export function applyTranslations(root = document) {
	for (const el of root.querySelectorAll("[data-i18n]")) {
		el.textContent = t(el.dataset.i18n);
	}
	for (const el of root.querySelectorAll("[data-i18n-html]")) {
		const key = el.dataset.i18nHtml;
		if (key.endsWith("Html")) el.innerHTML = t(key);
	}
	for (const el of root.querySelectorAll("[data-i18n-label]")) {
		el.setAttribute("aria-label", t(el.dataset.i18nLabel));
	}
	for (const el of root.querySelectorAll("[data-i18n-placeholder]")) {
		el.setAttribute("placeholder", t(el.dataset.i18nPlaceholder));
	}
}

/** Help page for the current language. */
export function helpPage(lang = currentLanguage) {
	return lang === "es" ? "help.es.html" : "help.html";
}

/**
 * Wire the "Language / Idioma" radios (name="uiLanguage") under `root`: they
 * show the current language and switch it when changed.
 * @param {ParentNode | null} root
 * @param {() => void} [beforeChange] runs before each switch
 */
export function bindLanguageRadios(root, beforeChange) {
	if (!root) return;
	const radios = [...root.querySelectorAll('input[name="uiLanguage"]')];
	const sync = () => {
		for (const radio of radios) radio.checked = radio.value === currentLanguage;
	};
	for (const radio of radios) {
		radio.addEventListener("change", () => {
			if (!radio.checked) return;
			beforeChange?.();
			setLanguage(radio.value);
		});
	}
	onLanguageChange(sync);
	sync();
}
