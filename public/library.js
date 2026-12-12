/**
 * The Library panel (the bookmark button in the header): tabs for
 * Favorites, History and Search, plus backup export/import.
 *
 * app.js owns the data and the verse rows; this module owns the tabs, the
 * history and search lists and the backup flow. Verse text and anything read
 * from a backup file only ever reach the page as text nodes.
 */
import {
	backupFileName,
	createBackup,
	describeAdded,
	MAX_BACKUP_BYTES,
	mergeBackup,
	parseBackup,
} from "./favorites-io.js";
import {
	dateKey,
	dayHeading,
	groupViewsByDate,
	streakLength,
} from "./history.js";
import {
	buildSearchIndex,
	highlightSegments,
	searchVerses,
	trimToFirstMatch,
} from "./search.js";

const SEARCH_DELAY_MS = 120;

/**
 * Show an inline yes/no question in `container` and resolve with the answer.
 * @param {HTMLElement} container
 * @param {{ message: string, confirm: string, danger?: boolean }} options
 * @returns {Promise<boolean>}
 */
function confirmInline(container, { message, confirm, danger = false }) {
	return new Promise((resolve) => {
		container.textContent = "";
		const text = document.createElement("p");
		text.textContent = message;
		const yes = document.createElement("button");
		yes.type = "button";
		yes.className = danger
			? "library-action library-danger"
			: "library-action library-primary";
		yes.textContent = confirm;
		const no = document.createElement("button");
		no.type = "button";
		no.className = "library-action";
		no.textContent = "Cancel";
		const buttons = document.createElement("div");
		buttons.className = "library-confirm-buttons";
		buttons.append(yes, no);
		container.append(text, buttons);
		container.setAttribute("role", "group");
		container.setAttribute("aria-label", message);
		container.hidden = false;
		const done = (answer) => {
			container.hidden = true;
			container.textContent = "";
			resolve(answer);
		};
		yes.addEventListener("click", () => done(true));
		no.addEventListener("click", () => done(false));
		// A destructive question starts on Cancel.
		(danger ? no : yes).focus();
	});
}

/**
 * @param {{
 *   dialog: HTMLDialogElement | null,
 *   open: (dialog: HTMLDialogElement, focus?: HTMLElement | null) => void,
 *   getVersesData: () => { verses: object[], translations: object, defaultTranslation?: string } | null,
 *   getTranslation: () => string,
 *   verseListItem: (verse: object, onChoose: (index: number) => void) => HTMLLIElement,
 *   choose: (index: number) => void,
 *   renderFavorites: () => void,
 *   getData: () => { favorites: string[], memorized: string[],
 *     history: { days: string[], views: { id: string, date: string }[] } },
 *   setData: (data: ReturnType<typeof getData>) => void,
 *   clearHistory: () => void,
 *   toast: (message: string, type?: string, duration?: number) => void,
 * }} options
 * @returns {{ open: (tab?: string) => void, refresh: () => void }}
 */
