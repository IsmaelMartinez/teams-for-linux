'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert');
const { spawnSync } = require('node:child_process');
const {
	mkdirSync,
	mkdtempSync,
	lstatSync,
	readFileSync,
	rmSync,
	writeFileSync,
} = require('node:fs');
const { tmpdir } = require('node:os');
const { join, relative, resolve, sep } = require('node:path');
const { Arch } = require('builder-util');

const {
	patchScript,
	patchSnapDesktopLauncher,
	BUNDLED_TEMPLATE_SCRIPT,
	ORIGINAL_BLOCK,
	PATCHED_BLOCK,
	PATCH_MARKER,
	ORIGINAL_FONTCONFIG_BLOCK,
	PATCHED_FONTCONFIG_BLOCK,
	FONTCONFIG_PATCH_MARKER,
	ORIGINAL_IBUS_BLOCK,
	PATCHED_IBUS_BLOCK,
	IBUS_PATCH_MARKER,
} = require('../../scripts/patchSnapDesktopLauncher');

// Regression guard for #2946 and #3092. electron-builder's core22 snap launcher runs
// desktop-common.sh with:
// 1. An unguarded `rmdir`, which crashes if the XDG dir is non-empty (#2946).
// 2. An unisolated fontconfig cache, which causes square fonts on modern distros (#3092).
// scripts/patchSnapDesktopLauncher.js fixes both at build time.

// A build may already have patched the copy in node_modules, so restore the
// pristine blocks first. String replace, first occurrence only, no regex.
function unpatchedSource() {
	let source = readFileSync(BUNDLED_TEMPLATE_SCRIPT, 'utf8');
	if (source.includes(PATCH_MARKER)) {
		source = source.replace(PATCHED_BLOCK, ORIGINAL_BLOCK);
	}
	if (source.includes(FONTCONFIG_PATCH_MARKER)) {
		source = source.replace(PATCHED_FONTCONFIG_BLOCK, ORIGINAL_FONTCONFIG_BLOCK);
	}
	if (source.includes(IBUS_PATCH_MARKER)) {
		source = source.replace(PATCHED_IBUS_BLOCK, ORIGINAL_IBUS_BLOCK);
	}
	return source;
}

function makeTempDir() {
	return mkdtempSync(join(tmpdir(), 'snap-launcher-'));
}

function writeScript(dir, source) {
	const file = join(dir, 'desktop-common.sh');
	writeFileSync(file, source, { mode: 0o755 });
	return file;
}

// The launcher calls `realpath --relative-to`, which is GNU-only. Shim it with
// node so the fragment behaves identically on every developer machine and in CI.
function writeRealpathShim(dir) {
	const binDir = join(dir, 'bin');
	mkdirSync(binDir);
	const shim = [
		'#!/bin/sh',
		'exec node -e \'const p=require("path");const a=process.argv.slice(1);' +
			'let rel=null;const paths=[];' +
			'for(const x of a){if(x.startsWith("--relative-to="))rel=x.slice(14);else paths.push(x);}' +
			'const t=p.resolve(paths[0]);console.log(rel?p.relative(p.resolve(rel),t):t);\' "$@"',
		'',
	].join('\n');
	writeFileSync(join(binDir, 'realpath'), shim, { mode: 0o755 });
	return binDir;
}

// Slice the whole "Create links for user-dirs.dirs" section out of the launcher
// with two literal lookups, then run it exactly as the snap does: bash -e.
function extractXdgLinksBlock(source) {
	const start = source.indexOf('# Create links for user-dirs.dirs');
	assert.ok(start >= 0, 'launcher no longer has the user-dirs section');
	const end = source.indexOf('\n# If detect wayland server socket', start);
	assert.ok(end > start, 'launcher no longer has the wayland section after it');
	return source.slice(start, end);
}

/**
 * Runs the XDG-links block under `bash -e` against a throwaway home.
 *
 * @param {object} options
 * @param {string} options.scriptPath desktop-common.sh to take the block from.
 * @param {"inside"|"escape"} options.placement where the XDG user dir lives.
 * @param {boolean} options.emptyXdgDir leave the XDG dir empty (rmdir succeeds).
 */
