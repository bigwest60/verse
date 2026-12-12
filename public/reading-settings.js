/**
 * Reading settings: text size, line spacing and font for the verse text.
 *
 * The choices live in `localStorage.readingSettings` as JSON and show up as
 * data-* attributes on <html>; styles.css turns those into CSS custom
 * properties on `.verse-text`. A tiny inline script in index.html sets the same
 * attributes before first paint, so keep STORAGE_KEY, the attribute names and
 * the allowed values there in step with this file.
 */

export const STORAGE_KEY = "readingSettings";

export const OPTIONS = {
	size: ["s", "m", "l", "xl"],
	spacing: ["normal", "relaxed"],
	font: ["serif", "sans"],
};

export const DEFAULTS = { size: "m", spacing: "normal", font: "serif" };

/**
 * Settings from a stored JSON string. Anything missing, corrupt or not an
 * allowed value falls back to its default, field by field.
 * @param {string | null | undefined} raw
 * @returns {{ size: string, spacing: string, font: string }}
 */
export function parseReadingSettings(raw) {
	let data = null;
	try {
		data = JSON.parse(raw);
	} catch {
		// Corrupt or absent: use the defaults.
	}
	if (!data || typeof data !== "object" || Array.isArray(data)) {
		return { ...DEFAULTS };
	}
	const settings = {};
	for (const key of Object.keys(DEFAULTS)) {
		settings[key] = OPTIONS[key].includes(data[key]) ? data[key] : DEFAULTS[key];
	}
	return settings;
}

/**
 * Show the settings on the page.
 * @param {{ size: string, spacing: string, font: string }} settings
 * @param {HTMLElement} [root]
 */
export function applyReadingSettings(settings, root = document.documentElement) {
	root.dataset.textSize = settings.size;
	root.dataset.lineSpacing = settings.spacing;
	root.dataset.readingFont = settings.font;
}

function loadSettings() {
	try {
		return parseReadingSettings(localStorage.getItem(STORAGE_KEY));
	} catch {
		return { ...DEFAULTS };
	}
}

function saveSettings(settings) {
	try {
		localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
	} catch {
		// Storage unavailable: the choice applies until the page closes.
	}
}

/**
 * Wire up the settings dialog: radio groups named size / spacing / font
 * apply (and save) as soon as they change.
 * @param {{ dialog: HTMLDialogElement | null, button: HTMLElement | null,
 *   open: (dialog: HTMLDialogElement) => void }} options
 *   `open` shows the dialog the way the other panels are shown.
 */
export function setupReadingSettings({ dialog, button, open }) {
	let settings = loadSettings();
	applyReadingSettings(settings);
	if (!dialog || !button) return;

	// Only this module's groups (the dialog also holds the language radios).
	const radios = () =>
		[...dialog.querySelectorAll('input[type="radio"]')].filter(
			(radio) => radio.name in DEFAULTS,
		);
	function sync() {
		for (const radio of radios()) {
			radio.checked = settings[radio.name] === radio.value;
		}
	}

	for (const radio of radios()) {
		radio.addEventListener("change", () => {
			if (!radio.checked || !(radio.name in DEFAULTS)) return;
			settings = { ...settings, [radio.name]: radio.value };
			applyReadingSettings(settings);
			saveSettings(settings);
		});
	}
	dialog.querySelector("[data-settings-reset]")?.addEventListener("click", () => {
		settings = { ...DEFAULTS };
		applyReadingSettings(settings);
		saveSettings(settings);
		sync();
	});
	button.addEventListener("click", () => {
		sync();
		open(dialog);
	});
}
