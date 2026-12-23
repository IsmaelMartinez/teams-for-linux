'use strict';

const { errorCode } = require('./index');
const { readCalendar, CalendarExportError } = require('../control/calendarExport');

/**
 * Handles the get-calendar command: asks Microsoft Graph for the events
 * between two dates and publishes them, not retained, to the calendar topic.
 *
 * The dates come from whoever can publish to the command topic, so nothing
 * they supplied is logged, only fixed text and error codes.
 *
 * @param {object} deps
 * @param {() => object|null} deps.getGraphApiClient - The Graph client, resolved
 *   per command because it is created after MQTT starts
 * @param {object} deps.mqttClient - The MQTTClient the calendar is published with
 * @param {object} deps.config - The app configuration
 * @returns {({ startDate, endDate }) => Promise<void>}
 */
function createCalendarCommandHandler({ getGraphApiClient, mqttClient, config }) {
	return async function handleGetCalendarCommand({ startDate, endDate } = {}) {
		console.info('[MQTT] get-calendar command received');

		if (config.mqtt?.calendarExport?.enabled !== true) {
			console.warn('[MQTT] get-calendar refused: set mqtt.calendarExport.enabled to true to allow it');
			return;
		}

		try {
			const result = await readCalendar(getGraphApiClient(), { startDate, endDate });
			await mqttClient.publishToTopic('calendar', result, { retain: false });
			console.info('[MQTT] Calendar data published');
		} catch (error) {
			if (error instanceof CalendarExportError && error.code === undefined) {
				console.warn(`[MQTT] get-calendar refused: ${error.message}`);
			} else {
				console.error('[MQTT] get-calendar failed:', errorCode(error));
			}
		}
	};
}

module.exports = { createCalendarCommandHandler };
