"use strict";

const ReactHandler = require("./reactHandler");
const eventHandlers = [];
// Supported events
const supportedEvents = new Set([
  "incoming-call-created",
  "incoming-call-ended",
  "call-connected",
  "call-disconnected",
  "meeting-started"
]);
// crossClientScenarioName values Teams gives the toast for a ringing call.
// Any other toast with isIncomingCall set (the dismissal carries null) means
// the ringing has ended. A call from a phone number is "incoming_pstn_call"
// (#3019); the two call-queue names are taken from the Teams client.
const incomingCallScenarios = new Set([
  "incoming_call",
  "incoming_pstn_call",
  "incoming_call_queue_call",
  "conference_incoming_call_queue_call"
]);

class ActivityHub {

  on(event, handler) {
    return addEventHandler(event, handler);
  }

  off(event, handle) {
    return removeEventHandler(event, handle);
  }

  /**
   * Emit an event externally (e.g. from WebRTC-based call detection).
   * This allows modules like speakingIndicator to trigger call-connected /
   * call-disconnected when the React-based detection misses a state change.
   */
  emit(event, data) {
    if (!isSupportedEvent(event)) {
      return;
    }
    const handlers = getEventHandlers(event);
    for (const handler of handlers) {
      try {
        Promise.resolve(handler.handler(data || {})).catch((err) => {
          console.error(`ActivityHub: handler for '${event}' threw:`, err);
        });
      } catch (err) {
        console.error(`ActivityHub: handler for '${event}' threw:`, err);
      }
    }
  }

  /**
   * Exposed for unit tests: classify a command-stream entityOptions payload
   * as a meeting start (returns its stable id) or not (null).
   */
  getMeetingStartId(entityOptions) {
    return getMeetingStartId(entityOptions);
  }

  /**
   * Exposed for unit tests: whether a toast's crossClientScenarioName is
   * one Teams uses for a call that is ringing.
   */
  isIncomingCallScenario(scenarioName) {
    return isIncomingCallScenario(scenarioName);
  }

  /**
   * Exposed for unit tests: the caller details published over MQTT for an
   * incoming-call toast's entityOptions.
   */
  getIncomingCallDetails(entityOptions) {
    return getIncomingCallDetails(entityOptions);
  }

  start() {
    let attemptCount = 0;
    const maxAttempts = 12; // Try for up to 2 minutes

    const setup = setInterval(() => {
      attemptCount++;

      const commandChangeReportingService = ReactHandler.getCommandChangeReportingService();
      if (commandChangeReportingService) {
        assignEventHandlers(commandChangeReportingService);
        console.debug("ActivityHub: Events connected successfully");
        clearInterval(setup);

        // Start periodic authentication state logging for #1357
        this._startAuthenticationMonitoring();
      } else if (attemptCount >= maxAttempts) {
        console.warn('ActivityHub: Maximum connection attempts reached. Teams internal events may not be available.');
        clearInterval(setup);

        // Still start authentication monitoring even if React connection failed
        this._startAuthenticationMonitoring();
      }
    }, 10000);
  }

  // Monitor authentication state and initialize token cache for #1357
  _startAuthenticationMonitoring() {
    // Log authentication state immediately (this will trigger token cache injection if needed)
    ReactHandler.logAndAttemptTokenInjection();

    // Give Teams a moment to fully initialize, then try manual injection if auto-injection failed
    setTimeout(() => {
      const status = ReactHandler.getTokenCacheStatus();
      if (!status.injected && status.canRetry) {
        ReactHandler.injectTokenCache();
      }
    }, 15000); // 15 seconds after initial monitoring starts

    // Periodically check token cache status every 5 minutes
    this._authMonitorInterval = setInterval(() => {
      ReactHandler.logAndAttemptTokenInjection();

      const status = ReactHandler.getTokenCacheStatus();
      if (!status.injected && status.canRetry) {
        ReactHandler.injectTokenCache();
      }
    }, 5 * 60 * 1000);
  }

  stop() {
    if (this._authMonitorInterval) {
      clearInterval(this._authMonitorInterval);
      this._authMonitorInterval = null;
    }
  }

