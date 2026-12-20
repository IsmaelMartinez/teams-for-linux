'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert');
const {
	collectDiagnostics,
	formatDiagnostics,
	detectPackage,
	readDistro,
	sanitizeSwitchValue,
	summarizeArgs,
	summarizeConfigFile,
	summarizeMemory,
} = require('../../app/diagnostics');
const realOptions = require('../../app/config/options');

// The report is pasted into public issues. These values stand in for the
// personal details a config file, a command line and an environment can hold;
// none of them may reach the report.
const SECRETS = [
	'mqtt://broker.example.test:1883',
	'jane.doe',
	'hunter2',
	'https://tenant.example.test/meet/abc?token=xyz',
	'/home/jane/bin/ring.sh',
	'proxy.example.test:3128',
	'jane@example.test',
	'/home/jane/private/v8.log',
	'--private-token',
];

function fakeApp(overrides = {}) {
	const switches = new Map([
		['ozone-platform', 'x11'],
		['disable-features', 'HardwareMediaKeyHandling,UsePortalAccentColor'],
		['disable-gpu', ''],
		['js-flags', '--max-old-space-size=4096 --logfile=/home/jane/private/v8.log'],
		['proxy-server', 'proxy.example.test:3128'],
	]);
	return {
		getVersion: () => '2.34.0',
		isPackaged: true,
		commandLine: {
			hasSwitch: (name) => switches.has(name),
			getSwitchValue: (name) => switches.get(name) ?? '',
		},
		getGPUFeatureStatus: () => ({ gpu_compositing: 'disabled_software', webgl: 'unavailable_software', other: 'x' }),
		getGPUInfo: async () => ({ gpuDevice: [{ active: true, vendorId: 0x8086, deviceId: 0x9a49, driverVendor: 'Mesa', driverVersion: '25.1.0' }] }),
		getAppMetrics: () => [
			{ type: 'Browser', memory: { workingSetSize: 102400 } },
			{ type: 'Tab', memory: { workingSetSize: 512000 } },
			{ type: 'Tab', memory: { workingSetSize: 204800 } },
			{ type: 'GPU', memory: {} },
		],
		...overrides,
	};
}

const configFile = {
	mqtt: { enabled: true, brokerUrl: SECRETS[0], username: SECRETS[1], password: SECRETS[2] },
	notifications: { method: 'electron', urgency: 'made-up' },
	incomingCalls: { toast: true, command: SECRETS[4] },
	auth: { webauthn: { enabled: true, backend: 'browser' }, intune: { user: SECRETS[6] } },
	[SECRETS[1]]: true,
};

async function buildReport(overrides = {}) {
	const facts = await collectDiagnostics({
		app: fakeApp(),
		config: { performance: { disableGpu: true }, multiAccount: { enabled: true } },
		configFile,
		configOptions: realOptions,
		profileCount: 2,
		env: { XDG_SESSION_TYPE: 'wayland', XDG_CURRENT_DESKTOP: 'ubuntu:GNOME', SNAP: '/snap/teams-for-linux/1' },
		argv: ['--minimized', `--app.url=${SECRETS[3]}`, SECRETS[3], '--mqtt.password', SECRETS[2], '--', '--private-token'],
		readFile: () => 'NAME="Ubuntu"\nPRETTY_NAME="Ubuntu 26.04 LTS"\n',
		...overrides,
	});
	return formatDiagnostics(facts);
}

describe('diagnostics report', () => {
	it('carries the facts triage asks for', async () => {
		const report = await buildReport();
		for (const expected of [
			'teams-for-linux 2.34.0',
			'Package: snap',
			'Ubuntu 26.04 LTS',
			'Session: wayland, desktop ubuntu:GNOME',
			'GPU: turned off by the app; gpu_compositing=disabled_software, webgl=unavailable_software',
			'GPU device: 0x8086:0x9a49, driver Mesa 25.1.0',
			'--ozone-platform=x11',
			'--disable-gpu',
			'--js-flags=[value hidden]',
			'--disable-features=HardwareMediaKeyHandling,UsePortalAccentColor',
			'Launch options (names only): --minimized --app.url --mqtt.password',
			'Multi-account: on, 2 profiles',
			'Memory: 800 MB working set in 3 processes (Browser x1 100 MB, Tab x2 700 MB)',
			'"method": "electron"',
			'"backend": "browser"',
			'"toast": true',
		]) {
			assert.ok(report.includes(expected), `missing: ${expected}\n${report}`);
		}
	});

	it('leaves out every free-text value from the config, the command line and the switches', async () => {
		const report = await buildReport();
		for (const secret of SECRETS) {
			assert.ok(!report.includes(secret), `leaked: ${secret}\n${report}`);
		}
		// The proxy is reported as set, without its address.
		assert.match(report, /--proxy-server(\s|$)/m);
		// A string that is not one of the declared choices stays hidden.
		assert.ok(!report.includes('made-up'));
	});

	it('lists the child process crashes of this run', async () => {
		const none = await buildReport({ crashLog: { summary: () => [] } });
		assert.ok(none.includes('Child process crashes this run: none'));
		const some = await buildReport({
			crashLog: {
				summary: () => [
					{ type: 'GPU', name: null, reason: 'crashed', count: 2 },
					{ type: 'Utility', name: 'Audio Service', reason: 'oom', count: 1 },
				],
			},
		});
		assert.ok(
			some.includes('Child process crashes this run: GPU crashed x2, Utility (Audio Service) oom x1'),
			some,
		);
	});

	it('is a fenced block so it survives a paste into an issue', async () => {
		const report = await buildReport();
		assert.ok(report.startsWith('### Teams for Linux diagnostics\n\n```text\n'));
		assert.ok(report.trimEnd().endsWith('```'));
	});

	it('still builds when the GPU queries fail and there is no config file', async () => {
		const report = await buildReport({
			app: fakeApp({
				getGPUInfo: async () => { throw new Error('gpu process gone'); },
				getGPUFeatureStatus: () => { throw new Error('nope'); },
				getAppMetrics: () => [],
			}),
			config: {},
			configFile: null,
			profileCount: null,
			env: {},
		});
		assert.ok(report.includes('GPU: not turned off by the app'));
		assert.ok(report.includes('GPU device: unknown'));
		assert.ok(report.includes('Memory: unknown'));
		assert.ok(report.includes('Multi-account: off'));
		assert.ok(report.includes('Session: not set, desktop not set'));
		assert.ok(report.includes('no config.json'));
	});

	it('does not repeat a session variable that is not a plain name', async () => {
		const report = await buildReport({ env: { XDG_SESSION_TYPE: SECRETS[3], XDG_CURRENT_DESKTOP: 'KDE' } });
		assert.ok(report.includes('Session: [unusual value], desktop KDE'));
	});
});