function runXdgLinksBlock({ scriptPath, placement, emptyXdgDir = false }) {
	const root = makeTempDir();
	try {
		// `[ -e "$REALHOME/$b" ]` climbs three levels past the common ancestor,
		// because $b is relative to the snap home three directories deeper. Pad
		// the fake filesystem so that overshoot stays inside the temp root
		// instead of reaching into the real one (on a shallow /tmp it lands on
		// /mnt).
		const fsRoot = join(root, 'pad-1', 'pad-2', 'pad-3', 'fs');
		const realHome = join(fsRoot, 'home', 'user');
		const snapHome = join(realHome, 'snap', 'teams-for-linux', '2396');
		mkdirSync(snapHome, { recursive: true });

		const xdgDir =
			placement === 'escape'
				? join(fsRoot, 'mnt', 'hdd', 'documents')
				: join(snapHome, 'Documents');
		mkdirSync(xdgDir, { recursive: true });
		if (!emptyXdgDir) {
			writeFileSync(join(xdgDir, 'keepme'), 'x');
		}

		if (placement === 'escape') {
			// Create what the overshooting test resolves to, so the guard passes
			// and we reproduce the reporter's trace (theirs clamped at /).
			const decoy = resolve(realHome, relative(snapHome, xdgDir));
			assert.ok(decoy.startsWith(root + sep), `decoy ${decoy} escaped the sandbox`);
			mkdirSync(decoy, { recursive: true });
		} else {
			mkdirSync(join(realHome, 'Documents'), { recursive: true });
		}

		const fragment = join(root, 'fragment.sh');
		writeFileSync(
			fragment,
			[
				'#!/bin/bash -e',
				`HOME="${snapHome}"`,
				`REALHOME="${realHome}"`,
				'needs_xdg_links=true',
				`XDG_SPECIAL_DIRS_PATHS=("${xdgDir}")`,
				'XDG_SPECIAL_DIRS=(XDG_DOCUMENTS_DIR)',
				`XDG_SPECIAL_DIRS_INITIAL_PATHS=("${xdgDir}")`,
				extractXdgLinksBlock(readFileSync(scriptPath, 'utf8')),
				'echo REACHED_END',
				'',
			].join('\n'),
			{ mode: 0o755 },
		);

		// -e explicitly: `bash <file>` ignores the shebang's flags, and `set -e`
		// is the whole point of the reproduction.
		const result = spawnSync('bash', ['-e', fragment], {
			encoding: 'utf8',
			env: { ...process.env, PATH: `${writeRealpathShim(root)}:${process.env.PATH}` },
		});
		return {
			status: result.status,
			output: `${result.stdout}${result.stderr}`,
			xdgDirIsRealDirectory: lstatSync(xdgDir, { throwIfNoEntry: false })?.isDirectory() === true,
		};
	} finally {
		rmSync(root, { recursive: true, force: true });
	}
}

// Slice the make_user_fontconfig definition through the update block
function extractFontconfigBlock(source) {
	const start = source.indexOf('function make_user_fontconfig');
	assert.ok(start >= 0, 'launcher no longer has make_user_fontconfig');
	const end = source.indexOf('\n# Build mime.cache', start);
	assert.ok(end > start, 'launcher no longer has the mime.cache section after it');
	return source.slice(start, end);
}

/**
 * Runs the fontconfig initialization block under `bash -e` against a throwaway home.
 *
 * @param {object} options
 * @param {string} options.scriptPath desktop-common.sh to take the block from.
 * @param {boolean} options.needUpdate value for SNAP_DESKTOP_COMPONENTS_NEED_UPDATE.
 */
