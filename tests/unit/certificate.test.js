'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert');
const { X509Certificate, createHash } = require('node:crypto');
const { onAppCertificateError, installCertificateVerifyProc } = require('../../app/certificate/index');
const pems = require('./certificateFixtures');

const HOST = 'teams.example.test';

const NOW_IN_SECONDS = Date.now() / 1000;
const ONE_YEAR_IN_SECONDS = 365 * 24 * 60 * 60;

function createCert(fingerprint, issuerCert = null) {
	const cert = {
		fingerprint,
		validStart: NOW_IN_SECONDS - ONE_YEAR_IN_SECONDS,
		validExpiry: NOW_IN_SECONDS + ONE_YEAR_IN_SECONDS,
	};
	cert.issuerCert = issuerCert ?? cert; // self-referencing = root
	return cert;
}

// An Electron.Certificate backed by a real PEM, so the signature and host name
// checks have something to verify. The fingerprint has Electron's format.
function realCert(name, issuerCert = null) {
	const cert = createCert(
		'sha256/' + createHash('sha256').update(new X509Certificate(pems[name]).raw).digest('base64'),
		issuerCert,
	);
	cert.data = pems[name];
	return cert;
}

// root -> intermediate -> leaf for HOST, linked the way Electron links a chain.
function realChain(leafName = 'leaf') {
	const root = realCert('root');
	const intermediate = realCert('intermediate', root);
	return { root, intermediate, leaf: realCert(leafName, intermediate) };
}

function createExpiredCert(fingerprint) {
	const cert = createCert(fingerprint);
	cert.validExpiry = NOW_IN_SECONDS - 1;
	return cert;
}

function createArg(overrides = {}) {
	const event = { preventDefault: () => {} };
	let callbackValue = null;
	return {
		arg: {
			error: 'net::ERR_CERT_AUTHORITY_INVALID',
			url: `https://${HOST}/`,
			certificate: createCert('AA:BB:CC'),
			config: { customCACertsFingerprints: [] },
			event,
			callback: (val) => { callbackValue = val; },
			...overrides,
		},
		getCallbackValue: () => callbackValue,
		event,
	};
}

describe('Certificate validation - fingerprint matching', () => {
	it('accepts certificate when fingerprint is in allowlist', () => {
		const { root, leaf } = realChain();
		const { arg, getCallbackValue } = createArg({
			certificate: leaf,
			config: { customCACertsFingerprints: [root.fingerprint] },
		});
		onAppCertificateError(arg);
		assert.strictEqual(getCallbackValue(), true);
	});

	it('rejects certificate when fingerprint is not in allowlist', () => {
		const { arg, getCallbackValue } = createArg({
			certificate: createCert('AA:BB:CC'),
			config: { customCACertsFingerprints: ['XX:YY:ZZ'] },
		});
		onAppCertificateError(arg);
		assert.strictEqual(getCallbackValue(), false);
	});

	it('names auth.customCACertificateFingerprints in the untrusted CA log message', () => {
		const messages = [];
		const originalError = console.error;
		console.error = (...args) => {
			messages.push(args.join(' '));
		};
		try {
			const { arg, getCallbackValue } = createArg({
				certificate: createCert('AA:BB:CC'),
				config: { customCACertsFingerprints: ['XX:YY:ZZ'] },
			});
			onAppCertificateError(arg);
			assert.strictEqual(getCallbackValue(), false);
			assert.ok(
				messages.some((msg) => msg.includes('auth.customCACertificateFingerprints')),
				`expected log to name auth.customCACertificateFingerprints, got: ${messages.join(' | ')}`
			);
		} finally {
			console.error = originalError;
		}
	});

	it('rejects certificate when allowlist is empty', () => {
		const { arg, getCallbackValue } = createArg({
			certificate: createCert('AA:BB:CC'),
			config: { customCACertsFingerprints: [] },
		});
		onAppCertificateError(arg);
		assert.strictEqual(getCallbackValue(), false);
	});

	it('rejects certificate when allowlist is undefined', () => {
		const { arg, getCallbackValue } = createArg({
			certificate: createCert('AA:BB:CC'),
			config: {},
		});
		onAppCertificateError(arg);
		assert.strictEqual(getCallbackValue(), false);
	});

	it('calls event.preventDefault when fingerprint matches', () => {
		let preventDefaultCalled = false;
		const { root, leaf } = realChain();
		const { arg } = createArg({
			certificate: leaf,
			config: { customCACertsFingerprints: [root.fingerprint] },
		});
		arg.event.preventDefault = () => { preventDefaultCalled = true; };
		onAppCertificateError(arg);
		assert.strictEqual(preventDefaultCalled, true);
	});
});

