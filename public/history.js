/**
 * Daily streak and reading history.
 *
 * Stored on this device only, as JSON under `localStorage.history`:
 *   { days: ["2026-12-11", ...], views: [{ id, date }, ...] }
 * `days` are the local calendar days the visitor opened the app (newest
 * first); `views` are the verses they looked at, newest first, one entry per
 * verse per day. Dates are local "YYYY-MM-DD" keys, so the day a visit counts
 * for never depends on the hour, the time zone offset or daylight saving.
 *
 * The functions here are pure (no DOM, no storage); app.js does the I/O.
 */

export const HISTORY_KEY = "history";
export const MAX_VIEWS = 500;
export const MAX_DAYS = 1000;

const DAY_MS = 86400000;
const KEY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

const pad = (n) => String(n).padStart(2, "0");

/**
 * Local calendar day of a date, as "YYYY-MM-DD".
 * @param {Date} date
 * @returns {string}
 */
export function dateKey(date) {
	return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/**
 * The day `days` after (or before, when negative) a day key. Works on the
 * calendar date alone (UTC arithmetic), so a 23- or 25-hour DST day is still
 * one day.
 * @param {string} key "YYYY-MM-DD"
 * @param {number} days
 * @returns {string}
 */
export function shiftDateKey(key, days) {
	const [, y, m, d] = KEY_RE.exec(key) || [];
	const t = Date.UTC(Number(y), Number(m) - 1, Number(d)) + days * DAY_MS;
	const date = new Date(t);
	return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
}

/**
 * Whether `key` is a real calendar day in "YYYY-MM-DD" form.
 * @param {unknown} key
 * @returns {boolean}
 */
export function isDateKey(key) {
	return (
		typeof key === "string" && KEY_RE.test(key) && shiftDateKey(key, 0) === key
	);
}

/** @returns {{ days: string[], views: { id: string, date: string }[] }} */
export function emptyHistory() {
	return { days: [], views: [] };
}

/**
 * Clean up a history value: invalid days and views are dropped, days are
 * de-duplicated and sorted newest first, views keep their order (newest first)
 * with one entry per verse per day, unknown verse ids are dropped when
 * `knownIds` is given, and both lists are capped.
 * @param {unknown} value parsed JSON (or anything)
 * @param {Iterable<string>} [knownIds]
 * @returns {{ days: string[], views: { id: string, date: string }[] }}
 */
export function normalizeHistory(value, knownIds) {
	if (!value || typeof value !== "object" || Array.isArray(value)) {
		return emptyHistory();
	}
	const known = knownIds ? new Set(knownIds) : null;
	const days = Array.isArray(value.days)
		? [...new Set(value.days.filter(isDateKey))]
				.sort()
				.reverse()
				.slice(0, MAX_DAYS)
		: [];
	const views = [];
	const seen = new Set();
	for (const view of Array.isArray(value.views) ? value.views : []) {
		if (!view || typeof view !== "object") continue;
		const { id, date } = view;
		if (typeof id !== "string" || !isDateKey(date)) continue;
		if (known && !known.has(id)) continue;
		const key = `${date} ${id}`;
		if (seen.has(key)) continue;
		seen.add(key);
		views.push({ id, date });
		if (views.length >= MAX_VIEWS) break;
	}
	return { days, views };
}

/**
 * Parse the stored history. Corrupt or missing data gives an empty history.
 * @param {string | null | undefined} raw value from localStorage
 * @param {Iterable<string>} [knownIds]
 */
export function parseHistory(raw, knownIds) {
	let value = null;
	try {
		value = JSON.parse(raw ?? "null");
	} catch {
		// Corrupt: start over.
	}
	return normalizeHistory(value, knownIds);
}

/**
 * Record that the app was opened on `day`.
 * @param {{ days: string[], views: object[] }} history
 * @param {string} day "YYYY-MM-DD"
 */
export function recordDay(history, day) {
	if (history.days.includes(day)) return history;
	const days = [day, ...history.days].sort().reverse().slice(0, MAX_DAYS);
	return { ...history, days };
}

/**
 * Record that verse `id` was viewed on `day` (which also counts the day). A
 * verse seen again the same day moves to the top instead of repeating.
 * @param {{ days: string[], views: { id: string, date: string }[] }} history
 * @param {string} id
 * @param {string} day "YYYY-MM-DD"
 */
export function recordView(history, id, day) {
	const withDay = recordDay(history, day);
	const views = [
		{ id, date: day },
		...withDay.views.filter((v) => !(v.id === id && v.date === day)),
	].slice(0, MAX_VIEWS);
	return { ...withDay, views };
}

/**
 * Length of the run of consecutive visit days ending today. If today is not
 * recorded yet, the run may end yesterday (the streak is still alive until
 * the day is over); otherwise it is 0.
 * @param {string[]} days "YYYY-MM-DD" keys, any order
 * @param {string} today "YYYY-MM-DD"
 * @returns {number}
 */
export function streakLength(days, today) {
	const set = new Set(days);
	let cursor = set.has(today) ? today : shiftDateKey(today, -1);
	let count = 0;
	while (set.has(cursor)) {
		count++;
		cursor = shiftDateKey(cursor, -1);
	}
	return count;
}

/**
 * Views grouped by day, keeping their order.
 * @template {{ date: string }} V
 * @param {V[]} views
 * @returns {{ date: string, views: V[] }[]}
 */
export function groupViewsByDate(views) {
	const groups = [];
	for (const view of views) {
		const last = groups[groups.length - 1];
		if (last && last.date === view.date) last.views.push(view);
		else groups.push({ date: view.date, views: [view] });
	}
	return groups;
}

/**
 * Heading for a day group: "Today", "Yesterday", else e.g. "Mon, Dec 7"
 * (with the year when it is not this year).
 * @param {string} day "YYYY-MM-DD"
 * @param {string} today "YYYY-MM-DD"
 * @param {string} [locale]
 * @param {{ today: string, yesterday: string }} [labels] words for the two
 *   relative days, in the locale's language
 * @returns {string}
 */
export function dayHeading(
	day,
	today,
	locale = "en-US",
	labels = { today: "Today", yesterday: "Yesterday" },
) {
	if (day === today) return labels.today;
	if (day === shiftDateKey(today, -1)) return labels.yesterday;
	const [, y, m, d] = KEY_RE.exec(day) || [];
	const date = new Date(Date.UTC(Number(y), Number(m) - 1, Number(d)));
	return date.toLocaleDateString(locale, {
		weekday: "short",
		month: "short",
		day: "numeric",
		...(day.slice(0, 4) === today.slice(0, 4) ? {} : { year: "numeric" }),
		timeZone: "UTC",
	});
}
