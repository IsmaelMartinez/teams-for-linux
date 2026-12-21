"use strict";

const { describe, it, beforeEach, afterEach } = require("node:test");
const assert = require("node:assert/strict");

const REACT_HANDLER_PATH = require.resolve("../../app/browser/tools/reactHandler");

function loadFreshReactHandler() {
	delete require.cache[REACT_HANDLER_PATH];
	return require(REACT_HANDLER_PATH);
}

describe("ReactHandler._getTeams2CoreServices (#3358)", () => {
	const originalLocation = globalThis.location;
	const originalDocument = globalThis.document;
	let appElement = null;

	beforeEach(() => {
		appElement = null;
		globalThis.location = { hostname: "teams.cloud.microsoft" };
		globalThis.document = {
			getElementById: (id) => (id === "app" ? appElement : null),
		};
	});

	afterEach(() => {
		globalThis.location = originalLocation;
		globalThis.document = originalDocument;
		delete require.cache[REACT_HANDLER_PATH];
	});

	it("finds coreServices and idle tracker on React 18 __reactContainer$ roots", () => {
		const idleTracker = {
			transitionToIdle() {},
			handleMonitoredWindowEvent() {},
		};
		const coreServices = { clientState: { _idleTracker: idleTracker } };

		const rootFiber = { child: null };
		const providerFiber = { memoizedProps: { coreServices }, child: rootFiber }; // cycle
		rootFiber.child = { sibling: providerFiber };

		appElement = {
			"__reactContainer$4mg3ilhlfx": rootFiber,
			"_reactListeningmet3du502nk": true,
		};

		const reactHandler = loadFreshReactHandler();
		assert.strictEqual(reactHandler._getTeams2CoreServices(), coreServices);
		assert.strictEqual(reactHandler.getTeams2IdleTracker(), idleTracker);
	});

	it("follows React 18 FiberRootNode stateNode.current across commits", () => {
		const idleTracker = { transitionToIdle() {} };
		const coreServices = { clientState: { _idleTracker: idleTracker } };

		const committedRoot = {
			child: {
				memoizedState: { element: { props: { coreServices } } },
			},
		};
		const initialRoot = {
			stateNode: { current: committedRoot },
			child: null,
		};

		appElement = { "__reactContainer$doublebuf": initialRoot };

		const reactHandler = loadFreshReactHandler();
		assert.strictEqual(reactHandler.getTeams2IdleTracker(), idleTracker);
	});

	it("picks up coreServices after initial mount and when the provider is replaced under the same root", () => {
		const reactHandler = loadFreshReactHandler();

		const fiberRootNode = { current: { child: { memoizedProps: { loading: true } } } };
		const containerMarker = { stateNode: fiberRootNode };
		appElement = { "__reactContainer$sameRoot": containerMarker };
		assert.strictEqual(reactHandler._getTeams2CoreServices(), null);

		const firstTracker = { id: 1 };
		const firstServices = { clientState: { _idleTracker: firstTracker } };
		fiberRootNode.current = {
			child: { pendingProps: { children: { props: { coreServices: firstServices } } } },
		};
		assert.strictEqual(reactHandler._getTeams2CoreServices(), firstServices);
		assert.strictEqual(reactHandler.getTeams2IdleTracker(), firstTracker);

		// Provider remounts with new coreServices under the same React root marker
		const secondTracker = { id: 2 };
		const secondServices = { clientState: { _idleTracker: secondTracker } };
		fiberRootNode.current = {
			child: { memoizedProps: { coreServices: secondServices } },
		};
		assert.strictEqual(reactHandler._getTeams2CoreServices(), secondServices);
		assert.strictEqual(reactHandler.getTeams2IdleTracker(), secondTracker);

		// Full root replacement with a new container marker also resolves cleanly
		const thirdServices = { clientState: { _idleTracker: { id: 3 } } };
		appElement = {
			"__reactContainer$newRoot": { memoizedProps: { coreServices: thirdServices } },
		};
		assert.strictEqual(reactHandler._getTeams2CoreServices(), thirdServices);
	});

	it("preserves legacy React _reactRootContainer lookup", () => {
		const idleTracker = { transitionToIdle() {} };
		const coreServices = { clientState: { _idleTracker: idleTracker } };

		appElement = {
			_reactRootContainer: {
				_internalRoot: {
					current: {
						updateQueue: {
							baseState: {
								element: {
									props: { coreServices },
								},
							},
						},
					},
				},
			},
		};

		const reactHandler = loadFreshReactHandler();
		assert.strictEqual(reactHandler.getTeams2IdleTracker(), idleTracker);
	});

	it("returns null within traversal limit when coreServices is absent", () => {
		// Build a fiber chain longer than the traversal bound
		const root = {};
		let cursor = root;
		for (let i = 0; i < 700; i++) {
			cursor.child = { memoizedProps: { index: i } };
			cursor = cursor.child;
		}
		cursor.memoizedProps = { coreServices: { shouldNotBeReached: true } };

		appElement = { "__reactContainer$deep": root };

		const reactHandler = loadFreshReactHandler();
		assert.strictEqual(reactHandler._getTeams2CoreServices(), null);
	});
});
