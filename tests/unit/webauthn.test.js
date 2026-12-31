'use strict';

const { describe, it, before, beforeEach, after } = require('node:test');
const assert = require('node:assert');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { encode: cborEncode } = require('cbor-x');
const { base64urlEncode, base64urlDecode, generateClientDataJSON, sanitizeForFido2 } = require('../../app/webauthn/helpers');

// ─── Test helpers hoisted to module scope (replicas of fido2Backend.js logic) ──

// The real implementations, not replicas: a replica edited in lockstep with
// the code it copies cannot catch the code being wrong.
const {
	_parseAssertionOutput: parseAssertionOutput,
	_buildAssertArgs: buildAssertArgs,
	_deviceInfoHasClientPin: deviceInfoHasClientPin,
	_cableBridgeListed: cableBridgeListed,
	_parseDeviceList: parseDeviceList,
} = require('../../app/webauthn/fido2Backend');

/** Replicates the createCredential() stdout parsing logic. */
function parseCredOutput(stdout, rpId) {
	const lines = stdout.trim().split('\n');
	const echoOffset = lines.length > 2 && lines[1] === rpId ? 2 : 0;
	const dataLines = lines.slice(echoOffset);
	if (dataLines.length < 4) {
		throw new Error(`Expected at least 4 data lines, got ${dataLines.length}`);
	}

	return {
		fmt: dataLines[0].trim(),
		authData: Buffer.from(dataLines[1], 'base64'),
		credId: Buffer.from(dataLines[2], 'base64'),
		signature: Buffer.from(dataLines[3], 'base64'),
		x5c: dataLines.length >= 5 ? Buffer.from(dataLines[4], 'base64') : null,
	};
}

/** Replicates buildCredArgs() from fido2Backend.js. */
function buildCredArgs(authSel) {
	const args = ['-M', '-h'];
	if (authSel?.residentKey === 'required') {
		args.push('-r');
	}
	if (authSel?.userVerification === 'required') {
		args.push('-v');
	}
	return args;
}

// ─── helpers.js ─────────────────────────────────────────────────────────────

describe('WebAuthn helpers - base64url encoding', () => {
	it('encodes buffer to base64url (no padding, url-safe)', () => {
		const buf = Buffer.from([0xfb, 0xff, 0xfe]);
		const encoded = base64urlEncode(buf);
		assert.ok(!encoded.includes('+'), 'should not contain +');
		assert.ok(!encoded.includes('/'), 'should not contain /');
		assert.ok(!encoded.includes('='), 'should not contain padding');
		assert.strictEqual(encoded, '-__-');
	});

	it('decodes base64url back to buffer', () => {
		const original = Buffer.from([0xfb, 0xff, 0xfe]);
		const encoded = base64urlEncode(original);
		const decoded = base64urlDecode(encoded);
		assert.deepStrictEqual(decoded, original);
	});

	it('handles empty buffer', () => {
		const encoded = base64urlEncode(Buffer.alloc(0));
		assert.strictEqual(encoded, '');
		const decoded = base64urlDecode('');
		assert.strictEqual(decoded.length, 0);
	});

	it('roundtrips a 32-byte SHA-256 hash', () => {
		const { createHash } = require('node:crypto');
		const hash = createHash('sha256').update('test challenge').digest();
		const encoded = base64urlEncode(hash);
		const decoded = base64urlDecode(encoded);
		assert.deepStrictEqual(decoded, hash);
	});

	it('converts between base64url and standard base64', () => {
		// A credential ID from rlavriv's test output
		const standardBase64 = 'NWye1KCTIblpXx6vkYID8bVfaJ2mH7yWGEwVfdpoDIE=';
		const buf = Buffer.from(standardBase64, 'base64');
		const base64url = base64urlEncode(buf);
		// base64url should not have + / =
		assert.ok(!base64url.includes('+'));
		assert.ok(!base64url.includes('/'));
		assert.ok(!base64url.includes('='));
		// roundtrip back
		const back = base64urlDecode(base64url);
		assert.deepStrictEqual(back, buf);
	});
});

describe('WebAuthn helpers - generateClientDataJSON', () => {
	it('produces valid JSON with correct field order', () => {
		const challenge = Buffer.from('test-challenge-bytes');
		const json = generateClientDataJSON('webauthn.get', challenge, 'https://login.microsoft.com');
		const parsed = JSON.parse(json.toString('utf-8'));

		assert.strictEqual(parsed.type, 'webauthn.get');
		assert.strictEqual(parsed.origin, 'https://login.microsoft.com');
		assert.strictEqual(parsed.crossOrigin, false);
		// challenge should be base64url-encoded
		assert.strictEqual(typeof parsed.challenge, 'string');
		// Verify roundtrip
		const decodedChallenge = base64urlDecode(parsed.challenge);
		assert.deepStrictEqual(decodedChallenge, challenge);
	});

	it('uses webauthn.create type for credential creation', () => {
		const challenge = Buffer.from('create-challenge');
		const json = generateClientDataJSON('webauthn.create', challenge, 'https://login.microsoftonline.com');
		const parsed = JSON.parse(json.toString('utf-8'));
		assert.strictEqual(parsed.type, 'webauthn.create');
	});

	it('returns a Buffer', () => {
		const json = generateClientDataJSON('webauthn.get', Buffer.from('x'), 'https://example.com');
		assert.ok(Buffer.isBuffer(json));
	});

	// A ceremony relayed out of a login iframe signs the iframe's origin, with
	// the top-level document recorded separately (#2828).
	it('marks a ceremony cross-origin and records topOrigin when the frame differs', () => {
		const json = generateClientDataJSON(
			'webauthn.get',
			Buffer.from('c'),
			'https://login.live.com',
			'https://login.microsoft.com'
		);
		const parsed = JSON.parse(json.toString('utf-8'));

		assert.strictEqual(parsed.origin, 'https://login.live.com');
		assert.strictEqual(parsed.crossOrigin, true);
		assert.strictEqual(parsed.topOrigin, 'https://login.microsoft.com');
	});

	it('omits topOrigin and stays same-origin for a main-frame ceremony', () => {
		const sameOrigin = generateClientDataJSON(
			'webauthn.get',
			Buffer.from('c'),
			'https://login.microsoft.com',
			'https://login.microsoft.com'
		);
		const parsed = JSON.parse(sameOrigin.toString('utf-8'));

		assert.strictEqual(parsed.crossOrigin, false);
		assert.ok(!('topOrigin' in parsed));
		// Pinned to the exact pre-#2829 byte layout, so main-frame logins are
		// untouched by construction, not by both calls drifting together.
		assert.strictEqual(
			sameOrigin.toString('utf-8'),
			'{"type":"webauthn.get","challenge":"Yw","origin":"https://login.microsoft.com","crossOrigin":false}'
		);
		const withoutTopOrigin = generateClientDataJSON(
			'webauthn.get',
			Buffer.from('c'),
			'https://login.microsoft.com'
		);
		assert.deepStrictEqual(sameOrigin, withoutTopOrigin);
	});
});

describe('WebAuthn helpers - sanitizeForFido2', () => {
	it('passes through clean strings', () => {
		assert.strictEqual(sanitizeForFido2('login.microsoft.com'), 'login.microsoft.com');
	});

	it('strips control characters including newlines', () => {
		assert.strictEqual(sanitizeForFido2('evil\ninjection'), 'evilinjection');
		assert.strictEqual(sanitizeForFido2('evil\r\ninjection'), 'evilinjection');
		assert.strictEqual(sanitizeForFido2('evil\x00null'), 'evilnull');
	});

	it('truncates to maxLength', () => {
		const long = 'a'.repeat(600);
		assert.strictEqual(sanitizeForFido2(long).length, 500);
		assert.strictEqual(sanitizeForFido2(long, 10).length, 10);
	});

	it('handles non-string input', () => {
		assert.strictEqual(sanitizeForFido2(null), '');
		assert.strictEqual(sanitizeForFido2(undefined), '');
		assert.strictEqual(sanitizeForFido2(123), '');
	});
});

// ─── fido2Backend.js - device parsing ───────────────────────────────────────

describe('WebAuthn fido2Backend - device list parsing', () => {
	it('parses single YubiKey device (rlavriv output)', () => {
		const output = '/dev/hidraw5: vendor=0x1050, product=0x0407 (Yubico YubiKey OTP+FIDO+CCID)\n';
		const devices = parseDeviceList(output);
		assert.deepStrictEqual(devices, [{ path: '/dev/hidraw5', label: 'Yubico YubiKey OTP+FIDO+CCID' }]);
	});

	it('parses multiple devices', () => {
		const output = [
			'/dev/hidraw5: vendor=0x1050, product=0x0407 (Yubico YubiKey)',
			'/dev/hidraw11: vendor=0x1050, product=0x0120 (Yubico Security Key)',
		].join('\n');
		const devices = parseDeviceList(output);
		assert.deepStrictEqual(devices, [
			{ path: '/dev/hidraw5', label: 'Yubico YubiKey' },
			{ path: '/dev/hidraw11', label: 'Yubico Security Key' },
		]);
	});

	it('keeps brackets that are part of the product name', () => {
		const [device] = parseDeviceList('/dev/hidraw3: vendor=0x1234, product=0x0001 (Acme Key (USB-C))\n');
		assert.strictEqual(device.label, 'Acme Key (USB-C)');
	});

	it('names a key that reports no maker or product', () => {
		const [device] = parseDeviceList('/dev/hidraw3: vendor=0x1234, product=0x0001 ( )\n');
		assert.strictEqual(device.label, 'Security key');
	});

	it('handles empty output', () => {
		assert.deepStrictEqual(parseDeviceList(''), []);
		assert.deepStrictEqual(parseDeviceList('\n'), []);
	});

	it('strips trailing colon from device path', () => {
		// Bug 2 from community validation: trailing colon must be removed
		const output = '/dev/hidraw0: vendor=0x1050\n';
		const devices = parseDeviceList(output);
		assert.deepStrictEqual(devices, [{ path: '/dev/hidraw0', label: 'Security key' }]);
	});
});

// ─── fido2Backend.js - assertion output parsing ─────────────────────────────