function runFontconfigBlock({ scriptPath, needUpdate }) {
	const root = makeTempDir();
	try {
		const realHome = join(root, 'home', 'user');
		const snapUserCommon = join(realHome, 'snap', 'teams-for-linux', 'common');
		const snapUserData = join(realHome, 'snap', 'teams-for-linux', '2609');
		const xdgDataHome = join(snapUserData, '.local', 'share');
		const xdgConfigHome = join(snapUserData, '.config');
		const xdgCacheHome = join(snapUserCommon, '.cache');
		const snapCacheFontconfig = join(xdgCacheHome, 'fontconfig');
		const hostCacheFontconfig = join(realHome, '.cache', 'fontconfig');
		const snapThemes = join(root, 'snap', 'data-dir', 'themes');

		mkdirSync(snapCacheFontconfig, { recursive: true });
		mkdirSync(hostCacheFontconfig, { recursive: true });
		mkdirSync(snapThemes, { recursive: true });
		mkdirSync(xdgDataHome, { recursive: true });
		mkdirSync(xdgConfigHome, { recursive: true });

		writeFileSync(join(snapCacheFontconfig, 'stale.cache-7'), 'stale snap cache');
		writeFileSync(join(hostCacheFontconfig, 'host.cache-11'), 'host cache data');

		const fragment = join(root, 'fragment.sh');
		writeFileSync(
			fragment,
			[
				'#!/bin/bash -e',
				`REALHOME="${realHome}"`,
				`XDG_DATA_HOME="${xdgDataHome}"`,
				`XDG_CONFIG_HOME="${xdgConfigHome}"`,
				`XDG_CACHE_HOME="${xdgCacheHome}"`,
				`SNAP_USER_DATA="${snapUserData}"`,
				`SNAP="${join(root, 'snap')}"`,
				`SNAP_DESKTOP_COMPONENTS_NEED_UPDATE="${needUpdate}"`,
				'data_dirs_array=()',
				extractFontconfigBlock(readFileSync(scriptPath, 'utf8')),
				'echo REACHED_END',
				'',
			].join('\n'),
			{ mode: 0o755 },
		);

		const result = spawnSync('bash', ['-e', fragment], { encoding: 'utf8' });
		assert.strictEqual(result.status, 0, `fragment failed with: ${result.stderr}`);

		const fontConfPath = join(xdgConfigHome, 'fontconfig', 'fonts.conf');
		const generatedFontsConf = lstatSync(fontConfPath, { throwIfNoEntry: false })
			? readFileSync(fontConfPath, 'utf8')
			: null;

		return {
			snapCacheExists: lstatSync(snapCacheFontconfig, { throwIfNoEntry: false }) !== undefined,
			hostCacheExists: lstatSync(join(hostCacheFontconfig, 'host.cache-11'), { throwIfNoEntry: false }) !== undefined,
			generatedFontsConf,
		};
	} finally {
		rmSync(root, { recursive: true, force: true });
	}
}

