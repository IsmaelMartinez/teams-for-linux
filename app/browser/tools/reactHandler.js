"use strict";

const TokenCache = require('./tokenCache');
const { isTeamsHost } = require('../../helpers/teamsHosts');

const MAX_FIBER_NODES = 600;

class ReactHandler {
  _validationEnabled = true;
  _tokenCacheInjected = false;
  #cachedRootKey = null;
  #cachedCoreServices = null;

  /**
   * Initialize the ReactHandler (for compatibility with preload module loading)
   * @param {object} config - Application configuration
   */
  init(config) {
    this.config = config;
  }

  getCommandChangeReportingService() {
    if (!this._validateTeamsEnvironment()) return null;
    const teams2CoreServices = this._getTeams2CoreServices();
    return teams2CoreServices?.commandChangeReportingService;
  }

  getTeams2IdleTracker() {
    if (!this._validateTeamsEnvironment()) return null;
    const teams2CoreServices = this._getTeams2CoreServices();
    return teams2CoreServices?.clientState?._idleTracker;
  }

  getTeams2ClientPreferences() {
    if (!this._validateTeamsEnvironment()) return null;
    const teams2CoreServices = this._getTeams2CoreServices();
    return teams2CoreServices?.clientPreferences?.clientPreferences;
  }

  getTokenCacheStatus() {
    return {
      injected: this._tokenCacheInjected,
      canRetry: !this._tokenCacheInjected && this._validateTeamsEnvironment()
    };
  }

  /**
   * Log authentication state for debugging and attempt token cache injection if needed
   * Note: This method has side effects - it will attempt token injection if not yet done
   */
  logAndAttemptTokenInjection() {
    try {
      if (!this._validateTeamsEnvironment()) {
        console.debug('[AUTH_DIAG] Teams environment not validated');
        return;
      }

      const teams2CoreServices = this._getTeams2CoreServices();
      const authService = teams2CoreServices?.authenticationService;
      
      console.debug('[AUTH_DIAG] Authentication state:', {
        hasAuthService: !!authService,
        hasCoreAuthService: !!authService?._coreAuthService,
        hasAuthProvider: !!authService?._coreAuthService?._authProvider,
        tokenCacheInjected: this._tokenCacheInjected
      });
      
      // Attempt token cache injection if not yet done
      if (!this._tokenCacheInjected) {
        const authProvider = authService?._coreAuthService?._authProvider;
        if (authProvider) {
          this._attemptTokenCacheInjection(authProvider);
        }
      }
    } catch (error) {
      console.error('[AUTH_DIAG] Error logging authentication state:', error);
    }
  }

  // Public method to manually trigger token cache injection
  injectTokenCache() {
    if (!this._validateTeamsEnvironment()) {
      return false;
    }

    try {
      const teams2CoreServices = this._getTeams2CoreServices();
      const authService = teams2CoreServices?.authenticationService;
      const authProvider = authService?._coreAuthService?._authProvider;

      if (!authProvider) {
        return false;
      }

      return this._attemptTokenCacheInjection(authProvider);

    } catch (error) {
      console.error(`[TOKEN_CACHE] Error in token cache injection:`, error);
      return false;
    }
  }

