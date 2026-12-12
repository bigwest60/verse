import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
	DEFAULT_LANGUAGE,
	formatDate,
	formatList,
	formatNumber,
	helpPage,
	initLanguage,
	LANGUAGES,
	localeFor,
	MESSAGES,
	normalizeLanguage,
	resolveLanguage,
	themeName,
	translate,
} from "../public/i18n.js";

/** Every key of a catalogue, plural forms included ("count.verses.one"). */
function flatKeys(catalogue) {
	const keys = [];
	for (const [key, value] of Object.entries(catalogue)) {
		if (value && typeof value === "object") {
			for (const form of Object.keys(value)) keys.push(`${key}.${form}`);
		} else {
			keys.push(key);
		}
	}
	return keys.sort();
}

const placeholders = (message) =>
	[...String(message).matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

describe("message catalogue", () => {
	it("has the same keys (and plural forms) in every language", () => {
		const en = flatKeys(MESSAGES.en);
		for (const lang of LANGUAGES) {
			const keys = flatKeys(MESSAGES[lang]);
			expect(
				keys.filter((k) => !en.includes(k)),
				`${lang}: keys not in en`,
			).toEqual([]);
			expect(
				en.filter((k) => !keys.includes(k)),
				`${lang}: keys missing`,
			).toEqual([]);
		}
	});

	it("uses the same placeholders in every language", () => {
		for (const [key, value] of Object.entries(MESSAGES.en)) {
			for (const lang of LANGUAGES) {
				const other = MESSAGES[lang][key];
				if (value && typeof value === "object") {
					for (const form of Object.keys(value)) {
						expect(placeholders(other[form]), `${lang} ${key}.${form}`).toEqual(
							placeholders(value[form]),
						);
					}
				} else {
					expect(placeholders(other), `${lang} ${key}`).toEqual(
						placeholders(value),
					);
				}
			}
		}
	});

	it("has no empty messages, and plurals always have one and other", () => {
		for (const lang of LANGUAGES) {
			for (const [key, value] of Object.entries(MESSAGES[lang])) {
				if (value && typeof value === "object") {
					expect(Object.keys(value).sort(), `${lang} ${key}`).toEqual([
						"one",
						"other",
					]);
					for (const form of Object.values(value)) expect(form).toMatch(/\S/);
				} else {
					expect(value, `${lang} ${key}`).toMatch(/\S/);
				}
			}
		}
	});

	it("only *Html keys contain markup, and only <kbd>", () => {
		for (const lang of LANGUAGES) {
			for (const [key, value] of Object.entries(MESSAGES[lang])) {
				const text = JSON.stringify(value);
				if (key.endsWith("Html")) {
					expect(text.replace(/<\/?kbd>/g, "")).not.toMatch(/[<>]/);
				} else {
					expect(text, `${lang} ${key}`).not.toMatch(/<[a-z/]/i);
				}
			}
		}
	});

	it("names every theme in verses.json", async () => {
		const { default: data } = await import("../public/verses.json");
		for (const theme of new Set(data.verses.map((v) => v.theme))) {
			expect(MESSAGES.en[`themeName.${theme}`], theme).toBeTruthy();
			expect(MESSAGES.es[`themeName.${theme}`], theme).toBeTruthy();
		}
	});

	it("writes Spanish with tú and opening marks", () => {
		const all = Object.values(MESSAGES.es)
			.flatMap((v) => (v && typeof v === "object" ? Object.values(v) : [v]))
			.join("\n");
		// Usted forms we never want in the interface.
		expect(all).not.toMatch(/\b(usted|presione|toque|escriba|vuelva)\b/i);
		for (const line of all.split("\n")) {
			if (line.includes("?")) expect(line).toContain("¿");
			if (line.includes("!")) expect(line).toContain("¡");
		}
	});
});

describe("normalizeLanguage / resolveLanguage", () => {
	it("reduces tags to a supported language", () => {
		expect(normalizeLanguage("es-MX")).toBe("es");
		expect(normalizeLanguage("ES_419")).toBe("es");
		expect(normalizeLanguage("en-GB")).toBe("en");
		expect(normalizeLanguage("fr-FR")).toBeNull();
		expect(normalizeLanguage(undefined)).toBeNull();
		expect(normalizeLanguage(3)).toBeNull();
	});

	it("prefers the saved choice", () => {
		expect(resolveLanguage("en", ["es-MX"])).toBe("en");
		expect(resolveLanguage("es", ["en-US"])).toBe("es");
	});

	it("falls back to the first English or Spanish browser language", () => {
		expect(resolveLanguage(null, ["es-MX", "en"])).toBe("es");
		expect(resolveLanguage(null, ["fr", "es-AR", "en"])).toBe("es");
		expect(resolveLanguage(null, ["en-US", "es"])).toBe("en");
		expect(resolveLanguage("de", ["es"])).toBe("es");
		expect(resolveLanguage(null, "es-ES")).toBe("es");
	});

	it("defaults to English", () => {
		expect(resolveLanguage(null, ["fr", "de"])).toBe(DEFAULT_LANGUAGE);
		expect(resolveLanguage(null, [])).toBe("en");
		expect(resolveLanguage(undefined, undefined)).toBe("en");
	});
});

describe("translate", () => {
	it("interpolates parameters", () => {
		expect(translate("en", "day.label", { date: "Dec 11" })).toBe(
			"Verse of the day · Dec 11",
		);
		expect(translate("es", "day.label", { date: "11 dic" })).toBe(
			"Versículo del día · 11 dic",
		);
		expect(translate("es", "favorites.added", { reference: "Juan 3:16" })).toBe(
			"Juan 3:16 guardado en favoritos",
		);
	});

	it("picks plural forms from count", () => {
		expect(translate("en", "count.verses", { count: 1 })).toBe("1 verse");
		expect(translate("en", "count.verses", { count: 5 })).toBe("5 verses");
		expect(translate("es", "count.verses", { count: 1 })).toBe("1 versículo");
		expect(translate("es", "count.verses", { count: 5 })).toBe("5 versículos");
		expect(translate("es", "count.verses", { count: 0 })).toBe("0 versículos");
		expect(translate("es", "streak.badge", { count: 5 })).toBe(
			"🔥 Racha de 5 días",
		);
		expect(translate("es", "history.streak", { count: 1 })).toBe(
			"racha de 1 día",
		);
		expect(translate("en", "streak.badge", { count: 5 })).toBe(
			"🔥 5-day streak",
		);
	});

	it("handles plural categories beyond one/other (es 'many')", () => {
		expect(translate("es", "count.verses", { count: 1000000 })).toBe(
			"1,000,000 versículos",
		);
	});

	it("formats numeric parameters for the language", () => {
		expect(translate("en", "search.hint", { count: 1234 })).toContain("1,234");
		expect(translate("es", "memorize.score", { correct: 3, count: 10 })).toBe(
			"3 de 10 palabras correctas.",
		);
	});

	it("leaves unknown placeholders and falls back to English, then the key", () => {
		expect(translate("en", "day.label")).toBe("Verse of the day · {date}");
		expect(translate("fr", "library.title")).toBe("Library");
		expect(translate("es", "no.such.key")).toBe("no.such.key");
	});
});

describe("formatters", () => {
	const date = new Date(2026, 11, 11);
	it("formats dates per language", () => {
		expect(formatDate(date, { month: "short", day: "numeric" }, "en")).toBe(
			"Dec 11",
		);
		expect(formatDate(date, { month: "short", day: "numeric" }, "es")).toBe(
			"11 dic",
		);
	});

	it("formats numbers per language", () => {
		expect(formatNumber(365, "es")).toBe("365");
		expect(formatNumber(1500, "en")).toBe("1,500");
	});

	it("joins lists with and / y", () => {
		expect(formatList(["a", "b", "c"], "en")).toBe("a, b, and c");
		expect(formatList(["a", "b"], "es")).toBe("a y b");
		expect(formatList(["a"], "es")).toBe("a");
		expect(formatList([], "es")).toBe("");
	});

	it("maps languages to locales, theme names and help pages", () => {
		expect(localeFor("es")).toBe("es-419");
		expect(localeFor("xx")).toBe("en-US");
		expect(themeName("love", "es")).toBe("amor");
		expect(themeName("love", "en")).toBe("love");
		expect(themeName("unknown", "es")).toBe("unknown");
		expect(helpPage("es")).toBe("help.es.html");
		expect(helpPage("en")).toBe("help.html");
	});
});

describe("keys used by the app", () => {
	const read = (file) => fs.readFileSync(path.join("public", file), "utf8");

	it("index.html only uses catalogue keys", () => {
		const html = read("index.html");
		const keys = [
			...html.matchAll(/data-i18n(?:-html|-label|-placeholder)?="([^"]+)"/g),
		].map((m) => m[1]);
		expect(keys.length).toBeGreaterThan(40);
		for (const key of keys) expect(MESSAGES.en[key], key).toBeDefined();
	});

	it("the scripts only use catalogue keys", () => {
		const files = fs.readdirSync("public").filter((f) => /^[a-z-]+\.js$/.test(f));
		let count = 0;
		for (const file of files) {
			for (const m of read(file).matchAll(/\bt(?:ranslate)?\((?:[\w.]+, )?"([\w.]+)"/g)) {
				count++;
				expect(MESSAGES.en[m[1]], `${file}: ${m[1]}`).toBeDefined();
			}
		}
		expect(count).toBeGreaterThan(60);
	});
});

describe("initLanguage with a link's language", () => {
	it("uses it for this visit without saving it", () => {
		localStorage.setItem("uiLanguage", "en");
		expect(initLanguage("es")).toBe("es");
		expect(document.documentElement.lang).toBe("es");
		expect(localStorage.getItem("uiLanguage")).toBe("en");
		expect(initLanguage(null)).toBe("en");
		localStorage.removeItem("uiLanguage");
	});
});
