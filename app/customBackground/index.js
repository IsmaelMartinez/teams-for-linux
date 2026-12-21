const httpHelper = require("../helpers");

class CustomBackground {
  // Per-instance custom-background service URL. Lives on the instance (not at
  // module scope) so a future per-profile CustomBackground does not share one
  // mutable URL across tenants — ADR-020 shared-state audit.
  #customBGServiceUrl;

  constructor(app, config) {
    this.app = app;
    this.config = config;
  }

  isCustomBackgroundEnabled() {
    return this.config.customBackground.enabled;
  }

  beforeRequestHandlerRedirectUrl(details) {
    // No custom-background URL is configured when the feature is disabled, so
    // the redirect branches below would dereference an undefined URL. Bail out
    // early, matching addCustomBackgroundHeaders / onHeadersReceivedHandler.
    if (!this.isCustomBackgroundEnabled()) {
      return;
    }
    // Custom background for teams v1
    if (
      details.url.startsWith(
        "https://statics.teams.cdn.office.net/teams-for-linux/custom-bg/",
      )
    ) {
      const reqUrl = details.url.replace(
        "https://statics.teams.cdn.office.net/teams-for-linux/custom-bg/",
        "",
      );
      const imgUrl = httpHelper.joinURLs(this.#customBGServiceUrl.href, reqUrl);
      console.debug('[CUSTOM_BG] Forwarding v1 background request');
      return { redirectURL: imgUrl };
    }
    // Custom background replace for teams v2
    else if (
      details.url.startsWith(
        "https://statics.teams.cdn.office.net/evergreen-assets/backgroundimages/",
      ) &&
      this.config.customBackground.enabled
    ) {
      const reqUrl = details.url.replace(
        "https://statics.teams.cdn.office.net/evergreen-assets/backgroundimages/",
        "",
      );
      const imgUrl = httpHelper.joinURLs(this.#customBGServiceUrl.href, reqUrl);
      console.debug('[CUSTOM_BG] Forwarding v2 background request');
      return { redirectURL: imgUrl };
    }
  }

  addCustomBackgroundHeaders(detail) {
    if (!this.isCustomBackgroundEnabled()) {
      return;
    } else if (detail.url.startsWith(this.#customBGServiceUrl.href)) {
      detail.requestHeaders["Access-Control-Allow-Origin"] = "*";
    }
  }

  onHeadersReceivedHandler(details) {
    if (!this.isCustomBackgroundEnabled()) {
      return;
    } else if (details.responseHeaders["content-security-policy"]) {
      const policies =
        details.responseHeaders["content-security-policy"][0].split(";");
      setImgSrcSecurityPolicy(policies, this.#customBGServiceUrl);
      setConnectSrcSecurityPolicy(policies, this.#customBGServiceUrl);
      details.responseHeaders["content-security-policy"][0] =
        policies.join(";");
    }
  }

  initializeCustomBGServiceURL() {
    if (!this.isCustomBackgroundEnabled()) {
      return;
    }
    try {
      this.#customBGServiceUrl = new URL("", this.config.customBackground.serviceBaseUrl);
      console.debug('[CUSTOM_BG] Custom background service URL configured');
    } catch (err) {
      console.error(
        `[CUSTOM_BG] Invalid custom background service URL, updating to default. Error: ${err.message}`,
      );
      this.#customBGServiceUrl = new URL("", "http://localhost");
    }
  }

  isCustomBackgroundHttpProtocol() {
    return this.#customBGServiceUrl?.protocol === "http:";
  }
}

function setConnectSrcSecurityPolicy(policies, customBGServiceUrl) {
  const connectsrcIndex = policies.findIndex(
    (f) => f.includes("connect-src"),
  );
  if (connectsrcIndex >= 0) {
    policies[connectsrcIndex] =
      policies[connectsrcIndex] + ` ${customBGServiceUrl.origin}`;
  }
}

function setImgSrcSecurityPolicy(policies, customBGServiceUrl) {
  const imgsrcIndex = policies.findIndex((f) => f.includes("img-src"));
  if (imgsrcIndex >= 0) {
    policies[imgsrcIndex] =
      policies[imgsrcIndex] + ` ${customBGServiceUrl.origin}`;
  }
}

module.exports = CustomBackground;