describe('WebAuthn fido2Backend - assertion output parsing', () => {
	it('parses a resident assertion with echo offset, reading the final line as the user id (rlavriv fido2-tools 1.16.0)', () => {
		// Captured from rlavriv's test script output (without -h, with -r).
		// Per fido2-assert(1) OUTPUT FORMAT the lines are: echoed clientDataHash,
		// echoed rpId, authData, signature, and the user id when the credential
		// is resident. No credential id is ever printed.
		const stdout = [
			'7nISPgbSl7qCoiFCvPYPUgUuOrf+ZG6yXdIKcCXY6vU=',       // echoed clientDataHash
			'login.microsoft.com',                                    // echoed rpId
			'WCU1bJ7UoJMhuWlfHq+RggPxtV9onaYfvJYYTBV92mgMgQUAAAA/', // authData
			'MEUCIQDKkAXNUi3UU9edMr1+ag5/kFrsoFP8btYu63fEUJEjMAIgX63DiInGGuKk1+Gr3IxRpUh80YT3wPugS8tELPzr1Bg=', // signature
			'T0Y60HIbtJ9OJkyKaflJ82fJHV7PVuL8814yAhxxzf/7gmgar/d6JnVQa3lk9VjY5ilM', // user id
		].join('\n');

		const result = parseAssertionOutput(stdout, { rpId: 'login.microsoft.com' }, Buffer.from('{}'), 'enumerated-cred-id');

		// After CBOR decode, the 39-byte CBOR wrapper yields a 37-byte authData payload
		assert.strictEqual(base64urlDecode(result.authenticatorData).length, 37, 'authData should be 37 bytes after CBOR decode');
		assert.ok(base64urlDecode(result.signature).length > 0, 'signature should not be empty');
		assert.strictEqual(result.credentialId, 'enumerated-cred-id');
		assert.strictEqual(result.rawId, 'enumerated-cred-id');
		assert.ok(result.userHandle.length > 0, 'userHandle should be present');
		// userHandle should be base64url-encoded
		assert.ok(!result.userHandle.includes('+'));
		assert.ok(!result.userHandle.includes('/'));
	});

	it('parses a non-resident assertion without echo offset and without a user id line', () => {
		// Some fido2-tools versions don't echo input back
		const stdout = [
			'WCU1bJ7UoJMhuWlfHq+RggPxtV9onaYfvJYYTBV92mgMgQUAAAA/', // authData
			'MEUCIQDKkAXNUi3UU9edMr1+ag5/kFrsoFP8btYu63fEUJEjMAIgX63DiInGGuKk1+Gr3IxRpUh80YT3wPugS8tELPzr1Bg=', // signature
		].join('\n');

		const result = parseAssertionOutput(stdout, { rpId: 'login.microsoft.com' }, Buffer.from('{}'), 'test-cred-id');

		assert.strictEqual(base64urlDecode(result.authenticatorData).length, 37);
		assert.ok(base64urlDecode(result.signature).length > 0);
		assert.strictEqual(result.credentialId, 'test-cred-id');
		assert.strictEqual(result.userHandle, null);
	});

	it('throws when output has fewer than 2 data lines', () => {
		assert.throws(
			() => parseAssertionOutput('only-one-line\n', { rpId: 'other.rp.id' }, Buffer.from('{}'), 'cred-id'),
			/Expected at least 2 lines/,
		);
	});
});

// ─── fido2Backend.js - resident credential enumeration ──────────────────────

describe('WebAuthn fido2Backend - resident credential list parsing', () => {
	const { _parseResidentCredentialList } = require('../../app/webauthn/fido2Backend');

	it('parses a credential line into base64url id and user handle', () => {
		// fido2-token -L -k output (libfido2 tools/credman.c print_rk):
		// "NN: <credId base64> <displayName> <userId base64> <type> <prot>"
		const stdout = '00: T0Y60HIbtJ9OJkyKaflJ82fJHV7PVuL8814yAhxxzf/7gmgar/d6JnVQa3lk9VjY5ilM user@example.com fxEoxorlyfCKJ5o2h+R5OGHzYtLXybXCNm9MMhw9Ubw= es256 uvopt\n';

		const creds = _parseResidentCredentialList(stdout);

		assert.strictEqual(creds.length, 1);
		assert.strictEqual(creds[0].credentialId, 'T0Y60HIbtJ9OJkyKaflJ82fJHV7PVuL8814yAhxxzf_7gmgar_d6JnVQa3lk9VjY5ilM');
		assert.strictEqual(creds[0].userHandle, 'fxEoxorlyfCKJ5o2h-R5OGHzYtLXybXCNm9MMhw9Ubw');
	});

	it('handles display names containing spaces', () => {
		const stdout = '01: AAAA Some Display Name BBBB es256 uvopt+uvblocked\n';

		const creds = _parseResidentCredentialList(stdout);

		assert.strictEqual(creds.length, 1);
		assert.strictEqual(creds[0].credentialId, 'AAAA');
		assert.strictEqual(creds[0].userHandle, 'BBBB');
	});

	it('parses multiple credentials', () => {
		const stdout = '00: AAAA one CCCC es256 uvopt\n01: BBBB two DDDD es256 uvopt\n';

		const creds = _parseResidentCredentialList(stdout);

		assert.strictEqual(creds.length, 2);
		assert.strictEqual(creds[0].credentialId, 'AAAA');
		assert.strictEqual(creds[1].credentialId, 'BBBB');
	});

	it('ignores lines that are not credential entries', () => {
		assert.deepStrictEqual(_parseResidentCredentialList(''), []);
		assert.deepStrictEqual(_parseResidentCredentialList('Enter PIN for /dev/hidraw2:\n'), []);
		assert.deepStrictEqual(_parseResidentCredentialList('fido2-token: fido_credman_get_dev_rk: FIDO_ERR_INVALID_ARGUMENT\n'), []);
	});

	it('handles the payment column appended by libfido2 1.17', () => {
		// print_rk grew a seventh column ("pay"/"nopay") in 1.17.0. Counting
		// back from the end without stripping it lands on the algorithm.
		const creds = _parseResidentCredentialList('00: AAAA user@example.com BBBB es256 uvopt nopay\n01: CCCC other@example.com DDDD es256 uvopt pay\n');

		assert.strictEqual(creds.length, 2);
		assert.strictEqual(creds[0].credentialId, 'AAAA');
		assert.strictEqual(creds[0].userHandle, 'BBBB');
		assert.strictEqual(creds[1].credentialId, 'CCCC');
		assert.strictEqual(creds[1].userHandle, 'DDDD');
	});

	it('fails closed when a credential line does not parse', () => {
		// A display name containing a newline splits one credential into two
		// fragments. Skipping the unparseable fragment would make two accounts
		// look like one and defeat the multi-account guard, so it must throw.
		assert.throws(
			() => _parseResidentCredentialList('00: AAAA first\nline BBBB es256 uvopt\n'),
			/NotAllowedError/,
		);
		// Unknown algorithm in the type column: not a format this parser knows.
		assert.throws(
			() => _parseResidentCredentialList('00: AAAA name BBBB frobnicate uvopt\n'),
			/NotAllowedError/,
		);
		// Field that must be base64 is not.
		assert.throws(
			() => _parseResidentCredentialList('00: AAAA name not!base64 es256 uvopt\n'),
			/NotAllowedError/,
		);
	});
});

// ─── fido2Backend.js - credential creation output parsing ───────────────────

describe('WebAuthn fido2Backend - credential creation output parsing', () => {
	it('parses packed attestation with echo offset', () => {
		const stdout = [
			'aGFzaA==',              // echoed clientDataHash
			'login.microsoft.com',   // echoed rpId
			'packed',                // fmt
			'AAEC',                  // authData (3 bytes)
			'AwQF',                  // credId (3 bytes)
			'BgcI',                  // signature (3 bytes)
			'CQoL',                  // x5c certificate (3 bytes)
		].join('\n');

		const result = parseCredOutput(stdout, 'login.microsoft.com');
		assert.strictEqual(result.fmt, 'packed');
		assert.strictEqual(result.authData.length, 3);
		assert.strictEqual(result.credId.length, 3);
		assert.strictEqual(result.signature.length, 3);
		assert.ok(result.x5c !== null);
		assert.strictEqual(result.x5c.length, 3);
	});

	it('parses none attestation without x5c', () => {
		const stdout = [
			'none',    // fmt
			'AAEC',    // authData
			'AwQF',    // credId
			'BgcI',    // signature
		].join('\n');

		const result = parseCredOutput(stdout, 'other.rp.id');
		assert.strictEqual(result.fmt, 'none');
		assert.strictEqual(result.x5c, null);
	});

	it('throws with insufficient output lines', () => {
		assert.throws(
			() => parseCredOutput('packed\nAAEC\nAwQF\n', 'other.rp'),
			/Expected at least 4 data lines/,
		);
	});
});

// ─── fido2Backend.js - argument building ────────────────────────────────────

describe('WebAuthn fido2Backend - getAssertion argument construction', () => {
	it('adds -v for required userVerification', () => {
		const args = buildAssertArgs('required');
		assert.deepStrictEqual(args, ['-G', '-v']);
	});

	it('uses uv without ClientPin when required and the token has no PIN', () => {
		const args = buildAssertArgs('required', false);
		assert.deepStrictEqual(args, ['-G', '-t', 'uv=true', '-t', 'pin=false']);
	});

	it('omits -v for preferred userVerification', () => {
		const args = buildAssertArgs('preferred');
		assert.deepStrictEqual(args, ['-G']);
	});

	it('omits -v for discouraged userVerification', () => {
		const args = buildAssertArgs('discouraged');
		assert.deepStrictEqual(args, ['-G']);
	});
});

describe('WebAuthn fido2Backend - deviceInfoHasClientPin', () => {
	const CABLE_SAMPLE = readFileSync(
		path.join(__dirname, 'fixtures/webauthn-cable-token-info.txt'),
		'utf8',
	);

	it('detects cable-uhid-bridge style tokens without ClientPin', () => {
		assert.strictEqual(deviceInfoHasClientPin(CABLE_SAMPLE), false);
	});

	it('detects a key that reports pin retries', () => {
		assert.strictEqual(deviceInfoHasClientPin('options: rk, up, uv, clientPin\npin retries: 8\n'), true);
	});

	it('assumes ClientPin when info is missing', () => {
		assert.strictEqual(deviceInfoHasClientPin(''), true);
	});

	it('recognises the cable-uhid-bridge token by its listed product name', () => {
		const list = '/dev/hidraw3: vendor=0x1209, product=0x0001 ( caBLE Virtual Passkey Token)\n'
			+ '/dev/hidraw5: vendor=0x1050, product=0x0407 (YubiKey OTP+FIDO+CCID)\n';
		assert.strictEqual(cableBridgeListed(list, '/dev/hidraw3'), true);
		assert.strictEqual(cableBridgeListed(list, '/dev/hidraw5'), false);
	});

	it('does not match the bridge name on a different device or with no list', () => {
		const list = '/dev/hidraw3: vendor=0x1209, product=0x0001 ( caBLE Virtual Passkey Token)\n';
		assert.strictEqual(cableBridgeListed(list, '/dev/hidraw30'), false);
		assert.strictEqual(cableBridgeListed('', '/dev/hidraw3'), false);
	});
});

describe('WebAuthn fido2Backend - createCredential argument construction', () => {
	it('builds basic args with no options', () => {
		assert.deepStrictEqual(buildCredArgs({}), ['-M', '-h']);
	});

	it('adds -r for resident key', () => {
		const args = buildCredArgs({ residentKey: 'required' });
		assert.ok(args.includes('-r'));
	});

	it('adds -v for required user verification', () => {
		const args = buildCredArgs({ userVerification: 'required' });
		assert.ok(args.includes('-v'));
	});

	it('does not add -v for preferred user verification', () => {
		const args = buildCredArgs({ userVerification: 'preferred' });
		assert.ok(!args.includes('-v'));
	});

	it('handles undefined authenticatorSelection', () => {
		assert.deepStrictEqual(buildCredArgs(undefined), ['-M', '-h']);
	});
});

// ─── fido2Backend.js - stdin construction ───────────────────────────────────

