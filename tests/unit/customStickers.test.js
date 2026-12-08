'use strict';

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');

// Stub the electron module before requiring the SUT — unit tests run in plain
// Node, so ipcMain/etc. are not available unless mocked.
const electronPath = require.resolve('electron');
require.cache[electronPath] = {
  id: electronPath,
  filename: electronPath,
  loaded: true,
  exports: { ipcMain: { handle: () => {} } },
};
const CustomStickers = require('../../app/customStickers/index.js');

// 1x1 transparent PNG (minimal valid PNG bytes).
const PNG_BYTES = Buffer.from(
  '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c489' +
  '0000000a49444154789c6300010000000500010d0a2db40000000049454e44ae426082',
  'hex',
);

function makeApp(userDataPath) {
  return { getPath: () => userDataPath };
}

function fakeResponse({ ok = true, status = 200, headers = {}, body = PNG_BYTES }) {
  const cancelled = { value: false };
  return {
    ok,
    status,
    headers: { get: (key) => headers[key.toLowerCase()] ?? null },
    body: { cancel: async () => { cancelled.value = true; } },
    cancelled,
    arrayBuffer: async () =>
      body.buffer.slice(body.byteOffset, body.byteOffset + body.byteLength),
  };
}

function stubFetch({ ok = true, status = 200, contentType = 'image/png', body = PNG_BYTES, contentLength }) {
  globalThis.fetch = async () =>
    fakeResponse({
      ok,
      status,
      body,
      headers: {
        'content-type': contentType,
        'content-length': String(contentLength ?? body.length),
      },
    });
}

// Serves the given responses in order and records each requested URL and the
// redirect mode it was requested with.
function stubFetchSequence(responses) {
  const calls = [];
  globalThis.fetch = async (url, options) => {
    calls.push({ url, redirect: options.redirect });
    return responses[calls.length - 1];
  };
  return calls;
}

function redirectTo(location, status = 302) {
  return fakeResponse({
    ok: false,
    status,
    headers: location === undefined ? {} : { location },
  });
}

function pngResponse() {
  return fakeResponse({
    headers: { 'content-type': 'image/png', 'content-length': String(PNG_BYTES.length) },
  });
}

describe('CustomStickers handleGetStickerList', () => {
  let tmpRoot;
  let stickerFolder;
  let module;

  before(() => {
    tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'tfl-customstickers-'));
    stickerFolder = path.join(tmpRoot, 'stickers');
    fs.mkdirSync(stickerFolder);

    // Top-level stickers
    fs.writeFileSync(path.join(stickerFolder, 'top.png'), PNG_BYTES);
    fs.writeFileSync(path.join(stickerFolder, 'cover.webp'), PNG_BYTES);
    // Top-level non-image file (must be ignored)
    fs.writeFileSync(path.join(stickerFolder, 'README.txt'), 'ignore me');

    // Subfolder one — simulated Telegram pack
    const packA = path.join(stickerFolder, 'pack-a');
    fs.mkdirSync(packA);
    fs.writeFileSync(path.join(packA, 'a1.png'), PNG_BYTES);
    fs.writeFileSync(path.join(packA, 'a2.png'), PNG_BYTES);

    // Subfolder two — simulated AI subfolder with a webp
    const aiFolder = path.join(stickerFolder, 'ai');
    fs.mkdirSync(aiFolder);
    fs.writeFileSync(path.join(aiFolder, 'gen-1.webp'), PNG_BYTES);

    // Nested deeper level — must NOT be scanned
    const deeper = path.join(packA, 'deeper');
    fs.mkdirSync(deeper);
    fs.writeFileSync(path.join(deeper, 'hidden.png'), PNG_BYTES);

    const config = {
      customStickers: {
        enabled: true,
        folder: stickerFolder,
        formats: ['png', 'jpg', 'jpeg', 'gif', 'webp'],
      },
    };
    module = new CustomStickers(makeApp(tmpRoot), config);
    module.initialize();
  });

  after(() => {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  });

  it('returns stickers from the top level with subfolder=""', () => {
    const result = module.handleGetStickerList();
    const topLevel = result.stickers.filter((s) => s.subfolder === '');
    const names = topLevel.map((s) => s.name).sort();
    assert.deepStrictEqual(names, ['cover.webp', 'top.png']);
  });

  it('recurses exactly one level into subdirectories', () => {
    const result = module.handleGetStickerList();
    const packA = result.stickers.filter((s) => s.subfolder === 'pack-a');
    const ai = result.stickers.filter((s) => s.subfolder === 'ai');
    assert.deepStrictEqual(packA.map((s) => s.name).sort(), ['a1.png', 'a2.png']);
    assert.deepStrictEqual(ai.map((s) => s.name), ['gen-1.webp']);
  });

  it('does not recurse beyond one level', () => {
    const result = module.handleGetStickerList();
    const hidden = result.stickers.find((s) => s.name === 'hidden.png');
    assert.strictEqual(hidden, undefined, 'depth-2 stickers must not appear');
  });

  it('ignores non-image files', () => {
    const result = module.handleGetStickerList();
    const txt = result.stickers.find((s) => s.name === 'README.txt');
    assert.strictEqual(txt, undefined);
  });

  it('produces data URLs that match the file extension mime type', () => {
    const result = module.handleGetStickerList();
    const png = result.stickers.find((s) => s.name === 'top.png');
    const webp = result.stickers.find((s) => s.name === 'cover.webp');
    assert.ok(png.dataUrl.startsWith('data:image/png;base64,'));
    assert.ok(webp.dataUrl.startsWith('data:image/webp;base64,'));
    assert.strictEqual(png.mimeType, 'image/png');
    assert.strictEqual(webp.mimeType, 'image/webp');
  });
});

