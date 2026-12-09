'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert');
const { createHash } = require('node:crypto');
const { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { Arch } = require('builder-util');

const {
	bundleSnapPipewire,
	installBundle,
	verifyChecksum,
	downloadPackage,
	RETRY_DELAYS_MS,
	MAX_ATTEMPTS,
	debFileName,
	packageUrl,
	PACKAGES_BY_ARCH,
	CLIENT_MODULES,
	BUNDLE_DIR,
} = require('../../scripts/bundleSnapPipewire');

const packageJson = require('../../package.json');

// Regression guard for #3180: the snap ships no libpipewire, so Chromium falls
// back to the X11 capturer on Wayland. scripts/bundleSnapPipewire.js bundles the
// jammy client library at build time.

const TRIPLET = 'x86_64-linux-gnu';

function makeTempDir() {
	return mkdtempSync(join(tmpdir(), 'snap-pipewire-'));
}

function touch(file, content = 'x') {
	mkdirSync(join(file, '..'), { recursive: true });
	writeFileSync(file, content);
}

// Mirrors the file layout dpkg-deb -x produces for the four jammy packages,
// plus server-only modules and plugins that must not be copied.
function fakeExtractedRoot(root) {
	const lib = join(root, 'usr', 'lib', TRIPLET);
	touch(join(lib, 'libpipewire-0.3.so.0.348.0'), 'real-library');
	touch(join(lib, 'libpipewire-0.3.so.0'), 'symlink-stand-in');
	for (const name of [...CLIENT_MODULES, 'protocol-pulse', 'raop-sink']) {
		touch(join(lib, 'pipewire-0.3', `libpipewire-module-${name}.so`));
	}
	touch(join(lib, 'spa-0.2', 'support', 'libspa-support.so'));
	touch(join(lib, 'spa-0.2', 'support', 'libspa-dbus.so'));
	touch(join(lib, 'spa-0.2', 'videoconvert', 'libspa-videoconvert.so'));
	touch(join(lib, 'spa-0.2', 'alsa', 'libspa-alsa.so'));
	touch(join(root, 'usr', 'share', 'pipewire', 'client.conf'));
	touch(join(root, 'usr', 'share', 'pipewire', 'client-rt.conf'));
	touch(join(root, 'usr', 'share', 'pipewire', 'pipewire.conf'));
}

describe('snap libpipewire bundle (#3180)', () => {
	it('installs the client library next to the binary and the rest under pipewire/', async () => {
		const dir = makeTempDir();
		try {
			const extracted = join(dir, 'root');
			const appOutDir = join(dir, 'app');
			fakeExtractedRoot(extracted);
			mkdirSync(appOutDir);

			await installBundle(extracted, appOutDir, TRIPLET);

			// The Electron binary's RPATH is $ORIGIN, so the soname must sit beside it
			// and be the real versioned file, not the dangling symlink.
			assert.strictEqual(readFileSync(join(appOutDir, 'libpipewire-0.3.so.0'), 'utf8'), 'real-library');

			const modules = readdirSync(join(appOutDir, BUNDLE_DIR, 'modules')).sort();
			assert.deepStrictEqual(modules, CLIENT_MODULES.map((name) => `libpipewire-module-${name}.so`).sort());

			assert.ok(existsSync(join(appOutDir, BUNDLE_DIR, 'spa-0.2', 'support', 'libspa-support.so')));
			assert.ok(existsSync(join(appOutDir, BUNDLE_DIR, 'spa-0.2', 'videoconvert', 'libspa-videoconvert.so')));
			assert.ok(!existsSync(join(appOutDir, BUNDLE_DIR, 'spa-0.2', 'alsa')), 'server-side plugins stay out');

			assert.deepStrictEqual(readdirSync(join(appOutDir, BUNDLE_DIR, 'conf')).sort(), ['client-rt.conf', 'client.conf']);
		} finally {
			rmSync(dir, { recursive: true, force: true });
		}
	});

	it('fails loudly when the package layout changes', async () => {
		const dir = makeTempDir();
		try {
			const extracted = join(dir, 'root');
			mkdirSync(join(extracted, 'usr', 'lib', TRIPLET), { recursive: true });
			await assert.rejects(installBundle(extracted, join(dir, 'app'), TRIPLET), /libpipewire-0\.3\.so\.0\.\* not found/);
		} finally {
			rmSync(dir, { recursive: true, force: true });
		}
	});

	it('rejects a download whose checksum does not match', () => {
		const data = Buffer.from('payload');
		const good = createHash('sha256').update(data).digest('hex');
		assert.doesNotThrow(() => verifyChecksum('a.deb', data, good));
		assert.throws(() => verifyChecksum('a.deb', data, '0'.repeat(64)), /checksum mismatch for a\.deb/);
	});

	it('pins x64 packages to Launchpad with full sha256 checksums', () => {
		const spec = PACKAGES_BY_ARCH.get(Arch.x64);
		assert.ok(spec, 'x64 must have pinned packages');
		for (const sha256 of Object.values(spec.packages)) {
			assert.match(sha256, /^[0-9a-f]{64}$/);
		}
		const fileName = debFileName('libpipewire-0.3-0', Arch.x64);
		assert.match(fileName, /^libpipewire-0\.3-0_0\.3\.48-.+_amd64\.deb$/);
		assert.strictEqual(packageUrl(fileName), `https://launchpad.net/ubuntu/+archive/primary/+files/${fileName}`);
	});

	// arm64 is packed by snapcraft and has no pinned packages yet: it must be
	// skipped without touching the network or the app directory.
	it('skips architectures without pinned packages', async () => {
		const dir = makeTempDir();
		try {
			assert.strictEqual(await bundleSnapPipewire(dir, Arch.arm64), false);
			assert.deepStrictEqual(readdirSync(dir), []);
		} finally {
			rmSync(dir, { recursive: true, force: true });
		}
	});

	describe('package download retries', () => {
		const PAYLOAD = Buffer.from('deb-bytes');
		const PAYLOAD_SHA = createHash('sha256').update(PAYLOAD).digest('hex');

		const okResponse = () => ({ ok: true, status: 200, arrayBuffer: async () => PAYLOAD });
		const statusResponse = (status) => ({ ok: false, status });

		// Runs downloadPackage against scripted fetch outcomes (a response, or an
		// Error to reject with). Returns what the caller needs to assert on.
		async function runDownload(outcomes, sha256 = PAYLOAD_SHA) {
			const dir = makeTempDir();
			const calls = [];
			const sleeps = [];
			const fetchFn = async (url, options) => {
				calls.push({ url, options });
				const outcome = outcomes[calls.length - 1];
				if (outcome instanceof Error) {
					throw outcome;
				}
				return outcome;
			};
			const sleep = async (ms) => {
				sleeps.push(ms);
			};
			try {
				const result = await downloadPackage('a.deb', sha256, dir, { fetchFn, sleep })
					.then((debPath) => ({ debPath, content: readFileSync(debPath) }))
					.catch((error) => ({ error }));
				return { ...result, calls, sleeps };
			} finally {
				rmSync(dir, { recursive: true, force: true });
			}
		}

		const networkError = () => Object.assign(new TypeError('fetch failed'), { cause: { code: 'ETIMEDOUT' } });

		it('succeeds after an HTTP 502', async () => {
			const { content, calls, sleeps } = await runDownload([statusResponse(502), okResponse()]);
			assert.deepStrictEqual(content, PAYLOAD);
			assert.strictEqual(calls.length, 2);
			assert.deepStrictEqual(sleeps, [RETRY_DELAYS_MS[0]]);
			assert.ok(calls[0].options.signal instanceof AbortSignal, 'each attempt carries a timeout signal');
		});

		it('succeeds after a rejected fetch', async () => {
			const { content, calls } = await runDownload([networkError(), okResponse()]);
			assert.deepStrictEqual(content, PAYLOAD);
			assert.strictEqual(calls.length, 2);
		});

		// A response whose body never arrives until the attempt's signal aborts,
		// like a Launchpad connection that stalls mid-download.
		function stalledResponse(options) {
			return {
				ok: true,
				status: 200,
				arrayBuffer: () =>
					new Promise((_, reject) => {
						options.signal.addEventListener('abort', () => reject(options.signal.reason));
					}),
			};
		}

		async function runStalledDownload(attemptsThatStall) {
			const dir = makeTempDir();
			let calls = 0;
			const fetchFn = async (url, options) => (++calls <= attemptsThatStall ? stalledResponse(options) : okResponse());
			// AbortSignal.timeout()'s timer is unref'd, so nothing else keeps the
			// event loop alive while the body stalls; hold it open until we finish.
			const keepAlive = setInterval(() => {}, 1_000);
			try {
				const debPath = await downloadPackage('a.deb', PAYLOAD_SHA, dir, { fetchFn, sleep: async () => {}, timeoutMs: 20 });
				return { content: readFileSync(debPath), calls };
			} catch (error) {
				return { error, calls };
			} finally {
				clearInterval(keepAlive);
				rmSync(dir, { recursive: true, force: true });
			}
		}

		it('retries when the body read stalls past the timeout', async () => {
			const { content, calls } = await runStalledDownload(1);
			assert.deepStrictEqual(content, PAYLOAD);
			assert.strictEqual(calls, 2);
		});

		it('gives up when every attempt stalls', async () => {
			const { error, calls } = await runStalledDownload(MAX_ATTEMPTS);
			assert.match(error.message, /a\.deb failed \(TimeoutError\)/);
			assert.strictEqual(calls, MAX_ATTEMPTS);
		});

		it('does not retry a 404', async () => {
			const { error, calls, sleeps } = await runDownload([statusResponse(404), okResponse()]);
			assert.match(error.message, /a\.deb failed with HTTP 404/);
			assert.strictEqual(calls.length, 1);
			assert.deepStrictEqual(sleeps, []);
		});

		it('gives up after the last attempt with a clear error', async () => {
			const { error, calls, sleeps } = await runDownload(Array(MAX_ATTEMPTS + 1).fill(statusResponse(503)));
			assert.match(error.message, /a\.deb failed with HTTP 503/);
			assert.strictEqual(calls.length, MAX_ATTEMPTS);
			assert.deepStrictEqual(sleeps, RETRY_DELAYS_MS);
		});

		it('does not retry a checksum mismatch', async () => {
			const { error, calls, sleeps } = await runDownload([okResponse(), okResponse()], '0'.repeat(64));
			assert.match(error.message, /checksum mismatch for a\.deb/);
			assert.strictEqual(calls.length, 1);
			assert.deepStrictEqual(sleeps, []);
		});
	});

	it('points the snap environment at the bundled directories', () => {
		const environment = packageJson.build.snap.environment;
		assert.strictEqual(environment.SPA_PLUGIN_DIR, `$SNAP/${BUNDLE_DIR}/spa-0.2`);
		assert.strictEqual(environment.PIPEWIRE_MODULE_DIR, `$SNAP/${BUNDLE_DIR}/modules`);
		assert.strictEqual(environment.PIPEWIRE_CONFIG_DIR, `$SNAP/${BUNDLE_DIR}/conf`);
	});
});
