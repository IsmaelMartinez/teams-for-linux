'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert');
const { EventEmitter } = require('node:events');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { isPermissionAllowed, installPermissionHandlers, buildLoopbackOrigins } = require('../../app/security/permissions');

// GHSA-58j7-22f8-6xqp: Electron grants every permission unless a handler says
// otherwise, so pages that are not Teams must not get the mic, camera or
// notifications for free.
const none = new Set();
const allowed = (request, trusted = none) => isPermissionAllowed(request, trusted);

describe('isPermissionAllowed', () => {
	it('allows the Teams, government Teams and Microsoft sign-in hosts', () => {
		for (const url of [
			'https://teams.cloud.microsoft/v2/',
			'https://teams.microsoft.com/',
			'https://teams.live.com/',
			'https://teams.microsoft.com.mcas.ms/',
			'https://gov.teams.microsoft.us/',
			'https://dod.teams.microsoft.us/',
			'https://login.microsoftonline.com/common/oauth2',
			'https://login.microsoftonline.us/common/oauth2',
		]) {
			assert.strictEqual(allowed({ permission: 'notifications', isMainFrame: true, topLevelUrl: url, requestingUrl: url }), true, url);
		}
	});

	
	it('allows MCAS-proxied Teams hosts', () => {
		for (const url of [
			'https://teams.cloud.microsoft.mcas-gov.ms/',
			'https://sub.teams.cloud.microsoft.mcas-gov.ms/',
            'https://teams.cloud.microsoft.mcas-gov.us/',
            'https://sub.teams.cloud.microsoft.mcas-gov.us/'
		]) {
			for (const permission of ['media', 'notifications']) {
				assert.strictEqual(
					allowed({
						permission,
						isMainFrame: true,
						topLevelUrl: url,
						requestingUrl: url,
					}),
					true,
					`${permission} ${url}`,
				);
			}
		}
	});

	it('rejects unrelated and spoofed MCAS hosts', () => {
		for (const url of [
			'https://outlook.office.com.mcas-gov.ms/',
			'https://fake-teams.cloud.microsoft.mcas-gov.ms/',
			'https://teams.cloud.microsoft.mcas-gov.ms.evil.example/',
			'http://teams.cloud.microsoft.mcas-gov.ms/',
		]) {
			for (const permission of ['media', 'notifications']) {
				assert.strictEqual(
					allowed({
						permission,
						isMainFrame: true,
						topLevelUrl: url,
						requestingUrl: url,
					}),
					false,
					`${permission} ${url}`,
				);
			}
		}
	});

	it('lets a frame embedded by Teams use only frame-policy-gated permissions', () => {
		const frame = { isMainFrame: false, topLevelUrl: 'https://teams.microsoft.com/', requestingUrl: 'https://contoso.sharepoint.com/' };
		for (const permission of ['media', 'display-capture', 'clipboard-read', 'clipboard-sanitized-write', 'fullscreen']) {
			assert.strictEqual(allowed({ ...frame, permission }), true, permission);
		}
		for (const permission of ['notifications', 'openExternal', 'fileSystem', 'hid', 'usb', 'serial', 'geolocation']) {
			assert.strictEqual(allowed({ ...frame, permission }), false, permission);
		}
	});

	it('allows the PiP about:blank window through its inherited Teams origin', () => {
		assert.strictEqual(
			allowed({ permission: 'media', isMainFrame: true, topLevelUrl: 'about:blank', requestingUrl: 'https://teams.microsoft.com' }),
			true,
		);
	});

	it('lets Teams open only the allowed external schemes, other main frames only mail and phone links', () => {
		const teams = { permission: 'openExternal', isMainFrame: true, topLevelUrl: 'https://teams.microsoft.com/', requestingUrl: 'https://teams.microsoft.com/' };
		assert.strictEqual(allowed({ ...teams, externalURL: 'msteams:/l/meetup-join/x' }), true);
		assert.strictEqual(allowed({ ...teams, externalURL: 'sip:user@example.com' }), true);
		assert.strictEqual(allowed({ ...teams, externalURL: 'mailto:help@example.com' }), true);
		assert.strictEqual(allowed({ ...teams, externalURL: 'smb://host/share/x.exe' }), false);
		assert.strictEqual(allowed({ ...teams, externalURL: 'search-ms:query=x' }), false);
		assert.strictEqual(allowed({ ...teams, externalURL: 'foo-custom://payload' }), false);
		assert.strictEqual(allowed({ ...teams }), false);
		// Other permissions are unaffected for a trusted requester.
		assert.strictEqual(allowed({ ...teams, permission: 'notifications' }), true);

		const other = { permission: 'openExternal', isMainFrame: true, topLevelUrl: 'https://idp.example/', requestingUrl: 'https://idp.example/' };
		assert.strictEqual(allowed({ ...other, externalURL: 'mailto:help@example.com' }), true);
		assert.strictEqual(allowed({ ...other, externalURL: 'tel:+15551234' }), true);
		assert.strictEqual(allowed({ ...other, externalURL: 'com-okta-authenticator:/x' }), false);
		assert.strictEqual(allowed({ ...other, externalURL: 'ssh://host' }), false);
		assert.strictEqual(allowed({ ...other }), false);
		assert.strictEqual(allowed({ ...other, isMainFrame: false, externalURL: 'mailto:x@example.com' }), false);
	});

	it('allows the configured URL and profile URL origins outside the known hosts', () => {
		const trusted = new Set(['https://tenant.example']);
		assert.strictEqual(allowed({ permission: 'notifications', isMainFrame: true, requestingUrl: 'https://tenant.example/teams' }, trusted), true);
	});

	it('allows the app\'s own local pages only', () => {
		const appPage = pathToFileURL(path.join(__dirname, '..', '..', 'app', 'quickChat', 'quickChatModal.html')).href;
		assert.strictEqual(allowed({ permission: 'clipboard-sanitized-write', isMainFrame: true, requestingUrl: appPage }), true);
		assert.strictEqual(allowed({ permission: 'clipboard-sanitized-write', isMainFrame: true, requestingUrl: 'file:///tmp/evil.html' }), false);
	});

	it('denies a page that is neither Teams nor sign-in', () => {
		for (const url of [
			'https://evil.example/',
			'http://teams.microsoft.com/',
			'https://teams.microsoft.com.evil.example/',
			'https://evil.com.teams.microsoft.com.example/',
			'not a url',
		]) {
			for (const permission of ['media', 'notifications']) {
				assert.strictEqual(allowed({ permission, isMainFrame: true, topLevelUrl: url, requestingUrl: url }), false, `${permission} ${url}`);
			}
		}
		assert.strictEqual(allowed({ permission: 'media' }), false);
	});
});