describe('CustomStickers getAllowedFormats fallback', () => {
  it('returns the default set including webp when formats is missing', () => {
    const module = new CustomStickers(makeApp('/tmp'), {
      customStickers: { enabled: true },
    });
    assert.deepStrictEqual(
      module.getAllowedFormats(),
      ['png', 'jpg', 'jpeg', 'gif', 'webp'],
    );
  });
});

describe('CustomStickers.deriveSlug', () => {
  it('extracts the last path segment without extension', () => {
    assert.strictEqual(
      CustomStickers.deriveSlug('https://example.com/path/to/Cat-Smile.PNG'),
      'cat-smile',
    );
  });
  it('falls back to hostname when path is empty', () => {
    // The trailing `.com` is stripped as an extension; the remaining
    // hostname is sanitised. We accept this for the degenerate case.
    assert.strictEqual(
      CustomStickers.deriveSlug('https://stickers.example.com/'),
      'stickers-example',
    );
  });
  it('caps slug length to 48 characters', () => {
    const long = 'a'.repeat(120);
    const slug = CustomStickers.deriveSlug(`https://example.com/${long}.png`);
    assert.ok(slug.length <= 48);
  });
  it('returns a safe default for unparseable URLs', () => {
    assert.strictEqual(CustomStickers.deriveSlug('not a url at all'), 'sticker');
  });
  it('strips non-alphanumeric runs', () => {
    assert.strictEqual(
      CustomStickers.deriveSlug('https://example.com/hello%20world!!.gif'),
      'hello-20world',
    );
  });
});

