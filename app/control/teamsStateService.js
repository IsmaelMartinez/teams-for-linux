'use strict';

const { app, ipcMain } = require('electron');
const { EventEmitter } = require('node:events');
const { shared } = require('./contract');
const { sanitizeCaller } = require('./sanitizeCaller');

const PRESENCE = new Map(shared.presence.observed);
const MICROPHONE_STATES = new Set(shared.microphone.states);
const MICROPHONE_CONTROL = new Map(Object.entries(shared.microphone.controlFor));
const microphoneControl = (state) => MICROPHONE_CONTROL.get(state) || shared.microphone.controlFallback;
const PROFILE_DEFAULTS = {
	presenceStatus: 'unknown', presenceStatusCode: -1, inCall: false,
	cameraEnabled: false, screenSharing: false, meetingStarted: false, callParticipants: null,
};
const ACCOUNT_KEYS = new Set(['presenceStatus', 'presenceStatusCode', 'meetingStarted']);
const { maxEntries: MAX_PARTICIPANTS, maxNameLength: MAX_NAME_LENGTH } = shared.participants;

/** Main-process, transport-independent snapshot of the Teams state we observe. */
class TeamsStateService extends EventEmitter {
	constructor(config = {}, { appEmitter = app, ipcEmitter = ipcMain, getActiveWebContents = null, getAccountWebContents = getActiveWebContents } = {}) {
		super();
		this.app = appEmitter;
		this.ipc = ipcEmitter;
		this.getActiveWebContents = getActiveWebContents;
		// Presence and meeting starts are reported by the account's main renderer
		// even while a secondary window holds the call and is the active one.
		this.getAccountWebContents = getAccountWebContents;
		this.microphoneByContents = new WeakMap();
		this.profileByContents = new WeakMap();
		this.meetingTimers = new Map();
		this.callerEnabled = config.mqtt?.incomingCallCaller?.enabled === true;
		// Participant names are personal data: only observed when the D-Bus opt-in asks for them.
		this.participantsEnabled = config.dbusControl?.enabled === true && config.dbusControl?.callParticipants === true;
		this.resetMs = this.#resetDelay(config.mqtt?.meetingStartDetection?.resetSeconds);
		this.state = {
			presenceStatus: 'unknown', presenceStatusCode: -1, inCall: false, incomingCall: false,
			incomingCallCaller: null, cameraEnabled: false, microphoneState: 'unknown',
			microphoneControlState: 'unknown', screenSharing: false, meetingStarted: false,
			callParticipants: null,
		};
		this.initialized = false;
		this.listeners = [];
	}