describe('WebAuthn fido2Backend - stdin line construction', () => {
	it('builds the shared assertion input prefix (clientDataHash and rpId)', () => {
		const clientDataHash = Buffer.from('fake-hash-32-bytes-for-testing!!');
		const rpId = 'login.microsoft.com';
		const inputLines = [clientDataHash.toString('base64'), sanitizeForFido2(rpId)];

		assert.strictEqual(inputLines.length, 2);
		assert.strictEqual(inputLines[1], 'login.microsoft.com');
		// clientDataHash should be standard base64
		assert.ok(inputLines[0].length > 0);
	});

	it('builds correct assertion input with single allowCredential', () => {
		const clientDataHash = Buffer.from('fake-hash-32-bytes-for-testing!!');
		const rpId = 'login.microsoft.com';
		const credId = 'NWye1KCTIblpXx6vkYID8bVfaJ2mH7yWGEwVfdpoDIE'; // base64url
		const inputLines = [clientDataHash.toString('base64'), sanitizeForFido2(rpId)];

		// Simulate: only first credential from allowCredentials
		inputLines.push(base64urlDecode(credId).toString('base64'));

		assert.strictEqual(inputLines.length, 3);
		// Line 3 should be standard base64 (not base64url)
		const line3 = inputLines[2];
		assert.ok(!line3.includes('-'), 'credential ID on stdin should be standard base64');
		assert.ok(!line3.includes('_'), 'credential ID on stdin should be standard base64');
	});

	it('appends PIN as last line when provided', () => {
		const inputLines = ['hash', 'rpId'];
		const pin = '123456';

		const allLines = [...inputLines];
		if (pin) {
			allLines.push(pin.trim());
		}
		const stdin = allLines.join('\n') + '\n';

		assert.strictEqual(stdin, 'hash\nrpId\n123456\n');
	});

	it('does not append PIN when null', () => {
		const inputLines = ['hash', 'rpId'];
		const pin = null;

		const allLines = [...inputLines];
		if (pin) {
			allLines.push(pin.trim());
		}
		const stdin = allLines.join('\n') + '\n';

		assert.strictEqual(stdin, 'hash\nrpId\n');
	});

	it('trims PIN whitespace', () => {
		const inputLines = ['hash', 'rpId'];
		const pin = '  1234  ';

		const allLines = [...inputLines];
		if (pin) {
			allLines.push(pin.trim());
		}

		assert.strictEqual(allLines[2], '1234');
	});
});

// ─── fido2Backend.js - silent probe narrowing ───────────────────────────────

// One full assertion per listed credential means one blind touch per entry.
// narrowCandidates() must reduce the list to the probed match, and must fall
// back to the full list when nothing probes as present (credProtect hides
// credentials from silent probes), so probing can only remove touches.
describe('WebAuthn fido2Backend - narrowCandidates', () => {
	const { _narrowCandidates } = require('../../app/webauthn/fido2Backend');
	const creds = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];

	it('returns a single-credential list untouched without probing', async () => {
		let probed = 0;
		const single = [{ id: 'only' }];
		const result = await _narrowCandidates(single, async () => { probed++; return true; });
		assert.strictEqual(result, single);
		assert.strictEqual(probed, 0);
	});

	it('narrows to the first credential that probes as present', async () => {
		const probedIds = [];
		const result = await _narrowCandidates(creds, async (c) => {
			probedIds.push(c.id);
			return c.id === 'b';
		});
		assert.deepStrictEqual(result, [{ id: 'b' }]);
		assert.deepStrictEqual(probedIds, ['a', 'b'], 'probing must stop at the match');
	});

	it('falls back to the full list when no probe matches', async () => {
		const probedIds = [];
		const result = await _narrowCandidates(creds, async (c) => {
			probedIds.push(c.id);
			return false;
		});
		assert.strictEqual(result, creds);
		assert.deepStrictEqual(probedIds, ['a', 'b', 'c']);
	});
});

const credentialResponse = {
	credentialId: 'credential',
	rawId: '',
	type: 'public-key',
	attestationObject: '',
	authenticatorData: '',
	clientDataJson: '',
	signature: '',
	userHandle: null,
};

// The tool is loaded by the preload with a plain CommonJS require, so its own
// relative requires have to resolve from its real directory, not the test's.
const TOOLS_DIR = path.join(__dirname, '..', '..', 'app', 'browser', 'tools');
const requireFromTools = (id) => require(id.startsWith('.') ? path.resolve(TOOLS_DIR, id) : id);

// Both overrides must hand back real PublicKeyCredential instances: the
// bridge/fido login page instanceof-checks the credential and its response,
// and silently discards it otherwise (#2719).
async function assertCreateAndGetInstances(credentials, classes) {
	const created = await credentials.create({
		publicKey: { challenge: new Uint8Array(), user: { id: new Uint8Array() }, pubKeyCredParams: [] },
	});
	const asserted = await credentials.get({ publicKey: { challenge: new Uint8Array() } });

	assert.ok(created instanceof classes.PublicKeyCredential);
	assert.ok(asserted instanceof classes.PublicKeyCredential);
	assert.ok(created.response instanceof classes.AuthenticatorAttestationResponse);
	assert.ok(asserted.response instanceof classes.AuthenticatorAssertionResponse);
}

// WebAuthn classes whose PublicKeyCredential claims conditional UI support,
// as Chromium's does, so a test can check the override turns that off.
function conditionalCapableClasses() {
	return {
		PublicKeyCredential: class {
			static async isConditionalMediationAvailable() { return true; }
		},
		AuthenticatorAttestationResponse: class {},
		AuthenticatorAssertionResponse: class {},
	};
}

async function assertConditionalRefused(classes, credentials) {
	assert.strictEqual(await classes.PublicKeyCredential.isConditionalMediationAvailable(), false);
	await assert.rejects(
		credentials.get({ publicKey: { challenge: new Uint8Array() }, mediation: 'conditional' }),
		(err) => err.name === 'NotAllowedError',
	);
}

describe('WebAuthn main-frame override', () => {
	const override = readFileSync(path.join(TOOLS_DIR, 'webauthnOverride.js'), 'utf8');

	// Runs the override in a fresh VM context with the given WebAuthn classes and
	// returns the navigator.credentials object it patched.
	function loadOverride(globals) {
		const credentials = { create: () => {}, get: () => {} };
		const module = { exports: {} };

		new vm.Script(override, { filename: 'webauthnOverride.js' }).runInNewContext({
			...globals,
			DOMException,
			atob: () => '',
			btoa: () => '',
			console: { debug: () => {}, error: () => {}, info: () => {}, warn: () => {} },
			module,
			navigator: { credentials },
			process: { platform: 'linux', argv: [] },
			require: requireFromTools,
			window: { addEventListener: () => {} },
		});
		module.exports.init(
			{ auth: { webauthn: { enabled: true } } },
			{ invoke: async () => ({ success: true, data: credentialResponse }) },
		);
		return credentials;
	}

	it('returns PublicKeyCredential instances for create and get', async () => {
		const classes = {
			PublicKeyCredential: class {},
			AuthenticatorAttestationResponse: class {},
			AuthenticatorAssertionResponse: class {},
		};
		await assertCreateAndGetInstances(loadOverride(classes), classes);
	});

	it('tells the page conditional passkey UI is unavailable, and refuses a conditional probe', async () => {
		const classes = conditionalCapableClasses();
		await assertConditionalRefused(classes, loadOverride(classes));
	});
});

// The subframe override is a template string run through executeJavaScript, so
// a syntax error in it fails silently at runtime and surfaces only as logins
// not working inside the login iframe. Nothing else parses it.
describe('WebAuthn subframe injection - injected script', () => {
	const injected = (() => {
		const src = readFileSync(path.join(__dirname, '..', '..', 'app', 'webauthn', 'index.js'), 'utf8');
		const start = src.indexOf('wf.executeJavaScript(String.raw`');
		assert.notStrictEqual(start, -1, 'injected block not found');
		const open = src.indexOf('`', start);
		const close = src.indexOf('`)', open + 1);
		assert.notStrictEqual(close, -1, 'closing backtick not found');
		return src.slice(open + 1, close);
	})();

	it('parses as valid JavaScript', () => {
		assert.doesNotThrow(() => new vm.Script(injected, { filename: 'injected-subframe.js' }));
	});

	// The relayed credential has to carry the same members as the main-frame
	// reconstruction or the page serialises a different body (#2828).
	it('gives the relayed credential toJSON and getAuthenticatorData', () => {
		assert.ok(injected.includes('toJSON'));
		assert.ok(injected.includes('getAuthenticatorData'));
	});

	// Runs the injected script in a fresh VM context. The fake parent answers
	// every relayed request with a canned credential and counts how many it got.
	function loadInjected(globals, credentials) {
		let messageListener;
		const relayed = [];
		const window = {
			addEventListener: (_type, listener) => { messageListener = listener; },
			removeEventListener: () => {},
			parent: {
				postMessage: ({ id }) => {
					relayed.push(id);
					messageListener({ data: { type: 'webauthn-response', id, result: credentialResponse } });
				},
			},
		};

		new vm.Script(injected, { filename: 'injected-subframe.js' }).runInNewContext({
			...globals,
			DOMException,
			atob: () => '',
			btoa: () => '',
			console: { info: () => {} },
			crypto: { randomUUID: () => 'request-id' },
			navigator: { credentials },
			setTimeout: () => 0,
			window,
		});
		return relayed;
	}

	it('returns PublicKeyCredential instances for create and get', async () => {
		const classes = {
			PublicKeyCredential: class {},
			AuthenticatorAttestationResponse: class {},
			AuthenticatorAssertionResponse: class {},
		};
		const credentials = { create: () => {}, get: () => {} };
		loadInjected(classes, credentials);
		await assertCreateAndGetInstances(credentials, classes);
	});

	// Same guard as the main-frame override: the login frame must not start
	// Chromium's passkey dialog on page load either.
	it('tells the page conditional passkey UI is unavailable, and refuses a conditional probe', async () => {
		const classes = conditionalCapableClasses();
		let nativeCalls = 0;
		const credentials = { create: () => {}, get: () => { nativeCalls++; } };
		const relayed = loadInjected(classes, credentials);

		await assertConditionalRefused(classes, credentials);
		assert.strictEqual(nativeCalls, 0, 'the native get() must not be called');
		assert.strictEqual(relayed.length, 0, 'nothing may be relayed to the parent');
	});
});

// ─── Cancelling a security-key operation (issue #2631) ────────────────────────

describe('Security key cancellation', () => {
	const fido2Backend = require('../../app/webauthn/fido2Backend');

	it('rejects an already-cancelled assertion before touching the device', async () => {
		const controller = new AbortController();
		controller.abort();

		await assert.rejects(
			() => fido2Backend.getAssertion({ abortSignal: controller.signal }),
			// Reaching the device would fail with "No FIDO2 hardware device found"
			// instead, so this also proves enumeration was skipped.
			(err) => err.message === fido2Backend.CANCELLED_MESSAGE,
		);
	});

	it('rejects an already-cancelled credential creation before touching the device', async () => {
		const controller = new AbortController();
		controller.abort();

		await assert.rejects(
			() => fido2Backend.createCredential({ abortSignal: controller.signal }),
			(err) => err.message === fido2Backend.CANCELLED_MESSAGE,
		);
	});

	it('kills the detached child process group when cancelled mid-call', async () => {
		const controller = new AbortController();
		// Stands in for fido2-assert blocking on the user-presence check: spawned
		// detached exactly the same way, and never exits on its own. Uses this
		// Node binary rather than `sleep`, which does not exist on Windows.
		const pending = fido2Backend._spawnFido2(
			process.execPath,
			['-e', 'setTimeout(() => {}, 30_000)'],
			[],
			30_000,
			null,
			controller.signal,
		);

		// Give the child a moment to actually exist before cancelling it.
		await new Promise((resolve) => setTimeout(resolve, 100));
		controller.abort();

		await assert.rejects(pending, (err) => err.message === fido2Backend.CANCELLED_MESSAGE);
	});

	it('leaves an uncancelled call alone', async () => {
		const controller = new AbortController();
		const { stdout } = await fido2Backend._spawnFido2(
			process.execPath,
			['-e', 'process.stdout.write("ok")'],
			[],
			5000,
			null,
			controller.signal,
		);

		assert.strictEqual(stdout.trim(), 'ok');
	});

	it('marks a cancellation as NotAllowedError so the page offers another method', () => {
		assert.match(fido2Backend.CANCELLED_MESSAGE, /^NotAllowedError:/);
	});
});