describe('snap desktop launcher patch (#2946)', () => {
	it('electron-builder still ships the unguarded rmdir block the patch targets', () => {
		assert.ok(
			unpatchedSource().includes(ORIGINAL_BLOCK),
			'the launcher changed upstream — re-check the #2946 workaround',
		);
	});

	it('adds the || true guard and the escaping-path skip', async () => {
		const dir = makeTempDir();
		try {
			const file = writeScript(dir, unpatchedSource());
			assert.strictEqual(await patchScript(file), true);

			const patched = readFileSync(file, 'utf8');
			assert.ok(patched.includes('rmdir "$HOME/$b" 2> /dev/null || true'));
			assert.ok(patched.includes('if [ "$b" = ".." ] || [ "${b#../}" != "$b" ]; then'));
		} finally {
			rmSync(dir, { recursive: true, force: true });
		}
	});

	it('is idempotent', async () => {
		const dir = makeTempDir();
		try {
			const file = writeScript(dir, unpatchedSource());
			await patchScript(file);
			const afterFirst = readFileSync(file, 'utf8');

			assert.strictEqual(await patchScript(file), false);
			assert.strictEqual(readFileSync(file, 'utf8'), afterFirst);
		} finally {
			rmSync(dir, { recursive: true, force: true });
		}
	});

	it('throws instead of silently doing nothing when the block is missing', async () => {
		const dir = makeTempDir();
		try {
			const file = writeScript(dir, '#!/bin/bash -e\necho nothing to patch here\n');
			await assert.rejects(() => patchScript(file), /expected rmdir block was not found/);
		} finally {
			rmSync(dir, { recursive: true, force: true });
		}
	});

	it('unpatched: a failing rmdir kills the launcher with status 1 and no output', () => {
		const dir = makeTempDir();
		try {
			const file = writeScript(dir, unpatchedSource());
			const run = runXdgLinksBlock({ scriptPath: file, placement: 'inside' });
			assert.strictEqual(run.status, 1);
			assert.strictEqual(run.output, '');
		} finally {
			rmSync(dir, { recursive: true, force: true });
		}
	});

	it('patched: a failing rmdir no longer stops the launcher', async () => {
		const dir = makeTempDir();
		try {
			const file = writeScript(dir, unpatchedSource());
			await patchScript(file);

			for (const placement of ['inside', 'escape']) {
				const run = runXdgLinksBlock({ scriptPath: file, placement });
				assert.strictEqual(run.status, 0, `${placement} exited ${run.status}`);
				assert.match(run.output, /REACHED_END/);
			}
		} finally {
			rmSync(dir, { recursive: true, force: true });
		}
	});

	// arm64 takes the no-template path: it must patch the bundled script and
	// never reach for the downloaded snap template, which would need the network.
	// electronGet is required lazily inside patchDownloadedTemplate, so its
	// absence from the module cache proves that branch was skipped.
	it('arm64 patches only the bundled launcher, never the downloaded template', async () => {
		const electronGet = require.resolve('app-builder-lib/out/util/electronGet');
		const original = readFileSync(BUNDLED_TEMPLATE_SCRIPT, 'utf8');
		delete require.cache[electronGet];
		try {
			await patchSnapDesktopLauncher(Arch.arm64);

			assert.ok(
				!(electronGet in require.cache),
				'arm64 must not load the downloaded-template code path',
			);
			assert.ok(readFileSync(BUNDLED_TEMPLATE_SCRIPT, 'utf8').includes(PATCH_MARKER));
			assert.ok(readFileSync(BUNDLED_TEMPLATE_SCRIPT, 'utf8').includes(FONTCONFIG_PATCH_MARKER));
		} finally {
			writeFileSync(BUNDLED_TEMPLATE_SCRIPT, original, { mode: 0o755 });
		}
	});

	it('patched: an empty XDG dir outside the snap home is left alone', async () => {
		const dir = makeTempDir();
		try {
			const file = writeScript(dir, unpatchedSource());

			const before = runXdgLinksBlock({
				scriptPath: file,
				placement: 'escape',
				emptyXdgDir: true,
			});
			assert.strictEqual(before.xdgDirIsRealDirectory, false, 'expected the unguarded script to replace it');

			await patchScript(file);
			const after = runXdgLinksBlock({ scriptPath: file, placement: 'escape', emptyXdgDir: true });
			assert.strictEqual(after.xdgDirIsRealDirectory, true);
		} finally {
			rmSync(dir, { recursive: true, force: true });
		}
	});

	it('patched: make_user_fontconfig isolates font cache and clears stale cache on update (#3092)', async () => {
		const dir = makeTempDir();
		try {
			const file = writeScript(dir, unpatchedSource());
			const initialContent = readFileSync(file, 'utf8');

			assert.ok(
				initialContent.includes('echo "  <cachedir>$REALHOME/.cache/fontconfig</cachedir>"'),
				'unpatched script must contain host fontconfig cachedir reference',
			);

			const unpatchedRun = runFontconfigBlock({ scriptPath: file, needUpdate: true });
			assert.strictEqual(unpatchedRun.snapCacheExists, true, 'unpatched launcher does not clear snap cache');
			assert.strictEqual(unpatchedRun.hostCacheExists, true);
			assert.ok(
				unpatchedRun.generatedFontsConf?.includes('/.cache/fontconfig</cachedir>'),
				'unpatched fonts.conf includes host cache',
			);

			const modified = await patchScript(file);
			assert.strictEqual(modified, true);

			const patchedContent = readFileSync(file, 'utf8');
			assert.ok(patchedContent.includes(FONTCONFIG_PATCH_MARKER));
			assert.ok(!patchedContent.includes('echo "  <cachedir>$REALHOME/.cache/fontconfig</cachedir>"'));
			assert.ok(patchedContent.includes("echo '  <cachedir prefix=\"xdg\">fontconfig</cachedir>'"));
			assert.ok(patchedContent.includes('rm -rf "$XDG_CACHE_HOME/fontconfig"'));

			const updateRun = runFontconfigBlock({ scriptPath: file, needUpdate: true });
			assert.strictEqual(updateRun.snapCacheExists, false, 'update must purge stale snap font cache');
			assert.strictEqual(updateRun.hostCacheExists, true, 'host cache must remain untouched');
			assert.ok(
				!updateRun.generatedFontsConf?.includes('/.cache/fontconfig</cachedir>'),
				'patched fonts.conf must not reference host cache',
			);
			assert.ok(
				updateRun.generatedFontsConf?.includes('<cachedir prefix="xdg">fontconfig</cachedir>'),
				'patched fonts.conf must include isolated xdg cache',
			);

			const normalRun = runFontconfigBlock({ scriptPath: file, needUpdate: false });
			assert.strictEqual(normalRun.snapCacheExists, true, 'normal launch must preserve valid snap font cache');
			assert.strictEqual(normalRun.hostCacheExists, true, 'host cache must remain untouched');

			const secondRun = await patchScript(file);
			assert.strictEqual(secondRun, false);
			assert.strictEqual(readFileSync(file, 'utf8'), patchedContent);
		} finally {
			rmSync(dir, { recursive: true, force: true });
		}
	});
});

