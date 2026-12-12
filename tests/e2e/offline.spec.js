import {
	data,
	expect,
	expectVerse,
	openApp,
	TODAY,
	test,
	ui,
	visibleBackground,
} from "./support.js";

test("works offline once the service worker is active", async ({
	page,
	context,
}) => {
	await openApp(page);
	// Wait for the worker to control the page and to have cached the background
	// (the app hands it over with a "cache-images" message).
	await page.evaluate(async () => {
		await navigator.serviceWorker.ready;
		if (!navigator.serviceWorker.controller) {
			await new Promise((resolve) =>
				navigator.serviceWorker.addEventListener("controllerchange", resolve, {
					once: true,
				}),
			);
		}
	});
	await expect
		.poll(() =>
			page.evaluate(async () => {
				const cache = await caches.open("verse-images");
				return (await cache.keys()).map((r) => r.url);
			}),
		)
		.toContainEqual(
			expect.stringMatching(new RegExp(`/images/bg-${TODAY.theme}-`)),
		);

	await context.setOffline(true);
	await page.reload();

	// Verse.
	await expect(page.locator("#verseCard")).not.toHaveAttribute("data-pending");
	await expectVerse(page, TODAY);

	// Background image, loaded from the cache.
	await expect
		.poll(() => visibleBackground(page))
		.toMatch(new RegExp(`bg-${TODAY.theme}-`));
	const url = (await visibleBackground(page)).match(/url\("?(.*?)"?\)/)?.[1];
	const loaded = await page.evaluate(
		(src) =>
			new Promise((resolve) => {
				const img = new Image();
				img.onload = () => resolve(img.naturalWidth > 0);
				img.onerror = () => resolve(false);
				img.src = src;
			}),
		url,
	);
	expect(loaded).toBe(true);

	// Translation picker.
	await expect(page.locator("#translationSelect")).toBeEnabled();
	await page.locator("#translationSelect").selectOption("kjv");
	await expectVerse(page, TODAY, "kjv");
	await expect(page.locator("#translationAbbr")).toHaveText(
		data.translations.kjv.abbr,
	);

	// Library: favorite, list, search.
	await page.locator("#favoriteBtn").click();
	await page.locator("#favoritesBtn").click();
	const dialog = page.locator("#favoritesDialog");
	await expect(dialog).toBeVisible();
	await expect(page.locator("#favoritesList .panel-ref")).toHaveText([
		TODAY.reference,
	]);
	await dialog.getByRole("tab", { name: ui("library.tabSearch") }).click();
	await page.locator("#searchInput").fill("1 cor 13");
	await expect(
		page.locator("#searchResults .panel-item").first(),
	).toBeVisible();

	await context.setOffline(false);
});
