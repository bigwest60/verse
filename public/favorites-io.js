/**
 * Back up and restore favorites, memorized verses and history as one JSON
 * file ("daily-verse-backup-YYYY-MM-DD.json").
 *
 * Imports are validated and merged (union, no duplicates, unknown verse ids
 * dropped). Imported values are only ever compared against known verse ids
 * and day keys; nothing from the file is rendered or executed.
 */
import { dateKey, MAX_VIEWS, normalizeHistory } from "./history.js";

export const BACKUP_APP = "daily-verse";
export const BACKUP_VERSION = 1;
/** Largest backup file accepted, in bytes. */
export const MAX_BACKUP_BYTES = 1024 * 1024;

/**
 * @param {Date} date
 * @param {string} [prefix] file name before the date (localized by the UI)
 * @returns {string} e.g. "daily-verse-backup-2026-12-11.json"
 */
export function backupFileName(date, prefix = "daily-verse-backup") {
	return `${prefix}-${dateKey(date)}.json`;
}

/**
 * The backup object to save.
 * @param {{ favorites: string[], memorized: string[],
 *   history: { days: string[], views: { id: string, date: string }[] } }} data
 * @param {Date} [now]
 */
export function createBackup(
	{ favorites, memorized, history },
	now = new Date(),
) {
	return {
		app: BACKUP_APP,
		version: BACKUP_VERSION,
		exportedAt: now.toISOString(),
		favorites: [...favorites],
		memorized: [...memorized],
		history: {
			days: [...history.days],
			views: history.views.map((v) => ({ ...v })),
		},
	};
}

/** Ids from a list, in order, without duplicates; counts what was dropped. */
function cleanIds(list, known) {
	const seen = new Set();
	const ids = [];
	let ignored = 0;
	for (const id of list) {
		if (typeof id !== "string" || !known.has(id)) {
			ignored++;
			continue;
		}
		if (seen.has(id)) continue;
		seen.add(id);
		ids.push(id);
	}
	return { ids, ignored };
}

/**
 * Read and validate a backup file's text.
 * @param {string} text
 * @param {Iterable<string>} knownIds ids of the verses in verses.json
 * @returns {{ ok: true, data: { favorites: string[], memorized: string[],
 *   history: { days: string[], views: { id: string, date: string }[] } },
 *   ignored: number } | { ok: false, error: string, code: string, field?: string }}
 *   `ignored` counts entries dropped because their verse id is unknown;
 *   `code` (json, app, version, newer, list, history) names the problem so the
 *   UI can word it in its language (`error` is the English wording).
 */
export function parseBackup(text, knownIds) {
	let value;
	try {
		value = JSON.parse(text);
	} catch {
		return {
			ok: false,
			code: "json",
			error: "That file isn't a Daily Verse backup (not valid JSON).",
		};
	}
	if (
		!value ||
		typeof value !== "object" ||
		Array.isArray(value) ||
		value.app !== BACKUP_APP
	) {
		return {
			ok: false,
			code: "app",
			error: "That file isn't a Daily Verse backup.",
		};
	}
	if (!Number.isInteger(value.version) || value.version < 1) {
		return {
			ok: false,
			code: "version",
			error: "That backup has no valid version number.",
		};
	}
	if (value.version > BACKUP_VERSION) {
		return {
			ok: false,
			code: "newer",
			error:
				"That backup was made by a newer version of Daily Verse. Reload the page and try again.",
		};
	}
	for (const key of ["favorites", "memorized"]) {
		if (value[key] !== undefined && !Array.isArray(value[key])) {
			return {
				ok: false,
				code: "list",
				field: key,
				error: `That backup is damaged (${key} is not a list).`,
			};
		}
	}
	const history = value.history;
	if (
		history !== undefined &&
		(!history ||
			typeof history !== "object" ||
			Array.isArray(history) ||
			(history.days !== undefined && !Array.isArray(history.days)) ||
			(history.views !== undefined && !Array.isArray(history.views)))
	) {
		return {
			ok: false,
			code: "history",
			error: "That backup is damaged (history is not valid).",
		};
	}

	const known = new Set(knownIds);
	const favorites = cleanIds(value.favorites ?? [], known);
	const memorized = cleanIds(value.memorized ?? [], known);
	const views = history?.views ?? [];
	const cleanHistory = normalizeHistory(history ?? {}, known);
	const droppedViews = views.filter(
		(v) =>
			v &&
			typeof v === "object" &&
			typeof v.id === "string" &&
			!known.has(v.id),
	).length;
	return {
		ok: true,
		data: {
			favorites: favorites.ids,
			memorized: memorized.ids,
			history: cleanHistory,
		},
		ignored: favorites.ignored + memorized.ignored + droppedViews,
	};
}

/**
 * Merge a parsed backup into the current data. Favorites and memorized keep
 * their current order with new ids added after; history days are a union;
 * history views are a union sorted newest day first (capped).
 * @param {{ favorites: string[], memorized: string[],
 *   history: { days: string[], views: { id: string, date: string }[] } }} current
 * @param {typeof current} incoming
 * @returns {{ data: typeof current,
 *   added: { favorites: number, memorized: number, views: number, days: number } }}
 */
export function mergeBackup(current, incoming) {
	const union = (a, b) => {
		const have = new Set(a);
		const extra = b.filter((id) => !have.has(id) && have.add(id));
		return { list: [...a, ...extra], added: extra.length };
	};
	const favorites = union(current.favorites, incoming.favorites);
	const memorized = union(current.memorized, incoming.memorized);
	const days = union(current.history.days, incoming.history.days);

	const viewKey = (v) => `${v.date} ${v.id}`;
	const haveViews = new Set(current.history.views.map(viewKey));
	const newViews = incoming.history.views.filter(
		(v) => !haveViews.has(viewKey(v)) && haveViews.add(viewKey(v)),
	);
	// Stable sort: within a day, current entries keep their place ahead of
	// imported ones.
	const views = [...current.history.views, ...newViews]
		.map((v, i) => ({ v, i }))
		.sort((a, b) =>
			a.v.date < b.v.date ? 1 : a.v.date > b.v.date ? -1 : a.i - b.i,
		)
		.map(({ v }) => v)
		.slice(0, MAX_VIEWS);

	return {
		data: {
			favorites: favorites.list,
			memorized: memorized.list,
			history: normalizeHistory({ days: days.list, views }),
		},
		added: {
			favorites: favorites.added,
			memorized: memorized.added,
			views: newViews.length,
			days: days.added,
		},
	};
}

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

/**
 * "2 favorites, 1 memorized verse and 14 history entries", or "" when
 * nothing is new.
 * @param {{ favorites: number, memorized: number, views: number, days: number }} added
 * @returns {string}
 */
export function describeAdded(added) {
	const parts = [];
	if (added.favorites)
		parts.push(plural(added.favorites, "favorite", "favorites"));
	if (added.memorized)
		parts.push(plural(added.memorized, "memorized verse", "memorized verses"));
	if (added.views)
		parts.push(plural(added.views, "history entry", "history entries"));
	else if (added.days)
		parts.push(plural(added.days, "visit day", "visit days"));
	if (parts.length <= 1) return parts.join("");
	return `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
}