// The machine id the launcher reads, in ibus's order, or null when the test
// machine has none (then the end-to-end cases cannot name the file and skip).
function hostMachineId() {
	for (const file of ['/var/lib/dbus/machine-id', '/etc/machine-id']) {
		try {
			const id = readFileSync(file, 'utf8').trim();
			if (id) return id;
		} catch {
			// try the next one
		}
	}
	return null;
}

// From the ibus comment to the line before `export SNAP_DESKTOP_WAYLAND_AVAILABLE`.
function extractIbusBlock(source) {
	const start = source.indexOf('# create symbolic link to ibus socket path');
	const end = source.indexOf('export SNAP_DESKTOP_WAYLAND_AVAILABLE', start);
	assert.ok(start >= 0 && end > start, 'ibus block not found in launcher');
	return source.slice(start, end);
}

/**
 * Runs the ibus block under `bash -e` against a throwaway home and reports the
 * IBUS_ADDRESS a child process of the launcher would see.
 *
 * @param {object} options
 * @param {string} options.scriptPath desktop-common.sh to take the block from.
 * @param {string|undefined} options.waylandDisplay WAYLAND_DISPLAY, unset when undefined.
 * @param {string|undefined} options.presetAddress IBUS_ADDRESS already in the environment.
 * @param {Record<string,string>} options.busFiles file name suffix (after "<machine-id>-") to content.
 */
function runIbusBlock({ scriptPath, waylandDisplay, presetAddress, busFiles = {} }) {
	const root = makeTempDir();
	try {
		const realHome = join(root, 'home', 'user');
		const busDir = join(realHome, '.config', 'ibus', 'bus');
		const xdgConfigHome = join(realHome, 'snap', 'teams-for-linux', '2895', '.config');
		mkdirSync(busDir, { recursive: true });
		mkdirSync(xdgConfigHome, { recursive: true });
		const machineId = hostMachineId();
		for (const [suffix, content] of Object.entries(busFiles)) {
			writeFileSync(join(busDir, `${machineId}-${suffix}`), content);
		}

		const fragment = join(root, 'fragment.sh');
		writeFileSync(
			fragment,
			[
				'#!/bin/bash -e',
				`REALHOME="${realHome}"`,
				`XDG_CONFIG_HOME="${xdgConfigHome}"`,
				extractIbusBlock(readFileSync(scriptPath, 'utf8')),
				'bash -c \'echo "ADDRESS=${IBUS_ADDRESS-<unset>}"\'',
				'',
			].join('\n'),
			{ mode: 0o755 },
		);

		const env = { PATH: process.env.PATH };
		if (waylandDisplay !== undefined) env.WAYLAND_DISPLAY = waylandDisplay;
		if (presetAddress !== undefined) env.IBUS_ADDRESS = presetAddress;
		const result = spawnSync('bash', ['-e', fragment], { encoding: 'utf8', env });
		assert.strictEqual(result.status, 0, `fragment failed with: ${result.stderr}`);
		const line = result.stdout.split('\n').find((one) => one.startsWith('ADDRESS='));
		return line.slice('ADDRESS='.length);
	} finally {
		rmSync(root, { recursive: true, force: true });
	}
}

