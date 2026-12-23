'use strict';

const { shared } = require('./contract');

const MAX_RANGE_DAYS = 366;
const MAX_RANGE_MS = MAX_RANGE_DAYS * 24 * 60 * 60 * 1000;

// The shape each date argument must have is declared in the contract, which
// also publishes it in the AsyncAPI document.
const DATE_SHAPE = Object.fromEntries(
	shared.commands.getCalendar.args.map(({ name, pattern }) => [name, new RegExp(pattern)])
);

/**
 * Why the calendar could not be read. The message is fixed text, at most with
 * an error code: never a supplied date or anything Graph wrote, so a transport
 * may log it or return it.
 *
 * `reason` is `invalid-range` (the dates were refused), `unavailable` (Graph was
 * not asked or did not answer) or `failed` (Graph answered with an error).
 * `code` is set once a request was attempted.
 */
class CalendarExportError extends Error {
	constructor(reason, message, code) {
		super(message);
		this.name = 'CalendarExportError';
		this.reason = reason;
		this.code = code;
	}
}

// Date.parse rolls a day the month does not have into the next month
// (2025-02-30 becomes 2 March), while Graph would be sent the original text.
function isRealDay(value) {
	const [year, month, day] = value.slice(0, 10).split('-').map(Number);
	const date = new Date(0);
	date.setUTCFullYear(year, month - 1, day);
	return date.getUTCMonth() === month - 1;
}

function toTime(value, shape) {
	if (typeof value !== 'string' || !shape.test(value) || !isRealDay(value)) return Number.NaN;
	return Date.parse(value);
}

function checkRange(startDate, endDate) {
	const start = toTime(startDate, DATE_SHAPE.startDate);
	const end = toTime(endDate, DATE_SHAPE.endDate);
	if (Number.isNaN(start) || Number.isNaN(end)) {
		throw new CalendarExportError('invalid-range', 'startDate and endDate must be ISO 8601 dates or date-times');
	}
	if (start >= end) {
		throw new CalendarExportError('invalid-range', 'startDate must be before endDate');
	}
	if (end - start > MAX_RANGE_MS) {
		throw new CalendarExportError('invalid-range', `the range is longer than ${MAX_RANGE_DAYS} days`);
	}
}

// Graph's codes are short identifiers; any other text is not passed on.
const GRAPH_CODE = /^[\w.-]{1,64}$/;

const noAnswer = (code) => new CalendarExportError(
	'unavailable', 'Microsoft Graph did not answer; Teams may still be signing in', code
);

/**
 * Asks Microsoft Graph for the calendar events between two dates, for the
 * transports that export them. Each transport checks its own opt-in first.
 *
 * @param {object|null} graphApiClient - The Graph client, null when there is none
 * @param {{ startDate: string, endDate: string }} range
 * @returns {Promise<{ success: true, data: object }>} The Graph client's result
 * @throws {CalendarExportError}
 */
async function readCalendar(graphApiClient, { startDate, endDate }) {
	checkRange(startDate, endDate);
	if (!graphApiClient) {
		throw new CalendarExportError('unavailable', 'the Graph API client is not available');
	}

	let result;
	try {
		result = await graphApiClient.getCalendarView(startDate, endDate);
	} catch (error) {
		throw noAnswer(error?.code ?? error?.name ?? 'unknown');
	}
	if (result.success) return result;

	const graphCode = result.data?.error?.code;
	const code = typeof graphCode === 'string' && GRAPH_CODE.test(graphCode) ? graphCode : result.status;
	if (code === undefined) throw noAnswer('unknown');
	throw new CalendarExportError('failed', `Microsoft Graph refused the request (${code})`, code);
}

module.exports = { readCalendar, CalendarExportError };