export function setupLibrary(options) {
	const { dialog, open, getVersesData, getTranslation, verseListItem, choose } =
		options;
	if (!dialog) return { open() {}, refresh() {} };
	const tabs = [...dialog.querySelectorAll('[role="tab"]')];
	const panels = Object.fromEntries(
		tabs.map((tab) => [
			tab.dataset.tab,
			document.getElementById(tab.getAttribute("aria-controls")),
		]),
	);
	const searchInput = document.getElementById("searchInput");
	const searchStatus = document.getElementById("searchStatus");
	const searchResults = document.getElementById("searchResults");
	const historyList = document.getElementById("historyList");
	const historyEmpty = document.getElementById("historyEmpty");
	const historySummary = document.getElementById("historySummary");
	const clearBtn = dialog.querySelector("[data-history-clear]");
	const fileInput = dialog.querySelector("[data-library-file]");
	let current = "favorites";

	// Tabs

	function selectTab(name, { focusTab = false } = {}) {
		current = panels[name] ? name : "favorites";
		for (const tab of tabs) {
			const on = tab.dataset.tab === current;
			tab.setAttribute("aria-selected", String(on));
			tab.tabIndex = on ? 0 : -1;
			panels[tab.dataset.tab].hidden = !on;
			if (on && focusTab) tab.focus();
		}
		render();
	}

	function render() {
		if (current === "favorites") options.renderFavorites();
		else if (current === "history") renderHistory();
		else if (current === "search") runSearch();
	}

	for (const tab of tabs) {
		tab.addEventListener("click", () => selectTab(tab.dataset.tab));
		tab.addEventListener("keydown", (event) => {
			const i = tabs.indexOf(tab);
			const next = {
				ArrowRight: tabs[(i + 1) % tabs.length],
				ArrowLeft: tabs[(i - 1 + tabs.length) % tabs.length],
				Home: tabs[0],
				End: tabs[tabs.length - 1],
			}[event.key];
			if (!next) return;
			event.preventDefault();
			selectTab(next.dataset.tab, { focusTab: true });
		});
	}

	// History

	function renderHistory() {
		const data = getVersesData();
		if (!data) return;
		const { history } = options.getData();
		const byId = new Map(data.verses.map((v) => [v.id, v]));
		const views = history.views.filter((v) => byId.has(v.id));
		const today = dateKey(new Date());
		const streak = streakLength(history.days, today);
		const days = history.days.length;
		historySummary.textContent = days
			? `${days} ${days === 1 ? "day" : "days"} read${streak >= 2 ? ` · ${streak}-day streak` : ""}`
			: "";
		historyEmpty.hidden = views.length > 0;
		historyList.hidden = views.length === 0;
		clearBtn.disabled = views.length === 0 && days === 0;
		historyList.textContent = "";
		for (const group of groupViewsByDate(views)) {
			const section = document.createElement("section");
			section.className = "history-group";
			const heading = document.createElement("h3");
			heading.className = "history-day";
			heading.textContent = dayHeading(group.date, today);
			const list = document.createElement("ul");
			list.className = "panel-list";
			for (const view of group.views) {
				list.append(verseListItem(byId.get(view.id), choose));
			}
			section.append(heading, list);
			historyList.append(section);
		}
		historyList.scrollTop = 0;
	}

	clearBtn?.addEventListener("click", async () => {
		const ok = await confirmInline(
			panels.history.querySelector("[data-library-confirm]"),
			{
				message:
					"Clear your reading history and streak? Favorites and memorized verses are kept.",
				confirm: "Clear history",
				danger: true,
			},
		);
		if (ok) {
			options.clearHistory();
			renderHistory();
			options.toast("History cleared");
		}
		clearBtn.focus();
	});

	// Search

	const indexes = new Map();
	function searchIndex() {
		const data = getVersesData();
		const translation = getTranslation();
		if (!indexes.has(translation)) {
			indexes.set(
				translation,
				buildSearchIndex(data.verses, translation, {
					fallback: data.defaultTranslation || "web",
					lang: data.translations?.[translation]?.lang || "en",
				}),
			);
		}
		return indexes.get(translation);
	}

	function runSearch() {
		if (!getVersesData()) return;
		const query = searchInput.value;
		searchResults.textContent = "";
		if (!query.trim()) {
			searchStatus.textContent =
				'Search all 365 verses by words, or by reference like "ps 23".';
			return;
		}
		const { results, terms } = searchVerses(searchIndex(), query);
		searchStatus.textContent = results.length
			? `${results.length} ${results.length === 1 ? "verse" : "verses"}`
			: "No verses found";
		const fragment = document.createDocumentFragment();
		for (const result of results) {
			const li = verseListItem(result.verse, choose);
			const preview = li.querySelector(".panel-preview");
			if (preview) {
				const text = preview.textContent;
				preview.classList.add("panel-preview-full");
				preview.textContent = "";
				for (const seg of trimToFirstMatch(highlightSegments(text, terms))) {
					if (seg.match) {
						const mark = document.createElement("mark");
						mark.textContent = seg.text;
						preview.append(mark);
					} else {
						preview.append(seg.text);
					}
				}
			}
			fragment.append(li);
		}
		searchResults.append(fragment);
		searchResults.scrollTop = 0;
	}

	let searchTimer = 0;
	searchInput?.addEventListener("input", () => {
		clearTimeout(searchTimer);
		searchTimer = setTimeout(runSearch, SEARCH_DELAY_MS);
	});
	searchInput?.addEventListener("keydown", (event) => {
		// Enter jumps to the first result.
		if (event.key === "Enter") {
			event.preventDefault();
			clearTimeout(searchTimer);
			runSearch();
			searchResults.querySelector(".panel-item")?.focus();
		}
	});

	// Backup

	async function exportBackup() {
		const now = new Date();
		const name = backupFileName(now);
		const json = JSON.stringify(createBackup(options.getData(), now), null, 2);
		const file = new File([json], name, { type: "application/json" });
		const touch = window.matchMedia?.("(pointer: coarse)").matches;
		if (touch && navigator.canShare?.({ files: [file] })) {
			try {
				await navigator.share({ files: [file], title: "Daily Verse backup" });
				return;
			} catch (error) {
				if (error.name === "AbortError") return;
				// Fall through to a download.
			}
		}
		const url = URL.createObjectURL(file);
		const a = document.createElement("a");
		a.href = url;
		a.download = name;
		document.body.append(a);
		a.click();
		a.remove();
		setTimeout(() => URL.revokeObjectURL(url), 1000);
		options.toast(`Saved ${name}`, "success");
	}

	async function importFile(file) {
		const data = getVersesData();
		if (!file || !data) return;
		if (file.size > MAX_BACKUP_BYTES) {
			options.toast(
				"That file is too large to be a Daily Verse backup.",
				"error",
				5000,
			);
			return;
		}
		let text;
		try {
			text = await file.text();
		} catch {
			options.toast("Could not read that file.", "error");
			return;
		}
		const parsed = parseBackup(
			text,
			data.verses.map((v) => v.id),
		);
		if (!parsed.ok) {
			options.toast(parsed.error, "error", 5000);
			return;
		}
		const merged = mergeBackup(options.getData(), parsed.data);
		const summary = describeAdded(merged.added);
		const skipped = parsed.ignored
			? ` ${parsed.ignored} unknown ${parsed.ignored === 1 ? "entry was" : "entries were"} skipped.`
			: "";
		if (!summary) {
			options.toast(
				`Nothing new to import: you already have everything in that backup.${skipped}`,
				"",
				5000,
			);
			return;
		}
		const ok = await confirmInline(
			panels.favorites.querySelector("[data-library-confirm]"),
			{
				message: `This backup adds ${summary}. Nothing you have now is removed.`,
				confirm: "Import",
			},
		);
		dialog.querySelector("[data-library-import]")?.focus();
		if (!ok) return;
		options.setData(merged.data);
		render();
		options.toast(`Imported ${summary}.${skipped}`, "success", 5000);
	}

	dialog
		.querySelector("[data-library-export]")
		?.addEventListener("click", () => {
			exportBackup().catch(() => options.toast("Could not export.", "error"));
		});
	dialog
		.querySelector("[data-library-import]")
		?.addEventListener("click", () => {
			fileInput.value = "";
			fileInput.click();
		});
	fileInput?.addEventListener("change", () => importFile(fileInput.files?.[0]));

	return {
		/** Open the Library on a tab ("favorites", "history" or "search"). */
		open(tab = current) {
			for (const box of dialog.querySelectorAll("[data-library-confirm]")) {
				box.hidden = true;
				box.textContent = "";
			}
			selectTab(tab);
			const focus =
				current === "search"
					? searchInput
					: tabs.find((t) => t.dataset.tab === current);
			open(dialog, focus);
			if (current === "search") searchInput.select();
		},
		/** Re-render the open tab (data changed elsewhere). */
		refresh() {
			if (dialog.open) render();
		},
	};
}
