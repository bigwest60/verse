import { listThemes, versesInTheme } from "../../public/verse-logic.js";
import {
	data,
	expect,
	expectVerse,
	openApp,
	TODAY,
	test,
	ui,
} from "./support.js";

test("theme browser: open, switch theme, pick a verse, Esc closes and focus returns", async ({
	page,
}) => {
	const dialog = page.locator("#themeDialog");
	const themeBtn = page.locator("#themeBtn");
	await openApp(page);
	await expect(themeBtn).toHaveText(ui(`themeName.${TODAY.theme}`));

	// Open from the keyboard (WebKit doesn't focus buttons on click).
	await themeBtn.focus();
	await page.keyboard.press("Enter");
	await expect(dialog).toBeVisible();
	const current = versesInTheme(data.verses, TODAY.theme);
	await expect(dialog.locator(".panel-item")).toHaveCount(current.length);
	await expect(
		dialog.locator('.panel-item[aria-current="true"]'),
	).toBeFocused();

	// Switch to another theme.
	const other = listThemes(data.verses).find((t) => t !== TODAY.theme);
	const verses = versesInTheme(data.verses, other);
	await dialog.locator("#themeDialogSelect").selectOption(other);
	await expect(dialog.locator("#themeDialogCount")).toHaveText(
		ui("count.verses", { count: verses.length }),
	);
	await expect(dialog.locator(".panel-item")).toHaveCount(verses.length);
	await expect(dialog.locator(".panel-ref").first()).toHaveText(
		verses[0].reference,
	);

	// Pick one: the dialog closes and the card shows it.
	const pick = verses[verses.length - 1];
	await dialog.locator(".panel-item").last().click();
	await expect(dialog).toBeHidden();
	await expectVerse(page, pick);
	await expect(page).toHaveURL(new RegExp(`\\?v=${pick.id}$`));
	await expect(themeBtn).toHaveText(ui(`themeName.${pick.theme}`));

	// Esc closes and focus goes back to the button that opened it.
	await themeBtn.focus();
	await page.keyboard.press("Enter");
	await expect(dialog).toBeVisible();
	await page.keyboard.press("Escape");
	await expect(dialog).toBeHidden();
	await expect(themeBtn).toBeFocused();
});
