import {
	expect,
	expectedDisplay,
	openApp,
	pressShortcut,
	TODAY,
	test,
} from "./support.js";

const FEEDS = [
	{ dir: "", language: /^en(-us)?$/, link: /\/verse\/v\/[a-z0-9-]+\/$/ },
	{ dir: "es/", language: /^es$/, link: /\/verse\/es\/v\/[a-z0-9-]+\/$/ },
];

test.describe("feeds", () => {
	for (const { dir, language, link } of FEEDS) {
		test(`${dir}feed.xml is well-formed RSS with 30 items`, async ({
			page,
			request,
		}) => {
			const response = await request.get(`${dir}feed.xml`);
			expect(response.status()).toBe(200);
			const xml = await response.text();
			await page.goto("help.html");
			const parsed = await page.evaluate((text) => {
				const doc = new DOMParser().parseFromString(text, "application/xml");
				const error = doc.querySelector("parsererror");
				const items = [...doc.querySelectorAll("channel > item")];
				return {
					error: error ? error.textContent : null,
					root: doc.documentElement.nodeName,
					language: doc.querySelector("channel > language")?.textContent,
					items: items.length,
					links: items.map((item) => item.querySelector("link")?.textContent),
					withTitle: items.filter(
						(item) => item.querySelector("title")?.textContent,
					).length,
				};
			}, xml);
			expect(parsed.error).toBeNull();
			expect(parsed.root).toBe("rss");
			expect(parsed.language).toMatch(language);
			expect(parsed.items).toBe(30);
			expect(parsed.withTitle).toBe(30);
			for (const href of parsed.links) expect(href).toMatch(link);
		});

		test(`${dir}verse.ics is an iCalendar file with CRLF line endings`, async ({
			request,
		}) => {
			const response = await request.get(`${dir}verse.ics`);
			expect(response.status()).toBe(200);
			expect(response.headers()["content-type"]).toContain("text/calendar");
			const ics = await response.text();
			expect(ics.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
			expect(ics.trimEnd().endsWith("END:VCALENDAR")).toBe(true);
			// Every line break is CRLF: no bare LF or CR.
			expect(ics.replace(/\r\n/g, "")).not.toMatch(/[\r\n]/);
			expect(ics.match(/^BEGIN:VEVENT\r$/gm)?.length).toBeGreaterThan(0);
		});
	}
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
