'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert');
const CustomBackground = require('../../app/customBackground');
const { bindProfileRequestHandlers } = require('../../app/mainAppWindow/profileRequestHandlers');

const PREVIEW = 'https://no-prod.asyncgw.teams.microsoft.com/urlp/v1/url/richInfo?url=https%3A%2F%2Fgitlab.com%2Fa';
const NOT_PREVIEW = 'https://no-prod.asyncgw.teams.microsoft.com/urlp/v1/url/Thumbnail?url=x';
const CDN = 'https://statics.teams.cdn.office.net';
const PREVIEW_PATTERN = 'https://*.asyncgw.teams.microsoft.com/*';
const BACKGROUND_PATTERNS = [
	`${CDN}/teams-for-linux/custom-bg/*`,
	`${CDN}/evergreen-assets/backgroundimages/*`,
];

// Like Electron, one listener per event: a second registration replaces the first.
function fakeSession() {
	const bound = {};
	const register = (event) => (filter, listener) => { bound[event] = { filter, listener }; };
	return {
		bound,
		webRequest: {
			onBeforeRequest: register('beforeRequest'),
			onHeadersReceived: register('headersReceived'),
		},
	};
}

function backgroundService(enabled = true) {
	const service = new CustomBackground({}, {
		customBackground: { enabled, serviceBaseUrl: 'https://bg.example.test/base/' },
	});
	service.initializeCustomBGServiceURL();
	return service;
}

function bind({ disableUrlPreviews = false, customBackground = null, startOrigins } = {}) {
	const ses = fakeSession();
	bindProfileRequestHandlers(ses, { platform: { disableUrlPreviews } }, customBackground, startOrigins);
	return ses.bound;
}

function respond({ listener }, details) {
	let response;
	listener(details, (r) => { response = r; });
	return response;
}

describe('profile session request handlers', () => {
	it('registers nothing when both features are off', () => {
		assert.deepStrictEqual(bind(), {});
		assert.deepStrictEqual(bind({ customBackground: backgroundService(false) }), {});
	});

	it('only blocks URL previews when custom backgrounds are off', () => {
		const bound = bind({ disableUrlPreviews: true, customBackground: backgroundService(false) });
		assert.deepStrictEqual(Object.keys(bound), ['beforeRequest']);
		assert.deepStrictEqual(bound.beforeRequest.filter, { urls: [PREVIEW_PATTERN] });
		assert.deepStrictEqual(respond(bound.beforeRequest, { url: PREVIEW }), { cancel: true });
		assert.deepStrictEqual(respond(bound.beforeRequest, { url: NOT_PREVIEW }), { cancel: false });
	});

	it('only redirects backgrounds when URL preview blocking is off', () => {
		const bound = bind({ customBackground: backgroundService() });
		assert.deepStrictEqual(bound.beforeRequest.filter, { urls: BACKGROUND_PATTERNS });
		assert.deepStrictEqual(
			respond(bound.beforeRequest, { url: `${CDN}/evergreen-assets/backgroundimages/a.jpg` }),
			{ redirectURL: 'https://bg.example.test/base/a.jpg' }
		);
		assert.deepStrictEqual(
			respond(bound.beforeRequest, { url: `${CDN}/teams-for-linux/custom-bg/b.jpg` }),
			{ redirectURL: 'https://bg.example.test/base/b.jpg' }
		);
	});

	it('does both through one listener when both are on', () => {
		const bound = bind({ disableUrlPreviews: true, customBackground: backgroundService() });
		assert.deepStrictEqual(bound.beforeRequest.filter, { urls: [PREVIEW_PATTERN, ...BACKGROUND_PATTERNS] });
		assert.deepStrictEqual(respond(bound.beforeRequest, { url: PREVIEW }), { cancel: true });
		assert.deepStrictEqual(
			respond(bound.beforeRequest, { url: `${CDN}/evergreen-assets/backgroundimages/a.jpg` }),
			{ redirectURL: 'https://bg.example.test/base/a.jpg' }
		);
	});

	const CSP = "default-src 'none'; img-src 'self'; connect-src 'self'";
	const EXTENDED = "default-src 'none'; img-src 'self' https://bg.example.test; connect-src 'self' https://bg.example.test";

	// What the listener answers, and the CSP the response is left with.
	function receive(bound, url) {
		const responseHeaders = { 'content-security-policy': [CSP] };
		const response = respond(bound.headersReceived, { url, responseHeaders });
		return { response, csp: responseHeaders['content-security-policy'][0] };
	}

	it('adds the service origin to the CSP img-src and connect-src of Teams pages', () => {
		const bound = bind({ customBackground: backgroundService() });
		assert.deepStrictEqual(bound.headersReceived.filter, { urls: ['https://*/*'] });
		const { response, csp } = receive(bound, 'https://teams.cloud.microsoft/v2/');
		assert.strictEqual(csp, EXTENDED);
		assert.deepStrictEqual(response.responseHeaders['content-security-policy'], [EXTENDED]);
	});

	it('leaves the headers of sign-in pages as they were sent', () => {
		const bound = bind({ customBackground: backgroundService() });
		for (const url of ['https://login.microsoftonline.com/common/oauth2', 'https://sso.example.test/adfs/ls']) {
			assert.deepStrictEqual(receive(bound, url), { response: {}, csp: CSP });
		}
	});

	it('extends the CSP of the profile start URL host, not of other unknown hosts', () => {
		const bound = bind({
			customBackground: backgroundService(),
			startOrigins: new Set(['https://gov.teams.microsoft.us']),
		});
		assert.strictEqual(receive(bound, 'https://gov.teams.microsoft.us/v2/').csp, EXTENDED);
		assert.deepStrictEqual(receive(bound, 'https://login.microsoftonline.us/common'), { response: {}, csp: CSP });
	});
});