// ─── Writing to a child that has already gone (#2920) ────────────────────────

describe('Security key stdin writes against a closed pipe', () => {
	const fido2Backend = require('../../app/webauthn/fido2Backend');

	it('does not raise an uncaught exception when a write lands on a closed stdin', async () => {
		// The child closes its read end before prompting, so both the parameter
		// write and the PIN write hit a dead pipe. With no listener on stdin that
		// EPIPE becomes an uncaught exception, and the handler in app/index.js
		// does not classify it as recoverable, so it calls process.exit(1).
		const uncaught = [];
		const trap = (err) => uncaught.push(err);
		process.on('uncaughtException', trap);

		try {
			await assert.rejects(
				fido2Backend._spawnFido2(
					process.execPath,
					[
						'-e',
						'require("node:fs").closeSync(0);' +
							'process.stderr.write("Enter PIN for /dev/hidraw0:");' +
							'setTimeout(() => process.exit(1), 300);',
					],
					[],
					5000,
					'1234',
					null,
				),
				/exited with code 1/,
			);
			// The write is asynchronous, so give the EPIPE a chance to surface.
			await new Promise((resolve) => setTimeout(resolve, 250));

			assert.deepStrictEqual(
				uncaught.map((err) => err.code),
				[],
				'writing the PIN to a dead child must not throw out of the promise',
			);
		} finally {
			process.off('uncaughtException', trap);
		}
	});
});

// ─── The allowCredentials retry loop, driven for real ─────────────────────────
//
// getAssertion() walks the credentials the server allowed until one is on the
// key. Asserting a copy of that decision proves nothing, so these tests put
// stub `fido2-token` / `fido2-assert` executables on PATH and run the real
// function against them, counting how many times the stub was spawned.
//
// The stubs are shebang scripts, which Windows cannot execute directly. The
// backend is Linux-only anyway (Chromium handles WebAuthn natively elsewhere).

describe('getAssertion allowCredentials loop', () => {
	const fs = require('node:fs');
	const os = require('node:os');
	const fido2Backend = require('../../app/webauthn/fido2Backend');

	const posixOnly = { skip: process.platform === 'win32' && 'stub binaries need a POSIX shebang' };

	let stubDir;
	let logPath;
	let originalPath;

	// Two lines is what fido2-assert emits without echoing input back:
	// CBOR-wrapped authenticator data, then the signature.
	const successStdout = [
		cborEncode(Buffer.from('authenticator-data')).toString('base64'),
		Buffer.from('signature-bytes').toString('base64'),
	].join('\n') + '\n';

	// When the asserted credential is resident, fido2-assert appends the user
	// id as a final line. The credential id never appears in its output; it
	// comes from the fido2-token credman listing instead.
	const RESIDENT_CREDENTIAL = Buffer.from('resident-cred');
	const USER_HANDLE = Buffer.from('user-handle');
	const residentStdout = successStdout.trimEnd() + '\n' + USER_HANDLE.toString('base64') + '\n';

	const credential = (name) => ({ id: base64urlEncode(Buffer.from(name)), type: 'public-key' });
	const THREE_CREDENTIALS = [credential('cred-one'), credential('cred-two'), credential('cred-three')];

	function writeStub(name, body) {
		const file = path.join(stubDir, name);
		fs.writeFileSync(file, `#!${process.execPath}\n${body}`, { mode: 0o755 });
	}

	before(() => {
		if (process.platform === 'win32') return;
		stubDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fido2-stub-'));
		logPath = path.join(stubDir, 'calls.log');

		// -L alone lists devices; -L -k <rpId> <device> lists resident credentials.
		writeStub('fido2-token', `
			if (process.argv.includes("-k")) {
				if (process.env.FIDO2_STUB_RK_FAIL) {
					process.stderr.write("fido2-token: fido_credman_get_dev_rk: FIDO_ERR_INVALID_ARGUMENT");
					process.exit(1);
				}
				process.stdout.write(process.env.FIDO2_STUB_RK_LINES || "");
				process.exit(0);
			}
			process.stdout.write("/dev/hidraw9: vendor=0x1050, product=0x0407 (Stub)\\n");
		`);

		// Reads stdin to completion first, exactly like the real tool, so the
		// backend's parameter write never lands on a closed pipe. Each behaviour
		// is consumed in order, one per spawn.
		writeStub('fido2-assert', `
			const fs = require("node:fs");
			// Safety net: a stalled test must not leave this running forever.
			setTimeout(() => process.exit(9), 20000);
			const chunks = [];
			process.stdin.on("data", (c) => chunks.push(c));
			process.stdin.on("end", run);
			let started = false;
			function run() {
				if (started) return;
				started = true;
				fs.appendFileSync(process.env.FIDO2_STUB_LOG, "call\\n");
				const calls = fs.readFileSync(process.env.FIDO2_STUB_LOG, "utf8").split("\\n").filter(Boolean).length;
				const script = JSON.parse(process.env.FIDO2_STUB_SCRIPT);
				const behaviour = script[calls - 1] || script[script.length - 1];
				if (behaviour === "success" || behaviour === "success-resident") {
					process.stdout.write(behaviour === "success" ? process.env.FIDO2_STUB_STDOUT : process.env.FIDO2_STUB_STDOUT_RESIDENT);
					process.exit(0);
				}
				if (behaviour === "hang") return;
				process.stderr.write(behaviour === "bad-pin" ? "FIDO_ERR_PIN_INVALID" : "FIDO_ERR_NO_CREDENTIALS");
				process.exit(1);
			}
		`);

		originalPath = process.env.PATH;
		process.env.PATH = `${stubDir}${path.delimiter}${originalPath}`;
		process.env.FIDO2_STUB_LOG = logPath;
		process.env.FIDO2_STUB_STDOUT = successStdout;
		process.env.FIDO2_STUB_STDOUT_RESIDENT = residentStdout;
		process.env.FIDO2_STUB_RK_LINES = `00: ${RESIDENT_CREDENTIAL.toString('base64')} Stub Display Name ${USER_HANDLE.toString('base64')} es256 uvopt\n`;
	});

	after(() => {
		if (process.platform === 'win32') return;
		process.env.PATH = originalPath;
		delete process.env.FIDO2_STUB_LOG;
		delete process.env.FIDO2_STUB_SCRIPT;
		delete process.env.FIDO2_STUB_STDOUT;
		delete process.env.FIDO2_STUB_STDOUT_RESIDENT;
		delete process.env.FIDO2_STUB_RK_LINES;
		fs.rmSync(stubDir, { recursive: true, force: true });
	});

	/** Arm the stub with one behaviour per expected spawn and reset the counter. */
	function arm(...behaviours) {
		fs.writeFileSync(logPath, '');
		process.env.FIDO2_STUB_SCRIPT = JSON.stringify(behaviours);
	}

	const spawnCount = () => fs.readFileSync(logPath, 'utf8').split('\n').filter(Boolean).length;

	async function waitForSpawns(count) {
		const deadline = Date.now() + 5000;
		while (spawnCount() < count) {
			if (Date.now() > deadline) throw new Error(`stub spawned ${spawnCount()} times, expected ${count}`);
			await new Promise((resolve) => setTimeout(resolve, 20));
		}
	}

	const assertionOptions = (extra) => ({
		challenge: base64urlEncode(Buffer.from('challenge')),
		rpId: 'login.microsoft.com',
		origin: 'https://login.microsoft.com',
		timeout: 30,
		...extra,
	});

	it('probes for the credential on the key and asserts only against it', posixOnly, async () => {
		// Spawns: probe cred-one (miss), probe cred-two (match), real assertion.
		arm('no-credentials', 'success', 'success');

		const result = await fido2Backend.getAssertion(assertionOptions({ allowCredentials: THREE_CREDENTIALS }));

		assert.strictEqual(result.credentialId, THREE_CREDENTIALS[1].id);
		assert.strictEqual(spawnCount(), 3);
	});

	it('falls back to trying each credential when no probe matches', posixOnly, async () => {
		// Spawns: three probe misses, then the sequential walk: miss, success.
		arm('no-credentials', 'no-credentials', 'no-credentials', 'no-credentials', 'success');

		const result = await fido2Backend.getAssertion(assertionOptions({ allowCredentials: THREE_CREDENTIALS }));

		assert.strictEqual(result.credentialId, THREE_CREDENTIALS[1].id);
		assert.strictEqual(spawnCount(), 5);
	});

	it('skips probing when only one credential is allowed', posixOnly, async () => {
		arm('success');

		const result = await fido2Backend.getAssertion(assertionOptions({ allowCredentials: [THREE_CREDENTIALS[0]] }));

		assert.strictEqual(result.credentialId, THREE_CREDENTIALS[0].id);
		assert.strictEqual(spawnCount(), 1);
	});

	it('stops trying further credentials once cancelled', posixOnly, async () => {
		arm('hang');
		const controller = new AbortController();

		const pending = fido2Backend.getAssertion(assertionOptions({
			allowCredentials: THREE_CREDENTIALS,
			abortSignal: controller.signal,
		}));

		await waitForSpawns(1);
		controller.abort();

		await assert.rejects(pending, (err) => err.message === fido2Backend.CANCELLED_MESSAGE);
		// The whole point: one child, not one per allowed credential. The first
		// spawn is a probe here, so this also pins that a cancel mid-probe
		// rejects instead of reading as a miss and probing on.
		assert.strictEqual(spawnCount(), 1);
	});

	it('does not retry an error that is not "wrong credential"', posixOnly, async () => {
		// Spawns: three probe misses, then the first sequential attempt fails
		// with a final error and the walk must stop there.
		arm('no-credentials', 'no-credentials', 'no-credentials', 'bad-pin');

		await assert.rejects(
			() => fido2Backend.getAssertion(assertionOptions({ allowCredentials: THREE_CREDENTIALS })),
			/FIDO_ERR_PIN_INVALID/,
		);
		assert.strictEqual(spawnCount(), 4);
	});

	it('tries every allowed credential before giving up', posixOnly, async () => {
		// Three probe misses, then three sequential misses.
		arm('no-credentials');

		await assert.rejects(
			() => fido2Backend.getAssertion(assertionOptions({ allowCredentials: THREE_CREDENTIALS })),
			/FIDO_ERR_NO_CREDENTIALS/,
		);
		assert.strictEqual(spawnCount(), 6);
	});

	it('resolves a discoverable sign-in by enumerating resident credentials', posixOnly, async () => {
		arm('success-resident');

		const result = await fido2Backend.getAssertion(assertionOptions({}));

		// The credential id comes from the credman listing, the user handle from
		// the assertion output, and the ceremony ran once with that credential.
		assert.strictEqual(result.credentialId, base64urlEncode(RESIDENT_CREDENTIAL));
		assert.strictEqual(result.userHandle, base64urlEncode(USER_HANDLE));
		assert.strictEqual(spawnCount(), 1);
	});

	it('fails a discoverable sign-in cleanly when the key holds no credential for the site', posixOnly, async () => {
		arm('success-resident');
		const saved = process.env.FIDO2_STUB_RK_LINES;
		process.env.FIDO2_STUB_RK_LINES = '';
		try {
			await assert.rejects(
				() => fido2Backend.getAssertion(assertionOptions({})),
				/NotAllowedError: no credential for this site/,
			);
			assert.strictEqual(spawnCount(), 0);
		} finally {
			process.env.FIDO2_STUB_RK_LINES = saved;
		}
	});

	it('maps a key without credential management to NotAllowedError with guidance', posixOnly, async () => {
		// FIDO_ERR_INVALID_ARGUMENT raw would hit mapError's "invalid" branch
		// and reach the page as InvalidStateError.
		arm('success-resident');
		process.env.FIDO2_STUB_RK_FAIL = '1';
		try {
			await assert.rejects(
				() => fido2Backend.getAssertion(assertionOptions({})),
				/^Error: NotAllowedError: .*entering your email address/,
			);
			assert.strictEqual(spawnCount(), 0);
		} finally {
			delete process.env.FIDO2_STUB_RK_FAIL;
		}
	});

	it('fails a discoverable sign-in cleanly when the key holds several accounts', posixOnly, async () => {
		arm('success-resident');
		const saved = process.env.FIDO2_STUB_RK_LINES;
		process.env.FIDO2_STUB_RK_LINES = saved + `01: ${base64urlEncode(Buffer.from('other-cred'))} Other Name ${base64urlEncode(Buffer.from('other-user'))} es256 uvopt\n`;
		try {
			await assert.rejects(
				() => fido2Backend.getAssertion(assertionOptions({})),
				/more than one account/,
			);
			assert.strictEqual(spawnCount(), 0);
		} finally {
			process.env.FIDO2_STUB_RK_LINES = saved;
		}
	});
});