  /**
   * Acquire token for a specific resource (e.g., Microsoft Graph API)
   * @param {string} resource - The resource URL (e.g., 'https://graph.microsoft.com')
   * @param {object} options - Optional token acquisition options
   * @returns {Promise<object>} Token acquisition result
   */
  async acquireToken(resource = 'https://graph.microsoft.com', options = {}) {
    try {
      if (!this._validateTeamsEnvironment()) {
        console.warn('[GRAPH_API] Teams environment not validated');
        return { success: false, error: 'Teams environment not validated' };
      }

      const teams2CoreServices = this._getTeams2CoreServices();
      const authService = teams2CoreServices?.authenticationService;
      const authProvider = authService?._coreAuthService?._authProvider;

      if (!authProvider) {
        console.warn('[GRAPH_API] Auth provider not available');
        return { success: false, error: 'Auth provider not found' };
      }

      if (typeof authProvider.acquireToken !== 'function') {
        console.error('[GRAPH_API] acquireToken method not available');
        return { success: false, error: 'acquireToken method not found' };
      }

      const correlation = teams2CoreServices?.correlation;

      const tokenOptions = {
        correlation: correlation,
        forceRenew: options.forceRenew || false,
        forceRefresh: options.forceRefresh || false,
        skipCache: options.skipCache || false,
        prompt: options.prompt || 'none',
        ...options
      };

      console.debug(`[GRAPH_API] Acquiring token for resource: ${resource}`);
      const result = await authProvider.acquireToken(resource, tokenOptions);

      if (result?.token) {
        console.debug('[GRAPH_API] Token acquired successfully', {
          hasToken: true,
          fromCache: result.fromCache,
          expiry: result.expiresOn || result.expires_on
        });

        return {
          success: true,
          token: result.token,
          fromCache: result.fromCache,
          expiry: result.expiresOn || result.expires_on,
          timestamp: Date.now()
        };
      } else {
        console.warn('[GRAPH_API] Token acquisition returned no result');
        return { success: false, error: 'No token in result' };
      }

    } catch (error) {
      console.error('[GRAPH_API] Token acquisition failed:', error);
      return {
        success: false,
        error: error.message || error.toString(),
        timestamp: Date.now()
      };
    }
  }

  // Attempt to inject token cache into Teams authentication provider
  _attemptTokenCacheInjection(authProvider) {
    try {
      if (this._tokenCacheInjected) {
        return true;
      }

      if (!authProvider || typeof authProvider !== 'object') {
        console.error('[TOKEN_CACHE] Invalid auth provider for injection');
        return false;
      }

      if (!TokenCache || typeof TokenCache.getItem !== 'function') {
        console.error('[TOKEN_CACHE] TokenCache module not properly loaded');
        return false;
      }

      authProvider._tokenCache = TokenCache;

      if (this._validateTokenCacheInjection(authProvider)) {
        this._tokenCacheInjected = true;
        return true;
      } else {
        console.error('[TOKEN_CACHE] Validation failed after injection');
        delete authProvider._tokenCache;
        return false;
      }

    } catch (error) {
      console.error('[TOKEN_CACHE] Error during token cache injection:', error);
      return false;
    }
  }

  _validateTokenCacheInjection(authProvider) {
    const tokenCache = authProvider._tokenCache;
    if (!tokenCache) return false;

    const requiredMethods = ['getItem', 'setItem', 'removeItem', 'clear'];
    return requiredMethods.every(method => typeof tokenCache[method] === 'function');
  }

  _validateTeamsEnvironment() {
    try {
      const validationResult = this._performEnvironmentValidation();
      this._validationEnabled = validationResult;
      return validationResult;

    } catch (error) {
      console.error('ReactHandler: Validation error:', error);
      this._validationEnabled = false;
      return false;
    }
  }

  _performEnvironmentValidation() {
    return this._validateDomain() &&
           this._validateDocument() &&
           this._validateAppElement() &&
           this._validateReactStructure();
  }

  _validateDomain() {
    // Returns false silently when not on a Teams domain. The state is
    // expected during login redirects, sign-out, and session-expiry
    // interstitials, and the caller (typically a 1Hz retry poll) handles
    // the negative case by re-trying. Logging here would fire once per
    // second for the entire pre-auth window with no actionable signal.
    return this._isAllowedTeamsDomain(globalThis.location.hostname);
  }

  _validateDocument() {
    if (!document || typeof document.getElementById !== 'function') {
      console.warn('ReactHandler: Invalid document context');
      return false;
    }
    return true;
  }

  _validateAppElement() {
    const appElement = document.getElementById("app");
    if (!appElement) {
      console.warn('ReactHandler: Teams app element not found');
      return false;
    }
    return true;
  }

  _validateReactStructure() {
    const appElement = document.getElementById("app");

    // Check for traditional React mount structures
    const hasLegacyReact = appElement._reactRootContainer || appElement._reactInternalInstance;

    // Check for React 18+ createRoot structure (keys starting with __react)
    const reactKeys = Object.getOwnPropertyNames(appElement).filter(key =>
      key.startsWith('__react') || key.startsWith('_react')
    );
    const hasModernReact = reactKeys.length > 0;

    if (!hasLegacyReact && !hasModernReact) {
      console.warn('ReactHandler: No React structure detected');
      return false;
    }

    return true;
  }

