const CustomBackground = require("../customBackground");
const { isUrlPreviewRequest } = require("./urlPreviewBlock");

const URL_PREVIEW_PATTERN = "https://*.asyncgw.teams.microsoft.com/*";

// Electron keeps one listener per webRequest event on a session, so every
// feature that needs one on a multi-account profile session is bound here.
// Not for the root session: its handlers in ./index.js do the same work.
function bindProfileRequestHandlers(profileSession, config, customBackground) {
  const blockPreviews = !!config?.platform?.disableUrlPreviews;
  const backgrounds = customBackground?.isCustomBackgroundEnabled()
    ? customBackground
    : null;
  const urls = [
    ...(blockPreviews ? [URL_PREVIEW_PATTERN] : []),
    ...(backgrounds ? CustomBackground.redirectUrlPatterns : []),
  ];
  if (urls.length === 0) return;

  profileSession.webRequest.onBeforeRequest({ urls }, (details, callback) => {
    if (blockPreviews && isUrlPreviewRequest(details.url)) {
      callback({ cancel: true });
      return;
    }
    callback(
      backgrounds?.beforeRequestHandlerRedirectUrl(details) ?? { cancel: false }
    );
  });

  if (!backgrounds) return;
  // Teams' CSP has to allow the service the images are redirected to.
  profileSession.webRequest.onHeadersReceived(
    { urls: ["https://*/*"] },
    (details, callback) => {
      backgrounds.onHeadersReceivedHandler(details);
      callback({ responseHeaders: details.responseHeaders });
    }
  );
}

module.exports = { bindProfileRequestHandlers };
