const CustomBackground = require("../customBackground");
const { isTeamsContentUrl } = require("../helpers/teamsHosts");
const { isUrlPreviewRequest } = require("./urlPreviewBlock");

const URL_PREVIEW_PATTERN = "https://*.asyncgw.teams.microsoft.com/*";

// Electron keeps one listener per webRequest event on a session, so every
// feature that needs one on a multi-account profile session is bound here.
// Not for the root session: its handlers in ./index.js do the same work.
// `startOrigins` holds the origins of the profile's own start URL. It is read on
// every response, so origins added later count too.
function bindProfileRequestHandlers(
  profileSession,
  config,
  customBackground,
  startOrigins = new Set()
) {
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
  // Teams' CSP has to allow the service the images are redirected to. Other
  // pages, such as sign-in pages, keep their headers as sent.
  profileSession.webRequest.onHeadersReceived(
    { urls: ["https://*/*"] },
    (details, callback) => {
      if (
        !isTeamsContentUrl(details.url) &&
        !startOrigins.has(URL.parse(details.url)?.origin)
      ) {
        callback({});
        return;
      }
      backgrounds.onHeadersReceivedHandler(details);
      callback({ responseHeaders: details.responseHeaders });
    }
  );
}

module.exports = { bindProfileRequestHandlers };
