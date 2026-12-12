/**
 * Memorize mode: hide more and more words of a verse, tap a hidden word to
 * peek at it, then type the verse from memory and see which words were off.
 *
 * The pure helpers (tokenize, hiddenWords, checkAttempt, ...) are unit-tested;
 * setupMemorize wires the <dialog id="memorizeDialog"> in index.html. All verse
 * text goes into the page as text nodes, never as HTML.
 */
import { getLanguage, t } from "./i18n.js";

/** Share of words hidden at each level, in percent. */
export const LEVELS = [0, 25, 50, 75, 100];

// A word: letters, marks and digits, with inner apostrophes or hyphens
// ("doesn’t", "well-pleased"). Everything else (spaces, punctuation, dashes)
// stays visible between words.
const WORD_RE = /[\p{L}\p{M}\p{N}]+(?:['’-][\p{L}\p{M}\p{N}]+)*/gu;

/**
 * Split text into words and the separators between them.
 * @param {string} text
 * @returns {{ text: string, word: boolean }[]}
 */
export function tokenize(text) {
	const tokens = [];
	let last = 0;
	for (const match of (text || "").matchAll(WORD_RE)) {
		if (match.index > last) {
			tokens.push({ text: text.slice(last, match.index), word: false });
		}
		tokens.push({ text: match[0], word: true });
		last = match.index + match[0].length;
	}
	if (last < (text || "").length)
		tokens.push({ text: text.slice(last), word: false });
	return tokens;
}

/** 32-bit FNV-1a hash of a string. */
export function hashString(s) {
	let h = 0x811c9dc5;
	for (let i = 0; i < s.length; i++) {
		h ^= s.charCodeAt(i);
		h = Math.imul(h, 0x01000193) >>> 0;
	}
	return h;
}

/**
 * Indices of the words hidden at `level` percent. The order words disappear
 * in is a fixed shuffle seeded by `seed` (the verse id and translation), so
 * the same verse always hides the same words, and each level hides every word
 * the level below it hid, plus more.
 * @param {number} wordCount
 * @param {number} level 0–100
 * @param {string} seed
 * @returns {Set<number>}
 */
export function hiddenWords(wordCount, level, seed) {
	const order = Array.from({ length: wordCount }, (_, i) => i).sort(
		(a, b) => hashString(`${seed}:${a}`) - hashString(`${seed}:${b}`) || a - b,
	);
	const count = Math.round(
		(wordCount * Math.max(0, Math.min(100, level))) / 100,
	);
	return new Set(order.slice(0, count));
}

/**
 * A word reduced for comparison: lower case, no punctuation (so "doesn’t",
 * "doesn't" and "doesnt" agree), and with accents removed when
 * `ignoreAccents` is on ("á" = "a", "ñ" = "n").
 * @param {string} word
 * @param {{ ignoreAccents?: boolean }} [options]
 * @returns {string}
 */
export function normalizeWord(word, { ignoreAccents = true } = {}) {
	let s = (word || "").normalize("NFD");
	if (ignoreAccents) s = s.replace(/\p{M}/gu, "");
	return s
		.normalize("NFC")
		.toLocaleLowerCase()
		.replace(/[^\p{L}\p{M}\p{N}]/gu, "");
}

/**
 * The words of a text as typed or shown (punctuation dropped), each with its
 * comparison form.
 * @param {string} text
 * @param {{ ignoreAccents?: boolean }} [options]
 * @returns {{ text: string, key: string }[]}
 */
export function comparableWords(text, options) {
	return tokenize(text)
		.filter((t) => t.word)
		.map((t) => ({ text: t.text, key: normalizeWord(t.text, options) }))
		.filter((w) => w.key);
}

/**
 * Compare what was typed with the verse, word by word, ignoring case,
 * punctuation and spacing (and accents, by default). Words are aligned with a
 * longest-common-subsequence diff, so one missing or extra word does not mark
 * everything after it wrong.
 * @param {string} expected the verse text
 * @param {string} typed what the visitor typed
 * @param {{ ignoreAccents?: boolean }} [options]
 * @returns {{
 *   words: { text: string, status: "ok" | "wrong" | "missing", typed?: string }[],
 *   extra: string[], correct: number, total: number, perfect: boolean }}
 *   `words` follows the verse; `extra` lists typed words that match nothing.
 */
export function checkAttempt(expected, typed, options) {
	const a = comparableWords(expected, options);
	const b = comparableWords(typed, options);
	const n = a.length;
	const m = b.length;
	// lcs[i][j]: LCS length of a[i..] and b[j..].
	const lcs = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
	for (let i = n - 1; i >= 0; i--) {
		for (let j = m - 1; j >= 0; j--) {
			lcs[i][j] =
				a[i].key === b[j].key
					? lcs[i + 1][j + 1] + 1
					: Math.max(lcs[i + 1][j], lcs[i][j + 1]);
		}
	}

	const words = [];
	const extra = [];
	let pendingA = [];
	let pendingB = [];
	// Between two matches, pair leftover verse words with leftover typed words
	// as "wrong"; whatever is left over is missing (verse) or extra (typed).
	const flush = () => {
		pendingA.forEach((w, k) => {
			if (k < pendingB.length) {
				words.push({ text: w.text, status: "wrong", typed: pendingB[k].text });
			} else {
				words.push({ text: w.text, status: "missing" });
			}
		});
		for (const w of pendingB.slice(pendingA.length)) extra.push(w.text);
		pendingA = [];
		pendingB = [];
	};
	let i = 0;
	let j = 0;
	while (i < n || j < m) {
		if (i < n && j < m && a[i].key === b[j].key) {
			flush();
			words.push({ text: a[i].text, status: "ok" });
			i++;
			j++;
		} else if (j < m && (i >= n || lcs[i][j + 1] >= lcs[i + 1][j])) {
			pendingB.push(b[j++]);
		} else {
			pendingA.push(a[i++]);
		}
	}
	flush();
	const correct = words.filter((w) => w.status === "ok").length;
	return {
		words,
		extra,
		correct,
		total: n,
		perfect: correct === n && extra.length === 0 && n > 0,
	};
}

/**
 * Hint for a hidden word: its first letter, then a dot for each other letter.
 * @param {string} word
 * @returns {string}
 */
export function wordHint(word) {
	const chars = [...word];
	return chars[0] + "·".repeat(Math.max(0, chars.length - 1));
}

// UI

/**
 * Wire up the memorize dialog.
 * @param {{
 *   dialog: HTMLDialogElement | null,
 *   button: HTMLElement | null,
 *   open: (dialog: HTMLDialogElement, focus?: HTMLElement | null) => void,
 *   getVerse: () => { id: string, text: string, reference: string,
 *     translation: string, lang: string } | null,
 *   isMemorized: (id: string) => boolean,
 *   setMemorized: (id: string, value: boolean) => void,
 * }} options
 * @returns {{ open: () => void }}
 */
export function setupMemorize({
	dialog,
	button,
	open,
	getVerse,
	isMemorized,
	setMemorized,
}) {
	if (!dialog) return { open() {} };
	const $ = (sel) => dialog.querySelector(sel);
	const refEl = $("[data-mem-reference]");
	const textEl = $("[data-mem-text]");
	const levelInputs = dialog.querySelectorAll('input[name="memLevel"]');
	const hintsInput = $("[data-mem-hints]");
	const typeInput = $("[data-mem-input]");
	const accentsInput = $("[data-mem-accents]");
	const checkBtn = $("[data-mem-check]");
	const resultEl = $("[data-mem-result]");
	const markBtn = $("[data-mem-mark]");
	const revealAllBtn = $("[data-mem-reveal-all]");

	let verse = null;
	let resultLanguage = null;
	let level = 0;
	let revealed = new Set();

	function renderText() {
		const tokens = tokenize(verse.text);
		const wordCount = tokens.filter((t) => t.word).length;
		const hidden = hiddenWords(
			wordCount,
			level,
			`${verse.id}:${verse.translation}`,
		);
		const hints = hintsInput?.checked;
		textEl.textContent = "";
		textEl.lang = verse.lang;
		let w = 0;
		let hiddenNumber = 0;
		for (const token of tokens) {
			if (!token.word) {
				textEl.append(token.text);
				continue;
			}
			const index = w++;
			if (!hidden.has(index) || revealed.has(index)) {
				const span = document.createElement("span");
				span.className = revealed.has(index)
					? "mem-word mem-revealed"
					: "mem-word";
				span.textContent = token.text;
				textEl.append(span);
				continue;
			}
			hiddenNumber++;
			const b = document.createElement("button");
			b.type = "button";
			b.className = "mem-word mem-hidden";
			b.dataset.index = String(index);
			b.setAttribute(
				"aria-label",
				hints
					? t("memorize.hiddenWordHint", {
							n: hiddenNumber,
							letter: [...token.text][0],
						})
					: t("memorize.hiddenWord", { n: hiddenNumber }),
			);
			// Keep the blank about as wide as the word so the line shape holds.
			b.textContent = hints
				? wordHint(token.text)
				: " ".repeat([...token.text].length);
			textEl.append(b);
		}
		if (revealAllBtn) revealAllBtn.hidden = hiddenNumber === 0;
	}

	function setLevel(value) {
		level = value;
		revealed = new Set();
		for (const input of levelInputs)
			input.checked = Number(input.value) === level;
		renderText();
	}

	function renderMark() {
		if (!markBtn || !verse) return;
		const on = isMemorized(verse.id);
		markBtn.setAttribute("aria-pressed", String(on));
		markBtn.textContent = on ? t("memorize.isMemorized") : t("memorize.mark");
	}

	function renderResult(result) {
		resultEl.textContent = "";
		const summary = document.createElement("p");
		summary.className = "mem-summary";
		summary.textContent = result.perfect
			? t("memorize.perfect", { count: result.total })
			: t("memorize.score", { correct: result.correct, count: result.total });
		resultEl.append(summary);
		if (result.perfect) return;
		const line = document.createElement("p");
		line.className = "mem-diff";
		line.lang = verse.lang;
		result.words.forEach((word, k) => {
			if (k > 0) line.append(" ");
			const span = document.createElement(
				word.status === "ok" ? "span" : "mark",
			);
			span.className = `mem-${word.status}`;
			span.textContent = word.text;
			if (word.status === "wrong") {
				span.title = t("memorize.youTypedTitle", { word: word.typed });
				const sr = document.createElement("span");
				sr.className = "visually-hidden";
				sr.textContent = t("memorize.youTyped", { word: word.typed });
				span.append(sr);
			} else if (word.status === "missing") {
				const sr = document.createElement("span");
				sr.className = "visually-hidden";
				sr.textContent = t("memorize.missing");
				span.append(sr);
			}
			line.append(span);
		});
		resultEl.append(line);
		if (result.extra.length) {
			const extra = document.createElement("p");
			extra.className = "mem-extra";
			extra.textContent = t("memorize.extra", {
				words: result.extra.join(", "),
			});
			resultEl.append(extra);
		}
	}

	function check() {
		if (!verse) return;
		const typed = typeInput.value;
		if (!typed.trim()) {
			resultEl.textContent = t("memorize.typeFirst");
			return;
		}
		renderResult(
			checkAttempt(verse.text, typed, {
				ignoreAccents: accentsInput?.checked !== false,
			}),
		);
		resultEl.scrollIntoView?.({ block: "nearest" });
	}

	textEl.addEventListener("click", (event) => {
		const target = event.target.closest?.(".mem-hidden");
		if (!target) return;
		const index = Number(target.dataset.index);
		revealed.add(index);
		renderText();
		// Keep keyboard focus moving forward: the next hidden word, if any.
		const next = [...textEl.querySelectorAll(".mem-hidden")].find(
			(b) => Number(b.dataset.index) > index,
		);
		(next || textEl.querySelector(".mem-hidden") || levelInputs[0])?.focus();
	});
	for (const input of levelInputs) {
		input.addEventListener("change", () => {
			if (input.checked) setLevel(Number(input.value));
		});
	}
	hintsInput?.addEventListener("change", renderText);
	revealAllBtn?.addEventListener("click", () => {
		revealed = new Set(
			[...textEl.querySelectorAll(".mem-hidden")].map((b) =>
				Number(b.dataset.index),
			),
		);
		renderText();
		levelInputs[0]?.focus();
	});
	checkBtn?.addEventListener("click", check);
	typeInput?.addEventListener("keydown", (event) => {
		// Ctrl/Cmd+Enter checks; plain Enter adds a line like any text box.
		if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
			event.preventDefault();
			check();
		}
	});
	markBtn?.addEventListener("click", () => {
		if (!verse) return;
		setMemorized(verse.id, !isMemorized(verse.id));
		renderMark();
	});

	function openMemorize() {
		const next = getVerse();
		if (!next) return;
		const sameVerse =
			verse && verse.id === next.id && verse.translation === next.translation;
		verse = next;
		refEl.textContent = verse.reference;
		if (!sameVerse) {
			typeInput.value = "";
			resultEl.textContent = "";
			setLevel(0);
		} else {
			// A result checked before a language switch would read in the old one.
			if (resultLanguage !== getLanguage()) resultEl.textContent = "";
			renderText();
		}
		resultLanguage = getLanguage();
		typeInput.lang = verse.lang;
		renderMark();
		open(dialog, dialog.querySelector('input[name="memLevel"]:checked'));
	}

	button?.addEventListener("click", openMemorize);
	return { open: openMemorize };
}
