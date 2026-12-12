import fs from "node:fs";
import {
	expect,
	openApp,
	pressShortcut,
	TODAY,
	test,
	ui,
	visibleBackground,
} from "./support.js";

test("Save image downloads a PNG of the verse", async ({ page }, testInfo) => {
	await openApp(page);
	const [download] = await Promise.all([
		page.waitForEvent("download"),
		page.locator("#saveImageBtn").click(),
	]);
	const slug = TODAY.reference
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, "-")
		.replace(/^-|-$/g, "");
	expect(download.suggestedFilename()).toBe(`${slug}.png`);
	const file = testInfo.outputPath(download.suggestedFilename());
	await download.saveAs(file);
	const png = fs.readFileSync(file);
	expect(png.subarray(0, 8)).toEqual(
		Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
	);
	// IHDR: a real, non-trivial image.
	const width = png.readUInt32BE(16);
	const height = png.readUInt32BE(20);
	expect(width).toBeGreaterThanOrEqual(600);
	expect(height).toBeGreaterThanOrEqual(600);
	await expect(page.locator(".toast.success").last()).toHaveText(
		ui("image.saved"),
	);
});

test("dark mode toggle persists after a reload", async ({ page }) => {
	const html = page.locator("html");
	await openApp(page);
	await expect(html).toHaveAttribute("data-theme", "light");
	await expect
		.poll(() => visibleBackground(page))
		.toMatch(new RegExp(`bg-${TODAY.theme}-\\d+\\.`));

	await page.locator("#themeToggle").click();
	await expect(html).toHaveAttribute("data-theme", "dark");
	await expect
		.poll(() => visibleBackground(page))
		.toMatch(new RegExp(`bg-${TODAY.theme}-dark-`));

	await page.reload();
	await expect(html).toHaveAttribute("data-theme", "dark");
	await expect
		.poll(() => visibleBackground(page))
		.toMatch(new RegExp(`bg-${TODAY.theme}-dark-`));

	// T toggles back.
	await pressShortcut(page, "t");
	await expect(html).toHaveAttribute("data-theme", "light");
	await page.reload();
	await expect(html).toHaveAttribute("data-theme", "light");
});
