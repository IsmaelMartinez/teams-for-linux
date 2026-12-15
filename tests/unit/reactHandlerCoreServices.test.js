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

	it("does not cache null before mount and invalidates cache on root remount", () => {
		const reactHandler = loadFreshReactHandler();

		const loadingRoot = { child: { memoizedProps: { loading: true } } };
		appElement = { "__reactContainer$mount1": loadingRoot };
		assert.strictEqual(reactHandler._getTeams2CoreServices(), null);

		const firstServices = { clientState: { _idleTracker: { id: 1 } } };
		loadingRoot.child.sibling = { pendingProps: { children: { props: { coreServices: firstServices } } } };
		assert.strictEqual(reactHandler._getTeams2CoreServices(), firstServices);

		// Remount with a new React 18 container root invalidates the cached entry
		const secondServices = { clientState: { _idleTracker: { id: 2 } } };
		appElement = {
			"__reactContainer$mount2": { memoizedProps: { coreServices: secondServices } },
		};
		assert.strictEqual(reactHandler._getTeams2CoreServices(), secondServices);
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
