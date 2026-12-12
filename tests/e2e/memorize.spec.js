import { hiddenWords, tokenize } from "../../public/memorize.js";
import {
	DEFAULT_TRANSLATION,
	expect,
	openApp,
	pressShortcut,
	TODAY,
	test,
	ui,
} from "./support.js";

const text = TODAY.text[DEFAULT_TRANSLATION];
const wordCount = tokenize(text).filter((t) => t.word).length;
const hiddenAt = (level) =>
	hiddenWords(wordCount, level, `${TODAY.id}:${DEFAULT_TRANSLATION}`).size;

test.describe("memorize", () => {
	test("levels hide more and more words", async ({ page }) => {
		const dialog = page.locator("#memorizeDialog");
		await openApp(page);
		await pressShortcut(page, "m");
		await expect(dialog).toBeVisible();
		await expect(dialog.locator("[data-mem-reference]")).toContainText(
			TODAY.reference,
		);
		const memText = dialog.locator("[data-mem-text]");
		await expect(memText).toHaveText(text);
		await expect(memText.locator(".mem-hidden")).toHaveCount(0);

		let previous = 0;
		for (const level of [25, 50, 75, 100]) {
			await dialog
				.locator("label", { has: page.locator(`input[value="${level}"]`) })
				.click();
			const expected = hiddenAt(level);
			expect(expected).toBeGreaterThan(previous);
			await expect(memText.locator(".mem-hidden")).toHaveCount(expected);
			previous = expected;
		}
		expect(previous).toBe(wordCount);

		// A hidden word can be peeked at.
		await memText.locator(".mem-hidden").first().click();
		await expect(memText.locator(".mem-revealed")).toHaveCount(1);
		await expect(memText.locator(".mem-hidden")).toHaveCount(wordCount - 1);
	});

	test("type-check reports a perfect attempt and a mistake", async ({
		page,
	}) => {
		const dialog = page.locator("#memorizeDialog");
		await openApp(page);
		await page.locator("#memorizeBtn").click();
		await expect(dialog).toBeVisible();
		const input = dialog.locator("[data-mem-input]");
		const result = dialog.locator("[data-mem-result]");

		await dialog.locator("[data-mem-check]").click();
		await expect(result).toHaveText(ui("memorize.typeFirst"));

		await input.fill(text);
		await dialog.locator("[data-mem-check]").click();
		await expect(result.locator(".mem-summary")).toHaveText(
			ui("memorize.perfect", { count: wordCount }),
		);

		// Swap one word for a wrong one.
		const words = text.split(/\s+/);
		const i = words.findIndex((w) => /^[A-Za-z]{3,}$/.test(w));
		words[i] = "zebra";
		await input.fill(words.join(" "));
		await dialog.locator("[data-mem-check]").click();
		await expect(result.locator(".mem-summary")).toHaveText(
			ui("memorize.score", { correct: wordCount - 1, count: wordCount }),
		);
		await expect(result.locator("mark.mem-wrong")).toHaveCount(1);
		await expect(result.locator("mark.mem-wrong")).toContainText("zebra");
	});
});
