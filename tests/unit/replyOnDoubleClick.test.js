'use strict';

const { describe, it, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');

const toolPath = require.resolve('../../app/browser/tools/replyOnDoubleClick');

const SAVED = {
	document: globalThis.document,
	window: globalThis.window,
	KeyboardEvent: globalThis.KeyboardEvent,
};

function element({ closest, querySelector, contains } = {}) {
	const events = [];
	const attributes = new Map();
	const node = {
		events,
		attributes,
		closest: closest || (() => null),
		querySelector: querySelector || (() => null),
		contains: contains || ((other) => other === node),
		getBoundingClientRect: () => ({ left: 0, top: 0, right: 40, bottom: 20, width: 40, height: 20 }),
		focus: () => {
			if (globalThis.document) {
				globalThis.document.activeElement = node;
			}
		},
		setAttribute: (name, value) => attributes.set(name, value ?? ''),
		removeAttribute: (name) => attributes.delete(name),
		dispatchEvent: (event) => {
			events.push(event);
			return true;
		},
	};
	return node;
}

function fakeDocument({ querySelectorAll, head } = {}) {
	const listeners = [];
	const byId = new Map();
	return {
		listeners,
		head: head || { appendChild: () => {} },
		activeElement: null,
		addEventListener: (type, listener, capture) => listeners.push({ type, listener, capture }),
		removeEventListener: () => {},
		querySelectorAll: querySelectorAll || (() => []),
		getElementById: (id) => byId.get(id) || null,
		createElement: () => {
			const created = element();
			created.id = '';
			Object.defineProperty(created, 'id', {
				get: () => created._id || '',
				set: (value) => {
					created._id = value;
					byId.set(value, created);
				},
			});
			return created;
		},
	};
}

function stubBrowserGlobals() {
	globalThis.window = {};
	globalThis.KeyboardEvent = class {
		// Chromium keeps keyCode and which from the init dictionary, so the fake
		// does too.
		constructor(type, init = {}) {
			Object.assign(this, init, { type });
		}
	};
}

function mouseEvent(target, detail, clientX = 50, clientY = 10) {
	return {
		target, detail, clientX, clientY, button: 0, defaultPrevented: false,
		preventDefault() { this.defaultPrevented = true; },
	};
}

function doubleClick(tool, first, second = first) {
	tool.handleMouseDown(first);
	tool.handleMouseDown(second);
	return tool.handleDoubleClick({ ...second, defaultPrevented: false });
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const keysPressed = (target) => target.events.filter((event) => event.type === 'keydown').map((event) => event.key);

describe('replyOnDoubleClick', () => {
	let tool;

	beforeEach(() => {
		stubBrowserGlobals();
		delete require.cache[toolPath];
		tool = require(toolPath);
	});

	afterEach(() => {
		tool.stop();
		globalThis.document = SAVED.document;
		globalThis.window = SAVED.window;
		globalThis.KeyboardEvent = SAVED.KeyboardEvent;
	});

	it('installs no listener while the option is off', () => {
		const doc = fakeDocument();
		globalThis.document = doc;

		tool.init({ chat: { replyOnDoubleClick: false } });

		assert.equal(doc.listeners.length, 0);
	});

	it('listens for mouse and double clicks in the capture phase, once, when the option is on', () => {
		const doc = fakeDocument();
		globalThis.document = doc;

		tool.init({ chat: { replyOnDoubleClick: true } });
		tool.init({ chat: { replyOnDoubleClick: true } });

		assert.deepEqual(doc.listeners.map(({ type, capture }) => ({ type, capture })), [
			{ type: 'mousedown', capture: true },
			{ type: 'dblclick', capture: true },
		]);
	});

	it('finds the row a double click landed in, and the bubble inside it', () => {
		const bubble = element();
		const row = element({ querySelector: (selector) => (selector.includes('chat-pane-message') ? bubble : null) });
		const target = element({ closest: (selector) => (selector.includes('chat-pane-item') ? row : null) });

		assert.equal(tool.findRow(target), row);
		assert.equal(tool.findBubble(row), bubble);
	});

	it('has no row for a double click outside a message', () => {
		assert.equal(tool.findRow(element()), null);
		assert.equal(tool.findRow(null), null);
	});

	it('leaves everything on the message bubble to Teams, including its padding', () => {
		const onBubble = element({ closest: (selector) => (selector.includes('chat-pane-message') ? {} : null) });
		assert.equal(tool.leavesGestureToTeams(onBubble), true, 'the bubble is the message');
	});

	it('leaves the message text to Teams, which selects a word', () => {
		const onText = element({ closest: (selector) => (selector.includes('content-') ? {} : null) });
		assert.equal(tool.leavesGestureToTeams(onText), true);
	});

	it('leaves the author name, the timestamp and controls alone', () => {
		const author = element({ closest: (selector) => (selector.includes('message-author-name') ? {} : null) });
		const timestamp = element({ closest: (selector) => (selector.includes('[id^="timestamp-"]') ? {} : null) });
		const button = element({ closest: (selector) => (selector.includes('role="button"') ? {} : null) });

		assert.equal(tool.leavesGestureToTeams(author), true);
		assert.equal(tool.leavesGestureToTeams(timestamp), true);
		assert.equal(tool.leavesGestureToTeams(button), true);
	});

	it('takes the space beside the bubble as its own gesture', () => {
		assert.equal(tool.leavesGestureToTeams(element()), false);
	});

	it('briefly flashes the row, adding its stylesheet once', async () => {
		const appended = [];
		globalThis.document = fakeDocument({ head: { appendChild: (node) => appended.push(node) } });
		const row = element();

		tool.flash(row);
		tool.flash(row);

		assert.equal(row.attributes.has('data-tfl-reply-flash'), true);
		assert.equal(appended.length, 1, 'the stylesheet is added once, not per flash');
		assert.equal(appended[0].id, 'tfl-reply-on-double-click-style');
		await wait(1700);
		assert.equal(row.attributes.has('data-tfl-reply-flash'), false);
	});

	it('runs the second flash of a row for its full length', async () => {
		globalThis.document = fakeDocument();
		const row = element();

		tool.flash(row);
		await wait(1000);
		tool.flash(row);
		await wait(900);

		assert.equal(row.attributes.has('data-tfl-reply-flash'), true, 'the earlier cleanup did not end the second flash');
		await wait(800);
		assert.equal(row.attributes.has('data-tfl-reply-flash'), false, 'the second flash is cleaned up too');
	});

	it('focuses the message and sends its reply shortcut for a double click beside it', () => {
		globalThis.document = fakeDocument();
		const bubble = element();
		const row = element({ querySelector: (selector) => (selector.includes('chat-pane-message') ? bubble : null) });
		const target = element({ closest: (selector) => (selector.includes('chat-pane-item') ? row : null) });
		const second = mouseEvent(target, 2);

		assert.equal(doubleClick(tool, mouseEvent(target, 1), second), true);
		assert.equal(second.defaultPrevented, true, 'the browser is told not to select a word');
		assert.equal(globalThis.document.activeElement, bubble, 'the message holds the focus');
		assert.equal(row.attributes.has('data-tfl-reply-flash'), true, 'the row is highlighted');
		assert.deepEqual(bubble.events.map((event) => event.type), ['keydown', 'keyup']);
		assert.deepEqual(keysPressed(bubble), ['q'], 'the reply shortcut is pressed on the message');
		assert.ok(bubble.events.every((event) =>
			event.key === 'q' && event.code === 'KeyQ' && event.keyCode === 81 && event.which === 81
			&& event.bubbles && event.cancelable && event.composed));
	});

	it('takes the row when the message bubble does not hold the focus', () => {
		globalThis.document = fakeDocument();
		const bubble = element();
		bubble.focus = () => {};
		const row = element({ querySelector: (selector) => (selector.includes('chat-pane-message') ? bubble : null) });
		const target = element({ closest: (selector) => (selector.includes('chat-pane-item') ? row : null) });

		assert.equal(doubleClick(tool, mouseEvent(target, 1), mouseEvent(target, 2)), true);
		assert.equal(globalThis.document.activeElement, row, 'the row holds the focus');
		assert.deepEqual(keysPressed(bubble), ['q']);
	});

	it('starts no reply when neither the message nor its row takes the focus', () => {
		globalThis.document = fakeDocument();
		globalThis.document.activeElement = element();
		const bubble = element();
		bubble.focus = () => {};
		const row = element({ querySelector: (selector) => (selector.includes('chat-pane-message') ? bubble : null) });
		row.focus = () => {};
		const target = element({ closest: (selector) => (selector.includes('chat-pane-item') ? row : null) });

		assert.equal(doubleClick(tool, mouseEvent(target, 1), mouseEvent(target, 2)), false);
		assert.deepEqual(bubble.events, [], 'nothing was pressed');
		assert.equal(row.attributes.get('data-tfl-reply-flash'), undefined, 'the row was left alone');
	});

	it('does not click a reply item or try another route when the shortcut inserts no quote', async () => {
		const replyItem = element();
		globalThis.document = fakeDocument({ querySelectorAll: () => [replyItem] });
		const bubble = element();
		const row = element({ querySelector: (selector) => (selector.includes('chat-pane-message') ? bubble : null) });
		const target = element({ closest: (selector) => (selector.includes('chat-pane-item') ? row : null) });

		doubleClick(tool, mouseEvent(target, 1), mouseEvent(target, 2));
		await wait(1000);
		assert.deepEqual(keysPressed(bubble), ['q']);
		assert.equal(replyItem.events.length, 0);
	});

	it('does nothing for a double click on the message bubble', () => {
		globalThis.document = fakeDocument();
		const bubble = element();
		const row = element({ querySelector: () => bubble });
		const target = element({
			closest: (selector) => {
				if (selector.includes('chat-pane-message')) return bubble;
				if (selector.includes('chat-pane-item')) return row;
				return null;
			},
		});
		const second = mouseEvent(target, 2, 10, 10);

		assert.equal(doubleClick(tool, mouseEvent(target, 1, 10, 10), second), false);
		assert.equal(second.defaultPrevented, false);
		assert.equal(bubble.events.length, 0);
	});

	it('does nothing if either click lands inside the bubble', () => {
		globalThis.document = fakeDocument();
		const bubble = element();
		const row = element({ querySelector: () => bubble });
		const target = element({ closest: (selector) => (selector.includes('chat-pane-item') ? row : null) });
		const outside = mouseEvent(target, 2);
		const inside = mouseEvent(target, 2, 10, 10);

		assert.equal(doubleClick(tool, mouseEvent(target, 1, 10, 10), outside), false);
		assert.equal(doubleClick(tool, mouseEvent(target, 1), inside), false);
		assert.equal(outside.defaultPrevented, false);
		assert.equal(inside.defaultPrevented, false);
		assert.deepEqual(bubble.events, []);
	});

	it('does nothing when the two clicks land on different messages', () => {
		globalThis.document = fakeDocument();
		const firstBubble = element();
		const secondBubble = element();
		const firstRow = element({ querySelector: () => firstBubble });
		const secondRow = element({ querySelector: () => secondBubble });
		const firstTarget = element({ closest: (selector) => (selector.includes('chat-pane-item') ? firstRow : null) });
		const secondTarget = element({ closest: (selector) => (selector.includes('chat-pane-item') ? secondRow : null) });
		const second = mouseEvent(secondTarget, 2);

		assert.equal(doubleClick(tool, mouseEvent(firstTarget, 1), second), false);
		assert.equal(second.defaultPrevented, false);
		assert.deepEqual(secondBubble.events, []);
	});
});
