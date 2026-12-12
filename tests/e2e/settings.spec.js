import { formatDate } from "../../public/i18n.js";
import {
	browserTime,
	DEFAULT_DATE,
	data,
	expect,
	expectVerse,
	openApp,
	TODAY,
	test,
	ui,
} from "./support.js";

async function openSettings(page) {
	await page.locator("#settingsBtn").click();
	await expect(page.locator("#settingsDialog")).toBeVisible();
	return page.locator("#settingsDialog");
}

const option = (dialog, name, value) =>
	dialog.locator("label", {
		has: dialog.page().locator(`input[name="${name}"][value="${value}"]`),
	});

test.describe("reading settings", () => {
	test("text size XL persists after a reload", async ({ page }) => {
		const html = page.locator("html");
		await openApp(page);
		const before = await page
			.locator("#verse-text")
			.evaluate((el) => getComputedStyle(el).fontSize);
		const dialog = await openSettings(page);
		await option(dialog, "size", "xl").click();
		await expect(html).toHaveAttribute("data-text-size", "xl");
		await page.keyboard.press("Escape");
		const after = await page
			.locator("#verse-text")
			.evaluate((el) => getComputedStyle(el).fontSize);
		expect(Number.parseFloat(after)).toBeGreaterThan(Number.parseFloat(before));

		await page.reload();
		await expect(html).toHaveAttribute("data-text-size", "xl");
		await openSettings(page);
		await expect(
			dialog.locator('input[name="size"][value="xl"]'),
		).toBeChecked();
	});

	test("Language → Español switches UI strings and <html lang>, and persists", async ({
		page,
	}) => {
		const html = page.locator("html");
		await openApp(page);
		await expect(html).toHaveAttribute("lang", "en");
		const dialog = await openSettings(page);
		await option(dialog, "uiLanguage", "es").click();
		await expect(html).toHaveAttribute("lang", "es");
		await expect(dialog.locator("#settingsDialogTitle")).toHaveText(
			ui("settings.title", {}, "es"),
		);
		await page.keyboard.press("Escape");

		await expect(page.locator("#newVerseBtn .button-text")).toHaveText(
			ui("action.newVerse", {}, "es"),
		);
		await expect(page.locator("#dayLabel")).toHaveText(
			ui(
				"day.label",
				{
					date: formatDate(
						browserTime(DEFAULT_DATE),
						{ month: "short", day: "numeric", timeZone: "UTC" },
						"es",
					),
				},
				"es",
			),
		);
		await expect(page.locator("#themeBtn")).toHaveText(
			ui(`themeName.${TODAY.theme}`, {}, "es"),
		);
		await expect(page.locator("a.help-button")).toHaveAttribute(
			"href",
			"help.es.html",
		);
		// The Bible text stays what it was: UI language and translation are separate.
		await expectVerse(page, TODAY, "web", "es");

		await page.reload();
		await expect(html).toHaveAttribute("lang", "es");
		await expect(page.locator("#newVerseBtn .button-text")).toHaveText(
			ui("action.newVerse", {}, "es"),
		);
		await expectVerse(page, TODAY, "web", "es");
	});

	test.describe("a fresh es-MX profile", () => {
		test.use({ locale: "es-MX" });

		test("defaults to the Spanish UI and RVR", async ({ page }) => {
			await openApp(page);
			await expect(page.locator("html")).toHaveAttribute("lang", "es");
			await expect(page.locator("#newVerseBtn .button-text")).toHaveText(
				ui("action.newVerse", {}, "es"),
			);
			await expect(page.locator("#translationSelect")).toHaveValue("rvr");
			await expect(page.locator("#translationAbbr")).toHaveText(
				data.translations.rvr.abbr,
			);
			await expectVerse(page, TODAY, "rvr", "es");
		});
	});
});
