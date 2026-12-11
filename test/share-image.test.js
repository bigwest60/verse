import { describe, expect, it } from "vitest";
import { fitText } from "../public/share-image.js";

const measure = (s, size) => s.length * size * 0.5;
const opts = { maxWidth: 800, maxHeight: 600, maxFont: 72, minFont: 26 };

describe("fitText", () => {
	it("uses the max font for short text", () => {
		const r = fitText("Jesus wept.", measure, opts);
		expect(r.fontSize).toBe(72);
		expect(r.lines).toEqual(["Jesus wept."]);
		expect(r.overflowing).toBe(false);
	});

	it("shrinks and wraps long text so it fits", () => {
		const text = "For I am persuaded, that neither death, nor life, ".repeat(5);
		const r = fitText(text, measure, opts);
		expect(r.fontSize).toBeLessThan(72);
		expect(r.lines.length * r.lineHeight).toBeLessThanOrEqual(600);
		for (const l of r.lines) expect(measure(l, r.fontSize)).toBeLessThanOrEqual(800);
		expect(r.lines.join(" ")).toBe(text.trim().replace(/\s+/g, " "));
	});

	it("hard-breaks a single word wider than the box", () => {
		const r = fitText("x".repeat(200), measure, opts);
		expect(r.lines.length).toBeGreaterThan(1);
		for (const l of r.lines) expect(measure(l, r.fontSize)).toBeLessThanOrEqual(800);
		expect(r.lines.join("")).toBe("x".repeat(200));
	});

	it("flags overflow when nothing fits at the min font", () => {
		const r = fitText("word ".repeat(2000), measure, opts);
		expect(r.fontSize).toBe(26);
		expect(r.overflowing).toBe(true);
	});
});
