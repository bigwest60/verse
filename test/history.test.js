import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
	dateKey,
	dayHeading,
	groupViewsByDate,
	isDateKey,
	MAX_VIEWS,
	parseHistory,
	recordDay,
	recordView,
	shiftDateKey,
	streakLength,
} from "../public/history.js";

// Run the date tests in a time zone with daylight saving.
const originalTZ = process.env.TZ;
beforeAll(() => {
	process.env.TZ = "America/New_York";
});
afterAll(() => {
	process.env.TZ = originalTZ;
});

describe("dateKey", () => {
	it("uses the local calendar day", () => {
		expect(dateKey(new Date(2026, 0, 5, 0, 1))).toBe("2026-01-05");
		expect(dateKey(new Date(2026, 11, 31, 23, 59))).toBe("2026-12-31");
	});

	it("is the same all day across a DST change", () => {
		// 2026-03-08 is 23 hours long in New York; 2026-11-01 is 25.
		expect(dateKey(new Date(2026, 2, 8, 0, 30))).toBe("2026-03-08");
		expect(dateKey(new Date(2026, 2, 8, 23, 30))).toBe("2026-03-08");
		expect(dateKey(new Date(2026, 10, 1, 0, 30))).toBe("2026-11-01");
		expect(dateKey(new Date(2026, 10, 1, 23, 30))).toBe("2026-11-01");
	});
});

describe("shiftDateKey / isDateKey", () => {
	it("crosses month, year and leap-day boundaries", () => {
		expect(shiftDateKey("2026-03-01", -1)).toBe("2026-02-28");
		expect(shiftDateKey("2028-03-01", -1)).toBe("2028-02-29");
		expect(shiftDateKey("2027-01-01", -1)).toBe("2026-12-31");
		expect(shiftDateKey("2026-12-31", 1)).toBe("2027-01-01");
		expect(shiftDateKey("2026-03-09", -1)).toBe("2026-03-08");
		expect(shiftDateKey("2026-11-02", -1)).toBe("2026-11-01");
	});

	it("rejects impossible dates", () => {
		expect(isDateKey("2026-12-11")).toBe(true);
		expect(isDateKey("2026-02-30")).toBe(false);
		expect(isDateKey("2026-13-01")).toBe(false);
		expect(isDateKey("26-1-1")).toBe(false);
		expect(isDateKey(20261211)).toBe(false);
	});
});

describe("streakLength", () => {
	it("counts consecutive days ending today", () => {
		expect(
			streakLength(["2026-12-11", "2026-12-10", "2026-12-09"], "2026-12-11"),
		).toBe(3);
	});

	it("still counts a run ending yesterday when today isn't recorded yet", () => {
		expect(streakLength(["2026-12-10", "2026-12-09"], "2026-12-11")).toBe(2);
	});

	it("is 0 when the last visit was before yesterday", () => {
		expect(streakLength(["2026-12-09", "2026-12-08"], "2026-12-11")).toBe(0);
		expect(streakLength([], "2026-12-11")).toBe(0);
	});

	it("stops at a gap", () => {
		expect(
			streakLength(["2026-12-11", "2026-12-10", "2026-12-08"], "2026-12-11"),
		).toBe(2);
	});

	it("runs across month and year ends, in any order", () => {
		expect(
			streakLength(
				["2027-01-02", "2026-12-30", "2027-01-01", "2026-12-31"],
				"2027-01-02",
			),
		).toBe(4);
		expect(
			streakLength(["2026-03-01", "2026-02-28", "2026-02-27"], "2026-03-01"),
		).toBe(3);
		expect(
			streakLength(["2028-03-01", "2028-02-29", "2028-02-28"], "2028-03-01"),
		).toBe(3);
	});

	it("runs across DST changes", () => {
		const days = ["2026-03-09", "2026-03-08", "2026-03-07"];
		expect(streakLength(days, "2026-03-09")).toBe(3);
		expect(
			streakLength(["2026-11-02", "2026-11-01", "2026-10-31"], "2026-11-02"),
		).toBe(3);
	});

	it("matches visits recorded through dateKey at any hour", () => {
		const visits = [
			new Date(2026, 2, 7, 23, 50),
			new Date(2026, 2, 8, 3, 30), // just after the spring-forward gap
			new Date(2026, 2, 9, 0, 5),
		].map(dateKey);
		expect(streakLength(visits, dateKey(new Date(2026, 2, 9, 22, 0)))).toBe(3);
	});
});