// ─── Configurable login origins (issue #2931) ────────────────────────────────

// Federated tenants sign in on their own IdP host, so the hardcoded Microsoft
// allowlist blocked the ceremony outright. The gate lives in two places and
// both have to honour the config, or a subframe relay stays blocked.
describe('WebAuthn origin allowlist - auth.webauthn.extraOrigins', () => {
	const webauthn = require('../../app/webauthn');
	const overrideSrc = readFileSync(path.join(TOOLS_DIR, 'webauthnOverride.js'), 'utf8');

	const MICROSOFT_ORIGINS = [
		'https://login.microsoftonline.com',
		'https://login.microsoft.com',
		'https://login.live.com',
	];
	const CORPORATE_ORIGIN = 'https://sso.example.com';

	// Drive the preload relay for real: build it with the given config, then
	// dispatch a subframe message and report whether it reached IPC.
	function loadRelay(extraOrigins) {
		let messageListener;
		const relayed = [];
		const module = { exports: {} };

		new vm.Script(overrideSrc, { filename: 'webauthnOverride.js' }).runInNewContext({
			DOMException,
			atob: () => '',
			btoa: () => '',
			console: { debug: () => {}, error: () => {}, info: () => {}, warn: () => {} },
			module,
			navigator: { credentials: { create: () => {}, get: () => {} } },
			process: { platform: 'linux', argv: [] },
			require: requireFromTools,
			window: { addEventListener: (_type, listener) => { messageListener = listener; } },
		});
		module.exports.init(
			{ auth: { webauthn: { enabled: true, extraOrigins } } },
			{ invoke: async () => ({ success: true, data: credentialResponse }) },
		);

		return async function relayAccepts(origin) {
			const before = relayed.length;
			await messageListener({
				origin,
				data: { type: 'webauthn-request', id: 'request-id', channel: 'webauthn:get', data: {} },
				source: { postMessage: () => relayed.push(origin) },
			});
			return relayed.length > before;
		};
	}

	after(() => webauthn._applyExtraOrigins([]));

	it('allows only the Microsoft origins when nothing is configured', async () => {
		webauthn._applyExtraOrigins([]);
		const relayAccepts = loadRelay([]);

		for (const origin of MICROSOFT_ORIGINS) {
			assert.ok(webauthn._isAllowedOrigin(origin), `${origin} should be allowed`);
			assert.ok(await relayAccepts(origin), `relay should accept ${origin}`);
		}
		assert.ok(!webauthn._isAllowedOrigin(CORPORATE_ORIGIN));
		assert.ok(!(await relayAccepts(CORPORATE_ORIGIN)));
	});

	it('allows a configured origin in the main allowlist and the relay', async () => {
		webauthn._applyExtraOrigins([CORPORATE_ORIGIN]);
		const relayAccepts = loadRelay([CORPORATE_ORIGIN]);

		assert.ok(webauthn._isAllowedOrigin(CORPORATE_ORIGIN));
		assert.ok(await relayAccepts(CORPORATE_ORIGIN));
		// The Microsoft defaults are added to, never replaced.
		assert.ok(webauthn._isAllowedOrigin('https://login.microsoftonline.com'));
		assert.ok(await relayAccepts('https://login.microsoftonline.com'));
	});

	// An IdP off 443 has the port in its origin, so the configured entry needs it too.
	it('keeps a non-default port and drops a redundant one', async () => {
		webauthn._applyExtraOrigins(['https://sso.example.com:8443', 'https://idp.example.com:443']);
		const relayAccepts = loadRelay(['https://sso.example.com:8443', 'https://idp.example.com:443']);

		assert.ok(webauthn._isAllowedOrigin('https://sso.example.com:8443'));
		assert.ok(await relayAccepts('https://sso.example.com:8443'));
		assert.ok(!webauthn._isAllowedOrigin('https://sso.example.com'));
		// :443 is the default, so the browser reports the origin without it.
		assert.ok(webauthn._isAllowedOrigin('https://idp.example.com'));
		assert.ok(await relayAccepts('https://idp.example.com'));
	});

	// Exact match only: neither a sibling host nor a subdomain of a configured
	// origin may ride in on it.
	it('still blocks an origin that was not configured', async () => {
		webauthn._applyExtraOrigins([CORPORATE_ORIGIN]);
		const relayAccepts = loadRelay([CORPORATE_ORIGIN]);

		const blocked = [
			'https://evil.example.com',
			'https://sso.example.com.evil.test',
			'https://idp.sso.example.com',
			'http://sso.example.com',
		];
		for (const origin of blocked) {
			assert.ok(!webauthn._isAllowedOrigin(origin), `${origin} should be blocked`);
			assert.ok(!(await relayAccepts(origin)), `relay should block ${origin}`);
		}
	});

	it('ignores malformed entries instead of allowing them', async () => {
		const malformed = [
			'sso.example.com',
			'http://sso.example.com',
			'https://*.example.com',
			'https://sso.example.com/login',
			'https://user:pw@sso.example.com',
			'',
			'   ',
			42,
			null,
		];
		webauthn._applyExtraOrigins(malformed);
		const relayAccepts = loadRelay(malformed);

		for (const entry of malformed) {
			if (typeof entry !== 'string') continue;
			assert.ok(!webauthn._isAllowedOrigin(entry), `${entry} should not be allowed`);
			assert.ok(!(await relayAccepts(entry)), `relay should block ${entry}`);
		}
		// A path or credentials mistake must not be quietly promoted to its origin.
		assert.ok(!webauthn._isAllowedOrigin(CORPORATE_ORIGIN));
		assert.ok(!(await relayAccepts(CORPORATE_ORIGIN)));
		// The Microsoft defaults survive a config full of junk.
		assert.ok(webauthn._isAllowedOrigin('https://login.live.com'));
		assert.ok(await relayAccepts('https://login.live.com'));
	});

	it('accepts a non-array config without throwing', () => {
		webauthn._applyExtraOrigins('https://sso.example.com');
		assert.ok(webauthn._isAllowedOrigin('https://login.live.com'));
		assert.ok(!webauthn._isAllowedOrigin(CORPORATE_ORIGIN));
	});
});

// ─── Hint for a skipped sign-in subframe (issue #3008) ────────────────────────

// A frame outside the allowlist falls through to Chromium's own WebAuthn and the
// PIN prompt never appears, so the log has to point at extraOrigins.
describe('WebAuthn subframe injection - skipped origin hint', () => {
	const log = require('../../app/webauthn/log');

	// A private copy of app/webauthn, so the once-per-session flag starts unset.
	function freshWebauthn() {
		const indexPath = require.resolve('../../app/webauthn');
		const saved = require.cache[indexPath];
		delete require.cache[indexPath];
		try {
			return require('../../app/webauthn');
		} finally {
			require.cache[indexPath] = saved;
		}
	}

	function captureLogs(t) {
		const lines = { info: [], debug: [] };
		t.mock.method(console, 'info', (...args) => lines.info.push(args));
		t.mock.method(console, 'debug', (...args) => lines.debug.push(args));
		return lines;
	}

	after(() => log.setDebug(false));

	// An IdP host identifies the tenant and debug logs get pasted into issues,
	// so the hint carries only fixed text, even with the debug flag on.
	it('logs the extraOrigins hint without the origin', (t) => {
		log.setDebug(true);
		const webauthn = freshWebauthn();
		const lines = captureLogs(t);

		webauthn._injectIntoFrame({ url: 'https://sso.example.com/adfs/ls' });

		assert.strictEqual(lines.info.length, 1);
		const [message, fields, ...rest] = lines.info[0];
		assert.strictEqual(message, '[WEBAUTHN] Skipped a subframe outside the login allowlist');
		assert.deepStrictEqual(Object.keys(fields), ['hint']);
		assert.match(fields.hint, /auth\.webauthn\.extraOrigins/);
		assert.strictEqual(rest.length, 0);
		assert.strictEqual(lines.debug.length, 0);
	});

	// Once per origin rather than once per session, so an unrelated Teams iframe
	// that loads first cannot use up the hint before the sign-in frame appears.
	it('logs once per distinct skipped origin', (t) => {
		log.setDebug(false);
		const webauthn = freshWebauthn();
		const lines = captureLogs(t);

		webauthn._injectIntoFrame({ url: 'https://statics.teams.cdn.office.net/frame' });
		webauthn._injectIntoFrame({ url: 'https://sso.example.com/adfs/ls' });
		webauthn._injectIntoFrame({ url: 'https://sso.example.com/adfs/ls?step=2' });

		assert.strictEqual(lines.info.length, 2);
	});

	// Teams' own Microsoft frames are not IdP pages, so the hint would only
	// mislead (#3312). The suffix match must not swallow look-alike hosts.
	it('stays quiet for Teams\' own Microsoft frames', (t) => {
		log.setDebug(true);
		const webauthn = freshWebauthn();
		const lines = captureLogs(t);

		webauthn._injectIntoFrame({ url: 'https://teams.cloud.microsoft/v2/' });
		webauthn._injectIntoFrame({ url: 'https://teams.public.onecdn.static.microsoft/frame' });
		webauthn._injectIntoFrame({ url: 'https://outlook.office.com/owa/' });
		webauthn._injectIntoFrame({ url: 'https://fpt.dfp.microsoft.com/frame' });
		assert.strictEqual(lines.info.length, 0);

		webauthn._injectIntoFrame({ url: 'https://notmicrosoft.com/adfs/ls' });
		webauthn._injectIntoFrame({ url: 'https://microsoft.com.example.com/adfs/ls' });
		webauthn._injectIntoFrame({ url: 'https://evil-office.com/adfs/ls' });
		assert.strictEqual(lines.info.length, 3);
	});

	it('stays quiet for opaque frames such as about:blank', (t) => {
		log.setDebug(true);
		const webauthn = freshWebauthn();
		const lines = captureLogs(t);

		webauthn._injectIntoFrame({ url: 'about:blank' });
		webauthn._injectIntoFrame({ url: 'data:text/html,<p>x</p>' });

		assert.strictEqual(lines.info.length, 0);
		assert.strictEqual(lines.debug.length, 0);
	});
});

