const { app, ipcMain } = require('electron');
const { getMediaTopics } = require('./mediaTopics');
const { mqtt: mqttContract } = require('../control/contract');
const { sanitizeCaller } = require('../control/sanitizeCaller');
const { errorCode } = require('./index');

const RETAINED = Object.fromEntries(mqttContract.topics.map(({ id, retained }) => [id, retained]));
// The states the microphone topic can carry; anything else the page sends is dropped.
const MICROPHONE_PUBLISHED = new Set(mqttContract.topics.find(({ id }) => id === 'microphone').payload.values);

/**
 * MQTT Media Status Service
 *
 * Bridges IPC events from renderer process (WebRTC monitoring, call state)
 * to MQTT broker for home automation integration.
 *
 * Publishes to topics:
 * - {topicPrefix}/camera - Camera on/off state (from speakingIndicator's camera-state-changed)
 * - {topicPrefix}/microphone - Microphone state: 'speaking' | 'silent' | 'muted' | 'off'
 * - {topicPrefix}/in-call - Active call state
 * - {topicPrefix}/incoming-call - Whether a call is ringing
 * - {topicPrefix}/incoming-call/caller - JSON details of the ringing call's
 *   caller (#3019), not retained, and only with mqtt.incomingCallCaller.enabled
 * - {topicPrefix}/screen-sharing - Screen sharing active state
 * - {topicPrefix}/meeting-started - Scheduled-meeting-start pulse (#2587):
 *   'true' on detection, back to 'false' on whichever comes first: joining
 *   the call, or mqtt.meetingStartDetection.resetSeconds elapsing
 */
class MQTTMediaStatusService {
	#mqttClient;
	#topicPrefix;
	#clientId;
	#mediaTopics;
	#incomingCallCallerEnabled;
	#lastMicrophoneState = null;
	#lastMicrophoneControlState = null;
	// By webContents: the topics carry the last report from any window.
	#microphoneStates = new WeakMap();
	#otherWindow;
	#meetingStartedResetMs;
	#meetingStartedResetTimer = null;

	/**
	 * @param {object} mqttClient
	 * @param {object} config
	 * @param {object} [otherWindow] - What the other window has on (ADR-032)
	 * @param {(webContents: object) => object|null} [otherWindow.getOtherCallWebContents]
	 * @param {(webContents: object) => boolean} [otherWindow.isCameraOnElsewhere]
	 * @param {(webContents: object) => boolean} [otherWindow.isSharingElsewhere]
	 */
	constructor(mqttClient, config, otherWindow = {}) {
		this.#otherWindow = otherWindow;
		this.#mqttClient = mqttClient;
		this.#topicPrefix = config.mqtt.topicPrefix;
		this.#clientId = config.mqtt.clientId;
		this.#mediaTopics = getMediaTopics(config.mqtt);
		// Opt-in: the caller's name and number are personal details that the
		// other topics never carry.
		this.#incomingCallCallerEnabled = config.mqtt.incomingCallCaller?.enabled === true;
		this.#meetingStartedResetMs =
			(config.mqtt.meetingStartDetection?.resetSeconds ?? 10) * 1000;
	}