	#resetDelay(seconds) {
		const value = Number(seconds ?? 10);
		return Number.isFinite(value) && value >= 0 ? Math.min(value * 1000, 2_147_000_000) : 10_000;
	}

	getState() {
		const snapshot = structuredClone(this.state);
		try {
			const active = this.getActiveWebContents?.();
			if (this.getActiveWebContents) {
				// Profile values can hold arrays (callParticipants): copy them so callers get a detached snapshot.
				Object.assign(snapshot, PROFILE_DEFAULTS, structuredClone(active ? this.profileByContents.get(active) || {} : {}),
					active ? this.microphoneByContents.get(active) || {} : {});
				const account = this.getAccountWebContents();
				if (account && account !== active) {
					const reported = { ...PROFILE_DEFAULTS, ...this.profileByContents.get(account) };
					for (const key of ACCOUNT_KEYS) snapshot[key] = reported[key];
				}
				if (!active || !this.microphoneByContents.has(active)) {
					snapshot.microphoneState = 'unknown';
					snapshot.microphoneControlState = 'unknown';
				}
			}
		} catch {
			Object.assign(snapshot, PROFILE_DEFAULTS, { microphoneState: 'unknown', microphoneControlState: 'unknown' });
		}
		return snapshot;
	}

	#update(changes) {
		let changed = false;
		for (const [key, value] of Object.entries(changes)) {
			if (JSON.stringify(this.state[key]) !== JSON.stringify(value)) {
				this.state[key] = value;
				changed = true;
			}
		}
		if (changed) this.emit('state-changed', this.getState());
		return changed;
	}

	#updateProfile(sender, changes) {
		const previous = JSON.stringify(this.getState());
		if (sender && typeof sender === 'object') {
			this.profileByContents.set(sender, { ...this.profileByContents.get(sender), ...changes });
		}
		if (this.getActiveWebContents) {
			const ofAccount = Object.keys(changes).every((key) => ACCOUNT_KEYS.has(key));
			let observed;
			try { observed = ofAccount ? this.getAccountWebContents() : this.getActiveWebContents(); } catch { return; }
			if (!observed || observed !== sender) return;
		}
		const changed = this.#update(changes);
		if (!changed && previous !== JSON.stringify(this.getState())) this.emit('state-changed', this.getState());
	}

	setPresence(statusCode, sender) {
		if (!Number.isInteger(statusCode) || statusCode < -2_147_483_648 || statusCode > 2_147_483_647) return false;
		this.#updateProfile(sender, { presenceStatusCode: statusCode, presenceStatus: PRESENCE.get(statusCode) || 'unknown' });
		return true;
	}

	initialize() {
		if (this.initialized) return;
		this.initialized = true;
		const on = (emitter, event, handler) => {
			emitter.on(event, handler);
			this.listeners.push([emitter, event, handler]);
		};
		on(this.ipc, 'camera-state-changed', (event, enabled) => {
			if (typeof enabled === 'boolean') this.#updateProfile(event?.sender, { cameraEnabled: enabled });
		});
		on(this.ipc, 'microphone-state-changed', (event, state) => {
			if (!MICROPHONE_STATES.has(state)) return;
			const previous = this.getState();
			let active = null;
			try { active = this.getActiveWebContents?.() || null; } catch { /* Startup/shutdown. */ }
			if (event?.sender && typeof event.sender === 'object') {
				this.microphoneByContents.set(event.sender, { microphoneState: state, microphoneControlState: microphoneControl(state) });
				if (this.getActiveWebContents && active !== event.sender) return;
			}
			if (this.getActiveWebContents && (!active || !event?.sender)) return;
			this.#setMicrophone(state, previous);
		});
		on(this.ipc, 'screen-sharing-started', (event) => this.#updateProfile(event?.sender, { screenSharing: true }));
		on(this.ipc, 'screen-sharing-stopped', (event) => this.#updateProfile(event?.sender, { screenSharing: false }));
		on(this.ipc, 'meeting-started', (event) => this.#startMeetingPulse(event?.sender));
		on(this.ipc, 'call-participants-changed', (event, participants) => {
			if (!this.participantsEnabled) return;
			const sanitized = this.#sanitizeParticipants(participants);
			if (sanitized) this.#updateProfile(event?.sender, { callParticipants: sanitized.length ? sanitized : null });
		});
		on(this.app, 'teams-call-connected', (sender) => {
			this.#updateProfile(sender, { inCall: true });
			this.#clearMeetingPulse(sender);
		});
		on(this.app, 'teams-call-disconnected', (sender) => {
			this.#updateProfile(sender, { inCall: false, cameraEnabled: false, screenSharing: false, callParticipants: null });
			const previousMicrophone = this.getState();
			try {
				const active = this.getActiveWebContents?.();
				const target = sender && typeof sender === 'object' ? sender : active;
				if (target) this.microphoneByContents.set(target, { microphoneState: 'off', microphoneControlState: 'off' });
				// A background account ending its call must not invalidate the active
				// account's microphone observation (and consequently its mute guard).
				if (this.getActiveWebContents && (!active || sender !== active)) return;
			} catch { /* Main window may already be shutting down. */ }
			this.#setMicrophone('off', previousMicrophone);
		});
		on(this.app, 'teams-incoming-call-started', (details) => {
			this.#update({ incomingCall: true, incomingCallCaller: this.callerEnabled ? sanitizeCaller(details) : null });
		});
		on(this.app, 'teams-incoming-call-ended', () => this.#update({ incomingCall: false, incomingCallCaller: null }));
	}

	#sanitizeParticipants(participants) {
		if (!Array.isArray(participants)) return null;
		const out = [];
		for (const entry of participants.slice(0, MAX_PARTICIPANTS)) {
			if (!entry || typeof entry !== 'object' || typeof entry.name !== 'string') continue;
			const name = entry.name.trim().slice(0, MAX_NAME_LENGTH);
			if (name) out.push({ name, speaking: entry.speaking === true });
		}
		return out;
	}

	#setMicrophone(state, previous = this.getState()) {
		if (!MICROPHONE_STATES.has(state)) return;
		const changed = this.#update({ microphoneState: state, microphoneControlState: microphoneControl(state) });
		const current = this.getState();
		if (!changed && (previous.microphoneState !== current.microphoneState
			|| previous.microphoneControlState !== current.microphoneControlState)) {
			this.emit('state-changed', current);
		}
	}

	#startMeetingPulse(sender) {
		const timer = this.meetingTimers.get(sender);
		if (timer) clearTimeout(timer);
		this.#updateProfile(sender, { meetingStarted: true });
		const next = setTimeout(() => {
			this.meetingTimers.delete(sender);
			this.#updateProfile(sender, { meetingStarted: false });
		}, this.resetMs);
		next.unref?.();
		this.meetingTimers.set(sender, next);
	}

	#clearMeetingPulse(sender) {
		const timer = this.meetingTimers.get(sender);
		if (timer) clearTimeout(timer);
		this.meetingTimers.delete(sender);
		this.#updateProfile(sender, { meetingStarted: false });
	}

	dispose() {
		for (const [emitter, event, handler] of this.listeners) emitter.removeListener(event, handler);
		this.listeners = [];
		this.initialized = false;
		for (const timer of this.meetingTimers.values()) clearTimeout(timer);
		this.meetingTimers.clear();
	}
}

module.exports = TeamsStateService;