// ─── Driving the real IPC handler with stubbed modules ────────────────────────

/**
 * Load a private copy of app/webauthn with electron and its sibling modules
 * replaced by `stubbed` (module path to exports), so invoking a handler
 * exercises the real code without a BrowserWindow or a fido2-tools spawn. The
 * stubs go in and come straight back out: the copy binds them at require
 * time, and the other describes in this file keep the real modules.
 */
function loadWebauthnWith(stubbed) {
	const indexPath = require.resolve('../../app/webauthn');
	const saved = new Map();
	for (const modulePath of [...Object.keys(stubbed), indexPath]) {
		saved.set(modulePath, require.cache[modulePath]);
	}
	for (const [modulePath, exports] of Object.entries(stubbed)) {
		require.cache[modulePath] = { id: modulePath, filename: modulePath, loaded: true, exports };
	}
	delete require.cache[indexPath];
	try {
		return require('../../app/webauthn');
	} finally {
		for (const [modulePath, entry] of saved) {
			if (entry) require.cache[modulePath] = entry;
			else delete require.cache[modulePath];
		}
	}
}

describe('WebAuthn PIN dialog', () => {
	const cancelled = 'secure prompt cancelled';
	const source = readFileSync(path.join(__dirname, '../../app/webauthn/pinDialog.js'), 'utf8');

	function loadPinDialog(showSecurePrompt) {
		const module = { exports: {} };
		vm.runInNewContext(source, {
			module,
			require: (name) => {
				assert.strictEqual(name, '../_shared/securePrompt');
				return { showSecurePrompt, SECURE_PROMPT_CANCELLED: cancelled };
			},
		});
		return module.exports;
	}

	it('uses the shared prompt for standalone and parented PIN entry', async () => {
		const calls = [];
		const parent = {};
		const dialog = loadPinDialog(async (options) => {
			calls.push(options);
			return '1234';
		});

		assert.strictEqual(await dialog.requestPinPreCollect(), '1234');
		assert.strictEqual(await dialog.requestPinModal(parent), '1234');
		assert.deepStrictEqual(calls.map((options) => options.parent), [null, parent]);
		assert.strictEqual(calls[0].heading, 'Security Key PIN');
	});

	it('preserves the WebAuthn cancellation and propagates load failures', async () => {
		const promptFailure = new Error('secure prompt failed to load');
		const dialog = loadPinDialog(async ({ parent }) => {
			throw parent ? promptFailure : new Error(cancelled);
		});

		await assert.rejects(dialog.requestPinPreCollect(), { message: 'PIN entry cancelled' });
		await assert.rejects(dialog.requestPinModal({}), (error) => error === promptFailure);
	});
});

describe('WebAuthn missing key - wait for one before the PIN', () => {
	const ORIGIN = 'https://login.microsoftonline.com';
	const CANCELLED = 'Operation cancelled by user';
	const NO_DEVICE = 'No FIDO2 hardware device found';
	const KEY = { path: '/dev/hidraw0', label: 'Acme Key' };
	const handlers = new Map();
	const prompts = [];
	let devices = [];
	let backendCalls = 0;
	let pinCalls = 0;
	let cancelInsertPrompt = false;
	let cancelDuringDiscovery = false;
	let standalonePinError;
	let modalPinCalls = 0;

	const webauthnMain = loadWebauthnWith({
		[require.resolve('electron')]: {
			BrowserWindow: { fromWebContents: () => null },
			ipcMain: { handle: (channel, handler) => handlers.set(channel, handler) },
			webFrameMain: { fromId: () => null },
		},
		[require.resolve('../../app/webauthn/fido2Backend')]: {
			CANCELLED_MESSAGE: CANCELLED,
			NO_DEVICE_MESSAGE: NO_DEVICE,
			isAvailable: async () => true,
			deviceHasClientPin: async () => true,
			discoverDevices: async () => {
				// A Cancel clicked while the discovery call itself is in flight,
				// and the key turning up in that same call.
				if (cancelDuringDiscovery && prompts.length > 0) {
					cancelDuringDiscovery = false;
					prompts.at(-1).cancel();
					return [KEY];
				}
				return devices;
			},
			getAssertion: async () => { backendCalls++; return {}; },
		},
		[require.resolve('../../app/webauthn/touchPrompt')]: {
			showTouchPrompt: (onCancel, view = 'touch') => {
				const prompt = { view, cancel: onCancel, dismissed: false, dismiss: () => { prompt.dismissed = true; } };
				prompts.push(prompt);
				if (view === 'insert' && cancelInsertPrompt) onCancel();
				return prompt;
			},
		},
		[require.resolve('../../app/webauthn/pinDialog')]: {
			requestPinPreCollect: async () => {
				pinCalls++;
				if (standalonePinError) throw standalonePinError;
				return '1234';
			},
			requestPinModal: async () => { modalPinCalls++; return '1234'; },
		},
	});

	// A discoverable get, so the PIN would be collected first if nothing
	// checked for the key.
	const invokeGet = () => handlers.get('webauthn:get')(
		{ senderFrame: { origin: ORIGIN }, sender: { getURL: () => ORIGIN } },
		{ challenge: 'Y2hhbGxlbmdl', rpId: 'example.com', userVerification: 'required', allowCredentials: [] },
	);

	before(async () => {
		await webauthnMain.initialize(null, { auth: { webauthn: { enabled: true } } });
	});

	it('shows no insert prompt when a key is already plugged in', async () => {
		devices = [KEY];
		prompts.length = 0;

		const result = await invokeGet();

		assert.strictEqual(result.success, true);
		assert.deepStrictEqual(prompts.map((p) => p.view), ['touch']);
	});

	it('does not open a fallback when the user cancels PIN entry', async () => {
		devices = [KEY];
		modalPinCalls = 0;
		standalonePinError = new Error('PIN entry cancelled');
		try {
			const result = await invokeGet();
			assert.strictEqual(result.success, false);
			assert.strictEqual(result.error, 'PIN entry cancelled');
			assert.strictEqual(modalPinCalls, 0);
		} finally {
			standalonePinError = undefined;
		}
	});

	it('opens the fallback if the standalone PIN prompt fails to load', async () => {
		devices = [KEY];
		modalPinCalls = 0;
		standalonePinError = new Error('secure prompt failed to load');
		try {
			const result = await invokeGet();
			assert.strictEqual(result.success, true);
			assert.strictEqual(modalPinCalls, 1);
		} finally {
			standalonePinError = undefined;
		}
	});

	it('waits under an insert prompt and carries on once a key appears', async () => {
		devices = [];
		prompts.length = 0;
		backendCalls = 0;
		pinCalls = 0;
		const pending = invokeGet();
		await new Promise((resolve) => setImmediate(resolve));
		assert.deepStrictEqual(prompts.map((p) => p.view), ['insert']);
		assert.strictEqual(pinCalls, 0, 'the PIN must not be asked for before a key is there');

		devices = [KEY];
		const result = await pending;

		assert.strictEqual(result.success, true);
		assert.strictEqual(prompts[0].dismissed, true);
		assert.strictEqual(pinCalls, 1);
		assert.strictEqual(backendCalls, 1);
	});

	it('reports a cancel from the insert prompt as a cancel, not a failure', async () => {
		devices = [];
		prompts.length = 0;
		backendCalls = 0;
		cancelInsertPrompt = true;
		try {
			const result = await invokeGet();

			assert.strictEqual(result.success, false);
			assert.strictEqual(result.error, CANCELLED);
			assert.strictEqual(prompts[0].dismissed, true);
			assert.strictEqual(backendCalls, 0);
		} finally {
			cancelInsertPrompt = false;
		}
	});

	it('does not ask for the PIN when the cancel lands while discovery is running', async () => {
		devices = [];
		prompts.length = 0;
		pinCalls = 0;
		cancelDuringDiscovery = true;

		const result = await invokeGet();

		assert.strictEqual(result.success, false);
		assert.strictEqual(result.error, CANCELLED);
		assert.strictEqual(pinCalls, 0);
		assert.deepStrictEqual(prompts.map((p) => p.view), ['insert']);
	});

	it('gives up with the no-device error once the wait runs past its deadline', async (t) => {
		devices = [];
		prompts.length = 0;
		pinCalls = 0;
		t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
		try {
			const pending = invokeGet();
			await new Promise((resolve) => setImmediate(resolve));
			t.mock.timers.tick(61_000);
			const result = await pending;

			assert.strictEqual(result.success, false);
			assert.strictEqual(result.error, NO_DEVICE);
			assert.strictEqual(pinCalls, 0);
			assert.strictEqual(prompts[0].dismissed, true);
		} finally {
			t.mock.timers.reset();
		}
	});
});

// ─── Several keys plugged in: the user chooses (issue #3430) ──────────────────