	initialize() {
		// Publish MQTT status when camera state changes
		ipcMain.on('camera-state-changed', this.#handleCameraChanged.bind(this));
		// Publish MQTT status when microphone state changes
		ipcMain.on('microphone-state-changed', this.#handleMicrophoneChanged.bind(this));

		// Publish an MQTT pulse when the renderer detects a scheduled-meeting-start toast (#2587)
		ipcMain.on('meeting-started', this.#handleMeetingStarted.bind(this));

		// Publish MQTT status when screen sharing starts
		ipcMain.on('screen-sharing-started', () => this.#handleScreenSharingChanged(true));
		// Publish MQTT status when screen sharing stops
		ipcMain.on('screen-sharing-stopped', (event) => {
			if (this.#otherWindow.isSharingElsewhere?.(event?.sender)) return;
			// #publishBoolean handles its own errors
			void this.#handleScreenSharingChanged(false);
		});

		app.on('teams-call-connected', this.#handleCallConnected.bind(this));
		app.on('teams-call-disconnected', this.#handleCallDisconnected.bind(this));
		// The secondary window's page went away without reporting these
		app.on('teams-window-media-ended', this.#handleWindowMediaEnded.bind(this));

		// Publish MQTT status when an incoming call starts or ends
		app.on('teams-incoming-call-started', this.#handleIncomingCallStarted.bind(this));
		app.on('teams-incoming-call-ended', this.#handleIncomingCallEnded.bind(this));

		console.info('[MQTTMediaStatusService] Initialized');
	}

	/** 'muted' | 'unmuted' | 'off', or 'unknown' before this renderer's first report. */
	getMicrophoneControlState(webContents) {
		return this.#toMicrophoneControlState(this.#microphoneStates.get(webContents));
	}

	async #publishBoolean(topicId, value, label) {
		const subtopic = this.#mediaTopics[topicId];
		try {
			const topic = `${this.#topicPrefix}/${subtopic}`;
			await this.#mqttClient.publish(topic, value, { retain: RETAINED[topicId] });
			console.debug(`[MQTTMediaStatusService] ${label}, published`);
		} catch (error) {
			console.error('[MQTTMediaStatusService] Failed to publish a message:', errorCode(error));
		}
	}

	async #handleCallConnected() {
		await this.#publishBoolean('inCall', 'true', 'Call connected');
		// Joining the meeting is the answer to "has it started?", so close the
		// pulse early rather than leaving it true alongside in-call (#2587).
		await this.#clearMeetingStarted('Meeting joined');
	}

	// The caller goes out before 'true' so that anything reacting to the ring
	// has it already. A call-queue toast in conference mode arrives twice while
	// ringing, the second with the name and queue filled in, and each is
	// published.
	async #handleIncomingCallStarted(details) {
		if (this.#incomingCallCallerEnabled) {
			await this.#publishIncomingCallCaller(details);
		}
		await this.#publishBoolean('incomingCall', 'true', 'Incoming call started');
	}

	// Nothing to clear on the caller topic: it is never retained.
	async #handleIncomingCallEnded() {
		await this.#publishBoolean('incomingCall', 'false', 'Incoming call ended');
	}

	/**
	 * Only the known fields are copied, so nothing else the renderer sends
	 * (the caller's picture, say) can reach the broker. The timestamp (when
	 * this was published) and clientId are carried as on the status topic.
	 *
	 * Unlike the other media topics the caller is not retained. It describes a
	 * call that is ringing now: if the app quits or the broker connection drops
	 * mid-ring, a retained caller would stay behind with nothing left to clear
	 * it, and while the call is still ringing when the app comes back Teams
	 * raises the toast again and the caller is published afresh. Its topic and
	 * payload are kept out of the log, since it holds names and numbers.
	 */
	async #publishIncomingCallCaller(details) {
		const caller = { ...sanitizeCaller(details) };
		caller.timestamp = new Date().toISOString();
		caller.clientId = this.#clientId;
		try {
			const topic = `${this.#topicPrefix}/${this.#mediaTopics.incomingCallCaller}`;
			await this.#mqttClient.publish(topic, JSON.stringify(caller), { retain: RETAINED.incomingCallCaller });
			console.debug('[MQTTMediaStatusService] Incoming call caller published');
		} catch (error) {
			console.error('[MQTTMediaStatusService] Failed to publish the incoming call caller:', errorCode(error));
		}
	}

	/**
	 * Drop the meeting-started flag and cancel any pending reset. Safe to call
	 * when the flag is already down: the timer is only armed while it is up.
	 */
	async #clearMeetingStarted(label) {
		if (!this.#meetingStartedResetTimer) return;
		clearTimeout(this.#meetingStartedResetTimer);
		this.#meetingStartedResetTimer = null;
		await this.#publishBoolean('meetingStarted', 'false', label);
	}

	/**
	 * Teams gives us no "meeting ended" signal, so the topic cannot latch
	 * indefinitely. It goes 'true' on detection and back to 'false' on
	 * whichever comes first: joining the call, or the configured reset delay.
	 * A new detection during the pulse restarts the timer.
	 */
	async #handleMeetingStarted() {
		if (this.#meetingStartedResetTimer) {
			clearTimeout(this.#meetingStartedResetTimer);
		}

		// Arm the reset before awaiting the publish, not after: a join landing
		// during that await would otherwise find no timer to cancel and leave
		// the retained topic stuck at 'true' with nothing to bring it down.
		this.#meetingStartedResetTimer = setTimeout(() => {
			this.#meetingStartedResetTimer = null;
			// #publishBoolean handles its own errors
			void this.#publishBoolean('meetingStarted', 'false', 'Meeting-started pulse reset');
		}, this.#meetingStartedResetMs);

		await this.#publishBoolean('meetingStarted', 'true', 'Meeting start detected');
	}

	async #handleCallDisconnected(sender) {
		if (sender) this.#microphoneStates.set(sender, 'off');
		// The other window's call goes on, so the topics follow that one.
		const other = this.#otherWindow.getOtherCallWebContents?.(sender);
		if (other) {
			const state = this.#microphoneStates.get(other) ?? 'off';
			await this.#publishMicrophoneState(state);
			await this.#publishMicrophoneControlState(this.#toMicrophoneControlState(state));
			return;
		}
		await this.#publishBoolean('inCall', 'false', 'Call disconnected');
		await this.#publishMicrophoneState('off');
		await this.#publishMicrophoneControlState('off');
	}

	async #handleWindowMediaEnded({ camera, screenSharing }) {
		if (camera) await this.#publishBoolean('camera', 'false', 'Camera state changed');
		if (screenSharing) await this.#handleScreenSharingChanged(false);
	}

	async #handleCameraChanged(event, enabled) {
		if (typeof enabled !== 'boolean') return;
		if (!enabled && this.#otherWindow.isCameraOnElsewhere?.(event?.sender)) return;
		await this.#publishBoolean('camera', String(enabled), 'Camera state changed');
	}

	async #handleMicrophoneChanged(event, state) {
		if (!MICROPHONE_PUBLISHED.has(state)) return;
		const controlState = this.#toMicrophoneControlState(state);
		if (event?.sender) this.#microphoneStates.set(event.sender, state);
		await this.#publishMicrophoneState(state);
		await this.#publishMicrophoneControlState(controlState);
	}

	#toMicrophoneControlState(state) {
		if (state === 'muted') return 'muted';
		if (state === 'speaking' || state === 'silent') return 'unmuted';
		if (state === 'off') return 'off';
		return 'unknown';
	}

	async #publishMicrophoneState(state) {
		if (this.#lastMicrophoneState === state) {
			return;
		}

		this.#lastMicrophoneState = state;
		const topic = `${this.#topicPrefix}/${this.#mediaTopics.microphone}`;
		await this.#mqttClient.publish(topic, state, { retain: RETAINED.microphone });
		console.debug('[MQTTMediaStatusService] Microphone state changed and published');
	}

	async #publishMicrophoneControlState(controlState) {
		if (this.#lastMicrophoneControlState === controlState) {
			return;
		}

		this.#lastMicrophoneControlState = controlState;
		const topic = `${this.#topicPrefix}/${this.#mediaTopics.microphoneControl}`;
		await this.#mqttClient.publish(topic, controlState, { retain: RETAINED.microphoneControl });
		console.debug('[MQTTMediaStatusService] Microphone control state changed and published');
		app.emit('teams-microphone-control-changed', controlState);
	}

	async #handleScreenSharingChanged(isSharing) {
		const label = isSharing ? 'Screen sharing started' : 'Screen sharing stopped';
		await this.#publishBoolean('screenSharing', String(isSharing), label);
	}
}

module.exports = MQTTMediaStatusService;
