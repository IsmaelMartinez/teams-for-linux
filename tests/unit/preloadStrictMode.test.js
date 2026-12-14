"use strict";

// The Teams window runs its preload with contextIsolation off, so page script
// shares the preload's JavaScript world. If a module the preload loads is in
// sloppy mode, and its top-level code calls a global the page has replaced
// (WeakMap, Object.freeze, ...), the page's replacement can read
// `<itself>.caller.arguments[1]`: Node's module wrapper, whose second argument
// is `require`. Strict mode makes `.caller` return null for that frame. This
// test walks every local file the preload can reach and fails on any that is
// not strict.

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.join(__dirname, "..", "..");
const PRELOAD = path.join(ROOT, "app", "browser", "preload.js");

// require("./x") and the module list's `path: "./tools/x"` entries.
const LOCAL_SPECIFIER = /(?:require\(\s*|path:\s*)["'](\.{1,2}\/[^"']+)["']/g;

function resolveLocal(fromFile, specifier) {
  const base = path.resolve(path.dirname(fromFile), specifier);
  for (const candidate of [base, `${base}.js`, path.join(base, "index.js")]) {
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
      return candidate;
    }
  }
  return null;
}

function isStrict(source) {
  // The directive must come before any statement; comments may precede it.
  // Skipped with a loop rather than one regex, which could backtrack badly.
  let rest = source;
  for (;;) {
    rest = rest.trimStart();
    if (rest.startsWith("//")) {
      const end = rest.indexOf("\n");
      rest = end === -1 ? "" : rest.slice(end + 1);
    } else if (rest.startsWith("/*")) {
      const end = rest.indexOf("*/", 2);
      rest = end === -1 ? "" : rest.slice(end + 2);
    } else {
      break;
    }
  }
  return rest.startsWith('"use strict"') || rest.startsWith("'use strict'");
}

function collectPreloadGraph() {
  const seen = new Set();
  const unresolved = [];
  const visit = (file) => {
    if (seen.has(file)) return;
    seen.add(file);
    const source = fs.readFileSync(file, "utf8");
    for (const match of source.matchAll(LOCAL_SPECIFIER)) {
      const resolved = resolveLocal(file, match[1]);
      if (resolved) {
        visit(resolved);
      } else {
        unresolved.push(`${path.relative(ROOT, file)} -> ${match[1]}`);
      }
    }
  };
  visit(PRELOAD);
  return { files: [...seen], unresolved };
}

test("the preload's module graph is found", () => {
  const { files, unresolved } = collectPreloadGraph();
  assert.deepEqual(unresolved, [], "every local require of the preload resolves");
  // Guards against the walk silently finding nothing.
  assert.ok(files.length > 20, `expected the tools to be reached, found ${files.length} files`);
  assert.ok(files.some((f) => f.endsWith(path.join("tools", "shortcuts.js"))));
});

test("every module the preload can load is in strict mode", () => {
  const { files } = collectPreloadGraph();
  const sloppy = files
    .filter((file) => !isStrict(fs.readFileSync(file, "utf8")))
    .map((file) => path.relative(ROOT, file));
  assert.deepEqual(
    sloppy,
    [],
    'add "use strict"; as the first statement: page script can reach require() through a sloppy module',
  );
});
