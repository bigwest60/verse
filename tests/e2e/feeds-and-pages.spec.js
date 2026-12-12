import {
	expect,
	expectedDisplay,
	openApp,
	pressShortcut,
	TODAY,
	test,
} from "./support.js";

test.describe("feeds", () => {
	test("feed.xml is well-formed RSS with 30 items", async ({
		page,
		request,
	}) => {
		const response = await request.get("feed.xml");
		expect(response.status()).toBe(200);
		const xml = await response.text();
		await page.goto("help.html");
		const parsed = await page.evaluate((text) => {
			const doc = new DOMParser().parseFromString(text, "application/xml");
			const error = doc.querySelector("parsererror");
			return {
				error: error ? error.textContent : null,
				root: doc.documentElement.nodeName,
				items: doc.querySelectorAll("channel > item").length,
				withTitleAndLink: [...doc.querySelectorAll("channel > item")].filter(
					(item) =>
						item.querySelector("title")?.textContent &&
						item.querySelector("link")?.textContent,
				).length,
			};
		}, xml);
		expect(parsed.error).toBeNull();
		expect(parsed.root).toBe("rss");
		expect(parsed.items).toBe(30);
		expect(parsed.withTitleAndLink).toBe(30);
	});

	test("verse.ics is an iCalendar file with CRLF line endings", async ({
		request,
	}) => {
		const response = await request.get("verse.ics");
		expect(response.status()).toBe(200);
		expect(response.headers()["content-type"]).toContain("text/calendar");
		const ics = await response.text();
		expect(ics.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
		expect(ics.trimEnd().endsWith("END:VCALENDAR")).toBe(true);
		// Every line break is CRLF: no bare LF or CR.
		expect(ics.replace(/\r\n/g, "")).not.toMatch(/[\r\n]/);
		expect(ics.match(/^BEGIN:VEVENT\r$/gm)?.length).toBeGreaterThan(0);
	});
});

test("embed.html renders with t=rvr&theme=dark", async ({ page }) => {
	const shown = expectedDisplay(TODAY, "rvr", "es");
	await page.goto("embed.html?t=rvr&theme=dark");
	const embed = page.locator("#embed");
	await expect(embed).toHaveAttribute("data-scheme", "dark");
	await expect(page.locator("#text")).toHaveText(shown.text);
	await expect(page.locator("#text")).toHaveAttribute("lang", "es");
	await expect(page.locator("#ref")).toHaveText(shown.referenceLine);
	expect(shown.reference).toBe(TODAY.referenceEs || TODAY.reference);
	await expect(page.locator("html")).toHaveAttribute("lang", "es");
	await expect(page.locator("#link")).toHaveAttribute(
		"href",
		`https://bigwest60.github.io/verse/?v=${TODAY.id}`,
	);
});

test.describe("pages load without console errors", () => {
	// The fixture fails a test on any console.error or page error; this one
	// visits the pages no other test opens.
	for (const path of [
		"help.html",
		"help.es.html",
		"icon.svg",
		"embed.html",
		"embed.html?t=niv&theme=light&bg=0",
	]) {
		test(path, async ({ page }) => {
			const response = await page.goto(path);
			expect(response?.status()).toBe(200);
			await page.waitForLoadState("load");
		});
	}

	test("the ? shortcut opens the help page", async ({ page }) => {
		await openApp(page);
		await pressShortcut(page, "?");
		await expect(page).toHaveURL(/\/verse\/help\.html$/);
		await expect(page.locator("h1")).toBeVisible();
	});
});