describe('WebAuthn IPC handler - several security keys', () => {
	const ORIGIN = 'https://login.microsoftonline.com';
	const CANCELLED = 'Operation cancelled by user';
	const NO_DEVICE = 'No FIDO2 hardware device found';
	const FIRST = { path: '/dev/hidraw3', label: 'Acme Key' };
	const SECOND = { path: '/dev/hidraw7', label: 'Other Key' };
	const handlers = new Map();
	const pickers = [];
	const pinChecks = [];
	const backendCalls = [];
	let connected = [];
	let pinCalls = 0;
	let choose;

	const record = async (options) => { backendCalls.push(options); return {}; };
	const webauthnMain = loadWebauthnWith({
		[require.resolve('electron')]: {
			BrowserWindow: { fromWebContents: () => null },
			ipcMain: { handle: (channel, handler) => handlers.set(channel, handler) },
			webFrameMain: { fromId: () => null },
		},
		[require.resolve('../../app/webauthn/fido2Backend')]: {
			CANCELLED_MESSAGE: CANCELLED,
			NO_DEVICE_MESSAGE: NO_DEVICE,
			isAvailable: async () => true,
			discoverDevices: async () => connected,
			deviceHasClientPin: async (device) => { pinChecks.push(device); return true; },
			createCredential: record,
			getAssertion: record,
		},
		[require.resolve('../../app/webauthn/keyPicker')]: {
			chooseKey: async (devices, timeoutMs) => { pickers.push({ devices, timeoutMs }); return choose(devices); },
		},
		[require.resolve('../../app/webauthn/touchPrompt')]: {
			showTouchPrompt: () => ({ dismiss: () => {} }),
		},
		[require.resolve('../../app/webauthn/pinDialog')]: {
			requestPinPreCollect: async () => { pinCalls++; return '1234'; },
			requestPinModal: async () => '1234',
		},
	});

	const invoke = (channel) => handlers.get(channel)(
		{ senderFrame: { origin: ORIGIN }, sender: { getURL: () => ORIGIN } },
		{
			challenge: 'Y2hhbGxlbmdl',
			rpId: 'example.com',
			userVerification: 'required',
			authenticatorSelection: { userVerification: 'required' },
			allowCredentials: [{ id: 'Y3JlZA', type: 'public-key' }],
		},
	);

	before(async () => {
		await webauthnMain.initialize(null, { auth: { webauthn: { enabled: true } } });
	});

	beforeEach(() => {
		connected = [FIRST, SECOND];
		choose = () => SECOND;
		pickers.length = 0;
		pinChecks.length = 0;
		backendCalls.length = 0;
		pinCalls = 0;
	});

	it('does not ask when only one key is plugged in', async () => {
		connected = [FIRST];

		const result = await invoke('webauthn:get');

		assert.strictEqual(result.success, true);
		assert.strictEqual(pickers.length, 0);
		assert.strictEqual(backendCalls[0].device, FIRST.path);
	});

	for (const channel of ['webauthn:get', 'webauthn:create']) {
		it(`runs ${channel} on the chosen key, from the PIN check onwards`, async () => {
			const result = await invoke(channel);

			assert.strictEqual(result.success, true);
			assert.deepStrictEqual(pickers[0].devices, [FIRST, SECOND]);
			assert.deepStrictEqual(pinChecks, [SECOND.path]);
			assert.strictEqual(backendCalls[0].device, SECOND.path);
		});
	}

	it('gives the picker no longer than the login page can wait', async () => {
		await invoke('webauthn:get');

		assert.ok(pickers[0].timeoutMs >= 20_000 && pickers[0].timeoutMs <= 60_000);
	});

	it('reports a cancelled choice as a cancel and asks for no PIN', async () => {
		choose = () => null;

		const result = await invoke('webauthn:get');

		assert.strictEqual(result.success, false);
		assert.strictEqual(result.error, CANCELLED);
		assert.strictEqual(pinCalls, 0);
		assert.strictEqual(backendCalls.length, 0);
	});

	it('stops before the PIN when the chosen key was unplugged meanwhile', async () => {
		choose = () => { connected = [FIRST]; return SECOND; };

		const result = await invoke('webauthn:get');

		assert.strictEqual(result.success, false);
		assert.strictEqual(result.error, NO_DEVICE);
		assert.strictEqual(pinCalls, 0);
		assert.strictEqual(backendCalls.length, 0);
	});

	it('does not accept another key that took over the chosen path', async () => {
		choose = () => { connected = [{ ...FIRST, path: SECOND.path }]; return SECOND; };

		const result = await invoke('webauthn:get');

		assert.strictEqual(result.error, NO_DEVICE);
		assert.strictEqual(backendCalls.length, 0);
	});
});

// ─── PIN-less UV tokens skip the PIN dialog (issue #3352) ─────────────────────

// A token such as cable-uhid-bridge advertises uv without CTAP ClientPin. The
// handler must not collect a PIN for it, and must tell the backend so that
// fido2-assert runs without -v. Driving the real IPC handler pins both halves,
// which the argument-building and parser tests cannot.
describe('WebAuthn IPC handler - UV-only token (no ClientPin)', () => {
	const ORIGIN = 'https://login.microsoftonline.com';
	const handlers = new Map();
	const backendCalls = [];
	const pinChecks = [];
	const bridgeChecks = [];
	const touchPromptViews = [];
	let hasClientPin = false;
	let isBridge = false;
	let pinCalls = 0;

	const webauthnMain = loadWebauthnWith({
		[require.resolve('electron')]: {
			BrowserWindow: { fromWebContents: () => null },
			ipcMain: { handle: (channel, handler) => handlers.set(channel, handler) },
			webFrameMain: { fromId: () => null },
		},
		[require.resolve('../../app/webauthn/fido2Backend')]: {
			CANCELLED_MESSAGE: 'Operation cancelled by user',
			NO_DEVICE_MESSAGE: 'No FIDO2 hardware device found',
			isAvailable: async () => true,
			discoverDevices: async () => [{ path: '/dev/hidraw7', label: 'Acme Key' }],
			deviceHasClientPin: async (device) => { pinChecks.push(device); return hasClientPin; },
			isCableBridgeDevice: async (device) => { bridgeChecks.push(device); return isBridge; },
			getAssertion: async (options) => { backendCalls.push(options); return {}; },
		},
		[require.resolve('../../app/webauthn/touchPrompt')]: {
			showTouchPrompt: (onCancel, view = 'touch') => {
				touchPromptViews.push(view);
				return { dismiss: () => {} };
			},
		},
		[require.resolve('../../app/webauthn/pinDialog')]: {
			requestPinPreCollect: async () => { pinCalls++; return '1234'; },
			requestPinModal: async () => '1234',
		},
	});

	const invokeGet = (overrides = {}) => handlers.get('webauthn:get')(
		{ senderFrame: { origin: ORIGIN }, sender: { getURL: () => ORIGIN } },
		{
			challenge: 'Y2hhbGxlbmdl',
			rpId: 'example.com',
			userVerification: 'required',
			allowCredentials: [{ id: 'Y3JlZA', type: 'public-key' }],
			...overrides,
		},
	);

	beforeEach(() => {
		backendCalls.length = 0;
		pinChecks.length = 0;
		bridgeChecks.length = 0;
		touchPromptViews.length = 0;
		pinCalls = 0;
		isBridge = false;
	});

	before(async () => {
		await webauthnMain.initialize(null, { auth: { webauthn: { enabled: true } } });
	});

	it('asks no PIN and tells the backend to skip ClientPin for required UV', async () => {
		hasClientPin = false;

		const result = await invokeGet();

		assert.strictEqual(result.success, true);
		assert.strictEqual(pinCalls, 0, 'a PIN-less token must not trigger the PIN dialog');
		assert.deepStrictEqual(pinChecks, ['/dev/hidraw7'], 'the capability is read from the device that will be used');
		assert.strictEqual(backendCalls.length, 1);
		assert.strictEqual(backendCalls[0].useClientPin, false);
		assert.strictEqual(backendCalls[0].preCollectedPin, null);
	});

	it('hands the backend the same device whose ClientPin setting was checked', async () => {
		hasClientPin = false;

		const result = await invokeGet();

		assert.strictEqual(result.success, true);
		assert.strictEqual(backendCalls[0].device, '/dev/hidraw7', 'the backend must not pick a different key');
	});

	it('shows no Teams touch prompt for the cable-uhid-bridge token; the phone and bridge window answer instead', async () => {
		hasClientPin = false;
		isBridge = true;

		const result = await invokeGet();

		assert.strictEqual(result.success, true);
		assert.deepStrictEqual(bridgeChecks, ['/dev/hidraw7'], 'the bridge is recognised by the device it will use');
		assert.deepStrictEqual(touchPromptViews, [], 'the bridge QR window is the only prompt for a caBLE token');
	});

	it('still shows the Teams touch prompt for a UV-only key that is not the bridge', async () => {
		hasClientPin = false;
		isBridge = false;

		const result = await invokeGet();

		assert.strictEqual(result.success, true);
		assert.deepStrictEqual(touchPromptViews, ['touch'], 'a physical key without a window of its own needs this Cancel');
	});

	it('still shows the Teams touch prompt for a token with ClientPin', async () => {
		hasClientPin = true;

		const result = await invokeGet();

		assert.strictEqual(result.success, true);
		assert.deepStrictEqual(touchPromptViews, ['touch']);
	});

	it('still collects the PIN and keeps ClientPin for a token that has one', async () => {
		hasClientPin = true;

		const result = await invokeGet();

		assert.strictEqual(result.success, true);
		assert.strictEqual(pinCalls, 1);
		assert.strictEqual(backendCalls.length, 1);
		assert.strictEqual(backendCalls[0].useClientPin, true);
		assert.strictEqual(backendCalls[0].preCollectedPin, '1234');
	});

	it('asks no PIN when the page does not require user verification', async () => {
		hasClientPin = true;

		const result = await invokeGet({ userVerification: 'preferred' });

		assert.strictEqual(result.success, true);
		assert.strictEqual(pinCalls, 0);
		assert.strictEqual(backendCalls[0].preCollectedPin, null);
	});

	// Listing resident credentials goes through credential management, which
	// needs ClientPin whatever the token says about UV, so this path keeps its PIN.
	it('still collects the PIN for a discoverable get without allowCredentials', async () => {
		hasClientPin = false;

		const result = await invokeGet({ allowCredentials: [] });

		assert.strictEqual(result.success, true);
		assert.strictEqual(pinCalls, 1);
		assert.strictEqual(backendCalls[0].preCollectedPin, '1234');
	});
});

/**
 * Load the real IPC handlers over a backend that records the options it is
 * called with. A key is always present and the touch prompt and PIN dialog are
 * stubbed, so a request that passes the gate always reaches the backend.
 * @param {Map} handlers - receives the registered IPC handlers by channel
 * @param {object[]} backendCalls - receives the options of each backend call
 */
function loadWebauthnWithRecordingBackend(handlers, backendCalls) {
	return loadWebauthnWith({
		[require.resolve('electron')]: {
			BrowserWindow: { fromWebContents: () => null },
			ipcMain: { handle: (channel, handler) => handlers.set(channel, handler) },
			webFrameMain: { fromId: () => null },
		},
		[require.resolve('../../app/webauthn/fido2Backend')]: {
			CANCELLED_MESSAGE: 'Operation cancelled by user',
			isAvailable: async () => true,
			discoverDevices: async () => [{ path: '/dev/hidraw0', label: 'Acme Key' }],
			deviceHasClientPin: async () => true,
			createCredential: async (options) => { backendCalls.push(options); return credentialResponse; },
			getAssertion: async (options) => { backendCalls.push(options); return credentialResponse; },
		},
		[require.resolve('../../app/webauthn/touchPrompt')]: {
			showTouchPrompt: () => ({ dismiss: () => {} }),
		},
		[require.resolve('../../app/webauthn/pinDialog')]: {
			requestPinPreCollect: async () => '1234',
			requestPinModal: async () => '1234',
		},
	});
}

// ─── The combined origin gate on a relayed ceremony (issue #2931) ─────────────