describe('Certificate validation - chain traversal', () => {
	it('traverses a 2-level certificate chain to find root', () => {
		const root = realCert('root');
		const { arg, getCallbackValue } = createArg({
			certificate: realCert('directLeaf', root),
			config: { customCACertsFingerprints: [root.fingerprint] },
		});
		onAppCertificateError(arg);
		assert.strictEqual(getCallbackValue(), true);
	});

	it('traverses a 3-level certificate chain to find root', () => {
		const { root, leaf } = realChain();
		const { arg, getCallbackValue } = createArg({
			certificate: leaf,
			config: { customCACertsFingerprints: [root.fingerprint] },
		});
		onAppCertificateError(arg);
		assert.strictEqual(getCallbackValue(), true);
	});

	it('accepts an allowlisted intermediate without needing the root', () => {
		const { intermediate, leaf } = realChain();
		const { arg, getCallbackValue } = createArg({
			certificate: leaf,
			config: { customCACertsFingerprints: [intermediate.fingerprint] },
		});
		onAppCertificateError(arg);
		assert.strictEqual(getCallbackValue(), true);
	});

	it('rejects a certificate the allowlisted authority issued for another host', () => {
		const { root, leaf } = realChain('leafOtherHost');
		const { arg, getCallbackValue } = createArg({
			certificate: leaf,
			config: { customCACertsFingerprints: [root.fingerprint] },
		});
		onAppCertificateError(arg);
		assert.strictEqual(getCallbackValue(), false);
	});

	it('rejects a chain that only names the allowlisted authority', () => {
		// impostorRoot has root's subject and its own key. The server presents the
		// leaf it signed followed by the genuine root, which anyone can obtain.
		const root = realCert('root');
		const { arg, getCallbackValue } = createArg({
			certificate: realCert('impostorLeaf', root),
			config: { customCACertsFingerprints: [root.fingerprint] },
		});
		onAppCertificateError(arg);
		assert.strictEqual(getCallbackValue(), false);
	});

	it('rejects when the request URL cannot be read', () => {
		const { root, leaf } = realChain();
		const { arg, getCallbackValue } = createArg({
			url: undefined,
			certificate: leaf,
			config: { customCACertsFingerprints: [root.fingerprint] },
		});
		onAppCertificateError(arg);
		assert.strictEqual(getCallbackValue(), false);
	});

	it('handles self-signed certificate (issuerCert === cert)', () => {
		// An allowlisted leaf needs no issuer, only the right host name.
		const selfContained = realCert('directLeaf');
		const { arg, getCallbackValue } = createArg({
			certificate: selfContained,
			config: { customCACertsFingerprints: [selfContained.fingerprint] },
		});
		onAppCertificateError(arg);
		assert.strictEqual(getCallbackValue(), true);
	});

	it('handles certificate with no issuerCert property', () => {
		const cert = realCert('directLeaf');
		delete cert.issuerCert;
		const { arg, getCallbackValue } = createArg({
			certificate: cert,
			config: { customCACertsFingerprints: [cert.fingerprint] },
		});
		onAppCertificateError(arg);
		assert.strictEqual(getCallbackValue(), true);
	});

	it('rejects a certificate whose data cannot be checked', () => {
		const { arg, getCallbackValue } = createArg({
			certificate: createCert('BARE:FP'),
			config: { customCACertsFingerprints: ['BARE:FP'] },
		});
		onAppCertificateError(arg);
		assert.strictEqual(getCallbackValue(), false);
	});
});

function createHarness(config) {
	const sessions = [];
	const listeners = {};
	const fakeApp = { on: (event, fn) => { listeners[event] = fn; } };
	const fakeSession = { setCertificateVerifyProc: (fn) => sessions.push(fn) };
	installCertificateVerifyProc(config, fakeApp, fakeSession);
	return {
		sessions,
		emitSessionCreated: (ses) => listeners['session-created']?.(ses),
		verify: (request) => {
			let result = null;
			sessions[0](request, (value) => { result = value; });
			return result;
		},
	};
}

function createRequest(overrides = {}) {
	const request = {
		verificationResult: 'CERT_AUTHORITY_INVALID',
		errorCode: -202,
		hostname: HOST,
		validatedCertificate: createCert('AA:BB:CC'),
		...overrides,
	};
	// The presented chain matches the validated one unless a test sets it apart,
	// which is what an interception attempt does.
	request.certificate = request.certificate ?? request.validatedCertificate;
	return request;
}

describe('Certificate verify proc - installation', () => {
	it('does not install anything when no fingerprints are configured', () => {
		const { sessions } = createHarness({ customCACertsFingerprints: [] });
		assert.strictEqual(sessions.length, 0);
	});

	it('installs on the default session when fingerprints are configured', () => {
		const { sessions } = createHarness({ customCACertsFingerprints: ['AA:BB:CC'] });
		assert.strictEqual(sessions.length, 1);
	});

	it('installs on sessions created later, such as profile partitions', () => {
		const harness = createHarness({ customCACertsFingerprints: ['AA:BB:CC'] });
		harness.emitSessionCreated({ setCertificateVerifyProc: (fn) => harness.sessions.push(fn) });
		assert.strictEqual(harness.sessions.length, 2);
	});
});

