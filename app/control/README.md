# Control service

`teamsControlService.js` provides transport-neutral, named Teams actions and the selected-profile state snapshot to optional adapters. It owns the fixed shortcut mappings, Teams' authenticated presence-service request, and incoming-call action dispatch boundary; arbitrary shortcut input and Graph/calendar access are not part of this service.

The application creates one instance for D-Bus, only on Linux when D-Bus control is enabled, and one for MQTT when MQTT is enabled. The D-Bus instance observes state, and `dispose()` detaches that listener during shutdown. The MQTT instance has no state service and only runs the call and presence commands (`app/mqtt/controlCommands.js`); the other MQTT commands do not use this service. Without an enabled adapter, this module is not started.

`calendarExport.js` checks the dates of a calendar request and reads the events from Microsoft Graph. `getCalendar` and the MQTT `get-calendar` command both use it; each transport checks its own `calendarExport.enabled` option first. Its errors carry fixed text and codes only, so they are safe to log and to return.

`contract.js` declares what the MQTT and D-Bus interfaces expose: the shared state and commands, the MQTT topics and actions, and the D-Bus methods and signals ([ADR-037](../../docs-site/docs/development/adr/037-automation-contract.md)). It is plain data that the control and state services and the MQTT client read, and `npm run generate-control-docs` turns it into the reference page and an AsyncAPI file. Edit it, then regenerate; a unit test fails when the generated files are stale. Every command and state field must be on both MQTT and D-Bus, or declare `only` and `why`.