describe("parseHistory", () => {
	it("tolerates missing and corrupt data", () => {
		const empty = { days: [], views: [] };
		expect(parseHistory(null)).toEqual(empty);
		expect(parseHistory("{oops")).toEqual(empty);
		expect(parseHistory("[1,2]")).toEqual(empty);
		expect(parseHistory('"x"')).toEqual(empty);
		expect(parseHistory('{"days":7,"views":{}}')).toEqual(empty);
	});

	it("drops bad entries and unknown ids, sorts and de-duplicates days", () => {
		const raw = JSON.stringify({
			days: ["2026-12-09", "2026-12-11", "bad", "2026-12-09", 5],
			views: [
				{ id: "a", date: "2026-12-11" },
				{ id: "a", date: "2026-12-11" },
				{ id: "zzz", date: "2026-12-11" },
				{ id: "b", date: "nope" },
				null,
				"a",
				{ id: "b", date: "2026-12-09" },
			],
		});
		expect(parseHistory(raw, ["a", "b"])).toEqual({
			days: ["2026-12-11", "2026-12-09"],
			views: [
				{ id: "a", date: "2026-12-11" },
				{ id: "b", date: "2026-12-09" },
			],
		});
	});
});

describe("recordDay / recordView", () => {
	it("records a day once", () => {
		const h = recordDay(
			recordDay({ days: [], views: [] }, "2026-12-11"),
			"2026-12-11",
		);
		expect(h.days).toEqual(["2026-12-11"]);
	});

	it("puts views newest first, one per verse per day, and counts the day", () => {
		let h = { days: [], views: [] };
		h = recordView(h, "a", "2026-12-10");
		h = recordView(h, "b", "2026-12-11");
		h = recordView(h, "a", "2026-12-11");
		h = recordView(h, "b", "2026-12-11");
		expect(h.views).toEqual([
			{ id: "b", date: "2026-12-11" },
			{ id: "a", date: "2026-12-11" },
			{ id: "a", date: "2026-12-10" },
		]);
		expect(h.days).toEqual(["2026-12-11", "2026-12-10"]);
	});

	it("caps the list", () => {
		let h = { days: [], views: [] };
		for (let i = 0; i < MAX_VIEWS + 20; i++)
			h = recordView(h, `v${i}`, "2026-12-11");
		expect(h.views).toHaveLength(MAX_VIEWS);
		expect(h.views[0].id).toBe(`v${MAX_VIEWS + 19}`);
	});
});

describe("groupViewsByDate / dayHeading", () => {
	it("groups consecutive views by day", () => {
		const groups = groupViewsByDate([
			{ id: "a", date: "2026-12-11" },
			{ id: "b", date: "2026-12-11" },
			{ id: "c", date: "2026-12-09" },
		]);
		expect(groups.map((g) => [g.date, g.views.length])).toEqual([
			["2026-12-11", 2],
			["2026-12-09", 1],
		]);
	});

	it("names today and yesterday, adds the year only for other years", () => {
		expect(dayHeading("2026-12-11", "2026-12-11")).toBe("Today");
		expect(dayHeading("2026-12-10", "2026-12-11")).toBe("Yesterday");
		expect(dayHeading("2026-12-31", "2027-01-01")).toBe("Yesterday");
		expect(dayHeading("2026-12-07", "2026-12-11")).toBe("Mon, Dec 7");
		expect(dayHeading("2025-12-07", "2026-12-11")).toBe("Sun, Dec 7, 2025");
	});

	it("takes the locale and the words for today and yesterday", () => {
		const es = { today: "Hoy", yesterday: "Ayer" };
		expect(dayHeading("2026-12-11", "2026-12-11", "es-419", es)).toBe("Hoy");
		expect(dayHeading("2026-12-10", "2026-12-11", "es-419", es)).toBe("Ayer");
		expect(dayHeading("2026-12-07", "2026-12-11", "es-419", es)).toMatch(
			/^lun.* 7 dic/,
		);
	});
});