describe('CustomStickers handleImportStickerUrl', () => {
  let tmpRoot;
  let stickerFolder;
  let module;
  let originalFetch;

  before(() => {
    tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'tfl-urlimport-'));
    stickerFolder = path.join(tmpRoot, 'stickers');
    fs.mkdirSync(stickerFolder);

    const config = {
      customStickers: {
        enabled: true,
        folder: stickerFolder,
        formats: ['png', 'jpg', 'jpeg', 'gif', 'webp'],
        urlImport: {
          enabled: true,
          allowedContentTypes: [
            'image/png',
            'image/jpeg',
            'image/gif',
            'image/webp',
          ],
          maxBytes: 1024,
        },
      },
    };
    module = new CustomStickers(makeApp(tmpRoot), config);
    module.initialize();
    originalFetch = globalThis.fetch;
  });

  after(() => {
    globalThis.fetch = originalFetch;
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  });

  it('rejects non-HTTPS URLs', async () => {
    const result = await module.handleImportStickerUrl('http://example.com/cat.png');
    assert.strictEqual(result.success, false);
    assert.match(result.error, /HTTPS/);
  });

  it('rejects unparseable URLs', async () => {
    const result = await module.handleImportStickerUrl('not a url');
    assert.strictEqual(result.success, false);
    assert.match(result.error, /Invalid URL/);
  });

  it('rejects when the response content-type is not on the allowlist', async () => {
    stubFetch({ contentType: 'text/html' });
    const result = await module.handleImportStickerUrl('https://example.com/page.html');
    assert.strictEqual(result.success, false);
    assert.match(result.error, /content-type/);
  });

  it('rejects when declared content-length exceeds the cap', async () => {
    stubFetch({ contentLength: 99999 });
    const result = await module.handleImportStickerUrl('https://example.com/big.png');
    assert.strictEqual(result.success, false);
    assert.match(result.error, /too large/);
  });

  it('writes the file and returns the filename on a happy-path import', async () => {
    stubFetch({});
    const result = await module.handleImportStickerUrl('https://example.com/path/cute.png');
    assert.strictEqual(result.success, true);
    assert.match(result.filename, /^cute-[0-9a-f]{8}\.png$/);
    const written = fs.readFileSync(path.join(stickerFolder, result.filename));
    assert.deepStrictEqual(Uint8Array.from(written), Uint8Array.from(PNG_BYTES));
  });

  it('rejects a body that does not match its declared image type', async () => {
    const script = Buffer.from('require("child_process").exec("id")');
    stubFetch({ body: script });
    const result = await module.handleImportStickerUrl('https://example.com/payload.png');
    assert.strictEqual(result.success, false);
    assert.match(result.error, /not a valid image\/png/);
    const planted = fs.readdirSync(stickerFolder).filter((f) => f.startsWith('payload-'));
    assert.deepStrictEqual(planted, []);
  });

  it('rejects a real PNG served as another image type', async () => {
    stubFetch({ contentType: 'image/gif' });
    const result = await module.handleImportStickerUrl('https://example.com/mislabelled.gif');
    assert.strictEqual(result.success, false);
    assert.match(result.error, /not a valid image\/gif/);
  });

  it('follows an https to https redirect and imports the final response', async () => {
    const hop = redirectTo('https://cdn.example.com/real.png', 301);
    const calls = stubFetchSequence([hop, pngResponse()]);
    const result = await module.handleImportStickerUrl('https://example.com/short');
    assert.strictEqual(result.success, true);
    assert.deepStrictEqual(calls, [
      { url: 'https://example.com/short', redirect: 'manual' },
      { url: 'https://cdn.example.com/real.png', redirect: 'manual' },
    ]);
    assert.strictEqual(hop.cancelled.value, true);
  });

  it('refuses an https to http redirect without requesting the target', async () => {
    const calls = stubFetchSequence([redirectTo('http://127.0.0.1:8080/final.png'), pngResponse()]);
    const result = await module.handleImportStickerUrl('https://example.com/short');
    assert.strictEqual(result.success, false);
    assert.match(result.error, /non-HTTPS/);
    assert.strictEqual(calls.length, 1);
  });

  it('refuses a chain longer than the redirect limit', async () => {
    const calls = stubFetchSequence(
      Array.from({ length: 10 }, (_, i) => redirectTo(`https://example.com/hop${i + 1}`)),
    );
    const result = await module.handleImportStickerUrl('https://example.com/start');
    assert.strictEqual(result.success, false);
    assert.match(result.error, /Too many redirects/);
    assert.strictEqual(calls.length, 6);
  });

  it('follows a chain exactly at the redirect limit', async () => {
    const hops = Array.from({ length: 5 }, (_, i) => redirectTo(`https://example.com/hop${i + 1}`));
    stubFetchSequence([...hops, pngResponse()]);
    const result = await module.handleImportStickerUrl('https://example.com/start');
    assert.strictEqual(result.success, true);
  });

  it('resolves a relative Location against the URL that returned it', async () => {
    const calls = stubFetchSequence([redirectTo('/images/final.png'), pngResponse()]);
    const result = await module.handleImportStickerUrl('https://example.com/a/short');
    assert.strictEqual(result.success, true);
    assert.strictEqual(calls[1].url, 'https://example.com/images/final.png');
  });

  it('refuses a redirect with a missing Location header', async () => {
    stubFetchSequence([redirectTo(undefined)]);
    const result = await module.handleImportStickerUrl('https://example.com/short');
    assert.strictEqual(result.success, false);
    assert.match(result.error, /Location/);
  });

  it('refuses a redirect whose Location cannot be parsed', async () => {
    stubFetchSequence([redirectTo('https://')]);
    const result = await module.handleImportStickerUrl('https://example.com/short');
    assert.strictEqual(result.success, false);
    assert.match(result.error, /invalid URL/);
  });

  it('respects the urlImport.enabled flag', async () => {
    const disabled = new CustomStickers(makeApp(tmpRoot), {
      customStickers: {
        enabled: true,
        folder: stickerFolder,
        urlImport: { enabled: false },
      },
    });
    const result = await disabled.handleImportStickerUrl('https://example.com/cat.png');
    assert.strictEqual(result.success, false);
    assert.match(result.error, /disabled/);
  });

  it('enforces the size cap on actual body bytes when content-length is spoofed', async () => {
    // 2 KiB body, with a small declared content-length to bypass the
    // header-level guard. The handler must still reject after reading.
    const oversized = Buffer.alloc(2048, 0x77);
    stubFetch({ body: oversized, contentLength: 100 });
    const result = await module.handleImportStickerUrl('https://example.com/sneaky.png');
    assert.strictEqual(result.success, false);
    assert.match(result.error, /too large/);
  });
});

