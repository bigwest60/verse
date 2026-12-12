import AxeBuilder from "@axe-core/playwright";
import { expect, openApp, pressShortcut, settle, test } from "./support.js";

/** Run axe on the page and fail with a readable list of violations. */
async function expectNoViolations(page, label) {
	await settle(page);
	const results = await new AxeBuilder({ page }).analyze();
	const summary = results.violations.map(
		(v) =>
			`${v.id} (${v.impact}): ${v.help}\n${v.nodes.map((n) => `  ${n.target.join(" ")}: ${n.failureSummary}`).join("\n")}`,
	);
	expect(summary, `axe violations: ${label}`).toEqual([]);
}

test.describe("accessibility (axe)", () => {
	test("main page, light and dark", async ({ page }) => {
		await openApp(page);
		await expectNoViolations(page, "main page");
		await page.locator("#themeToggle").click();
		await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
		await expectNoViolations(page, "main page (dark)");
	});

	test("theme browser dialog", async ({ page }) => {
		await openApp(page);
		await page.locator("#themeBtn").click();
		await expect(page.locator("#themeDialog")).toBeVisible();
		await expectNoViolations(page, "theme dialog");
	});

	test("library dialog, every tab", async ({ page }) => {
		await openApp(page);
		await pressShortcut(page, "f");
		await page.locator("#favoritesBtn").click();
		const dialog = page.locator("#favoritesDialog");
		await expect(dialog).toBeVisible();
		await expect(page.locator("#favoritesList .panel-item")).toHaveCount(1);
		await expectNoViolations(page, "library: favorites");
		await dialog.locator("#libraryTabHistory").click();
		await expect(page.locator("#historyList")).toBeVisible();
		await expectNoViolations(page, "library: history");
		await dialog.locator("#libraryTabSearch").click();
		await page.locator("#searchInput").fill("love");
		await expect(
			page.locator("#searchResults .panel-item").first(),
		).toBeVisible();
		await expectNoViolations(page, "library: search");
	});

	test("memorize dialog", async ({ page }) => {
		await openApp(page);
		await page.locator("#memorizeBtn").click();
		const dialog = page.locator("#memorizeDialog");
		await expect(dialog).toBeVisible();
		await dialog
			.locator("label", { has: page.locator('input[value="50"]') })
			.click();
		await expect(dialog.locator(".mem-hidden").first()).toBeVisible();
		await expectNoViolations(page, "memorize dialog");
	});

	test("reading settings dialog", async ({ page }) => {
		await openApp(page);
		await page.locator("#settingsBtn").click();
		await expect(page.locator("#settingsDialog")).toBeVisible();
		await expectNoViolations(page, "settings dialog");
	});
});
