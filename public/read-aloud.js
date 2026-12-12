/**
 * Read aloud: speaks the verse, then its reference, with the browser's
 * speech synthesis. No dependencies beyond `window.speechSynthesis`.
 */
import { t } from "./i18n.js";
import { spokenReference } from "./verse-logic.js";

const normalizeLang = (lang) =>
	String(lang || "")
		.replace("_", "-")
		.toLowerCase();

/**
 * Best installed voice for a language ("en" matches "en-US", "en_GB", ...).
 * An exact match wins, then the system's default voice, then the first one.
 * @param {{ lang: string, default?: boolean }[]} voices
 * @param {string} [lang]
 * @returns {object | null}
 */
export function pickVoice(voices, lang = "en") {
	const wanted = normalizeLang(lang) || "en";
	const base = wanted.split("-")[0];
	const matches = (voices || []).filter((v) => {
		const l = normalizeLang(v.lang);
		return l === wanted || l.split("-")[0] === base;
	});
	return (
		matches.find((v) => normalizeLang(v.lang) === wanted) ||
		matches.find((v) => v.default) ||
		matches[0] ||
		null
	);
}

/** Whether this browser can speak at all. */
export function isReadAloudSupported(win = window) {
	return Boolean(win.speechSynthesis && win.SpeechSynthesisUtterance);
}

/**
 * Wire up the speaker button.
 * @param {object} options
 * @param {HTMLButtonElement | null} options.button
 * @param {() => ({ text: string, reference: string, lang?: string } | null)} options.getSpeech
 *   what to say right now; `lang` is the translation's language (default "en")
 * @returns {{ toggle: () => void, stop: () => void, supported: boolean }}
 */
export function setupReadAloud({ button, getSpeech }) {
	const supported = Boolean(button) && isReadAloudSupported();
	if (!supported) {
		// No speech engine: don't offer a button that can't work.
		if (button) button.hidden = true;
		return { toggle() {}, stop() {}, supported: false };
	}

	const synth = window.speechSynthesis;
	let speaking = false;
	// Cancelling fires `end`/`error` on the old utterances, possibly after a new
	// reading has started; each reading owns a token so stale events are ignored.
	let token = 0;
	// Chrome fills the voice list asynchronously: it's empty on first load and
	// `voiceschanged` fires once it's ready. Re-read it then, and again when
	// speaking, so the first press still gets the right voice.
	let voices = synth.getVoices();
	synth.addEventListener?.("voiceschanged", () => {
		voices = synth.getVoices();
	});

	function setSpeaking(value) {
		speaking = value;
		button.setAttribute("aria-pressed", String(value));
		button.setAttribute(
			"aria-label",
			value ? t("action.stopReading") : t("action.readAloud"),
		);
	}

	function stop() {
		token++;
		if (speaking || synth.speaking || synth.pending) synth.cancel();
		setSpeaking(false);
	}

	function start() {
		const speech = getSpeech();
		if (!speech?.text) return;
		synth.cancel();
		const mine = ++token;
		const lang = speech.lang || "en";
		if (voices.length === 0) voices = synth.getVoices();
		const voice = pickVoice(voices, lang);

		// The reference is in the text's language, so it is worded and spoken in it.
		const parts = [speech.text, spokenReference(speech.reference, lang)].filter(
			Boolean,
		);
		parts.forEach((part, i) => {
			const utterance = new window.SpeechSynthesisUtterance(part);
			utterance.lang = voice?.lang || lang;
			if (voice) utterance.voice = voice;
			const finish = () => {
				if (mine === token && i === parts.length - 1) setSpeaking(false);
			};
			utterance.onend = finish;
			utterance.onerror = finish;
			synth.speak(utterance);
		});
		setSpeaking(true);
	}

	function toggle() {
		if (speaking) stop();
		else start();
	}

	button.hidden = false;
	setSpeaking(false);
	button.addEventListener("click", toggle);
	// Don't keep talking in a hidden tab or after leaving the page.
	document.addEventListener("visibilitychange", () => {
		if (document.hidden) stop();
	});
	window.addEventListener("pagehide", stop);

	return { toggle, stop, supported: true };
}