describe('CustomStickers handleDeleteSticker', () => {
  let tmpRoot;
  let stickerFolder;
  let outsideFile;
  let module;

  before(() => {
    tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'tfl-delete-'));
    stickerFolder = path.join(tmpRoot, 'stickers');
    fs.mkdirSync(stickerFolder);
    fs.mkdirSync(path.join(stickerFolder, 'pack'));
    fs.writeFileSync(path.join(stickerFolder, 'top.png'), PNG_BYTES);
    fs.writeFileSync(path.join(stickerFolder, 'pack', 'p1.png'), PNG_BYTES);

    // A file outside the sticker folder; path-traversal attempts must not
    // reach this.
    outsideFile = path.join(tmpRoot, 'outside-secret.txt');
    fs.writeFileSync(outsideFile, 'do not delete');

    module = new CustomStickers(makeApp(tmpRoot), {
      customStickers: { enabled: true, folder: stickerFolder },
    });
    module.initialize();
  });

  after(() => {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  });

  it('deletes a top-level sticker by name', () => {
    fs.writeFileSync(path.join(stickerFolder, 'doomed.png'), PNG_BYTES);
    const result = module.handleDeleteSticker({ name: 'doomed.png', subfolder: '' });
    assert.strictEqual(result.success, true);
    assert.strictEqual(fs.existsSync(path.join(stickerFolder, 'doomed.png')), false);
  });

  it('deletes a sticker inside a subfolder', () => {
    fs.writeFileSync(path.join(stickerFolder, 'pack', 'doomed.png'), PNG_BYTES);
    const result = module.handleDeleteSticker({ name: 'doomed.png', subfolder: 'pack' });
    assert.strictEqual(result.success, true);
    assert.strictEqual(
      fs.existsSync(path.join(stickerFolder, 'pack', 'doomed.png')),
      false,
    );
  });

  it('rejects a name with a slash', () => {
    const result = module.handleDeleteSticker({ name: '../outside-secret.txt', subfolder: '' });
    assert.strictEqual(result.success, false);
    assert.match(result.error, /Invalid sticker name/);
    assert.strictEqual(fs.existsSync(outsideFile), true);
  });

  it('rejects a name that is ".."', () => {
    const result = module.handleDeleteSticker({ name: '..', subfolder: '' });
    assert.strictEqual(result.success, false);
    assert.match(result.error, /Invalid sticker name/);
  });

  it('rejects a subfolder with a slash', () => {
    const result = module.handleDeleteSticker({ name: 'p1.png', subfolder: 'pack/nested' });
    assert.strictEqual(result.success, false);
    assert.match(result.error, /Invalid subfolder/);
  });

  it('rejects a subfolder that is ".."', () => {
    const result = module.handleDeleteSticker({ name: 'p1.png', subfolder: '..' });
    assert.strictEqual(result.success, false);
    assert.match(result.error, /Invalid subfolder/);
    assert.strictEqual(fs.existsSync(outsideFile), true);
  });

  it('returns "Sticker not found" when the file is missing', () => {
    const result = module.handleDeleteSticker({ name: 'never-existed.png', subfolder: '' });
    assert.strictEqual(result.success, false);
    assert.match(result.error, /not found/);
  });

  it('returns "Sticker not found" when the subfolder does not exist', () => {
    const result = module.handleDeleteSticker({
      name: 'p1.png',
      subfolder: 'never-existed-pack',
    });
    assert.strictEqual(result.success, false);
    assert.match(result.error, /not found/);
  });

  it('rejects when custom stickers is disabled', () => {
    const disabled = new CustomStickers(makeApp(tmpRoot), {
      customStickers: { enabled: false, folder: stickerFolder },
    });
    const result = disabled.handleDeleteSticker({ name: 'top.png', subfolder: '' });
    assert.strictEqual(result.success, false);
    assert.match(result.error, /disabled/);
  });
});