  setMachineState(state) {
    const teams2IdleTracker = ReactHandler.getTeams2IdleTracker();
    if (teams2IdleTracker) {
      try {
        if (state === 1) {
          teams2IdleTracker.handleMonitoredWindowEvent();
        } else {
          teams2IdleTracker.transitionToIdle();
        }
      } catch (e) {
        console.error("Failed to set teams2 Machine State", e);
      }
    }
  }

  setUserStatus(status) {
    const teams2IdleTracker = ReactHandler.getTeams2IdleTracker();
    if (teams2IdleTracker) {
      try {
        if (status === 1) {
          teams2IdleTracker.handleMonitoredWindowEvent();
        } else {
          teams2IdleTracker.transitionToIdle();
        }
      } catch (e) {
        console.error("Failed to set teams2 User Status", e);
      }
    }
  }

  refreshAppState(controller, state) {
    const self = controller.appStateService;
    controller.appStateService.refreshAppState.apply(self, [
      () => {
        self.inactiveStartTime = null;
        self.setMachineState(state);
        self.setActive(
          state === 1 && (self.current === 4 || self.current === 5)
            ? 3
            : self.current,
        );
      },
      "",
      null,
      null,
    ]);
  }
}

function isSupportedEvent(event) {
  return supportedEvents.has(event);
}

function isFunction(func) {
  return typeof (func) === 'function';
}

function getHandleIndex(event, handle) {
  return eventHandlers.findIndex(h => {
    return h.event === event && h.handle === handle;
  });
}

function addEventHandler(event, handler) {
  let handle;
  if (isSupportedEvent(event) && isFunction(handler)) {
    handle = crypto.randomUUID();
    eventHandlers.push({
      event: event,
      handle: handle,
      handler: handler
    });
  }
  return handle;
}

function removeEventHandler(event, handle) {
  const handlerIndex = getHandleIndex(event, handle);
  if (handlerIndex > -1) {
    eventHandlers[handlerIndex].handler = null;
    eventHandlers.splice(handlerIndex, 1);
    return handle;
  }

  return null;
}

function getEventHandlers(event) {
  return eventHandlers.filter(e => {
    return e.event === event;
  });
}

function assignEventHandlers(commandChangeReportingService) {
  commandChangeReportingService.observeChanges().subscribe((e) => {
    // Only Handle events that are from type ["CommandStart", "ScenarioMarked"]
    // and have a context target of ["internal-command-handler", "use-command-reporting-callbacks"]
    if (!["CommandStart", "ScenarioMarked"].includes(e.type) ||
      !["internal-command-handler", "use-command-reporting-callbacks"].includes(e.context.target)) {
      return;
    }
    if (e.context.entityCommand) {
      handleCallEventEntityCommand(e.context.entityCommand);
    } else {
      handleCallEventStep(e.context.step);
    }
  });
}

function handleCallEventEntityCommand(entityCommand) {
  // #2587 spike diagnostic: record which toast scenarios flow through the
  // command-reporting stream, to evaluate whether meeting-start toasts can be
  // detected here (React store) instead of via DOM text matching. Scenario
  // names are internal Teams enums, not PII.
  console.debug('[MeetingStart] toast entityCommand scenario:',
    entityCommand.entityOptions?.crossClientScenarioName,
    { isIncomingCall: !!entityCommand.entityOptions?.isIncomingCall });
  const meetingStartId = getMeetingStartId(entityCommand.entityOptions);
  if (meetingStartId) {
    onMeetingStarted(meetingStartId);
  }
  if (entityCommand.entityOptions?.isIncomingCall) {
    if (isIncomingCallScenario(entityCommand.entityOptions?.crossClientScenarioName)) {
      // Gets triggered by incoming call.
      onIncomingCallCreated({
        caller: entityCommand.entityOptions.title,
        image: entityCommand.entityOptions.mainImage?.src,
        text: entityCommand.entityOptions.text,
        details: getIncomingCallDetails(entityCommand.entityOptions)
      });
    } else {
      // Gets triggered when incoming call toast gets dismissed regardless of accepting or declining the call
      onIncomingCallEnded();
    }
  }
}

function isIncomingCallScenario(scenarioName) {
  return incomingCallScenarios.has(scenarioName);
}

