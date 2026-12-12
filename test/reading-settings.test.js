import { describe, expect, it } from "vitest";
import {
	applyReadingSettings,
	DEFAULTS,
	parseReadingSettings,
} from "../public/reading-settings.js";
import { pickVoice } from "../public/read-aloud.js";

describe("parseReadingSettings", () => {
	it("defaults to the current look", () => {
		expect(DEFAULTS).toEqual({ size: "m", spacing: "normal", font: "serif" });
		expect(parseReadingSettings(null)).toEqual(DEFAULTS);
		expect(parseReadingSettings(undefined)).toEqual(DEFAULTS);
	});

	it("reads stored choices", () => {
		const raw = JSON.stringify({ size: "xl", spacing: "relaxed", font: "sans" });
		expect(parseReadingSettings(raw)).toEqual({
			size: "xl",
			spacing: "relaxed",
			font: "sans",
		});
	});

	it("ignores corrupt JSON", () => {
		expect(parseReadingSettings("{nope")).toEqual(DEFAULTS);
		expect(parseReadingSettings("")).toEqual(DEFAULTS);
		expect(parseReadingSettings("42")).toEqual(DEFAULTS);
		expect(parseReadingSettings("null")).toEqual(DEFAULTS);
		expect(parseReadingSettings("[1,2]")).toEqual(DEFAULTS);
	});

	it("keeps valid fields and defaults the invalid ones", () => {
		expect(
			parseReadingSettings('{"size":"huge","spacing":"relaxed","font":7}'),
		).toEqual({ size: "m", spacing: "relaxed", font: "serif" });
	});
});

describe("applyReadingSettings", () => {
	it("sets data attributes on the root", () => {
		const root = document.createElement("html");
		applyReadingSettings({ size: "l", spacing: "relaxed", font: "sans" }, root);
		expect(root.dataset.textSize).toBe("l");
		expect(root.dataset.lineSpacing).toBe("relaxed");
		expect(root.dataset.readingFont).toBe("sans");
	});
});

describe("pickVoice", () => {
	const voices = [
		{ lang: "es-ES", name: "Monica" },
		{ lang: "en-GB", name: "Daniel" },
		{ lang: "en-US", name: "Samantha", default: true },
		{ lang: "en_AU", name: "Karen" },
	];

	it("matches the language, preferring the default voice", () => {
		expect(pickVoice(voices, "en").name).toBe("Samantha");
	});

	it("prefers an exact regional match", () => {
		expect(pickVoice(voices, "en-GB").name).toBe("Daniel");
		expect(pickVoice(voices, "en-AU").name).toBe("Karen");
	});

	it("finds a Spanish voice", () => {
		expect(pickVoice(voices, "es").name).toBe("Monica");
	});

	it("is null when nothing matches or voices haven't loaded", () => {
		expect(pickVoice(voices, "fr")).toBeNull();
		expect(pickVoice([], "en")).toBeNull();
	});

	it("defaults to English", () => {
		expect(pickVoice(voices).name).toBe("Samantha");
	});
});