describe('snap desktop launcher patch (#3321)', () => {
	const WAYLAND_ADDRESS = 'unix:path=/home/user/.cache/ibus/dbus-live,guid=live';
	const STALE_X_FILE = 'IBUS_ADDRESS=unix:path=/home/user/.cache/ibus/dbus-gone,guid=gone\nIBUS_DAEMON_PID=1\n';
	const WAYLAND_FILE = `# comment\nIBUS_ADDRESS=${WAYLAND_ADDRESS}\nIBUS_DAEMON_PID=2\n`;
	const needsMachineId = { skip: hostMachineId() ? false : 'no machine id on this host' };

	it('electron-builder still ships the ibus symlink line the patch follows, exactly once', () => {
		const source = unpatchedSource();
		const at = source.indexOf(ORIGINAL_IBUS_BLOCK);
		assert.ok(at >= 0, 'the launcher changed upstream — re-check the #3321 workaround');
		assert.ok(!source.includes(ORIGINAL_IBUS_BLOCK, at + 1));
	});

	it('adds the block after the symlink and is idempotent', async () => {
		const dir = makeTempDir();
		try {
			const file = writeScript(dir, unpatchedSource());
			assert.strictEqual(await patchScript(file), true);
			const patched = readFileSync(file, 'utf8');
			assert.ok(patched.includes(PATCHED_IBUS_BLOCK));
			assert.strictEqual(await patchScript(file), false);
			assert.strictEqual(readFileSync(file, 'utf8'), patched);
		} finally {
			rmSync(dir, { recursive: true, force: true });
		}
	});

	it('throws when the ibus symlink line is missing', async () => {
		const dir = makeTempDir();
		try {
			const file = writeScript(
				dir,
				unpatchedSource().replace(ORIGINAL_IBUS_BLOCK, 'echo no ibus here'),
			);
			await assert.rejects(() => patchScript(file), /#3321/);
		} finally {
			rmSync(dir, { recursive: true, force: true });
		}
	});

	it('patched: on Wayland, passes on the Wayland file address over a stale X file', needsMachineId, async () => {
		const dir = makeTempDir();
		try {
			const file = writeScript(dir, unpatchedSource());
			const busFiles = { 'unix-0': STALE_X_FILE, 'unix-wayland-0': WAYLAND_FILE };
			assert.strictEqual(
				runIbusBlock({ scriptPath: file, waylandDisplay: 'wayland-0', busFiles }),
				'<unset>',
				'unpatched launcher leaves ibus to read the stale X file',
			);
			await patchScript(file);
			assert.strictEqual(
				runIbusBlock({ scriptPath: file, waylandDisplay: 'wayland-0', busFiles }),
				WAYLAND_ADDRESS,
			);
		} finally {
			rmSync(dir, { recursive: true, force: true });
		}
	});

	it('patched: leaves things alone on X11, with a user address, a missing file or an odd display', needsMachineId, async () => {
		const dir = makeTempDir();
		try {
			const file = writeScript(dir, unpatchedSource());
			await patchScript(file);
			const busFiles = { 'unix-wayland-0': WAYLAND_FILE };
			assert.strictEqual(runIbusBlock({ scriptPath: file, waylandDisplay: undefined, busFiles }), '<unset>');
			assert.strictEqual(
				runIbusBlock({ scriptPath: file, waylandDisplay: 'wayland-0', presetAddress: 'unix:path=/mine', busFiles }),
				'unix:path=/mine',
			);
			assert.strictEqual(runIbusBlock({ scriptPath: file, waylandDisplay: 'wayland-1', busFiles }), '<unset>');
			assert.strictEqual(runIbusBlock({ scriptPath: file, waylandDisplay: '../wayland-0', busFiles }), '<unset>');
			assert.strictEqual(
				runIbusBlock({ scriptPath: file, waylandDisplay: 'wayland-0', busFiles: { 'unix-wayland-0': 'no address here\n' } }),
				'<unset>',
			);
		} finally {
			rmSync(dir, { recursive: true, force: true });
		}
	});
});