describe('customStickers browser tool ignores synthetic events', () => {
  // No DOM in unit tests, so assert on the source text: every handler that
  // starts an import, sends a sticker or changes saved stickers must bail out
  // on untrusted events before doing anything else.
  const source = fs.readFileSync(
    path.join(__dirname, '../../app/browser/tools/customStickers.js'),
    'utf8',
  );

  const guarded = [
    ['toggle button click', /addNativeListener\(button, "click", \(event\) => \{\s*if \(!event\.isTrusted\) return;/],
    ['Import button click', /addNativeListener\(urlButton, "click", \(event\) => \{\s*if \(!event\.isTrusted\) return;/],
    ['URL input keydown', /addNativeListener\(urlInput, "keydown", \(event\) => \{\s*if \(!event\.isTrusted\) return;/],
    ['panel drop', /addNativeListener\(panel, "drop", \(event\) => \{\s*if \(!event\.isTrusted\) return;/],
    ['sticker cell click', /addNativeListener\(cell, "click", \(event\) => \{\s*if \(!event\.isTrusted\) return;/],
    ['delete button click', /addNativeListener\(deleteBtn, "click", \(event\) => \{\s*event\.stopPropagation\(\);\s*if \(!event\.isTrusted\) return;/],
  ];

  for (const [name, pattern] of guarded) {
    it(`checks isTrusted on the ${name}`, () => {
      assert.match(source, pattern);
    });
  }
});

describe('nativeListener helper', () => {
  it('registers handlers the page cannot intercept by replacing addEventListener', () => {
    const original = EventTarget.prototype.addEventListener;
    // Captured at require time, as preload.js does before page script runs.
    const { addNativeListener } = require('../../app/helpers/nativeListener');
    const intercepted = [];
    EventTarget.prototype.addEventListener = function (type, handler) {
      intercepted.push([type, handler]);
    };
    try {
      let calls = 0;
      const target = new EventTarget();
      addNativeListener(target, 'ping', () => { calls++; });
      target.dispatchEvent(new Event('ping'));
      assert.strictEqual(calls, 1);
      assert.deepStrictEqual(intercepted, []);
    } finally {
      EventTarget.prototype.addEventListener = original;
    }
  });
});
