import fs from "node:fs";
import {
	contextOptions,
	data,
	expect,
	expectVerse,
	openApp,
	otherVerse,
	preparePage,
	pressShortcut,
	TODAY,
	test,
	ui,
} from "./support.js";

const byId = new Map(data.verses.map((v) => [v.id, v]));
const dialog = (page) => page.locator("#favoritesDialog");
const tab = (page, name) => dialog(page).getByRole("tab", { name });

/** Favorite today's verse with F and a second verse with the heart. */
async function addTwoFavorites(page) {
	const second = otherVerse();
	await openApp(page);
	await pressShortcut(page, "f");
	await expect(page.locator("#favoriteBtn")).toHaveAttribute(
		"aria-pressed",
		"true",
	);
	await expect(page.locator(".toast").last()).toHaveText(
		ui("favorites.added", { reference: TODAY.reference }),
	);

	await page.goto(`?v=${second.id}`);
	await expectVerse(page, second);
	await expect(page.locator("#favoriteBtn")).toHaveAttribute(
		"aria-pressed",
		"false",
	);
	await page.locator("#favoriteBtn").click();
	await expect(page.locator("#favoriteBtn")).toHaveAttribute(
		"aria-pressed",
		"true",
	);
	return [second, TODAY]; // newest first
}

async function openLibrary(page) {
	await page.locator("#favoritesBtn").click();
	await expect(dialog(page)).toBeVisible();
}

test.describe("library", () => {
	test("favorites via F and the heart show up in the Favorites tab", async ({
		page,
	}) => {
		const favorites = await addTwoFavorites(page);
		await openLibrary(page);
		await expect(tab(page, ui("library.tabFavorites"))).toHaveAttribute(
			"aria-selected",
			"true",
		);
		await expect(page.locator("#favoritesList .panel-ref")).toHaveText(
			favorites.map((v) => v.reference),
		);
		await expect(page.locator("#favoritesEmpty")).toBeHidden();

		// The heart again removes it.
		await page.keyboard.press("Escape");
		await page.locator("#favoriteBtn").click();
		await expect(page.locator("#favoriteBtn")).toHaveAttribute(
			"aria-pressed",
			"false",
		);
		await openLibrary(page);
		await expect(page.locator("#favoritesList .panel-ref")).toHaveText([
			TODAY.reference,
		]);
	});

	test("History lists the verses viewed", async ({ page }) => {
		await openApp(page);
		await page.locator("#newVerseBtn").click();
		await expect(page).toHaveURL(/\?v=/);
		const viewed = byId.get(new URL(page.url()).searchParams.get("v"));
		await expectVerse(page, viewed);

		await openLibrary(page);
		await tab(page, ui("library.tabHistory")).click();
		await expect(page.locator("#historyList")).toBeVisible();
		await expect(page.locator("#historyList .history-day")).toHaveText([
			ui("history.today"),
		]);
		// Newest first.
		await expect(page.locator("#historyList .panel-ref")).toHaveText([
			viewed.reference,
			TODAY.reference,
		]);
	});

	test("Search finds a reference and a word", async ({ page }) => {
		await openApp(page);
		await pressShortcut(page, "/");
		await expect(dialog(page)).toBeVisible();
		const input = page.locator("#searchInput");
		await expect(input).toBeFocused();

		const cor13 = data.verses.filter((v) =>
			v.reference.startsWith("1 Corinthians 13:"),
		);
		expect(cor13.length).toBeGreaterThan(0);
		await input.fill("1 cor 13");
		await expect(page.locator("#searchResults .panel-ref")).toHaveText(
			cor13.map((v) => v.reference),
			{ useInnerText: true },
		);

		const word = "shepherd";
		const expected = data.verses.filter((v) =>
			new RegExp(`\\b${word}`, "i").test(v.text.web),
		);
		expect(expected.length).toBeGreaterThan(0);
		await input.fill(word);
		await expect(page.locator("#searchStatus")).toHaveText(
			ui("count.verses", { count: expected.length }),
		);
		const results = page.locator("#searchResults .panel-item");
		await expect(results).toHaveCount(expected.length);
		for (const mark of await page.locator("#searchResults mark").all()) {
			await expect(mark).toHaveText(new RegExp(`^${word}`, "i"));
		}

		await input.fill("zzzzqqq");
		await expect(page.locator("#searchStatus")).toHaveText(ui("search.none"));
	});

	test("export a backup, import it into a fresh profile; malformed files are rejected", async ({
		page,
		browser,
	}, testInfo) => {
		// Two browser contexts and a file round trip: allow for a loaded machine.
		test.slow();
		const favorites = await addTwoFavorites(page);
		await openLibrary(page);

		const [download] = await Promise.all([
			page.waitForEvent("download"),
			dialog(page).locator("[data-library-export]").click(),
		]);
		expect(download.suggestedFilename()).toBe(
			"daily-verse-backup-2027-03-15.json",
		);
		const file = testInfo.outputPath(download.suggestedFilename());
		await download.saveAs(file);
		const backup = JSON.parse(fs.readFileSync(file, "utf8"));
		expect(backup).toMatchObject({
			app: "daily-verse",
			version: 1,
			favorites: favorites.map((v) => v.id),
			memorized: [],
		});
		expect(backup.history.views.map((v) => v.id)).toEqual(
			expect.arrayContaining(favorites.map((v) => v.id)),
		);

		// A fresh profile has no favorites until the backup is imported.
		const context = await browser.newContext(contextOptions(testInfo));
		try {
			const fresh = await context.newPage();
			const errors = await preparePage(fresh);
			await openApp(fresh);
			await openLibrary(fresh);
			await expect(fresh.locator("#favoritesEmpty")).toBeVisible();

			// Malformed file: rejected with a message, nothing changes.
			await dialog(fresh)
				.locator("[data-library-file]")
				.setInputFiles({
					name: "broken.json",
					mimeType: "application/json",
					buffer: Buffer.from("{ not json"),
				});
			await expect(fresh.locator(".toast.error")).toHaveText(
				ui("backup.error.json"),
			);
			await expect(fresh.locator("#favoritesEmpty")).toBeVisible();

			// Valid JSON that isn't a backup: rejected too.
			await dialog(fresh)
				.locator("[data-library-file]")
				.setInputFiles({
					name: "other.json",
					mimeType: "application/json",
					buffer: Buffer.from(JSON.stringify({ favorites: ["john-3-16"] })),
				});
			await expect(fresh.locator(".toast.error").last()).toHaveText(
				ui("backup.error.app"),
			);

			// The real backup: confirm, then the favorites are back.
			await dialog(fresh).locator("[data-library-file]").setInputFiles(file);
			const confirm = dialog(fresh).locator(
				"#libraryFavorites [data-library-confirm]",
			);
			await expect(confirm).toBeVisible();
			await confirm.getByRole("button", { name: ui("library.import") }).click();
			await expect(fresh.locator("#favoritesList .panel-ref")).toHaveText(
				favorites.map((v) => v.reference),
			);
			await expect(fresh.locator(".toast.success").last()).toContainText(
				ui("backup.addedFavorites", { count: favorites.length }),
			);
			expect(
				JSON.parse(
					await fresh.evaluate(() => localStorage.getItem("favorites")),
				),
			).toEqual(favorites.map((v) => v.id));
			expect(errors).toEqual([]);
		} finally {
			await context.close();
		}
	});
});
