import {
	DEFAULT_TRANSLATION,
	data,
	expect,
	expectedDisplay,
	expectVerse,
	openApp,
	otherVerse,
	TODAY,
	test,
} from "./support.js";

const KEYS = Object.keys(data.translations);
const select = (page) => page.locator("#translationSelect");

test.describe("translation picker", () => {
	test("lists every translation and switches to each", async ({ page }) => {
		await openApp(page);
		await expect(select(page).locator("option")).toHaveCount(KEYS.length);
		for (const key of KEYS) {
			await select(page).selectOption(key);
			const shown = await expectVerse(page, TODAY, key);
			await expect(page.locator("#translationAbbr")).toHaveText(
				data.translations[key].abbr,
			);
			await expect(page.locator("#verse-text")).toHaveAttribute(
				"lang",
				shown.textLang,
			);
		}
	});

	test("remembers the choice after a reload", async ({ page }) => {
		await openApp(page);
		await select(page).selectOption("kjv");
		await expectVerse(page, TODAY, "kjv");
		await page.reload();
		await expect(select(page)).toHaveValue("kjv");
		await expect(page.locator("#translationAbbr")).toHaveText(
			data.translations.kjv.abbr,
		);
		await expectVerse(page, TODAY, "kjv");
	});

	test("NIV: falls back with a label, and shows the notice only with NIV text", async ({
		page,
	}) => {
		const withoutNiv = otherVerse((v) => !v.text.niv);
		const withNiv = otherVerse((v) => Boolean(v.text.niv));
		const notice = page.locator("#translationNotice");

		await openApp(page, `?v=${withoutNiv.id}`);
		await select(page).selectOption("niv");
		const fallback = await expectVerse(page, withoutNiv, "niv");
		expect(fallback.translation).toBe(DEFAULT_TRANSLATION);
		await expect(page.locator("#verse-reference")).toContainText(
			"(NIV not available for this verse)",
		);
		await expect(notice).toBeHidden();

		await page.goto(`?v=${withNiv.id}`);
		await expectVerse(page, withNiv, "niv");
		await expect(page.locator("#verse-reference")).not.toContainText(
			"not available",
		);
		await expect(notice).toBeVisible();
		await expect(notice).toHaveText(data.translations.niv.notice);

		// Another translation: no notice.
		await select(page).selectOption("web");
		await expect(notice).toBeHidden();
	});

	test("RVR shows the Spanish reference", async ({ page }) => {
		const verse = otherVerse(
			(v) => v.referenceEs && v.referenceEs !== v.reference && v.text.rvr,
		);
		await openApp(page, `?v=${verse.id}`);
		await select(page).selectOption("rvr");
		const shown = await expectVerse(page, verse, "rvr");
		expect(shown.reference).toBe(verse.referenceEs);
		await expect(page.locator("#verse-reference")).toHaveAttribute(
			"lang",
			"es",
		);
		expect(expectedDisplay(verse, "web").reference).toBe(verse.reference);
	});
});