describe('Certificate verify proc - verification', () => {
	it('accepts when an allowlisted fingerprint is in the chain', () => {
		const { root, leaf } = realChain();
		const { verify } = createHarness({ customCACertsFingerprints: [root.fingerprint] });
		assert.strictEqual(verify(createRequest({ validatedCertificate: leaf })), 0);
	});

	it('rejects a chain that only names the allowlisted authority', () => {
		// When verification fails, Chromium still returns the path it assembled by
		// issuer name. A leaf signed by another key under the allowlisted CA's name
		// arrives linked to that CA's genuine certificate, in validatedCertificate too.
		const root = realCert('root');
		const { verify } = createHarness({ customCACertsFingerprints: [root.fingerprint] });
		assert.strictEqual(verify(createRequest({ validatedCertificate: realCert('impostorLeaf', root) })), -3);
	});

	it('rejects a certificate the allowlisted authority issued for another host', () => {
		const { root, leaf } = realChain('leafOtherHost');
		const { verify } = createHarness({ customCACertsFingerprints: [root.fingerprint] });
		assert.strictEqual(verify(createRequest({ validatedCertificate: leaf })), -3);
	});

	it('rejects when the request carries no host name', () => {
		const { root, leaf } = realChain();
		const { verify } = createHarness({ customCACertsFingerprints: [root.fingerprint] });
		assert.strictEqual(verify(createRequest({ validatedCertificate: leaf, hostname: undefined })), -3);
	});

	it('rejects a chain whose certificate data is missing', () => {
		const { verify } = createHarness({ customCACertsFingerprints: ['ROOT:FP'] });
		const root = createCert('ROOT:FP');
		assert.strictEqual(verify(createRequest({ validatedCertificate: createCert('LEAF:FP', root) })), -3);
	});

	it('accepts on a match against an incomplete chain with no reachable root', () => {
		const leafOnly = realCert('directLeaf');
		delete leafOnly.issuerCert;
		const { verify } = createHarness({ customCACertsFingerprints: [leafOnly.fingerprint] });
		assert.strictEqual(verify(createRequest({ validatedCertificate: leafOnly })), 0);
	});

	it('rejects an expired certificate reported as an authority error', () => {
		// Chromium ranks CERT_STATUS_AUTHORITY_INVALID above CERT_STATUS_DATE_INVALID,
		// so an untrusted and expired certificate arrives with errorCode -202.
		const { verify } = createHarness({ customCACertsFingerprints: ['AA:BB:CC'] });
		assert.strictEqual(verify(createRequest({ validatedCertificate: createExpiredCert('AA:BB:CC') })), -3);
	});

	it('rejects when an issuer in the chain has expired', () => {
		const { verify } = createHarness({ customCACertsFingerprints: ['ROOT:FP'] });
		const expiredRoot = createExpiredCert('ROOT:FP');
		assert.strictEqual(verify(createRequest({ validatedCertificate: createCert('LEAF:FP', expiredRoot) })), -3);
	});

	it('rejects when validity dates are missing and cannot be checked', () => {
		const { verify } = createHarness({ customCACertsFingerprints: ['BARE:FP'] });
		assert.strictEqual(verify(createRequest({ validatedCertificate: { fingerprint: 'BARE:FP' } })), -3);
	});

	it('ignores an allowlisted authority appended to the presented chain only', () => {
		// Electron links request.certificate positionally from the certificates the
		// server sent, without checking that each one signed the one below. Anyone
		// able to intercept the connection can append an allowlisted CA's public
		// certificate to a chain it never issued, so only the chain Chromium built
		// and signature-checked is trusted here.
		const { verify } = createHarness({ customCACertsFingerprints: ['ROOT:FP'] });
		const appendedRoot = createCert('ROOT:FP');
		const request = createRequest({
			certificate: createCert('ATTACKER:FP', appendedRoot),
			validatedCertificate: createCert('ATTACKER:FP'),
		});
		assert.strictEqual(verify(request), -3);
	});

	it('defers to Chromium when no fingerprint matches', () => {
		const { verify } = createHarness({ customCACertsFingerprints: ['XX:YY:ZZ'] });
		assert.strictEqual(verify(createRequest()), -3);
	});

	it('defers to Chromium when verification already succeeded', () => {
		const { verify } = createHarness({ customCACertsFingerprints: ['AA:BB:CC'] });
		assert.strictEqual(verify(createRequest({ verificationResult: 'OK', errorCode: 0 })), -3);
	});

	it('does not accept an expired certificate even when the issuer is allowlisted', () => {
		const { verify } = createHarness({ customCACertsFingerprints: ['AA:BB:CC'] });
		const request = createRequest({ verificationResult: 'CERT_DATE_INVALID', errorCode: -201 });
		assert.strictEqual(verify(request), -3);
	});

	it('does not accept a revoked certificate even when the issuer is allowlisted', () => {
		const { verify } = createHarness({ customCACertsFingerprints: ['AA:BB:CC'] });
		const request = createRequest({ verificationResult: 'CERT_REVOKED', errorCode: -206 });
		assert.strictEqual(verify(request), -3);
	});
});