describe('auth.allowLoopbackFor', () => {
	const okta = 'https://yourorg.okta.com';
	const origins = buildLoopbackOrigins([okta]);
	const ask = (permission, requestingUrl, extra = {}) =>
		isPermissionAllowed({ permission, isMainFrame: true, topLevelUrl: requestingUrl, requestingUrl, ...extra }, none, origins);

	it('denies loopback access to an unlisted origin by default', () => {
		for (const permission of ['loopback-network', 'local-network-access']) {
			assert.strictEqual(isPermissionAllowed({ permission, isMainFrame: true, requestingUrl: okta + '/' }, none), false, permission);
		}
	});

	it('grants only the loopback permissions to a listed origin', () => {
		assert.strictEqual(ask('loopback-network', okta + '/signin'), true);
		assert.strictEqual(ask('local-network-access', okta + '/signin'), true);
		for (const permission of ['media', 'notifications', 'display-capture', 'clipboard-read', 'geolocation']) {
			assert.strictEqual(ask(permission, okta + '/signin'), false, permission);
		}
		assert.strictEqual(ask('openExternal', okta + '/signin', { externalURL: 'com-okta-authenticator:/x' }), false);
	});

	it('matches the exact origin, not subdomains, other hosts or plain http', () => {
		for (const url of [
			'https://sub.yourorg.okta.com/',
			'https://yourorg.okta.com.evil.example/',
			'https://evil.example/yourorg.okta.com',
			'http://yourorg.okta.com/',
			'https://yourorg.okta.com:8443/',
		]) {
			assert.strictEqual(ask('loopback-network', url), false, url);
		}
	});
});

describe('buildLoopbackOrigins', () => {
	it('keeps exact https origins and drops wildcards, paths, http and non-strings', (t) => {
		const warnings = [];
		t.mock.method(console, 'warn', (...args) => warnings.push(JSON.stringify(args)));
		const result = buildLoopbackOrigins([
			'https://yourorg.okta.com',
			'https://*.okta.com',
			'https://secret-tenant.example/path',
			'http://secret-tenant.example',
			42,
			'',
		]);
		assert.deepStrictEqual([...result], ['https://yourorg.okta.com']);
		assert.strictEqual(warnings.length, 1);
		assert.ok(warnings[0].includes('"rejected":5'), warnings[0]);
		assert.ok(!warnings[0].includes('secret-tenant'), warnings[0]);
	});

	it('returns an empty set when unset or not an array', () => {
		for (const value of [undefined, null, 'https://yourorg.okta.com', {}]) {
			assert.strictEqual(buildLoopbackOrigins(value).size, 0);
		}
	});
});