function isPhoneNumber(value) {
  return typeof value === "string" && /^\+?\d[\d\s().-]*$/.test(value.trim());
}

/**
 * Caller details for MQTT, from an incoming-call toast's entityOptions, as
 * seen on phone and call-queue calls (#3019). For a caller with a phone
 * number, title is the number as Teams formats it and text is their name when
 * Teams can match one, or the number again when it cannot; for any other
 * caller, title is taken to be their name. A call-queue toast names the queue
 * in headerSubtitle. In conference mode a call-queue toast is sent twice while
 * ringing, the first before the name and queue are known, so this is worked
 * out afresh for every toast rather than once per call. Fields without a value
 * are left out, and the caller's picture never goes in.
 */
function getIncomingCallDetails(entityOptions) {
  if (!entityOptions) {
    return {};
  }
  const { title, text, crossClientScenarioName: scenario } = entityOptions;
  const details = {};
  if (scenario) {
    details.scenario = scenario;
  }
  if (isPhoneNumber(title)) {
    details.number = title.trim();
    if (text && !isPhoneNumber(text)) {
      details.name = text;
    }
  } else if (title) {
    details.name = title;
  }
  if (scenario?.includes("call_queue") && entityOptions.headerSubtitle) {
    details.queue = entityOptions.headerSubtitle;
  }
  if (entityOptions.trustworthy) {
    details.contact = entityOptions.trustworthy.trustReason === "CONTACT";
  }
  if (entityOptions.callId) {
    details.callId = entityOptions.callId;
  }
  return details;
}

/**
 * Scheduled-meeting-start detection (#2587), verified against a live meeting
 * on 2026-07-28. Teams announces a started meeting through this command
 * stream in two structured shapes, both locale-independent:
 *
 * 1. The live-meeting status bar banner: entityOptions.intentLevel is
 *    'LiveMeetingStatus' (cause 'LIVE_MEETING_STATUS_BAR_*'), with the
 *    callId under the Join action's entityOptions.
 * 2. The meeting-start toast: a buttons[] entry whose
 *    targetEntity.dataOptions.toastType is 'MeetingStart', with a toastId.
 *
 * Returns a stable identifier for the started meeting (used for dedup by
 * the subscriber), or null when the command is not a meeting start.
 */
function getMeetingStartId(entityOptions) {
  if (!entityOptions) {
    return null;
  }
  if (entityOptions.intentLevel === "LiveMeetingStatus") {
    const joinAction = (entityOptions.actions ?? []).find(
      (a) => a?.command?.entityOptions?.callId
    );
    return joinAction?.command?.entityOptions?.callId ?? "live-meeting-status";
  }
  const toastButton = (entityOptions.buttons ?? []).find(
    (b) => b?.targetEntity?.dataOptions?.toastType === "MeetingStart"
  );
  if (toastButton) {
    return toastButton.targetEntity.dataOptions.toastId ?? "meeting-start-toast";
  }
  return null;
}

async function onMeetingStarted(meetingStartId) {
  const handlers = getEventHandlers('meeting-started');
  for (const handler of handlers) {
    handler.handler({ id: meetingStartId });
  }
}

function handleCallEventStep(step) {
  switch (step) {
    case "calling-screen-rendered":
      // Gets triggered when call is connected.
      onCallConnected();
      break;
    case "render_disconected":
      // Gets triggered when call is disconnected.
      onCallDisconnected();
      break;
    default:
      break;
  }
}

async function onIncomingCallCreated(data) {
  const handlers = getEventHandlers('incoming-call-created');
  for (const handler of handlers) {
    handler.handler(data);
  }
}

async function onIncomingCallEnded() {
  const handlers = getEventHandlers('incoming-call-ended');
  for (const handler of handlers) {
    handler.handler({});
  }
}

async function onCallConnected() {
  const handlers = getEventHandlers('call-connected');
  for (const handler of handlers) {
    handler.handler({});
  }
}

async function onCallDisconnected() {
  const handlers = getEventHandlers('call-disconnected');
  for (const handler of handlers) {
    handler.handler({});
  }
}

const activityHub = new ActivityHub();
module.exports = activityHub;
