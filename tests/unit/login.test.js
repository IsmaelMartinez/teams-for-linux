'use strict';

const { describe, it, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert');
const { EventEmitter } = require('node:events');

const electronPath = require.resolve('electron');
const loginPath = require.resolve('../../app/login');

let relaunches;
let login;

beforeEach(() => {
	relaunches = 0;
	require.cache[electronPath] = {
		id: electronPath,
		filename: electronPath,
		loaded: true,
		exports: {
			app: { relaunch: () => { relaunches += 1; }, exit: () => {} },
			ipcMain: { on() {} },
			BrowserWindow: class {},
		},
	};
	delete require.cache[loginPath];
	login = require(loginPath);
});

afterEach(() => {
	delete require.cache[loginPath];
	delete require.cache[electronPath];
});

const server = (url, host) => [{ url }, { isProxy: false, host }];

describe('loginService', () => {
	it('cancels the challenge and closes the dialog when its renderer dies', () => {
		const windows = [];
		require.cache[electronPath].exports.BrowserWindow = class extends EventEmitter {
			constructor() {
				super();
				this.webContents = new EventEmitter();
				this.closed = 0;
				windows.push(this);
			}
			loadURL() {}
			isDestroyed() { return false; }
			close() { this.closed += 1; }
		};
		delete require.cache[loginPath];
		login = require(loginPath);
		const answers = [];
		login.loginService({}, (...args) => answers.push(args));
		windows[0].webContents.emit('render-process-gone', {}, { reason: 'crashed' });
		assert.deepStrictEqual(answers, [[]]);
		assert.strictEqual(windows[0].closed, 1);
	});

	it('opens a new dialog for the next challenge after a crash, instead of relaunching', () => {
		const windows = [];
		require.cache[electronPath].exports.BrowserWindow = class extends EventEmitter {
			constructor() {
				super();
				this.webContents = new EventEmitter();
				windows.push(this);
			}
			loadURL() {}
			isDestroyed() { return false; }
			close() {}
		};
		delete require.cache[loginPath];
		login = require(loginPath);
		const main = { webContents: new EventEmitter() };
		login.handleLoginDialogTry(main, undefined, undefined, undefined);
		const challenge = () => main.webContents.emit('login', { preventDefault() {} }, { url: 'https://adfs.corp.example/' }, { isProxy: false, host: 'adfs.corp.example' }, () => {});
		challenge();
		assert.strictEqual(windows.length, 1);
		windows[0].webContents.emit('render-process-gone', {}, { reason: 'crashed' });
		challenge();
		assert.strictEqual(windows.length, 2);
		assert.strictEqual(relaunches, 0);
	});
});

describe('isExpectedChallenge', () => {
	it('always answers a proxy', () => {
		assert.strictEqual(login.isExpectedChallenge({ url: 'http://example.com/' }, { isProxy: true, host: 'proxy.corp.example' }, ['adfs.corp.example']), true);
	});

	it('never answers a server over cleartext HTTP or an unparseable URL', () => {
		assert.strictEqual(login.isExpectedChallenge(...server('http://adfs.corp.example/', 'adfs.corp.example')), false);
		assert.strictEqual(login.isExpectedChallenge(...server('http://adfs.corp.example/', 'adfs.corp.example'), ['adfs.corp.example']), false);
		assert.strictEqual(login.isExpectedChallenge({}, { host: 'adfs.corp.example' }), false);
		assert.strictEqual(login.isExpectedChallenge(undefined, undefined), false);
	});

	it('answers any HTTPS server while no hosts are configured', () => {
		assert.strictEqual(login.isExpectedChallenge(...server('https://anything.example/x', 'anything.example')), true);
		assert.strictEqual(login.isExpectedChallenge(...server('https://anything.example/x', 'anything.example'), null), true);
	});

	it('answers no server when the restriction holds no hosts', () => {
		assert.strictEqual(login.isExpectedChallenge(...server('https://anything.example/x', 'anything.example'), []), false);
		assert.strictEqual(login.isExpectedChallenge({ url: 'https://x.example/' }, { isProxy: true, host: 'proxy.corp.example' }, []), true);
	});

	it('answers only the configured hosts and their subdomains once the list is set', () => {
		const hosts = ['ADFS.corp.example', 'sso.example'];
		assert.strictEqual(login.isExpectedChallenge(...server('https://adfs.corp.example/adfs/ls', 'adfs.corp.example'), hosts), true);
		assert.strictEqual(login.isExpectedChallenge(...server('https://eu.sso.example/', 'EU.SSO.example'), hosts), true);
		assert.strictEqual(login.isExpectedChallenge(...server('https://other.example/x.png', 'other.example'), hosts), false);
		assert.strictEqual(login.isExpectedChallenge(...server('https://adfs.corp.example.evil.example/', 'adfs.corp.example.evil.example'), hosts), false);
		assert.strictEqual(login.isExpectedChallenge(...server('https://evilsso.example/', 'evilsso.example'), hosts), false);
	});
});

describe('normalizeHosts', () => {
	it('keeps an array, wraps a single string and drops anything unusable', () => {
		assert.deepStrictEqual(login.normalizeHosts(['adfs.corp.example', ' sso.example ']), ['adfs.corp.example', 'sso.example']);
		assert.deepStrictEqual(login.normalizeHosts('adfs.corp.example'), ['adfs.corp.example']);
		assert.deepStrictEqual(login.normalizeHosts(['', 42, null, 'adfs.corp.example']), ['adfs.corp.example']);
	});

	it('means no restriction only when the option is unset or empty', () => {
		for (const value of [undefined, null, '', []]) {
			assert.strictEqual(login.normalizeHosts(value), null, JSON.stringify(value));
		}
	});

	it('keeps a supplied but unusable value as a restriction with no hosts', () => {
		for (const value of [[''], ['   '], [null], [42], '   ', 42]) {
			assert.deepStrictEqual(login.normalizeHosts(value), [], JSON.stringify(value));
		}
	});
});

describe('handleLoginDialogTry', () => {
	it('refuses every server, with one warning, when the configured hosts are unusable', (t) => {
		const warnings = [];
		t.mock.method(console, 'warn', (...args) => warnings.push(args[0]));
		const window = { webContents: new EventEmitter() };
		login.handleLoginDialogTry(window, 'alice', 'printf s3cr3t', ['   ']);
		assert.strictEqual(warnings.length, 1);
		assert.ok(warnings[0].includes('auth.basic.hosts'), warnings[0]);

		const answers = [];
		window.webContents.emit('login', { preventDefault() {} }, { url: 'https://adfs.corp.example/' }, { isProxy: false, host: 'adfs.corp.example' }, (...args) => answers.push(args));
		assert.deepStrictEqual(answers, [[]]);
	});

	it('restricts the hosts when the option arrives as a single string, as from the command line', (t) => {
		t.mock.method(console, 'warn', () => {});
		t.mock.method(console, 'debug', () => {});
		const window = { webContents: new EventEmitter() };
		login.handleLoginDialogTry(window, 'alice', 'printf s3cr3t', 'adfs.corp.example');

		const refused = [];
		window.webContents.emit('login', { preventDefault() {} }, { url: 'https://other.example/x.png' }, { isProxy: false, host: 'other.example' }, (...args) => refused.push(args));
		assert.deepStrictEqual(refused, [[]]);

		const answered = [];
		window.webContents.emit('login', { preventDefault() {} }, { url: 'https://adfs.corp.example/' }, { isProxy: false, host: 'adfs.corp.example' }, (...args) => answered.push(args));
		assert.deepStrictEqual(answered, [['alice', 's3cr3t']]);
	});

	function fire(webContents, url, host) {
		const answers = [];
		let prevented = false;
		webContents.emit('login', { preventDefault: () => { prevented = true; } }, { url }, { isProxy: false, host }, (...args) => answers.push(args));
		return { answers, prevented };
	}

	it('cancels an unexpected challenge without spending the first try or relaunching', (t) => {
		t.mock.method(console, 'warn', () => {});
		t.mock.method(console, 'debug', () => {});
		const window = { webContents: new EventEmitter() };
		login.handleLoginDialogTry(window, 'alice', 'printf s3cr3t', ['adfs.corp.example']);

		for (const [url, host] of [['https://other.example/x.png', 'other.example'], ['http://adfs.corp.example/', 'adfs.corp.example']]) {
			const { answers, prevented } = fire(window.webContents, url, host);
			assert.strictEqual(prevented, true);
			assert.deepStrictEqual(answers, [[]]);
		}
		assert.strictEqual(relaunches, 0);

		// The expected host still gets the credential on its own first try.
		const { answers } = fire(window.webContents, 'https://adfs.corp.example/adfs/ls', 'adfs.corp.example');
		assert.deepStrictEqual(answers, [['alice', 's3cr3t']]);
		assert.strictEqual(relaunches, 0);
	});

	it('never logs the host of a refused challenge', (t) => {
		const warnings = [];
		t.mock.method(console, 'warn', (...args) => warnings.push(JSON.stringify(args)));
		const window = { webContents: new EventEmitter() };
		login.handleLoginDialogTry(window, 'alice', 'printf s3cr3t', ['adfs.corp.example']);
		fire(window.webContents, 'https://idp.contoso.example/', 'idp.contoso.example');
		assert.strictEqual(warnings.length, 1);
		assert.ok(!warnings[0].includes('contoso'), warnings[0]);
	});

	it('relaunches on a second challenge from an expected host, as before', (t) => {
		t.mock.method(console, 'debug', () => {});
		const window = { webContents: new EventEmitter() };
		login.handleLoginDialogTry(window, 'alice', 'printf s3cr3t');
		fire(window.webContents, 'https://adfs.corp.example/', 'adfs.corp.example');
		fire(window.webContents, 'https://adfs.corp.example/', 'adfs.corp.example');
		assert.strictEqual(relaunches, 1);
	});

	it('uses only the first line of the password command output', (t) => {
		t.mock.method(console, 'debug', () => {});
		// Password managers end the password with a newline, and `pass` prints
		// any extra lines of the entry after it.
		for (const command of ['echo s3cr3t', 'echo s3cr3t && echo note']) {
			const window = { webContents: new EventEmitter() };
			login.handleLoginDialogTry(window, 'alice', command);
			const { answers } = fire(window.webContents, 'https://adfs.corp.example/', 'adfs.corp.example');
			assert.deepStrictEqual(answers, [['alice', 's3cr3t']], command);
		}
	});

	for (const [name, command, message] of [
		['fails', 'exit 3', /Status Code: 3/],
		['prints nothing', 'exit 0', /empty output/],
		['prints an empty first line', 'node -e "console.log();console.log(1)"', /empty output/],
	]) {
		it(`cancels the challenge when the password command ${name}, and runs it again next time`, (t) => {
			t.mock.method(console, 'debug', () => {});
			const error = t.mock.method(console, 'error', () => {});
			const window = { webContents: new EventEmitter() };
			login.handleLoginDialogTry(window, 'alice', command);
			for (let i = 0; i < 2; i += 1) {
				const { answers } = fire(window.webContents, 'https://adfs.corp.example/', 'adfs.corp.example');
				assert.deepStrictEqual(answers, [[]]);
			}
			assert.strictEqual(error.mock.callCount(), 2);
			assert.match(error.mock.calls[0].arguments[0], message);
			assert.strictEqual(relaunches, 0);
		});
	}
});
