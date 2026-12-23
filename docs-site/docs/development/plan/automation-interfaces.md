# Automation Interfaces Plan (MQTT and D-Bus)

**Status:** Planned work. What is shipped today is in the [generated reference](../../automation-contract-generated.md).

## The Rule

A new command or observed state field is offered on both MQTT and D-Bus. `app/control/contract.js` declares it, and the unit tests fail when one side is missing without a stated reason ([ADR-037](../adr/037-automation-contract.md)).

Everything here is opt-in. Both interfaces are off by default, and anything that sends out more personal data, such as the calendar or other people's names, gets its own switch, also off by default.

## Closing Today's Gaps

| Work | Transport to add | Status |
|------|------------------|--------|
| Answer, answer with video, decline, set status, reset status | MQTT | Ready, good first issue ([#3403](https://github.com/IsmaelMartinez/teams-for-linux/issues/3403)) |
| Calendar events between two dates | D-Bus | Requested, with an offer of a pull request ([#3399](https://github.com/IsmaelMartinez/teams-for-linux/issues/3399)). To decide: whether to accept it. It proposes its own switch, off by default like the MQTT one |
| Call participants and who is speaking | MQTT | Only if asked. It names other people, so it would need its own opt-in |

`GetState` stays on D-Bus only, because MQTT publishes the state to topics.

## Next, In Order

1. **The five MQTT commands** ([#3403](https://github.com/IsmaelMartinez/teams-for-linux/issues/3403)).
2. **Home Assistant entities for them**: answer and decline buttons, and a status selector. Follows 1.
3. **MQTT as an adapter on `app/control`** ([ADR-037](../adr/037-automation-contract.md)). Today MQTT has its own dispatch and publishing code. Sharing the control and state services means a feature is written once and bound twice.

## Candidates, Only When Asked

| Candidate | What it enables | What to settle first |
|-----------|-----------------|----------------------|
| Unread count, as state with a Home Assistant sensor | A desk light or dashboard badge for unread messages | Little: the app already receives the count for the tray badge, and it names nobody |
| Command results on MQTT | A client learns that a command could not be sent to Teams instead of waiting. D-Bus methods already return this, though not whether Teams carried it out | The reply topic, and that replies carry no message content |
| Which account is selected, and switching it (multi-account) | Automations that know whose presence they are reading | How accounts are identified without publishing names or addresses |
| Stop screen sharing | A privacy button on a macro pad | A spike: the app has no way to stop a share that Teams started |
| Raised hand and background blur state | Buttons that show whether they are on | A spike: neither is observed today, so it means reading the Teams page |

## Not Planned

- **Opening a link or joining a meeting from a broker message.** An MQTT broker can be on the network, so this would let anyone who can publish steer the Teams window.
- **Sending arbitrary keyboard shortcuts.** Rejected in [ADR-033](../adr/033-dbus-control-api.md).
