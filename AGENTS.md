# AGENTS.md

This file provides guidance to AI coding agents working in this repository. Claude Code reads it natively (v2.1.277+), so there is deliberately no CLAUDE.md: when one exists, Claude Code reads it and ignores this file.

> [!NOTE]
> **For comprehensive documentation**, see the markdown files in `docs-site/docs/` directory. These files are the source for the [Teams for Linux Documentation Site](https://ismaelmartinez.github.io/teams-for-linux/). This file contains essential quick reference information and critical warnings specific to Claude Code workflows.
>
> **Important for AI agents**: Always read documentation from the local markdown files in `docs-site/docs/` rather than fetching from the web. The URLs are provided for human reference only.

## Essential Commands

**Development:**
- `npm start` - Run application in development mode with trace warnings
- `npm run lint` - Run ESLint validation (mandatory before commits)
- `npm run test:unit` - Fast unit suite (`node --test 'tests/unit/*.test.js'`); run before every commit
- `npm run test:e2e` - Run end-to-end tests with Playwright

**Building:**
- `npm run pack` - Development build without packaging
- `npm run dist:linux` - Build Linux packages (AppImage, deb, rpm, snap)
- `npm run dist` - Build all platforms using electron-builder

**Utility:**
- `npm run generate-release-info` - Generate release information file
- `npm run generate-ipc-docs` - Generate IPC API documentation from code comments
- `npm run generate-config-docs` - Regenerate `configuration-generated.md` and `config-schema.json`; mandatory after editing `app/config/options.js` (CI has a drift guard)
- `npm run generate-control-docs` - Regenerate `automation-contract-generated.md` and `mqtt-asyncapi.json`; mandatory after editing `app/control/contract.js` (a unit test has the drift guard)

**Release:**
- Releases are managed by [release-please](https://github.com/googleapis/release-please) — merge the auto-generated Release PR to trigger a release
- See `docs-site/docs/development/manual-release-process.md` for full details

## Project Architecture

Teams for Linux is an Electron-based desktop application that wraps the Microsoft Teams web app. The architecture follows a modular pattern with the main process coordinating various specialized modules.

**Key file locations:**
- **Entry Point:** `app/index.js` - Main Electron process (being refactored incrementally)
- **Startup:** `app/startup/` - Command line switches and initialization
- **Configuration:** `app/appConfiguration/` - Centralized configuration management
- **Main Window:** `app/mainAppWindow/` - Primary BrowserWindow and Teams web wrapper
- **Browser Tools:** `app/browser/tools/` - Client-side scripts injected into Teams interface

**For detailed architecture information**, see:
- Architecture Overview: `docs-site/docs/development/contributing.md` (Architecture Overview section)
- IPC API Documentation: `docs-site/docs/development/ipc-api.md`
- Module-specific README.md files in `app/` subdirectories

**Web references (for humans):**
- https://ismaelmartinez.github.io/teams-for-linux/development/contributing#architecture-overview
- https://ismaelmartinez.github.io/teams-for-linux/development/ipc-api

## Development Patterns

### Code Style Requirements
- **NO `var`** - Use `const` by default, `let` for reassignment
- **async/await** - Use instead of promise chains
- **Private fields** - Use JavaScript `#property` syntax for class private members
- **Arrow functions** - For concise callbacks

### Configuration Management
- All configuration handled through `AppConfiguration` class
- Treat config as immutable after startup
- Changes via AppConfiguration methods only

### IPC Communication
- Use `ipcMain.handle` for request-response patterns
- Use `ipcMain.on` for fire-and-forget notifications
- Add a descriptive comment above each IPC channel registration
- Run `npm run generate-ipc-docs` after adding/modifying IPC channels
- All IPC channels must be added to the allowlist in `app/security/ipcValidator.js`

### MQTT and D-Bus Parity

A new command or observed state field is offered on **both** MQTT and D-Bus:

1. Declare it in `app/control/contract.js` and bind it on both (an MQTT action or topic, a D-Bus method or signal).
2. Implement the action once in `app/control/`, so the two adapters share it.
3. Run `npm run generate-control-docs`.

The unit tests fail when one side is missing. If it belongs on one side only, put `only: 'mqtt' | 'dbus'` and a `why` on the entry. Planned work: `docs-site/docs/development/plan/automation-interfaces.md`.

### Error Handling
- Robust error handling with try-catch in async functions
- Graceful degradation with clear user feedback
- Use `electron-log` for structured logging

### Logging Guidelines

**CRITICAL: PII Protection**

Never log Personally Identifiable Information (PII) in production code:

```javascript
// WRONG - logs PII
console.info(`Connecting to broker: ${brokerUrl}`);
console.debug(`User email: ${email}`);
console.error(`Auth failed for: ${username}`);

// CORRECT - no PII
console.info('[MQTT] Connecting to broker');
console.debug('[AUTH] Processing user authentication');
console.error('[AUTH] Authentication failed', { errorCode: err.code });
```

**Sensitive data that must NEVER be logged:**
- MQTT broker URLs, usernames, passwords, topics
- Email addresses, usernames, account IDs
- Authentication tokens, API keys, credentials
- Custom service URLs (customBackground, etc.)
- Certificate fingerprints and issuer details
- SSO/Intune account information
- URL query parameters (may contain tokens)

**Logging levels - use appropriately:**
- `console.error` - Errors requiring attention
- `console.warn` - Warnings about potential issues
- `console.info` - Key state changes (startup, connection established)
- `console.debug` - Development debugging only (use sparingly)

**When adding new logs:**
1. Ask: "Is this log necessary in production?"
2. Ask: "Could this log expose sensitive information?"
3. Prefer fewer, more meaningful logs over verbose debugging
4. Use structured data without PII: `{ status: 'connected', retryCount: 3 }`

**Debugging with PII (branch PRs only):**

If you need to log sensitive data for debugging during development:
1. Only add such logs in feature branch PRs
2. Mark them clearly: `// DEBUG-ONLY: Remove before merge`
3. Remove ALL debug logs with PII before the PR is merged
4. Never merge PII-containing logs to main branch

**For detailed logging research**, see `docs-site/docs/development/adr/013-pii-log-sanitization.md` ([web version](https://ismaelmartinez.github.io/teams-for-linux/development/adr/013-pii-log-sanitization)).

**For complete development patterns and guidelines**, see `docs-site/docs/development/contributing.md` ([web version](https://ismaelmartinez.github.io/teams-for-linux/development/contributing)).

## Testing and Quality

### Automated Testing

The project uses Playwright for end-to-end testing:
- **Framework**: Playwright with Electron support
- **Test Location**: `tests/e2e/`
- **Run Tests**: `npm run test:e2e`
- **Clean State**: Tests use temporary userData directories for isolation

**E2E Testing Patterns:**
- Each test creates a unique temp directory via `E2E_USER_DATA_DIR`
- Tests start with completely clean state (no cookies, cache, storage)
- Validates complete app launch flow and Microsoft login redirect

**Unit tests have no DOM** (`node:test` plus `node:vm`, no jsdom), so tests for injected browser scripts assert on the generated source text rather than behaviour. To verify what a renderer actually does, run a throwaway main script with `node_modules/.bin/electron probe.js` using a hidden `BrowserWindow` and `executeJavaScript`. Create every window up front and run the cases in parallel; destroying and reloading windows in a loop produces spurious `ERR_FAILED`.

**For full testing strategy**, see `docs-site/docs/development/adr/009-automated-testing-strategy.md` ([web version](https://ismaelmartinez.github.io/teams-for-linux/development/adr/009-automated-testing-strategy)).

### Quality Checks

When contributing:
- Run `npm run lint` before commits (ESLint with custom config)
- Run `npm run test:e2e` to verify E2E tests pass
- Ensure cross-platform compatibility (Linux primary, Windows/macOS supported)

## Documentation

### Documentation Site

The project documentation is built with Docusaurus and deployed to GitHub Pages:
- **URL**: https://ismaelmartinez.github.io/teams-for-linux/
- **Platform**: Docusaurus 3 (version pinned in `docs-site/package.json`)
- **Local Development**: `cd docs-site && npm run start`
- **Deployment**: Automated via GitHub Actions

**For documentation development**, see [docs-site/README.md](docs-site/README.md).

### Markdown Standards

**All markdown files in this project** should follow the project's markdown standards:
- See `docs-site/docs/development/contributing.md` (Markdown Standards section) for comprehensive guidelines ([web version](https://ismaelmartinez.github.io/teams-for-linux/development/contributing#markdown-standards))
- Applies to documentation, README files, task lists, PRDs, and all markdown content

### Documentation Updates

When making code changes, update relevant documentation in the same PR:
- Module README.md files when changing functionality
- **IPC channels**: Add descriptive comments above registrations and run `npm run generate-ipc-docs`
- Configuration documentation for new options in `docs-site/docs/configuration.md`
- Architecture Decision Records (ADRs) for significant technical decisions in `docs-site/docs/development/adr/`

**Important for IPC changes:**
When adding or modifying IPC channels, you must:
1. Add a descriptive comment above the `ipcMain.handle()` or `ipcMain.on()` registration
2. Add the channel to the allowlist in `app/security/ipcValidator.js`
3. Run `npm run generate-ipc-docs` to update the auto-generated documentation
4. The auto-generated docs in `docs-site/docs/development/ipc-api-generated.md` should be committed with your changes

## Critical Module Initialization Requirements

### Modules Requiring IPC Initialization (Issue #1902)

**CRITICAL: DO NOT REMOVE** - The `trayIconRenderer` and `mqttStatusMonitor` modules **MUST** be included in the list of modules that receive `ipcRenderer` during initialization in `app/browser/preload.js`.

```javascript
// REQUIRED: modules flagged `ipc: true` receive ipcRenderer during init
{ name: "trayIconRenderer", path: "./tools/trayIconRenderer", ipc: true },
{ name: "mqttStatusMonitor", path: "./tools/mqttStatusMonitor", ipc: true },
// ...
if (module.ipc === true) {
  moduleInstance.init(config, ipcRenderer);
}
```

The flag lives on each entry and the loop is indexed, rather than a Set and `for...of`, because page script shares the preload's JavaScript world and can patch `Set.prototype.has` or the array iterator.

**Why this is critical:**
- The `trayIconRenderer` module requires `ipcRenderer` to communicate with the main process for tray icon updates
- The `mqttStatusMonitor` module requires `ipcRenderer` to send Teams status changes to the main process for MQTT publishing
- Without these, tray icon functionality (badge counts, notifications) and MQTT status publishing break completely
- This fix has been accidentally removed multiple times in git history, causing recurring issues
- Most recently addressed in issue #1902

**When modifying preload.js:**
- Always verify `trayIconRenderer` and `mqttStatusMonitor` are in the condition that passes `ipcRenderer` to `init()`
- Do NOT remove these modules from the list, even if they seem redundant
- Test tray icon functionality and MQTT status publishing thoroughly after any changes to module initialization
- Reference this documentation if unclear why these modules need special handling

## AI Workflow Instructions

- Always run tests and linting before commits
- Update documentation alongside code changes

### Creating Pull Requests

When opening a PR that resolves a GitHub issue, always include a `closes #NNN` (or `fixes #NNN` / `resolves #NNN`) line in the PR body. GitHub uses these keywords to link the PR to the originating issue and auto-close it on merge, which is how users tracing a bug report find the fix.

Example PR body footer:
```
closes #2293
```

Without this, the release notes will show the PR but not the originating issue, reducing traceability for users looking up bug reports.

### Responding to PR Review Comments

When a PR has review comments, address them proactively:

1. Fetch PR comments using `gh api repos/IsmaelMartinez/teams-for-linux/pulls/{PR_NUMBER}/comments`
2. For each actionable review comment (not automated bots like changelog, build artifacts, SonarQube):
   - Make the requested code changes
   - Commit and push the changes
3. Reply to each review comment individually with the commit hash that addresses it, never silently:
   `gh api repos/IsmaelMartinez/teams-for-linux/pulls/{PR_NUMBER}/comments -X POST -f body="Applied in <hash>: ..." -F in_reply_to=<comment_id>`
4. Wait for CI and the bot reviews (Greptile, Copilot) to finish on the new commit before reporting done

### Development Roadmap

**IMPORTANT:** The project maintains a development roadmap at `docs-site/docs/development/plan/roadmap.md`.

**Before starting work:**
- Check the roadmap to understand current priorities and feature status
- Verify the feature you're implementing aligns with the roadmap

**After implementing a feature (PR merged):**
- Update the roadmap to reflect the completed work
- Move completed features to appropriate sections or remove if fully done
- Move items between Active Themes, Awaiting User Feedback and Not Planned as their state changes
- Add any new insights or follow-up work discovered during implementation

**Label note:** The GitHub label `release ready` (formerly `ready`) means the fix is merged to main and included in the next release. When triaging, apply `release ready` only to issues or PRs that are done and waiting for the release cut.

**Roadmap sections:**
- **Principles** - How features are chosen and shipped
- **Active Themes** - Orientation map of ongoing areas, each linking to its live GitHub label
- **Awaiting User Feedback** - Shipped features whose next phase waits for a user request
- **Not Planned / Not Feasible** - Rejected or infeasible features with rationale
- **Infrastructure** - Bots, cross-distro testing, release automation, repo health

## Important Notes

- The project is undergoing active refactoring to improve modularity
- New functionality should be placed in separate modules rather than `app/index.js`
- Browser scripts must be defensive as Teams DOM can change without notice
- Follow single responsibility principle for new modules
- Update module-specific README.md files when making changes
- Cross-platform compatibility is essential (Linux primary, Windows/macOS supported)
- A PR showing `BLOCKED` with every check green usually means the `block develop` ruleset's CodeQL requirement is unmet: runs from bots and first-time contributors sit in `action_required` and need "Approve and run workflows", so CodeQL never reports
- `gh run list` is often refused by the permission classifier; `gh api repos/{owner}/{repo}/actions/runs` works
- A merged release-please PR produces a **draft** release (`releaseType: draft` in `package.json`). It is published by hand, ships as a pre-release, and `releases/latest` keeps pointing at the previous version until it is promoted

## Additional Resources

**Local documentation files (read these):**
- **Development Roadmap**: `docs-site/docs/development/plan/roadmap.md` - Future development priorities and feature status
- **Quick Reference Guide**: `docs-site/docs/quick-reference.md` - Fast access to commands, configs, and troubleshooting
- **Module Index**: `docs-site/docs/development/module-index.md` - Complete catalog of all application modules
- **ADR Index**: `docs-site/docs/development/adr/README.md` - Architecture decision records and rationale
- **Full Contributing Guide**: `docs-site/docs/development/contributing.md`
- **Release Process**: `docs-site/docs/development/manual-release-process.md` - Release workflow using release-please
- **Configuration Reference**: `docs-site/docs/configuration.md`
- **Troubleshooting Guide**: `docs-site/docs/troubleshooting.md`
- **IPC API Documentation**: `docs-site/docs/development/ipc-api.md`

**Web versions (for human reference):**
- https://ismaelmartinez.github.io/teams-for-linux/development/plan/roadmap
- https://ismaelmartinez.github.io/teams-for-linux/quick-reference
- https://ismaelmartinez.github.io/teams-for-linux/development/module-index
- https://ismaelmartinez.github.io/teams-for-linux/development/adr/
- https://ismaelmartinez.github.io/teams-for-linux/development/contributing
- https://ismaelmartinez.github.io/teams-for-linux/configuration
- https://ismaelmartinez.github.io/teams-for-linux/troubleshooting
- https://ismaelmartinez.github.io/teams-for-linux/development/ipc-api

## Repo Butler

This repo is monitored by [Repo Butler](https://github.com/IsmaelMartinez/repo-butler), a portfolio health agent that observes repo health daily and generates dashboards, governance proposals, and tier classifications.

**Your report:** https://ismaelmartinez.github.io/repo-butler/teams-for-linux.html
**Portfolio dashboard:** https://ismaelmartinez.github.io/repo-butler/
**Consumer guide:** https://github.com/IsmaelMartinez/repo-butler/blob/main/docs/consumer-guide.md

### Querying Reginald (the butler MCP server)

To query your repo's health tier, governance findings, and portfolio data from any Claude Code session, add the MCP server once (adjust the path to your local repo-butler checkout):

```bash
claude mcp add repo-butler node /path/to/repo-butler/src/mcp.js
```

Available tools: `get_health_tier`, `get_campaign_status`, `query_portfolio`, `get_snapshot_diff`, `get_governance_findings`, `trigger_refresh`.

When working on health improvements, check the per-repo report for the current tier checklist and use the consumer guide for fix instructions.

If this repo deploys a page, set its GitHub repository Homepage URL (the Website field in the repo's About section — not `package.json`'s `homepage`) to the canonical URL. That's how repo-butler surfaces the deployed link in dashboards and agent cards.