// handleWebauthnRequest() checks BOTH the IPC sender's origin and the inner
// frame's origin. Nothing asserted on that pairing, so the AND could quietly
// become an OR. These tests drive the real IPC handler registered by
// initialize() and pin the three topologies a federated tenant can hit.
describe('WebAuthn IPC gate - relayed ceremony origins', () => {
	const CORPORATE_ORIGIN = 'https://sso.example.com';
	const MICROSOFT_LOGIN_ORIGIN = 'https://login.microsoftonline.com';
	const TEAMS_ORIGIN = 'https://teams.microsoft.com';

	const handlers = new Map();
	const backendCalls = [];

	const webauthnMain = loadWebauthnWithRecordingBackend(handlers, backendCalls);

	// A get with a non-empty allowCredentials and no required user verification
	// skips PIN collection, so the request reaches the gate and then the backend.
	const GET_OPTIONS = {
		challenge: 'Y2hhbGxlbmdl',
		rpId: 'example.com',
		userVerification: 'preferred',
		allowCredentials: [{ id: 'Y3JlZA', type: 'public-key' }],
	};

	/**
	 * Invoke the real webauthn:get handler the way the IPC layer would.
	 * @param {string} senderOrigin - origin of the main frame that sent the IPC
	 * @param {string} [frameOrigin] - origin of the subframe that started the
	 *   ceremony; omitted for a non-relayed, main-frame ceremony
	 */
	async function invokeGet(senderOrigin, frameOrigin) {
		backendCalls.length = 0;
		const event = { senderFrame: { origin: senderOrigin }, sender: { getURL: () => senderOrigin } };
		const options = frameOrigin ? { ...GET_OPTIONS, frameOrigin } : { ...GET_OPTIONS };
		return handlers.get('webauthn:get')(event, options);
	}

	before(async () => {
		await webauthnMain.initialize(null, {
			auth: { webauthn: { enabled: true, extraOrigins: [CORPORATE_ORIGIN] } },
		});
		assert.ok(handlers.has('webauthn:get'), 'webauthn:get handler should be registered');
	});

	// Topology 2: the corporate IdP runs in an iframe inside a Microsoft login
	// page. The sender is a built-in origin, the inner frame is the configured
	// one, so both halves of the gate pass and the key signs the inner origin.
	it('allows a relay from a Microsoft login page into a configured extra origin', async () => {
		const result = await invokeGet(MICROSOFT_LOGIN_ORIGIN, CORPORATE_ORIGIN);

		assert.strictEqual(result.success, true);
		assert.strictEqual(backendCalls.length, 1);
		// The assertion is signed for the frame that called navigator.credentials.
		assert.strictEqual(backendCalls[0].origin, CORPORATE_ORIGIN);
		assert.strictEqual(backendCalls[0].topOrigin, MICROSOFT_LOGIN_ORIGIN);
	});

	// Topology 3: the same corporate IdP in an iframe inside the Teams SPA.
	// This stays blocked ON PURPOSE. teams.microsoft.com is not on the allowlist
	// and never has been, so the same block already applies to a Microsoft login
	// iframe hosted there; it is not a regression introduced by extraOrigins.
	// Loosening it would mean trusting the Teams origin as an IPC sender, which
	// lets anything running in the Teams SPA drive the security key. That is a
	// deliberate security decision, taken outside this config option.
	it('blocks a relay whose sender origin is the Teams SPA, even for a configured frame origin', async () => {
		const result = await invokeGet(TEAMS_ORIGIN, CORPORATE_ORIGIN);

		assert.strictEqual(result.success, false);
		assert.match(result.error, /SecurityError/);
		assert.strictEqual(backendCalls.length, 0, 'the security key must never be reached');
	});

	// The gate is an AND in both directions: an allowlisted sender cannot lend
	// its standing to an unconfigured inner frame.
	it('blocks a relay into an unconfigured frame origin from an allowed sender', async () => {
		const result = await invokeGet(MICROSOFT_LOGIN_ORIGIN, 'https://evil.example.com');

		assert.strictEqual(result.success, false);
		assert.match(result.error, /SecurityError/);
		assert.strictEqual(backendCalls.length, 0);
	});

	// Topology 1: the corporate IdP is the top-level page, which is what #2931
	// actually reports. Sender and frame origin are the same configured origin.
	it('allows a non-relayed ceremony whose sender is a configured extra origin', async () => {
		const result = await invokeGet(CORPORATE_ORIGIN);

		assert.strictEqual(result.success, true);
		assert.strictEqual(backendCalls.length, 1);
		assert.strictEqual(backendCalls[0].origin, CORPORATE_ORIGIN);
		assert.strictEqual(backendCalls[0].topOrigin, CORPORATE_ORIGIN);
	});

	it('blocks a non-relayed ceremony from an origin that was never configured', async () => {
		const result = await invokeGet(TEAMS_ORIGIN);

		assert.strictEqual(result.success, false);
		assert.match(result.error, /SecurityError/);
		assert.strictEqual(backendCalls.length, 0);
	});
});

// ─── rpId omitted by the relying party (issue #3379) ─────────────────────────

// WebAuthn makes rpId (rp.id on create) optional and defaults it to the
// caller's effective domain. Okta omits it, the override serializes the gap as
// an empty string, and an empty relying party line makes fido2-assert fail with
// FIDO_ERR_INVALID_LENGTH. The handler fills in the default before the backend.
describe('WebAuthn IPC handler - rpId omitted by the relying party', () => {
	const IDP_ORIGIN = 'https://sso.example.com';
	const handlers = new Map();
	const backendCalls = [];

	const webauthnMain = loadWebauthnWithRecordingBackend(handlers, backendCalls);

	/**
	 * Invoke a real webauthn IPC handler from a main-frame ceremony on IDP_ORIGIN.
	 * @param {'get'|'create'} operation
	 * @param {string} rpId - what the override serialized ('' when omitted)
	 */
	async function invoke(operation, rpId) {
		backendCalls.length = 0;
		const event = { senderFrame: { origin: IDP_ORIGIN }, sender: { getURL: () => IDP_ORIGIN } };
		const options = operation === 'get'
			? { challenge: 'Y2hhbGxlbmdl', rpId, userVerification: 'preferred', allowCredentials: [{ id: 'Y3JlZA', type: 'public-key' }] }
			: { challenge: 'Y2hhbGxlbmdl', rpId, rpName: 'Example', userId: 'dXNlcg', userName: 'user', pubKeyCredParams: [{ type: 'public-key', alg: -7 }], authenticatorSelection: {}, excludeCredentials: [] };
		return handlers.get(`webauthn:${operation}`)(event, options);
	}

	before(async () => {
		await webauthnMain.initialize(null, {
			auth: { webauthn: { enabled: true, extraOrigins: [IDP_ORIGIN] } },
		});
	});

	it('uses the origin host as rpId when a get omits it', async () => {
		const result = await invoke('get', '');

		assert.strictEqual(result.success, true);
		assert.strictEqual(backendCalls[0].rpId, 'sso.example.com');
	});

	it('uses the origin host as rpId when a create omits rp.id', async () => {
		const result = await invoke('create', '');

		assert.strictEqual(result.success, true);
		assert.strictEqual(backendCalls[0].rpId, 'sso.example.com');
	});

	it('keeps an rpId the relying party set', async () => {
		const result = await invoke('get', 'example.com');

		assert.strictEqual(result.success, true);
		assert.strictEqual(backendCalls[0].rpId, 'example.com');
	});
});

// ─── Browser backend: the page's abort reaches the browser (PR #3260 review) ──

// Without an abort signal, a page that reloaded or navigated mid-ceremony left
// the browser window open until the user closed it or it timed out, and the
// backend refused every new request as already open meanwhile.
describe('WebAuthn browser backend - abort when the page goes away', () => {
	const { EventEmitter } = require('node:events');
	const ORIGIN = 'https://login.microsoftonline.com';
	const CANCELLED = 'Operation cancelled by user';
	const handlers = new Map();
	const quitListeners = [];
	let quitCalls = 0;
	let pending = null;

	const webauthnMain = loadWebauthnWith({
		[require.resolve('electron')]: {
			app: {
				on: (name, listener) => { if (name === 'before-quit') quitListeners.push(listener); },
				quit: () => { quitCalls++; },
			},
			BrowserWindow: { fromWebContents: () => null },
			ipcMain: { handle: (channel, handler) => handlers.set(channel, handler) },
			webFrameMain: { fromId: () => null },
		},
		[require.resolve('../../app/webauthn/fido2Backend')]: {
			CANCELLED_MESSAGE: CANCELLED,
			isAvailable: async () => true,
		},
		[require.resolve('../../app/webauthn/backendStatus')]: {
			backendName: () => 'browser',
			findBrowser: () => '/usr/bin/fake-browser',
		},
		// Stands in for the real backend: settles when aborted, or when the
		// test resolves it.
		[require.resolve('../../app/webauthn/browserBackend')]: {
			getAssertion: (options) => new Promise((resolve, reject) => {
				pending = { signal: options.abortSignal, resolve };
				options.abortSignal.addEventListener('abort', () => reject(new Error(CANCELLED)), { once: true });
			}),
		},
	});

	const makeSender = () => Object.assign(new EventEmitter(), { isDestroyed: () => false });
	const invokeGet = (sender) => handlers.get('webauthn:get')(
		{ senderFrame: { origin: ORIGIN }, sender },
		{ challenge: 'Y2hhbGxlbmdl', rpId: 'example.com', allowCredentials: [] },
	);
	const tick = () => new Promise((resolve) => setImmediate(resolve));

	before(async () => {
		await webauthnMain.initialize(null, { auth: { webauthn: { enabled: true, backend: 'browser' } } });
		assert.ok(handlers.has('webauthn:get'), 'webauthn:get handler should be registered');
		assert.strictEqual(quitListeners.length, 1, 'a before-quit listener should be registered');
	});

	it('aborts when the main frame starts loading another document', async () => {
		const sender = makeSender();
		const result = invokeGet(sender);
		sender.emit('did-start-navigation', { isMainFrame: true, isSameDocument: false, url: 'https://teams.microsoft.com/' });
		assert.strictEqual((await result).success, false);
		assert.strictEqual(pending.signal.reason, 'page-navigated');
	});

	it('keeps going when a login iframe navigates, or the page changes only its URL', async () => {
		const sender = makeSender();
		const result = invokeGet(sender);
		sender.emit('did-start-navigation', { isMainFrame: false, isSameDocument: false, url: 'https://login.live.com/' });
		sender.emit('did-start-navigation', { isMainFrame: true, isSameDocument: true, url: `${ORIGIN}/#step2` });
		assert.strictEqual(pending.signal.aborted, false);
		pending.resolve({ credentialId: 'Y3JlZA' });
		assert.strictEqual((await result).success, true);
	});

	it('aborts when the page is closed, and removes its listeners afterwards', async () => {
		const sender = makeSender();
		const result = invokeGet(sender);
		sender.emit('destroyed');
		assert.strictEqual((await result).success, false);
		assert.strictEqual(pending.signal.reason, 'page-closed');
		assert.strictEqual(sender.listenerCount('did-start-navigation'), 0);
		assert.strictEqual(sender.listenerCount('destroyed'), 0);
	});

	it('on quit, aborts the open request and quits once it has cleaned up', async () => {
		const result = invokeGet(makeSender());
		let prevented = false;
		quitListeners[0]({ preventDefault: () => { prevented = true; } });
		assert.strictEqual(prevented, true, 'quit waits for the browser and the profile');
		assert.strictEqual(pending.signal.reason, 'app-quit');
		assert.strictEqual((await result).success, false);
		const before = quitCalls;
		await tick();
		await tick();
		assert.strictEqual(quitCalls, before + 1, 'quit resumes after cleanup');
	});

	it('leaves quit alone when no request is open', () => {
		let prevented = false;
		quitListeners[0]({ preventDefault: () => { prevented = true; } });
		assert.strictEqual(prevented, false);
	});
});
