const { ipcMain, powerMonitor } = require("electron");
const fs = require("node:fs");
const MutterIdleTime = require("./mutterIdleTime");

class IdleMonitor {
  // State file content values (what users write in the state file)
  static #STATE_FILE_INACTIVE = 'inactive';
  static #STATE_FILE_ACTIVE = 'active';
  
  // System state values (what the system returns and uses internally)
  static #SYSTEM_STATE_IDLE = 'idle';
  static #SYSTEM_STATE_ACTIVE = 'active';

  #config;
  #getUserStatus;
  #idleTimeUserStatus = -1;
  #stateFilePath;
  #lastStateFileOverride = null;
  #mutterIdleTime;

  constructor(config, getUserStatus, mutterIdleTime = new MutterIdleTime()) {
    this.#config = config;
    this.#getUserStatus = getUserStatus;
    this.#mutterIdleTime = mutterIdleTime;
    // Expand $USER in the state file path
    const stateFilePath = config.idleDetection?.stateFile || "/tmp/teams-for-linux-idle-state-$USER";
    this.#stateFilePath = stateFilePath.replace('$USER', process.env.USER || process.env.USERNAME || 'unknown');
  }

  initialize() {
    // Get system idle state to sync with Teams presence
    ipcMain.handle("get-system-idle-state", this.#handleGetSystemIdleState.bind(this));
    
    // State-file cleanup rides on the normal 'exit' event. Do not register
    // SIGINT/SIGTERM handlers calling process.exit() here: app/index.js maps
    // those signals to app.quit(), and a hard exit skips Chromium's storage
    // flush, losing recently written settings and cookies (#2722).
    process.on('exit', this.#cleanupStateFile.bind(this));
  }

  #cleanupStateFile() {
    if (this.#config.idleDetection?.forceState) {
      try {
        if (fs.existsSync(this.#stateFilePath)) {
          fs.unlinkSync(this.#stateFilePath);
          console.debug('[IDLE] Cleaned up state file on exit');
        }
      } catch (err) {
        console.debug(`[IDLE] Failed to cleanup state file: ${err.message}`);
      }
    }
  }

  #getStateFileOverride() {
    try {
      if (fs.existsSync(this.#stateFilePath)) {
        const content = fs.readFileSync(this.#stateFilePath, 'utf8').trim();
        
        if (content === IdleMonitor.#STATE_FILE_INACTIVE) {
          return IdleMonitor.#SYSTEM_STATE_IDLE;
        } else if (content === IdleMonitor.#STATE_FILE_ACTIVE) {
          return IdleMonitor.#SYSTEM_STATE_ACTIVE;
        } else {
          console.warn(`[IDLE] Unknown state file content: '${content}', ignoring`);
          return null;
        }
      }
    } catch (err) {
      console.warn(`[IDLE] Failed to read state file: ${err.message}`);
    }
    
    return null; // No override
  }

  #handleStateFileOverride() {
    const stateFileOverride = this.#getStateFileOverride();
    
    // Log only on state transitions
    if (stateFileOverride !== this.#lastStateFileOverride) {
      console.info(`[IDLE] State file override: ${stateFileOverride ?? 'none (file absent or invalid)'}`);
      this.#lastStateFileOverride = stateFileOverride;
    }
    
    if (stateFileOverride === IdleMonitor.#SYSTEM_STATE_IDLE) {
      if (this.#idleTimeUserStatus === -1) {
        this.#idleTimeUserStatus = this.#getUserStatus();
      }
      
      return {
        system: IdleMonitor.#SYSTEM_STATE_IDLE,
        userIdle: this.#idleTimeUserStatus,
        userCurrent: this.#getUserStatus(),
      };
    } else if (stateFileOverride === IdleMonitor.#SYSTEM_STATE_ACTIVE) {
      if (this.#idleTimeUserStatus !== -1) {
        console.debug(`[IDLE] State file active: transitioning from idle to active`);
        this.#idleTimeUserStatus = -1;
      }
      
      return {
        system: IdleMonitor.#SYSTEM_STATE_ACTIVE,
        userIdle: -1,
        userCurrent: this.#getUserStatus(),
      };
    }
    
    // No override - return null to indicate fall through to powerMonitor
    return null;
  }

  async #handleGetSystemIdleState() {

    // If forceState is enabled, check state file for override
    if (this.#config.idleDetection?.forceState) {
      const stateFileResult = this.#handleStateFileOverride();
      if (stateFileResult !== null) {
        return stateFileResult;
      }
      // If forceState is enabled but no state file exists, fall through to powerMonitor
    }

    let systemIdleState = powerMonitor.getSystemIdleState(
      this.#config.idleDetection.timeout
    );
    let idleTime = powerMonitor.getSystemIdleTime();

    // powerMonitor never leaves "active" when the X server has no idle
    // counter (XWayland without MIT-SCREEN-SAVER), so ask GNOME's compositor
    // before trusting it. See mutterIdleTime.js.
    if (systemIdleState === IdleMonitor.#SYSTEM_STATE_ACTIVE) {
      const mutterIdleSeconds = await this.#mutterIdleTime.getIdleSeconds();
      if (mutterIdleSeconds !== null && mutterIdleSeconds > idleTime) {
        idleTime = mutterIdleSeconds;
        if (idleTime >= this.#config.idleDetection.timeout) {
          systemIdleState = IdleMonitor.#SYSTEM_STATE_IDLE;
        }
      }
    }

    const logDetails = () => `IdleTimeout: ${
        this.#config.idleDetection.timeout
      }s, IdleTimeoutPollInterval: ${
        this.#config.idleDetection.checkInterval.detectIdle
      }s, ActiveCheckPollInterval: ${
        this.#config.idleDetection.checkInterval.detectActive
      }s, IdleTime: ${idleTime}s, IdleState: '${systemIdleState}'`;

    if (systemIdleState === IdleMonitor.#SYSTEM_STATE_ACTIVE) {
      if (this.#idleTimeUserStatus !== -1) {
        console.debug(`GetSystemIdleState => ${logDetails()}`);
        this.#idleTimeUserStatus = -1;
      }
    } else if (this.#idleTimeUserStatus === -1) {
      console.debug(`GetSystemIdleState => ${logDetails()}`);
      this.#idleTimeUserStatus = this.#getUserStatus();
    }

    return {
      system: systemIdleState,
      userIdle: this.#idleTimeUserStatus,
      userCurrent: this.#getUserStatus(),
    };
  }
}

module.exports = IdleMonitor;