describe('detectPackage', () => {
	it('names the sandboxed formats from their environment', () => {
		assert.equal(detectPackage({ FLATPAK_ID: 'x' }, true), 'flatpak');
		assert.equal(detectPackage({ SNAP: '/snap/x' }, true), 'snap');
		assert.equal(detectPackage({ APPIMAGE: '/x.AppImage' }, true), 'AppImage');
		assert.equal(detectPackage({}, false), 'source (not packaged)');
		assert.match(detectPackage({}, true), /^native \(/);
	});
});

describe('readDistro', () => {
	it('prefers the host os-release, which a Flatpak exposes under /run/host', () => {
		const files = { '/run/host/os-release': 'PRETTY_NAME="Fedora Linux 45"\n', '/etc/os-release': 'PRETTY_NAME="Freedesktop SDK"\n' };
		assert.equal(readDistro((file) => files[file]), 'Fedora Linux 45');
	});

	it('falls back to /etc/os-release and to null', () => {
		const onlyEtc = (file) => {
			if (file === '/etc/os-release') return 'ID=arch\nPRETTY_NAME=Arch Linux\n';
			throw new Error('ENOENT');
		};
		assert.equal(readDistro(onlyEtc), 'Arch Linux');
		assert.equal(readDistro(() => { throw new Error('ENOENT'); }), null);
	});
});

describe('summarizeArgs', () => {
	it('keeps option names once and drops values and positional arguments', () => {
		assert.deepEqual(
			summarizeArgs(['--a=1', '--a=2', 'msteams://x', '--b', '--bad name=1', 7, '--', '--after']),
			['--a', '--b'],
		);
	});
});

describe('sanitizeSwitchValue', () => {
	it('shows a value only when every part of it is safe', () => {
		assert.equal(sanitizeSwitchValue('ozone-platform', 'x11'), 'x11');
		assert.equal(sanitizeSwitchValue('enable-features', 'WebRTCPipeWireCapturer,UseOzonePlatform'), 'WebRTCPipeWireCapturer,UseOzonePlatform');
		assert.equal(sanitizeSwitchValue('js-flags', '--expose-gc --max-semi-space-size=16'), '--expose-gc --max-semi-space-size=16');
		assert.equal(sanitizeSwitchValue('enable-features', 'Foo,Bar:param/x'), '[value hidden]');
		assert.equal(sanitizeSwitchValue('ozone-platform', ''), '');
		assert.equal(sanitizeSwitchValue('password-store', 'gnome-libsecret'), 'gnome-libsecret');
		assert.equal(sanitizeSwitchValue('use-angle', 'gl-egl'), 'gl-egl');
	});

	it('hides the whole value when a path would split into harmless-looking fragments', () => {
		for (const value of [
			'--logfile=/home/jane/v8.log',
			'--max-old-space-size=4096 --logfile=/home/user/private jane notes/v8.log',
			'--logfile=/home/user/Clients,jane,Invoices/v8.log',
			'--expose-gc jane',
		]) {
			const shown = sanitizeSwitchValue('js-flags', value);
			assert.equal(shown, '[value hidden]', value);
			assert.ok(!shown.includes('jane'));
		}
		assert.equal(sanitizeSwitchValue('enable-features', 'Foo,/home/jane,Bar'), '[value hidden]');
	});
});

describe('summarizeConfigFile', () => {
	it('shows a declared choice and hides any other string at the same place', () => {
		const shown = summarizeConfigFile({ window: { titleBar: 'integrated', class: 'secret-class' } }, realOptions);
		assert.deepEqual(shown, { window: { titleBar: 'integrated', class: '[string]' } });
		const hidden = summarizeConfigFile({ window: { titleBar: 'jane.doe' } }, realOptions);
		assert.deepEqual(hidden, { window: { titleBar: '[string]' } });
	});

	it('does not walk into a value of the wrong type', () => {
		assert.deepEqual(summarizeConfigFile({ notifications: 'electron' }, realOptions), { notifications: '[string]' });
		assert.equal(summarizeConfigFile('electron', realOptions), '[string]');
	});
});

describe('summarizeMemory', () => {
	it('tolerates a missing or malformed metrics list', () => {
		assert.deepEqual(summarizeMemory(undefined), { totalMb: 0, processes: 0, byType: [] });
		assert.deepEqual(summarizeMemory([{ type: 'Tab' }, null]), { totalMb: 0, processes: 0, byType: [] });
	});
});
