'use strict';

// MQTT actions that run through the transport-neutral control service
// (app/control/teamsControlService.js), the same one D-Bus uses, instead of a
// keyboard shortcut. The service validates the status and returns true when the
// action was dispatched.
const CONTROL_ACTIONS = {
	'accept-audio': (control) => control.acceptAudio(),
	'accept-video': (control) => control.acceptVideo(),
	'decline': (control) => control.declineCall(),
	'set-status': (control, { status }) => control.setStatus(status),
	'reset-status': (control) => control.resetStatus(),
};

function isControlAction(action) {
	return Object.hasOwn(CONTROL_ACTIONS, action);
}

/**
 * @param {object} control - The TeamsControlService
 * @param {{ action: string, status?: string }} command - A command whose action passes isControlAction
 * @returns {boolean} Whether the action was dispatched to Teams
 */
function runControlAction(control, command) {
	return CONTROL_ACTIONS[command.action](control, command) === true;
}

module.exports = { isControlAction, runControlAction };
