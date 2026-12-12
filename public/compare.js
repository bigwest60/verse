/**
 * The "Compare translations" panel: the current verse in every translation,
 * the one being read first, with per-translation "use" and "copy" actions and
 * an optional word-level "Show differences".
 *
 * app.js owns the verse and the chosen translation; this module owns the
 * panel. Verse text only ever reaches the page as text nodes.
 */
import { compareRows, diffBaseline, diffWords } from "./compare-logic.js";
import { getLanguage, t } from "./i18n.js";
import { localizedReference } from "./verse-logic.js";

function element(tag, className, text) {
	const el = document.createElement(tag);
	if (className) el.className = className;
	if (text !== undefined) el.textContent = text;
	return el;
}

/**
 * Copy `text`, falling back to execCommand where the Clipboard API is missing
 * or refused. The temporary field must sit inside the modal dialog: everything
 * outside it is inert and can't be selected.
 * @returns {Promise<boolean>}
 */
async function copyText(text, host) {
	try {
		await navigator.clipboard.writeText(text);
		return true;
	} catch {
		// Fall through to execCommand.
	}
	const focused = document.activeElement;
	const area = element("textarea", "visually-hidden");
	area.value = text;
	host.append(area);
	area.select();
	let copied = false;
	try {
		copied = document.execCommand("copy");
	} catch {
		// Reported to the visitor by the caller.
	}
	area.remove();
	focused?.focus();
	return copied;
}

/** The verse text, with the words that differ from `baseline` in <mark>. */
function textParagraph(row, baseline) {
	const p = element("p", "compare-text");
	p.lang = row.lang;
	if (!baseline) {
		p.textContent = row.text;
		return p;
	}
	for (const segment of diffWords(baseline, row.text)) {
		p.append(
			segment.different ? element("mark", "", segment.text) : segment.text,
		);
	}
	return p;
}

/**
 * @param {{
 *   dialog: HTMLDialogElement | null,
 *   button: HTMLButtonElement | null,
 *   open: (dialog: HTMLDialogElement) => void,
 *   getVersesData: () => { translations: object } | null,
 *   getVerse: () => object | null,
 *   getTranslation: () => string,
 *   setTranslation: (key: string) => void,
 *   toast: (message: string, type?: string) => void,
 * }} options
 * @returns {{ open: () => void, show: () => void }} `show` reveals the entry
 *   button once there is a verse to compare
 */
export function setupCompare(options) {
	const { dialog, button, getVersesData, getVerse, getTranslation, toast } =
		options;
	if (!dialog) return { open() {}, show() {} };
	const heading = dialog.querySelector("[data-compare-reference]");
	const list = dialog.querySelector("[data-compare-list]");
	const toggle = dialog.querySelector("[data-compare-diff]");
	const hint = dialog.querySelector("[data-compare-hint]");
	const notice = dialog.querySelector("[data-compare-notice]");
	// The visitor's choice, kept while the box is disabled for a verse.
	let showDiff = false;
	let rows = [];

	function actionButton(label, ariaLabel, onClick) {
		const el = element("button", "library-action", label);
		el.type = "button";
		el.setAttribute("aria-label", ariaLabel);
		el.addEventListener("click", onClick);
		return el;
	}

	async function copyRow(row) {
		const copied = await copyText(
			`${row.text} — ${row.reference} (${row.abbr})`,
			dialog,
		);
		toast(
			copied ? t("share.copied") : t("share.copyError"),
			copied ? "success" : "error",
		);
	}

	function rowItem(row, base, diffing) {
		const li = element("li", "compare-item");
		if (row.selected) li.setAttribute("aria-current", "true");

		const title = element("h3", "compare-name");
		const name = element("span", "compare-full", row.name);
		name.lang = row.lang;
		title.append(element("span", "compare-abbr", row.abbr), " ", name);
		if (row.selected) {
			title.append(" ", element("span", "panel-badge", t("compare.selected")));
		}
		const reference = element("p", "compare-reference", row.reference);
		reference.lang = row.lang;
		li.append(title, reference);

		if (row.text) {
			const marked = diffing && !row.selected && row.lang === base.lang;
			li.append(textParagraph(row, marked ? base.text : null));
			if (diffing && row.lang !== base.lang) {
				li.append(element("p", "compare-note", t("compare.diffEnglishOnly")));
			}
		} else {
			li.append(
				element(
					"p",
					"compare-missing",
					t("compare.unavailable", { abbr: row.abbr }),
				),
			);
		}

		const use = actionButton(
			t("compare.use"),
			t("compare.useAria", { abbr: row.abbr }),
			() => {
				dialog.close();
				options.setTranslation(row.key);
			},
		);
		use.disabled = row.selected;
		const copy = actionButton(
			t("compare.copy"),
			t("compare.copyAria", { abbr: row.abbr }),
			() => copyRow(row),
		);
		copy.disabled = !row.text;
		const actions = element("div", "compare-actions");
		actions.append(use, copy);
		li.append(actions);
		return li;
	}

	function renderRows() {
		const { base, reason } = diffBaseline(rows);
		const diffing = showDiff && Boolean(base);
		toggle.disabled = !base;
		toggle.checked = diffing;
		if (reason === "language") {
			hint.textContent = t("compare.diffNeedsEnglish");
		} else if (reason === "missing") {
			const { abbr } = rows.find((row) => row.selected);
			hint.textContent = t("compare.diffNoBase", { abbr });
		} else {
			hint.textContent = diffing
				? t("compare.diffHint", { abbr: base.abbr })
				: "";
		}
		list.replaceChildren(...rows.map((row) => rowItem(row, base, diffing)));
	}

	function open() {
		const data = getVersesData();
		const verse = getVerse();
		if (!data || !verse) return;
		rows = compareRows(verse, data.translations, getTranslation());
		const lang = getLanguage();
		heading.textContent = localizedReference(verse, lang);
		heading.lang = lang;
		// Publisher notices (NIV) belong wherever their text is displayed.
		notice.textContent = rows
			.filter((row) => row.text && row.notice)
			.map((row) => row.notice)
			.join(" ");
		notice.hidden = !notice.textContent;
		renderRows();
		options.open(dialog);
		list.scrollTop = 0;
	}

	button?.addEventListener("click", open);
	toggle.addEventListener("change", () => {
		showDiff = toggle.checked;
		renderRows();
	});
	// Back/Forward changes the verse under the panel; don't leave it stale.
	window.addEventListener("popstate", () => {
		if (dialog.open) dialog.close();
	});

	return {
		open,
		show() {
			if (button) button.hidden = false;
		},
	};
}
