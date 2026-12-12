import { expect, expectVerse, openApp, test, verseOfDay } from "./support.js";

test.describe("verse of the day", () => {
	test.describe("on an ordinary date", () => {
		const date = { year: 2027, month: 7, day: 4 };
		test.use({ date });

		test("shows the day label and that date's verse", async ({ page }) => {
			await openApp(page);
			await expect(page.locator("#dayLabel")).toHaveText(
				"Verse of the day · Jul 4",
			);
			await expect(page.locator("#dayLabel")).toBeVisible();
			await expect(page.locator("#todayBtn")).toBeHidden();
			await expectVerse(page, verseOfDay(date));
			// Today's verse keeps the clean URL.
			await expect(page).toHaveURL(/\/verse\/$/);
		});
	});

	test.describe("on Feb 29", () => {
		test.use({ date: { year: 2028, month: 2, day: 29 } });

		test("shows Feb 28's verse", async ({ page }) => {
			const feb28 = verseOfDay({ year: 2028, month: 2, day: 28 });
			// Sanity: the rule maps both days to the same verse, and Mar 1 moves on.
			expect(verseOfDay({ year: 2028, month: 2, day: 29 }).id).toBe(feb28.id);
			expect(verseOfDay({ year: 2028, month: 3, day: 1 }).id).not.toBe(
				feb28.id,
			);

			await openApp(page);
			await expect(page.locator("#dayLabel")).toHaveText(
				"Verse of the day · Feb 29",
			);
			await expectVerse(page, feb28);
		});
	});
});
