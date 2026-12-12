import {
	expect,
	expectVerse,
	openApp,
	otherVerse,
	test,
	ui,
} from "./support.js";

const SITE = "https://bigwest60.github.io/verse/";
const verse = otherVerse(
	(v) => v.text.rvr && v.referenceEs && v.referenceEs !== v.reference,
);
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

/** Attribute values of tags in `html` matching `pattern`, as {attr: value}. */
function tags(html, pattern) {
	return [...html.matchAll(pattern)].map((m) =>
		Object.fromEntries(
			[...m[0].matchAll(/([\w:-]+)="([^"]*)"/g)].map((a) => [a[1], a[2]]),
		),
	);
}

test.describe("Spanish share pages /verse/es/v/<id>/", () => {
	test("have their own Spanish preview tags, hreflang alternates and no meta refresh", async ({
		request,
	}) => {
		const response = await request.get(`es/v/${verse.id}/`);
		expect(response.status()).toBe(200);
		const html = await response.text();
		const meta = Object.fromEntries(
			tags(html, /<meta property="[^"]+" content="[^"]*">/g).map((t) => [
				t.property,
				t.content,
			]),
		);

		expect(html).toMatch(/<html lang="es">/);
		expect(meta["og:locale"]).toMatch(/^es/);
		expect(meta["og:title"]).toContain(verse.referenceEs);
		expect(meta["og:title"]).toContain(ui("brand", {}, "es"));
		expect(meta["og:description"]).toContain(verse.text.rvr);
		expect(meta["og:url"]).toBe(`${SITE}es/v/${verse.id}/`);
		expect(meta["og:image"]).toBe(`${SITE}es/v/${verse.id}/og.png`);
		expect(html).not.toMatch(/http-equiv=["']?refresh/i);
		expect(
			tags(html, /<link rel="canonical"[^>]*>/g).map((t) => t.href),
		).toEqual([`${SITE}es/v/${verse.id}/`]);

		const alternates = Object.fromEntries(
			tags(html, /<link rel="alternate" hreflang[^>]*>/g).map((t) => [
				t.hreflang,
				t.href,
			]),
		);
		expect(alternates).toEqual({
			en: `${SITE}v/${verse.id}/`,
			es: `${SITE}es/v/${verse.id}/`,
			"x-default": `${SITE}v/${verse.id}/`,
		});

		// The English page links back the same way, with its own English preview.
		const en = await (await request.get(`v/${verse.id}/`)).text();
		expect(
			Object.fromEntries(
				tags(en, /<link rel="alternate" hreflang[^>]*>/g).map((t) => [
					t.hreflang,
					t.href,
				]),
			),
		).toEqual(alternates);
		expect(en).toContain(`content="${SITE}v/${verse.id}/og.png"`);

		const png = await request.get(`es/v/${verse.id}/og.png`);
		expect(png.status()).toBe(200);
		expect(png.headers()["content-type"]).toBe("image/png");
		const body = await png.body();
		expect(body.subarray(0, 8)).toEqual(PNG);
		// A different image from the English one (Spanish text and labels).
		const enPng = await (await request.get(`v/${verse.id}/og.png`)).body();
		expect(body.equals(enPng)).toBe(false);
	});

	test("land in the app in Spanish with RVR, for that visit only", async ({
		page,
	}) => {
		// A visitor who chose English and KJV earlier.
		await openApp(page);
		await page.evaluate(() => {
			localStorage.setItem("uiLanguage", "en");
			localStorage.setItem("translation", "kjv");
		});

		await page.goto(`es/v/${verse.id}/`);
		await expect(page).toHaveURL(new RegExp(`/verse/\\?v=${verse.id}$`));
		await expect(page.locator("html")).toHaveAttribute("lang", "es");
		await expect(page.locator("#newVerseBtn .button-text")).toHaveText(
			ui("action.newVerse", {}, "es"),
		);
		await expect(page.locator("#translationSelect")).toHaveValue("rvr");
		const shown = await expectVerse(page, verse, "rvr", "es");
		expect(shown.reference).toBe(verse.referenceEs);

		// The saved preferences are untouched...
		expect(
			await page.evaluate(() => [
				localStorage.getItem("uiLanguage"),
				localStorage.getItem("translation"),
			]),
		).toEqual(["en", "kjv"]);
		// ...so the next visit is English and KJV again.
		await page.goto("");
		await expect(page.locator("html")).toHaveAttribute("lang", "en");
		await expect(page.locator("#newVerseBtn .button-text")).toHaveText(
			ui("action.newVerse"),
		);
		await expect(page.locator("#translationSelect")).toHaveValue("kjv");
	});

	test("save nothing for a first-time visitor", async ({ page }) => {
		await page.goto(`es/v/${verse.id}/?t=kjv`);
		await expect(page).toHaveURL(new RegExp(`/verse/\\?v=${verse.id}$`));
		await expect(page.locator("html")).toHaveAttribute("lang", "es");
		// t= on the share page wins over its RVR default.
		await expectVerse(page, verse, "kjv", "es");
		expect(
			await page.evaluate(() => [
				localStorage.getItem("uiLanguage"),
				localStorage.getItem("translation"),
			]),
		).toEqual([null, null]);
	});
});

test.describe("Spanish home page /verse/es/", () => {
	test("has Spanish preview tags and pairs with the English home page", async ({
		request,
	}) => {
		const response = await request.get("es/");
		expect(response.status()).toBe(200);
		const html = await response.text();
		const meta = Object.fromEntries(
			tags(html, /<meta property="[^"]+" content="[^"]*">/g).map((t) => [
				t.property,
				t.content,
			]),
		);
		expect(html).toMatch(/<html lang="es">/);
		expect(meta["og:title"]).toContain(ui("brand", {}, "es"));
		expect(meta["og:url"]).toBe(`${SITE}es/`);
		expect(meta["og:image"]).toMatch(
			new RegExp(`^${SITE}es/v/[a-z0-9-]+/og\\.png$`),
		);
		// Its preview image is a real page's.
		const image = await request.get(meta["og:image"].slice(SITE.length));
		expect(image.status()).toBe(200);
		expect(image.headers()["content-type"]).toBe("image/png");

		const pairs = {
			en: SITE,
			es: `${SITE}es/`,
			"x-default": SITE,
		};
		for (const page of [html, await (await request.get("")).text()]) {
			expect(
				Object.fromEntries(
					tags(page, /<link rel="alternate" hreflang="[^"]+" href[^>]*>/g).map(
						(t) => [t.hreflang, t.href],
					),
				),
			).toEqual(pairs);
		}
	});

	test("opens the app in Spanish with RVR, for that visit only", async ({
		page,
	}) => {
		await openApp(page);
		await page.evaluate(() => {
			localStorage.setItem("uiLanguage", "en");
			localStorage.setItem("translation", "kjv");
		});

		await page.goto("es/");
		await expect(page).toHaveURL(/\/verse\/(\?[^#]*)?$/);
		expect(page.url()).not.toContain("/es/");
		await expect(page.locator("html")).toHaveAttribute("lang", "es");
		await expect(page.locator("#translationSelect")).toHaveValue("rvr");
		expect(
			await page.evaluate(() => [
				localStorage.getItem("uiLanguage"),
				localStorage.getItem("translation"),
			]),
		).toEqual(["en", "kjv"]);
	});
});
