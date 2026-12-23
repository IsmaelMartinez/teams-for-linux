'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');

const { readCalendar, CalendarExportError } = require('../../app/control/calendarExport');
const TeamsControlService = require('../../app/control/teamsControlService');

// The accepted and refused dates are covered through the MQTT command
// (mqttCalendarCommand.test.js), which uses the same function.
const range = { startDate: '2026-01-05', endDate: '2026-01-09' };
const graph = (result) => ({ getCalendarView: async () => result });

describe('readCalendar', () => {
	it('checks the dates before the Graph client', async () => {
		await assert.rejects(readCalendar(null, { startDate: 'tomorrow', endDate: '2026-01-09' }), (error) => {
			assert.ok(error instanceof CalendarExportError);
			assert.equal(error.reason, 'invalid-range');
			assert.equal(error.code, undefined);
			assert.ok(!error.message.includes('tomorrow'));
			return true;
		});
	});

	it('tells an unanswered request from one Graph refused', async () => {
		const secret = 'SECRET-MESSAGE';
		for (const [client, reason, code] of [
			[null, 'unavailable', undefined],
			[graph({ success: false, error: 'Failed to acquire token' }), 'unavailable', 'unknown'],
			[{ getCalendarView: async () => { throw Object.assign(new Error(secret), { code: 'ECONNRESET' }); } }, 'unavailable', 'ECONNRESET'],
			[graph({ success: false, status: 403, error: secret, data: { error: { code: 'ErrorAccessDenied', message: secret } } }), 'failed', 'ErrorAccessDenied'],
			[graph({ success: false, status: 500, error: secret }), 'failed', 500],
			[graph({ success: false, status: 400, data: { error: { code: `${secret}\nwith text` } } }), 'failed', 400],
		]) {
			await assert.rejects(readCalendar(client, range), (error) => {
				assert.deepEqual([error.reason, error.code], [reason, code]);
				assert.ok(!error.message.includes(secret));
				return true;
			});
		}
	});
});

describe('TeamsControlService.getCalendar', () => {
	it('looks the Graph client up per call and returns the calendarView response', async () => {
		let client = null;
		const control = new TeamsControlService({ getGraphApiClient: () => client });
		await assert.rejects(control.getCalendar(range.startDate, range.endDate), { reason: 'unavailable' });
		const requests = [];
		client = { getCalendarView: async (...args) => { requests.push(args); return { success: true, data: { value: [] } }; } };
		assert.deepEqual(await control.getCalendar(range.startDate, range.endDate), { value: [] });
		assert.deepEqual(requests, [[range.startDate, range.endDate]]);
	});
});