  /**
   * Returns true if hostname is exactly allowed, or an immediate subdomain.
   * Prevents subdomain hijacking attacks by validating domain endings properly.
   * Teams domains and MCAS Proxy suffixes are validated and maintained under
   * the isTeamsHost() helper function within ../../helpers/teamsHosts.js.
   * This removes duplicated domain list and .mcas.ms proxy logic.
   *
   * @param {string} hostname - The hostname to validate
   * @returns {boolean} - True if hostname is a legitimate Teams domain
   */
  _isAllowedTeamsDomain(hostname) {
    return isTeamsHost(hostname);
  }

  _getTeams2ReactElement() {
    if (!this._validateTeamsEnvironment()) return null;
    
    try {
      const element = document.getElementById("app");
      return element;
    } catch (error) {
      console.error('ReactHandler: Error accessing React element:', error);
      return null;
    }
  }

  _getTeams2CoreServices() {
    const reactElement = this._getTeams2ReactElement();
    if (!reactElement) return null;

    try {
      const internalRoot =
        reactElement?._reactRootContainer?._internalRoot ||
        reactElement?._reactRootContainer;

      const legacyCoreServices = this.#extractCoreServicesFromProps(
        internalRoot?.current?.updateQueue?.baseState?.element?.props
      );
      if (legacyCoreServices) {
        return legacyCoreServices;
      }

      const { cacheKey, roots } = this.#collectReactRoots(reactElement, internalRoot);
      if (roots.length === 0) return null;

      if (cacheKey && this.#cachedRootKey === cacheKey && this.#cachedCoreServices) {
        return this.#cachedCoreServices;
      }

      const coreServices = this.#findCoreServicesInFiberTree(roots);
      if (coreServices) {
        this.#cachedRootKey = cacheKey;
        this.#cachedCoreServices = coreServices;
        return coreServices;
      }

      return null;
    } catch (error) {
      console.error('ReactHandler: Error accessing core services:', error);
      return null;
    }
  }

  #extractCoreServicesFromProps(props) {
    const coreServices = props?.coreServices || props?.children?.props?.coreServices;
    return coreServices && typeof coreServices === 'object' ? coreServices : null;
  }

  #extractCoreServicesFromFiber(fiber) {
    const candidates = [
      fiber.updateQueue?.baseState?.element?.props,
      fiber.memoizedState?.element?.props,
      fiber.memoizedProps,
      fiber.pendingProps,
    ];
    for (const candidate of candidates) {
      const found = this.#extractCoreServicesFromProps(candidate);
      if (found) return found;
    }
    return null;
  }

  #collectReactRoots(reactElement, internalRoot) {
    const roots = [];
    let cacheKey = null;

    if (internalRoot?.current) {
      roots.push(internalRoot.current);
      cacheKey = internalRoot;
    }

    for (const key of Object.getOwnPropertyNames(reactElement)) {
      if (!key.startsWith('__reactContainer$') && !key.startsWith('__reactFiber$')) {
        continue;
      }
      const val = reactElement[key];
      if (!val || typeof val !== 'object') continue;

      if (!cacheKey) cacheKey = val;
      const liveRoot =
        val.stateNode?.current && typeof val.stateNode.current === 'object'
          ? val.stateNode.current
          : val.current || val;
      roots.push(liveRoot);
    }

    return { cacheKey, roots };
  }

  #findCoreServicesInFiberTree(roots) {
    const visited = new Set();
    const queue = [...roots];
    let head = 0;

    while (head < queue.length && visited.size < MAX_FIBER_NODES) {
      const fiber = queue[head++];
      if (!fiber || typeof fiber !== 'object' || visited.has(fiber)) continue;
      visited.add(fiber);

      const found = this.#extractCoreServicesFromFiber(fiber);
      if (found) return found;

      if (fiber.child) queue.push(fiber.child);
      if (fiber.sibling) queue.push(fiber.sibling);
    }

    return null;
  }
}

const reactHandlerInstance = new ReactHandler();

// Make available for browser injection
if (globalThis.window) {
  globalThis.window.teamsForLinuxReactHandler = reactHandlerInstance;
}

module.exports = reactHandlerInstance;