describe('installPermissionHandlers', () => {
	function fakeSession() {
		return {
			setPermissionRequestHandler(fn) { this.request = fn; },
			setPermissionCheckHandler(fn) { this.check = fn; },
		};
	}
	const page = (url) => ({ getURL: () => url });

	it('lets a meeting pop-out, and no other about:blank window, go fullscreen', (t) => {
		t.mock.method(console, 'warn', () => {});
		const { setUpMeetingPopout } = require('../../app/mainAppWindow/meetingPopout');
		const session = fakeSession();
		installPermissionHandlers({ app: { url: 'https://teams.cloud.microsoft' } }, { on: () => {} }, session);
		const contents = () => Object.assign(new EventEmitter(), page('about:blank?minWidth=1'), { setBackgroundThrottling: () => {} });
		const popout = contents();
		setUpMeetingPopout(popout, contents());
		const ask = (webContents, permission) => {
			let granted;
			session.request(webContents, permission, (v) => { granted = v; }, { isMainFrame: true, requestingUrl: 'about:blank?minWidth=1' });
			return granted;
		};
		assert.strictEqual(ask(popout, 'fullscreen'), true);
		assert.strictEqual(ask(popout, 'notifications'), false);
		assert.strictEqual(ask(contents(), 'fullscreen'), false);
	});

	it('installs on the default session and on sessions created later', () => {
		const listeners = {};
		const app = { on: (name, fn) => { listeners[name] = fn; } };
		const defaultSession = fakeSession();
		installPermissionHandlers({ app: { url: 'https://teams.cloud.microsoft' } }, app, defaultSession);
		assert.strictEqual(typeof defaultSession.request, 'function');

		const later = fakeSession();
		listeners['session-created'](later);
		assert.strictEqual(typeof later.check, 'function');
	});

	it('answers requests and checks with the policy, reading profile URLs live', () => {
		const s = fakeSession();
		const profileUrls = [];
		installPermissionHandlers({ app: { url: 'https://teams.cloud.microsoft' } }, { on() {} }, s, () => profileUrls);

		let granted;
		s.request(page('https://teams.cloud.microsoft/'), 'media', (v) => { granted = v; }, { isMainFrame: true, requestingUrl: 'https://teams.cloud.microsoft/' });
		assert.strictEqual(granted, true);
		s.request(page('https://evil.example/'), 'media', (v) => { granted = v; }, { isMainFrame: true, requestingUrl: 'https://evil.example/' });
		assert.strictEqual(granted, false);

		assert.strictEqual(s.check(page('https://tenant.example/'), 'notifications', 'https://tenant.example', { isMainFrame: true }), false);
		profileUrls.push('https://tenant.example/teams');
		assert.strictEqual(s.check(page('https://tenant.example/'), 'notifications', 'https://tenant.example', { isMainFrame: true }), true);
	});

	// Shapes recorded from Electron 44 for a page loaded with loadFile: the
	// origin is a bare file:/// and only requestingUrl has the path.
	it('identifies local pages by requestingUrl, not their bare file origin', () => {
		const s = fakeSession();
		installPermissionHandlers({ app: { url: 'https://teams.cloud.microsoft' } }, { on() {} }, s);
		const appPage = pathToFileURL(path.join(__dirname, '..', '..', 'app', 'quickChat', 'quickChatModal.html')).href;
		const otherPage = 'file:///tmp/evil.html';

		assert.strictEqual(s.check(page(appPage), 'notifications', 'file:///', { isMainFrame: true, requestingUrl: appPage }), true);
		assert.strictEqual(s.check(page(otherPage), 'notifications', 'file:///', { isMainFrame: true, requestingUrl: otherPage }), false);

		let granted;
		s.request(page(appPage), 'media', (v) => { granted = v; }, { isMainFrame: true, securityOrigin: 'file:///', requestingUrl: appPage });
		assert.strictEqual(granted, true);
		s.request(page(otherPage), 'media', (v) => { granted = v; }, { isMainFrame: true, securityOrigin: 'file:///', requestingUrl: otherPage });
		assert.strictEqual(granted, false);
	});

	it('logs the scheme of a denied requester, never its host', (t) => {
		const warnings = [];
		t.mock.method(console, 'warn', (...args) => warnings.push(JSON.stringify(args)));
		const s = fakeSession();
		installPermissionHandlers({ app: { url: 'https://teams.cloud.microsoft' } }, { on() {} }, s);
		s.check(page('https://idp.contoso.example/'), 'notifications', 'https://idp.contoso.example', { isMainFrame: true });
		assert.strictEqual(warnings.length, 1);
		assert.ok(!warnings[0].includes('contoso'), warnings[0]);
		assert.ok(warnings[0].includes('"scheme":"https"'), warnings[0]);
	});

	it('logs a refused link by its own scheme, once per scheme, without the URL', (t) => {
		const warnings = [];
		t.mock.method(console, 'warn', (...args) => warnings.push(JSON.stringify(args)));
		const s = fakeSession();
		installPermissionHandlers({ app: { url: 'https://teams.cloud.microsoft' } }, { on() {} }, s);
		const teams = { isMainFrame: true, requestingUrl: 'https://teams.cloud.microsoft/' };
		const open = (externalURL) => {
			let granted;
			s.request(page('https://teams.cloud.microsoft/'), 'openExternal', (v) => { granted = v; }, { ...teams, externalURL });
			return granted;
		};

		assert.strictEqual(open('smb://fileserver.contoso.example/share'), false);
		assert.strictEqual(open('smb://fileserver.contoso.example/other'), false);
		assert.strictEqual(open('web+msteams:/l/meetup-join/x'), true);
		assert.strictEqual(warnings.length, 1);
		assert.ok(warnings[0].includes('Refused to open an external link'), warnings[0]);
		assert.ok(warnings[0].includes('"scheme":"smb"'), warnings[0]);
		assert.ok(!warnings[0].includes('contoso'), warnings[0]);
	});

	it('lets a configured origin reach local apps through both handlers, and nothing else', () => {
		const s = fakeSession();
		const config = { app: { url: 'https://teams.cloud.microsoft' }, auth: { allowLoopbackFor: ['https://yourorg.okta.com'] } };
		installPermissionHandlers(config, { on() {} }, s);
		const okta = page('https://yourorg.okta.com/signin');
		const details = { isMainFrame: true, requestingUrl: 'https://yourorg.okta.com/signin' };

		let granted;
		s.request(okta, 'loopback-network', (v) => { granted = v; }, details);
		assert.strictEqual(granted, true);
		assert.strictEqual(s.check(okta, 'loopback-network', 'https://yourorg.okta.com', details), true);
		s.request(okta, 'media', (v) => { granted = v; }, details);
		assert.strictEqual(granted, false);
		assert.strictEqual(s.check(okta, 'notifications', 'https://yourorg.okta.com', details), false);

		const other = { isMainFrame: true, requestingUrl: 'https://evil.example/' };
		assert.strictEqual(s.check(page('https://evil.example/'), 'loopback-network', 'https://evil.example', other), false);
	});

	it('hints at auth.allowLoopbackFor when a sign-in page is denied local app access, without naming its host', (t) => {
		const warnings = [];
		t.mock.method(console, 'warn', (...args) => warnings.push(JSON.stringify(args)));
		const s = fakeSession();
		installPermissionHandlers({ app: { url: 'https://teams.cloud.microsoft' } }, { on() {} }, s);
		const details = { isMainFrame: true, requestingUrl: 'https://secret-tenant.example/signin' };
		const tenant = page('https://secret-tenant.example/signin');

		s.check(tenant, 'loopback-network', 'https://secret-tenant.example', details);
		s.check(tenant, 'media', 'https://secret-tenant.example', details);

		assert.strictEqual(warnings.length, 2);
		assert.ok(warnings[0].includes('auth.allowLoopbackFor'), warnings[0]);
		assert.ok(!warnings[1].includes('auth.allowLoopbackFor'), warnings[1]);
		assert.ok(!warnings.join('').includes('secret-tenant'), warnings.join(''));
	});

	it('prefers securityOrigin over requestingUrl for the PiP window', () => {
		const s = fakeSession();
		installPermissionHandlers({ app: { url: 'https://teams.cloud.microsoft' } }, { on() {} }, s);
		let granted;
		s.request(page('about:blank'), 'media', (v) => { granted = v; }, {
			isMainFrame: true, requestingUrl: 'about:blank', securityOrigin: 'https://teams.cloud.microsoft',
		});
		assert.strictEqual(granted, true);
	});
});
