import {
	data,
	expect,
	expectVerse,
	openApp,
	otherVerse,
	TODAY,
	test,
} from "./support.js";

const byId = new Map(data.verses.map((v) => [v.id, v]));

test.describe("?v= verse links", () => {
	test("?v=<id> opens that verse", async ({ page }) => {
		const verse = otherVerse();
		await openApp(page, `?v=${verse.id}`);
		await expectVerse(page, verse);
		await expect(page).toHaveURL(new RegExp(`\\?v=${verse.id}$`));
		// Not today's verse: the day label gives way to a "Today's verse" button.
		await expect(page.locator("#todayBtn")).toBeVisible();
		await page.locator("#todayBtn").click();
		await expectVerse(page, TODAY);
		await expect(page).toHaveURL(/\/verse\/$/);
	});

	test("an unknown id falls back to today's verse and cleans the URL", async ({
		page,
	}) => {
		await openApp(page, "?v=not-a-real-verse-1-1");
		await expectVerse(page, TODAY);
		await expect(page).toHaveURL(/\/verse\/$/);
	});

	test("New Verse adds a history entry and Back returns", async ({ page }) => {
		await openApp(page);
		await expectVerse(page, TODAY);
		const before = await page.evaluate(() => history.length);

		await page.locator("#newVerseBtn").click();
		await expect(page).toHaveURL(/\?v=[a-z0-9-]+$/);
		const id = new URL(page.url()).searchParams.get("v");
		expect(id).not.toBe(TODAY.id);
		await expectVerse(page, byId.get(id));
		expect(await page.evaluate(() => history.length)).toBe(before + 1);

		await page.goBack();
		await expect(page).toHaveURL(/\/verse\/$/);
		await expectVerse(page, TODAY);

		await page.goForward();
		await expectVerse(page, byId.get(id));
	});
});

test.describe("share pages /verse/v/<id>/", () => {
	const verse = otherVerse((v) => Boolean(v.text.kjv));

	test("have their own preview tags and no meta refresh", async ({
		request,
	}) => {
		const response = await request.get(`v/${verse.id}/`);
		expect(response.status()).toBe(200);
		expect(response.headers()["content-type"]).toContain("text/html");
		const html = await response.text();
		const meta = (prop) =>
			html.match(new RegExp(`<meta property="${prop}" content="([^"]*)"`))?.[1];

		expect(meta("og:title")).toContain(verse.reference);
		expect(meta("og:url")).toMatch(new RegExp(`/verse/v/${verse.id}/$`));
		const image = meta("og:image");
		expect(image).toMatch(new RegExp(`/verse/v/${verse.id}/og\\.png$`));
		expect(html).not.toMatch(/http-equiv=["']?refresh/i);
		// The home page's generic preview is not reused.
		const home = await (await request.get("")).text();
		expect(home).not.toContain(`content="${image}"`);

		// The preview image exists and is a PNG.
		const png = await request.get(`v/${verse.id}/og.png`);
		expect(png.status()).toBe(200);
		expect(png.headers()["content-type"]).toBe("image/png");
		expect((await png.body()).subarray(0, 8)).toEqual(
			Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
		);
	});

	test("redirect to the app on that verse", async ({ page }) => {
		await page.goto("help.html");
		await page.goto(`v/${verse.id}/`);
		await expect(page).toHaveURL(new RegExp(`/verse/\\?v=${verse.id}$`));
		await expectVerse(page, verse);
		// The share page replaced itself: Back skips it instead of redirecting again.
		await page.goBack();
		await expect(page).toHaveURL(/\/verse\/help\.html$/);
	});

	test("pass ?t= through to the app", async ({ page }) => {
		await page.goto(`v/${verse.id}/?t=kjv`);
		await expect(page).toHaveURL(new RegExp(`/verse/\\?v=${verse.id}`));
		await expectVerse(page, verse, "kjv");
		// t= is for this visit only: the saved choice is untouched.
		expect(
			await page.evaluate(() => localStorage.getItem("translation")),
		).toBeNull();
	});
});
