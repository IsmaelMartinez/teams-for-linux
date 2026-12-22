'use strict';

const { describe, it, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert');
const { EventEmitter } = require('node:events');
const yargs = require('yargs');

const electronPath = require.resolve('electron');
const electronLogMainPath = require.resolve('electron-log/main');
const loggerPath = require.resolve('../../app/config/logger');
const quitGuardPath = require.resolve('../../app/utils/quitGuard');
const menusPath = require.resolve('../../app/menus');
const autoUpdaterPath = require.resolve('../../app/autoUpdater');
const options = require('../../app/config/options');
const { applyObjectDefaults } = require('../../app/config/mergeDefaults');
const { validateConfigFile } = require('../../app/config/validator');

const CONSOLE_METHODS = ['log', 'info', 'debug', 'warn', 'error'];

/**
 * @param {string | boolean} level
 * @param {{ getFile?: () => { path: string } }} [extra]
 * @returns {(() => void) & { level: string | boolean, getFile?: () => { path: string } }}
 */
function createMockTransport(level, extra = {}) {
  return Object.assign(() => {}, { level }, extra);
}

/**
 * @param {object} [opts]
 * @param {string | boolean} [opts.ipcLevel='silly']
 * @param {boolean} [opts.omitIpc=false]
 * @param {boolean} [opts.omitTransports=false]
 * @param {unknown[]} [opts.levels]
 */
function createMockLog({
  ipcLevel = 'silly',
  omitIpc = false,
  omitTransports = false,
  levels = ['error', 'warn', 'info', 'verbose', 'debug', 'silly'],
} = {}) {
  const warnCalls = [];
  const transports = omitTransports
    ? undefined
    : {
        console: createMockTransport('silly'),
        file: createMockTransport('silly', {
          getFile: () => ({ path: '/tmp/main.log' }),
        }),
        ...(omitIpc ? {} : { ipc: createMockTransport(ipcLevel) }),
      };

  return {
    levels,
    transports,
    warnCalls,
    functions: {
      log: () => {},
      info: () => {},
      debug: () => {},
      warn: (...args) => warnCalls.push(args.map(String).join(' ')),
      error: () => {},
    },
    hooks: [],
    initializeCalls: 0,
    initialize() {
      this.initializeCalls += 1;
    },
  };
}

function installConsoleAndCacheSandbox(modulePaths, { silenceConsole = true } = {}) {
  let savedConsole;
  let savedCache;
  let initialCacheKeys;

  beforeEach(() => {
    savedConsole = Object.fromEntries(CONSOLE_METHODS.map((m) => [m, console[m]]));
    if (silenceConsole) {
      for (const method of CONSOLE_METHODS) {
        console[method] = () => {};
      }
    }
    initialCacheKeys = new Set(Object.keys(require.cache));
    savedCache = new Map(modulePaths.map((p) => [p, require.cache[p]]));
  });

  afterEach(() => {
    for (const method of CONSOLE_METHODS) {
      console[method] = savedConsole[method];
    }
    for (const key of Object.keys(require.cache)) {
      if (!initialCacheKeys.has(key)) {
        delete require.cache[key];
      }
    }
    for (const [modulePath, entry] of savedCache) {
      if (entry) {
        require.cache[modulePath] = entry;
      } else {
        delete require.cache[modulePath];
      }
    }
  });
}

function loadLoggerWithMock(mockLog) {
  require.cache[electronLogMainPath] = {
    id: electronLogMainPath,
    filename: electronLogMainPath,
    loaded: true,
    exports: mockLog,
  };
  delete require.cache[quitGuardPath];
  delete require.cache[loggerPath];
  const quitGuard = require(quitGuardPath);
  const logger = require(loggerPath);
  return { logger, quitGuard };
}

describe('logger initialization and IPC transport guard', () => {
  installConsoleAndCacheSandbox([electronLogMainPath, loggerPath, quitGuardPath]);

  it('disables the IPC transport when init receives an empty object', () => {
    const mockLog = createMockLog({ ipcLevel: 'silly' });
    const { logger } = loadLoggerWithMock(mockLog);

    logger.init({});

    assert.strictEqual(mockLog.transports.ipc.level, false);
    assert.strictEqual(mockLog.initializeCalls, 1);
    assert.deepStrictEqual(mockLog.warnCalls, []);
  });

  it('disables the IPC transport when init receives default console/file config without ipc', () => {
    const mockLog = createMockLog({ ipcLevel: 'silly' });
    const { logger } = loadLoggerWithMock(mockLog);

    logger.init({
      transports: {
        console: { level: 'info' },
        file: { level: false },
      },
    });

    assert.strictEqual(mockLog.transports.ipc.level, false);
    assert.strictEqual(mockLog.transports.console.level, 'info');
    assert.strictEqual(mockLog.transports.file.level, false);
    assert.deepStrictEqual(mockLog.warnCalls, []);
  });

  it('keeps the IPC transport disabled if init receives a non-object value', () => {
    const mockLog = createMockLog({ ipcLevel: 'silly' });
    const { logger } = loadLoggerWithMock(mockLog);

    logger.init('{"transports":{"console":{"level":"debug"}}}');

    assert.strictEqual(mockLog.transports.ipc.level, false);
  });

  it('disables the IPC transport for console-only and falsy logConfig values', () => {
    for (const config of ['console', false, null, '']) {
      const mockLog = createMockLog({ ipcLevel: 'silly' });
      const { logger } = loadLoggerWithMock(mockLog);

      logger.init(config);

      assert.strictEqual(mockLog.transports.ipc.level, false);
    }
  });

  it('preserves each valid explicit IPC transport opt-in level', () => {
    for (const level of ['error', 'warn', 'info', 'verbose', 'debug', 'silly']) {
      const mockLog = createMockLog({ ipcLevel: 'silly' });
      const { logger } = loadLoggerWithMock(mockLog);

      logger.init({
        transports: {
          ipc: { level },
        },
      });

      assert.strictEqual(mockLog.transports.ipc.level, level);
      assert.deepStrictEqual(mockLog.warnCalls, []);
    }
  });

  it('falls back to default valid level names when log.levels is absent', () => {
    const mockLog = createMockLog({ ipcLevel: 'silly' });
    delete mockLog.levels;
    assert.strictEqual(mockLog.levels, undefined);
    const { logger } = loadLoggerWithMock(mockLog);

    logger.init({
      transports: {
        ipc: { level: 'debug' },
      },
    });

    assert.strictEqual(mockLog.transports.ipc.level, 'debug');
    assert.deepStrictEqual(mockLog.warnCalls, []);
  });

  it('rejects non-string or tampered ipc levels even when config overrides levels', () => {
    const mockTrue = createMockLog({ ipcLevel: 'silly' });
    const { logger: loggerTrue } = loadLoggerWithMock(mockTrue);

    loggerTrue.init({
      levels: [null, true, 'info'],
      transports: {
        ipc: { level: true },
      },
    });

    assert.strictEqual(mockTrue.transports.ipc.level, false);
    assert.strictEqual(mockTrue.warnCalls.length, 1);

    const mockNull = createMockLog({ ipcLevel: 'silly' });
    const { logger: loggerNull } = loadLoggerWithMock(mockNull);

    loggerNull.init({
      levels: [null, true, 'info'],
      transports: {
        ipc: { level: null },
      },
    });

    assert.strictEqual(mockNull.transports.ipc.level, false);
    assert.deepStrictEqual(mockNull.warnCalls, []);
  });

  it('fails closed silently when IPC level is false, null, or undefined', () => {
    for (const level of [false, null, undefined]) {
      const mockLog = createMockLog({ ipcLevel: 'silly' });
      const { logger } = loadLoggerWithMock(mockLog);

      logger.init({
        transports: {
          ipc: { level },
        },
      });

      assert.strictEqual(mockLog.transports.ipc.level, false);
      assert.deepStrictEqual(mockLog.warnCalls, []);
    }
  });

  it('fails closed with a value-free warning for invalid IPC transport levels', () => {
    for (const invalidLevel of [true, 'off', '', 123, 'Debug']) {
      const mockLog = createMockLog({ ipcLevel: 'silly' });
      const { logger } = loadLoggerWithMock(mockLog);

      logger.init({
        transports: {
          ipc: { level: invalidLevel },
        },
      });

      assert.strictEqual(
        mockLog.transports.ipc.level,
        false,
        `expected ${String(invalidLevel)} to fail closed to false`,
      );
      assert.strictEqual(mockLog.warnCalls.length, 1);
      assert.match(mockLog.warnCalls[0], /Invalid logConfig\.transports\.ipc\.level/);
      if (typeof invalidLevel === 'string' && invalidLevel.length > 1) {
        assert.ok(!mockLog.warnCalls[0].includes(invalidLevel));
      }
    }
  });

  it('tolerates missing transports or missing ipc transport during init', () => {
    const noIpcLog = createMockLog({ omitIpc: true });
    assert.strictEqual(noIpcLog.transports.ipc, undefined);
    const { logger: noIpcLogger } = loadLoggerWithMock(noIpcLog);
    assert.doesNotThrow(() => noIpcLogger.init({}));

    const noTransportsLog = createMockLog({ omitTransports: true });
    assert.strictEqual(noTransportsLog.transports, undefined);
    const { logger: noTransportsLogger } = loadLoggerWithMock(noTransportsLog);
    assert.doesNotThrow(() => noTransportsLogger.init(false));
  });

  it('drops IPC messages in the logger hook once quitGuard marks quitting', () => {
    const mockLog = createMockLog({ ipcLevel: 'silly' });
    const { logger, quitGuard } = loadLoggerWithMock(mockLog);

    logger.init({
      transports: {
        console: { level: 'info' },
        ipc: { level: 'debug' },
      },
    });

    assert.strictEqual(mockLog.hooks.length, 1);
    const hook = mockLog.hooks[0];

    const beforeQuitIpc = hook(
      { data: ['user@example.com'] },
      mockLog.transports.ipc,
      'ipc',
    );
    assert.deepStrictEqual(beforeQuitIpc.data, ['[EMAIL]']);

    quitGuard.markQuitting();

    assert.strictEqual(
      hook({ data: ['window close'] }, mockLog.transports.ipc, 'ipc'),
      false,
    );
    const consoleDuringQuit = hook(
      { data: ['window close user@example.com'] },
      mockLog.transports.console,
      'console',
    );
    assert.deepStrictEqual(consoleDuringQuit.data, ['window close [EMAIL]']);
  });
});

describe('logConfig options schema, CLI parsing, and defaults', () => {
  installConsoleAndCacheSandbox([electronLogMainPath, loggerPath, quitGuardPath]);

  it('defaults logConfig.transports.ipc.level to false', () => {
    assert.strictEqual(options.logConfig.default.transports.ipc.level, false);
  });

  it('fills logConfig.transports.ipc.level=false for partial logConfig objects', () => {
    const config = {
      logConfig: {
        transports: {
          console: { level: 'debug' },
        },
      },
    };
    applyObjectDefaults(config, options);
    assert.strictEqual(config.logConfig.transports.console.level, 'debug');
    assert.strictEqual(config.logConfig.transports.file.level, false);
    assert.strictEqual(config.logConfig.transports.ipc.level, false);
  });

  it('resolves dotted yargs CLI flags safely through applyObjectDefaults and logger.init', () => {
    const cases = [
      { args: ['--logConfig.transports.console.level=debug'], expectedIpc: false },
      { args: ['--logConfig.transports.ipc.level=false'], expectedIpc: false },
      { args: ['--logConfig.transports.ipc.level=true'], expectedIpc: false },
      { args: ['--logConfig.transports.ipc.level'], expectedIpc: false },
      { args: ['--logConfig.transports.ipc.level=debug'], expectedIpc: 'debug' },
    ];

    const savedElectronLog = require.cache[electronLogMainPath];
    const savedLogger = require.cache[loggerPath];
    const savedQuitGuard = require.cache[quitGuardPath];

    for (const { args, expectedIpc } of cases) {
      const mockLog = createMockLog({ ipcLevel: 'silly' });
      try {
        const { logger } = loadLoggerWithMock(mockLog);
        const parsed = yargs().env(false).options(options).parse(args);
        applyObjectDefaults(parsed, options);
        logger.init(parsed.logConfig);

        assert.strictEqual(mockLog.transports.ipc.level, expectedIpc, args.join(' '));
      } finally {
        if (savedElectronLog) require.cache[electronLogMainPath] = savedElectronLog;
        else delete require.cache[electronLogMainPath];
        if (savedLogger) require.cache[loggerPath] = savedLogger;
        else delete require.cache[loggerPath];
        if (savedQuitGuard) require.cache[quitGuardPath] = savedQuitGuard;
        else delete require.cache[quitGuardPath];
      }
    }
  });

  it('validates logConfig.transports.ipc.level without warnings', () => {
    assert.deepStrictEqual(
      validateConfigFile({ logConfig: { transports: { ipc: { level: false } } } }, options),
      [],
    );
    assert.deepStrictEqual(
      validateConfigFile({ logConfig: { transports: { ipc: { level: 'debug' } } } }, options),
      [],
    );
  });
});

describe('Menus.onClose marks quitting before logging on close-to-quit paths', () => {
  installConsoleAndCacheSandbox(
    [electronPath, quitGuardPath, menusPath, autoUpdaterPath],
    { silenceConsole: false },
  );

  function loadMenusAndQuitGuard() {
    require.cache[electronPath] = {
      id: electronPath,
      filename: electronPath,
      loaded: true,
      exports: {
        app: new EventEmitter(),
        Menu: class {},
        MenuItem: class {},
        clipboard: {},
        dialog: {},
        nativeImage: {},
        ipcMain: new EventEmitter(),
        shell: {},
      },
    };
    require.cache[autoUpdaterPath] = {
      id: autoUpdaterPath,
      filename: autoUpdaterPath,
      loaded: true,
      exports: {},
    };
    delete require.cache[quitGuardPath];
    delete require.cache[menusPath];
    const quitGuard = require(quitGuardPath);
    const Menus = require(menusPath);
    return { Menus, quitGuard };
  }

  it('marks quitting before logging window close when window.closeOnCross or allowQuit is true', () => {
    for (const flags of [
      { allowQuit: false, closeOnCross: true },
      { allowQuit: true, closeOnCross: false },
    ]) {
      const { Menus, quitGuard } = loadMenusAndQuitGuard();
      const quittingDuringLog = [];
      console.debug = () => {
        quittingDuringLog.push(quitGuard.isQuitting());
      };

      const fakeMenus = {
        allowQuit: flags.allowQuit,
        configGroup: {
          startupConfig: {
            window: {
              closeOnCross: flags.closeOnCross,
              minimizeOnClose: false,
            },
          },
        },
        tray: { close() {} },
        window: { webContents: { session: { flushStorageData() {} } } },
      };

      Menus.prototype.onClose.call(fakeMenus, { preventDefault() {} });

      assert.deepStrictEqual(quittingDuringLog, [true]);
      assert.strictEqual(quitGuard.isQuitting(), true);
    }
  });

  it('does not mark quitting when hiding to tray on close', () => {
    const { Menus, quitGuard } = loadMenusAndQuitGuard();
    const quittingDuringLog = [];
    let prevented = false;
    let hidden = false;
    console.debug = () => {
      quittingDuringLog.push(quitGuard.isQuitting());
    };

    const fakeMenus = {
      allowQuit: false,
      configGroup: { startupConfig: { window: { closeOnCross: false, minimizeOnClose: false } } },
      hide() {
        hidden = true;
      },
    };

    Menus.prototype.onClose.call(fakeMenus, {
      preventDefault() {
        prevented = true;
      },
    });

    assert.strictEqual(prevented, true);
    assert.strictEqual(hidden, true);
    assert.deepStrictEqual(quittingDuringLog, [false]);
    assert.strictEqual(quitGuard.isQuitting(), false);
  });
});
