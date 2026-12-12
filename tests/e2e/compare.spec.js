import AxeBuilder from "@axe-core/playwright";
import { compareRows, diffWords } from "../../public/compare-logic.js";
import { localizedReference } from "../../public/verse-logic.js";
import {
	data,
	expect,
	expectVerse,
	openApp,
	openWithKeyboard,
	otherVerse,
	pressShortcut,
	settle,
	test,
	ui,
} from "./support.js";

const KEYS = Object.keys(data.translations);
const abbr = (key) => data.translations[key].abbr;
const withNiv = otherVerse((v) => Boolean(v.text.niv));
const withoutNiv = otherVerse((v) => !v.text.niv);

const dialog = (page) => page.locator("#compareDialog");
const items = (page) => dialog(page).locator(".compare-item");
const row = (page, key) =>
	items(page).filter({
		has: page.locator(".compare-abbr", {
			hasText: new RegExp(`^${abbr(key)}$`),
		}),
	});

async function openCompare(page) {
	await page.locator("#compareBtn").click();
	await expect(dialog(page)).toBeVisible();
}

test.describe("compare translations", () => {
	test("lists every translation, the selected one first", async ({ page }) => {
		await openApp(page, `?v=${withNiv.id}`);
		await page.locator("#translationSelect").selectOption("kjv");
		await expect(page.locator("#compareBtn")).toHaveText(ui("compare.button"));
		await openCompare(page);

		const order = compareRows(withNiv, data.translations, "kjv").map(
			(r) => r.key,
		);
		expect(order[0]).toBe("kjv");
		await expect(dialog(page).locator(".compare-abbr")).toHaveText(
			order.map(abbr),
		);
		await expect(dialog(page).locator("[data-compare-reference]")).toHaveText(
			withNiv.reference,
		);

		const selected = items(page).first();
		await expect(selected).toHaveAttribute("aria-current", "true");
		await expect(selected.locator(".panel-badge")).toHaveText(
			ui("compare.selected"),
		);
		await expect(
			selected.getByRole("button", {
				name: ui("compare.useAria", { abbr: abbr("kjv") }),
			}),
		).toBeDisabled();
		await expect(
			dialog(page).locator('.compare-item[aria-current="true"]'),
		).toHaveCount(1);
		for (const key of KEYS) {
			await expect(row(page, key).locator(".compare-text")).toHaveText(
				withNiv.text[key],
			);
		}
	});

	test("NIV: a missing text says so, and the notice shows only with NIV text", async ({
		page,
	}) => {
		const notice = dialog(page).locator("[data-compare-notice]");

		await openApp(page, `?v=${withoutNiv.id}`);
		await openCompare(page);
		const niv = row(page, "niv");
		await expect(niv.locator(".compare-missing")).toHaveText(
			ui("compare.unavailable", { abbr: abbr("niv") }),
		);
		await expect(niv.locator(".compare-text")).toHaveCount(0);
		await expect(
			niv.getByRole("button", {
				name: ui("compare.copyAria", { abbr: abbr("niv") }),
			}),
		).toBeDisabled();
		await expect(notice).toBeHidden();
		await page.keyboard.press("Escape");

		await page.goto(`?v=${withNiv.id}`);
		await openCompare(page);
		await expect(row(page, "niv").locator(".compare-text")).toHaveText(
			withNiv.text.niv,
		);
		await expect(notice).toBeVisible();
		await expect(notice).toHaveText(data.translations.niv.notice);
	});

	test("Copy puts the verse on the clipboard and says so", async ({
		page,
		context,
		browserName,
	}) => {
		if (browserName === "chromium") {
			await context.grantPermissions(["clipboard-read", "clipboard-write"]);
		}
		await openApp(page, `?v=${withNiv.id}`);
		await openCompare(page);
		await row(page, "bsb")
			.getByRole("button", {
				name: ui("compare.copyAria", { abbr: abbr("bsb") }),
			})
			.click();
		await expect(page.locator(".toast.success").last()).toHaveText(
			ui("share.copied"),
		);
		if (browserName === "chromium") {
			expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
				`${withNiv.text.bsb} — ${withNiv.reference} (${abbr("bsb")})`,
			);
		}
	});

	test("'Use this translation' switches the card and persists", async ({
		page,
	}) => {
		await openApp(page, `?v=${withNiv.id}`);
		await openCompare(page);
		await row(page, "asv")
			.getByRole("button", {
				name: ui("compare.useAria", { abbr: abbr("asv") }),
			})
			.click();
		await expect(dialog(page)).toBeHidden();
		await expectVerse(page, withNiv, "asv");
		await expect(page.locator("#translationSelect")).toHaveValue("asv");

		await page.reload();
		await expectVerse(page, withNiv, "asv");
		await openCompare(page);
		await expect(items(page).first().locator(".compare-abbr")).toHaveText(
			abbr("asv"),
		);
	});

	test("Show differences marks the words that differ from the selected text", async ({
		page,
	}) => {
		const base = "web";
		await openApp(page, `?v=${withNiv.id}`);
		await openCompare(page);
		const toggle = dialog(page).locator("[data-compare-diff]");
		const hint = dialog(page).locator("[data-compare-hint]");
		await expect(toggle).toBeEnabled();
		await expect(toggle).not.toBeChecked();
		await expect(dialog(page).locator(".compare-text mark")).toHaveCount(0);

		await toggle.check();
		await expect(hint).toHaveText(ui("compare.diffHint", { abbr: abbr(base) }));
		for (const key of KEYS) {
			const info = data.translations[key];
			const marks = row(page, key).locator(".compare-text mark");
			if (key === base) {
				await expect(marks).toHaveCount(0);
			} else if ((info.lang || "en") !== "en") {
				await expect(marks).toHaveCount(0);
				await expect(row(page, key).locator(".compare-note")).toHaveText(
					ui("compare.diffEnglishOnly"),
				);
			} else {
				const expected = diffWords(withNiv.text[base], withNiv.text[key])
					.filter((s) => s.different)
					.map((s) => s.text);
				await expect(marks).toHaveText(expected);
			}
			// The text itself is unchanged by the highlighting.
			await expect(row(page, key).locator(".compare-text")).toHaveText(
				withNiv.text[key],
			);
		}

		await toggle.uncheck();
		await expect(dialog(page).locator(".compare-text mark")).toHaveCount(0);
		await expect(hint).toHaveText("");
	});

	test("differences are off when the selected text is missing", async ({
		page,
	}) => {
		await openApp(page, `?v=${withoutNiv.id}`);
		await page.locator("#translationSelect").selectOption("niv");
		await openCompare(page);
		await expect(dialog(page).locator("[data-compare-diff]")).toBeDisabled();
		await expect(dialog(page).locator("[data-compare-hint]")).toHaveText(
			ui("compare.diffNoBase", { abbr: abbr("niv") }),
		);
	});

	test("C opens it; Esc closes it and focus returns", async ({ page }) => {
		await openApp(page);
		await pressShortcut(page, "c");
		await expect(dialog(page)).toBeVisible();
		await page.keyboard.press("Escape");
		await expect(dialog(page)).toBeHidden();

		const button = page.locator("#compareBtn");
		await openWithKeyboard(button, dialog(page));
		await expect(dialog(page).locator(".panel-close")).toBeFocused();
		await page.keyboard.press("Escape");
		await expect(dialog(page)).toBeHidden();
		await expect(button).toBeFocused();
	});

	test("has no axe violations, with and without differences", async ({
		page,
	}) => {
		const check = async (label) => {
			await settle(page);
			const { violations } = await new AxeBuilder({ page }).analyze();
			expect(
				violations.map(
					(v) =>
						`${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`,
				),
				label,
			).toEqual([]);
		};
		await openApp(page, `?v=${withNiv.id}`);
		await openCompare(page);
		await check("compare dialog");
		await dialog(page).locator("[data-compare-diff]").check();
		await expect(
			dialog(page).locator(".compare-text mark").first(),
		).toBeVisible();
		await check("compare dialog, differences shown");
	});

	test.describe("in a Spanish interface", () => {
		test.use({ locale: "es-MX" });

		test("uses Spanish strings and the Spanish reference", async ({ page }) => {
			await openApp(page, `?v=${withNiv.id}`);
			await expect(page.locator("#compareBtn")).toHaveText(
				ui("compare.button", {}, "es"),
			);
			await openCompare(page);
			await expect(dialog(page).locator("#compareDialogTitle")).toContainText(
				ui("compare.title", {}, "es"),
			);
			await expect(dialog(page).locator("[data-compare-reference]")).toHaveText(
				localizedReference(withNiv, "es"),
			);
			// A fresh Spanish profile reads RVR, so it comes first.
			await expect(items(page).first().locator(".compare-abbr")).toHaveText(
				abbr("rvr"),
			);
			await expect(items(page).first().locator(".panel-badge")).toHaveText(
				ui("compare.selected", {}, "es"),
			);
			await expect(row(page, "rvr").locator(".compare-reference")).toHaveText(
				withNiv.referenceEs,
			);
			await expect(row(page, "kjv").locator(".compare-reference")).toHaveText(
				withNiv.reference,
			);
			await expect(
				row(page, "kjv").getByRole("button", {
					name: ui("compare.useAria", { abbr: abbr("kjv") }, "es"),
				}),
			).toHaveText(ui("compare.use", {}, "es"));
			// Differences need an English base text.
			await expect(dialog(page).locator("[data-compare-diff]")).toBeDisabled();
			await expect(dialog(page).locator("[data-compare-hint]")).toHaveText(
				ui("compare.diffNeedsEnglish", {}, "es"),
			);
		});
	});
});