describe('Certificate validation - non-authority errors', () => {
	it('rejects certificates for non-authority errors', () => {
		const { arg, getCallbackValue } = createArg({
			error: 'net::ERR_CERT_DATE_INVALID',
			certificate: createCert('AA:BB:CC'),
			config: { customCACertsFingerprints: ['AA:BB:CC'] },
		});
		onAppCertificateError(arg);
		assert.strictEqual(getCallbackValue(), false);
	});

	it('rejects certificates for common name mismatch', () => {
		const { arg, getCallbackValue } = createArg({
			error: 'net::ERR_CERT_COMMON_NAME_INVALID',
		});
		onAppCertificateError(arg);
		assert.strictEqual(getCallbackValue(), false);
	});
});

// The refusal logs say what is wrong and how to fix it, once per reason, and
// never ask for a fingerprint that is already configured.
describe('Certificate refusal messages', () => {
	function freshCertificateModule() {
		delete require.cache[require.resolve('../../app/certificate/index')];
		return require('../../app/certificate/index');
	}
	function captureErrors(fn) {
		const messages = [];
		const originalError = console.error;
		console.error = (...args) => messages.push(args.join(' '));
		try {
			fn();
		} finally {
			console.error = originalError;
		}
		return messages;
	}

	it('explains a wrong host without asking for the fingerprint again', () => {
		const cert = freshCertificateModule();
		const { root, leaf } = realChain('leafOtherHost');
		const messages = captureErrors(() => {
			const { arg } = createArg({ certificate: leaf, config: { customCACertsFingerprints: [root.fingerprint] } });
			cert.onAppCertificateError(arg);
		});
		assert.strictEqual(messages.length, 1);
		assert.match(messages[0], /presented a certificate for another host: .*Subject Alternative Name/);
		assert.match(messages[0], /teams-for-linux\/certificate/);
		assert.ok(!messages.some((m) => m.includes('not in allowlist')));
		assert.ok(!messages[0].includes(HOST), 'the host is not logged');
	});

	it('says when the allowlisted issuer is not marked as a CA', () => {
		const cert = freshCertificateModule();
		const issuer = realCert('nonCaIssuer');
		const leaf = realCert('leafFromNonCa', issuer);
		const { arg, getCallbackValue } = createArg({
			certificate: leaf,
			config: { customCACertsFingerprints: [issuer.fingerprint] },
		});
		const messages = captureErrors(() => cert.onAppCertificateError(arg));
		assert.strictEqual(getCallbackValue(), false);
		assert.match(messages[0], /did not issue the presented certificate: it signed it, but is not marked as a CA/);
	});

	// Copilot on #3363: checkIssued also rejects on key usage, so the signature
	// is checked first and a restricted non-CA issuer still hears about the CA flag.
	it('names the missing CA flag even when the issuer key usage is restricted', () => {
		const cert = freshCertificateModule();
		const issuer = realCert('restrictedIssuer');
		const leaf = realCert('leafFromRestricted', issuer);
		const { arg } = createArg({ certificate: leaf, config: { customCACertsFingerprints: [issuer.fingerprint] } });
		const messages = captureErrors(() => cert.onAppCertificateError(arg));
		assert.match(messages[0], /not marked as a CA/);
	});

	it('tells a forged chain apart from a missing CA flag', () => {
		const cert = freshCertificateModule();
		const root = realCert('root');
		const impostor = realCert('impostorLeaf', root);
		const { arg } = createArg({ certificate: impostor, config: { customCACertsFingerprints: [root.fingerprint] } });
		const messages = captureErrors(() => cert.onAppCertificateError(arg));
		assert.match(messages[0], /its key did not sign the certificate below it/);
	});

	it('logs each reason once, however many handshakes fail', () => {
		const cert = freshCertificateModule();
		const { root, leaf } = realChain('leafOtherHost');
		const messages = captureErrors(() => {
			for (let i = 0; i < 3; i++) {
				const { arg } = createArg({ certificate: leaf, config: { customCACertsFingerprints: [root.fingerprint] } });
				cert.onAppCertificateError(arg);
			}
		});
		assert.strictEqual(messages.length, 1);
	});
});
