import { describe, expect, it } from "vitest";
import {
	BACKUP_VERSION,
	backupFileName,
	createBackup,
	describeAdded,
	mergeBackup,
	parseBackup,
} from "../public/favorites-io.js";
import { MESSAGES } from "../public/i18n.js";

const known = ["a", "b", "c", "d"];
const empty = () => ({
	favorites: [],
	memorized: [],
	history: { days: [], views: [] },
});

describe("backupFileName", () => {
	it("uses the local date", () => {
		expect(backupFileName(new Date(2026, 11, 1, 23, 59))).toBe(
			"daily-verse-backup-2026-12-01.json",
		);
	});
	it("takes a localized prefix", () => {
		expect(
			backupFileName(new Date(2026, 11, 1), "versiculo-diario-respaldo"),
		).toBe("versiculo-diario-respaldo-2026-12-01.json");
	});
});

describe("createBackup / parseBackup", () => {
	const data = {
		favorites: ["a", "b"],
		memorized: ["b"],
		history: { days: ["2026-12-11"], views: [{ id: "a", date: "2026-12-11" }] },
	};

	it("round-trips", () => {
		const backup = createBackup(data, new Date("2026-12-11T12:00:00Z"));
		expect(backup).toMatchObject({
			app: "daily-verse",
			version: BACKUP_VERSION,
		});
		expect(backup.exportedAt).toBe("2026-12-11T12:00:00.000Z");
		const parsed = parseBackup(JSON.stringify(backup), known);
		expect(parsed).toEqual({ ok: true, data, ignored: 0 });
	});

	it("drops unknown ids, duplicates and non-strings, and counts them", () => {
		const parsed = parseBackup(
			JSON.stringify({
				app: "daily-verse",
				version: 1,
				favorites: ["a", "zzz", "a", 3, "<img src=x onerror=alert(1)>"],
				memorized: ["c"],
				history: {
					views: [
						{ id: "nope", date: "2026-12-11" },
						{ id: "b", date: "2026-12-10" },
					],
				},
			}),
			known,
		);
		expect(parsed.ok).toBe(true);
		expect(parsed.data.favorites).toEqual(["a"]);
		expect(parsed.data.memorized).toEqual(["c"]);
		expect(parsed.data.history.views).toEqual([
			{ id: "b", date: "2026-12-10" },
		]);
		expect(parsed.ignored).toBe(4);
	});

	it("accepts a backup with only some sections", () => {
		const parsed = parseBackup(
			'{"app":"daily-verse","version":1,"favorites":["d"]}',
			known,
		);
		expect(parsed.ok).toBe(true);
		expect(parsed.data).toEqual({ ...empty(), favorites: ["d"] });
	});

	it.each([
		["not JSON", "{oops"],
		["an array", "[]"],
		["another app's file", '{"app":"other","version":1}'],
		["no version", '{"app":"daily-verse"}'],
		["a string version", '{"app":"daily-verse","version":"1"}'],
		["a future version", '{"app":"daily-verse","version":99}'],
		[
			"favorites not a list",
			'{"app":"daily-verse","version":1,"favorites":"a"}',
		],
		["history not an object", '{"app":"daily-verse","version":1,"history":[]}'],
		[
			"history views not a list",
			'{"app":"daily-verse","version":1,"history":{"views":5}}',
		],
	])("rejects %s", (_label, text) => {
		const parsed = parseBackup(text, known);
		expect(parsed.ok).toBe(false);
		expect(parsed.error).toMatch(/\S/);
	});

	it.each([
		["not json", "{", "json"],
		["another app", '{"app":"x","version":1}', "app"],
		["bad version", '{"app":"daily-verse","version":"1"}', "version"],
		["newer version", '{"app":"daily-verse","version":99}', "newer"],
		["not a list", '{"app":"daily-verse","version":1,"memorized":{}}', "list"],
		["bad history", '{"app":"daily-verse","version":1,"history":[]}', "history"],
	])("names the problem with a code (%s), for the UI to translate", (_l, text, code) => {
		const parsed = parseBackup(text, known);
		expect(parsed.code).toBe(code);
		expect(MESSAGES.en[`backup.error.${code}`]).toBeTruthy();
		expect(MESSAGES.es[`backup.error.${code}`]).toBeTruthy();
		if (code === "list") expect(parsed.field).toBe("memorized");
	});
});

describe("mergeBackup", () => {
	it("unions without duplicates and reports what was added", () => {
		const current = {
			favorites: ["a", "b"],
			memorized: [],
			history: {
				days: ["2026-12-11", "2026-12-10"],
				views: [
					{ id: "a", date: "2026-12-11" },
					{ id: "b", date: "2026-12-10" },
				],
			},
		};
		const incoming = {
			favorites: ["c", "b"],
			memorized: ["b"],
			history: {
				days: ["2026-12-10", "2026-12-09"],
				views: [
					{ id: "c", date: "2026-12-11" },
					{ id: "b", date: "2026-12-10" },
					{ id: "d", date: "2026-12-09" },
				],
			},
		};
		const { data, added } = mergeBackup(current, incoming);
		expect(data.favorites).toEqual(["a", "b", "c"]);
		expect(data.memorized).toEqual(["b"]);
		expect(data.history.days).toEqual([
			"2026-12-11",
			"2026-12-10",
			"2026-12-09",
		]);
		expect(data.history.views).toEqual([
			{ id: "a", date: "2026-12-11" },
			{ id: "c", date: "2026-12-11" },
			{ id: "b", date: "2026-12-10" },
			{ id: "d", date: "2026-12-09" },
		]);
		expect(added).toEqual({ favorites: 1, memorized: 1, views: 2, days: 1 });
	});

	it("adds nothing when importing the same data twice", () => {
		const data = { ...empty(), favorites: ["a"] };
		const { added } = mergeBackup(data, data);
		expect(added).toEqual({ favorites: 0, memorized: 0, views: 0, days: 0 });
		expect(describeAdded(added)).toBe("");
	});
});

describe("describeAdded", () => {
	it("lists what is new", () => {
		expect(
			describeAdded({ favorites: 2, memorized: 1, views: 14, days: 3 }),
		).toBe("2 favorites, 1 memorized verse and 14 history entries");
		expect(
			describeAdded({ favorites: 1, memorized: 0, views: 0, days: 0 }),
		).toBe("1 favorite");
		expect(
			describeAdded({ favorites: 0, memorized: 0, views: 0, days: 2 }),
		).toBe("2 visit days");
	});
});
