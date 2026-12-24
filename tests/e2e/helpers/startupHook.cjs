// Loaded with `electron -r` ahead of the app, for what a test cannot reach once
// launch has returned: each webContents' first navigations, and a second launch
// that arrives while the app is still starting.
const { app, session } = require('electron');

globalThis.__navigations = [];
app.on('web-contents-created', (_event, webContents) => {
  webContents.on('did-start-navigation', (details) => {
    if (details.isMainFrame) globalThis.__navigations.push({ id: webContents.id, url: details.url });
  });
});

// E2E_SECOND_LAUNCH_AT names the startup point, E2E_SECOND_LAUNCH_ARGV the argv:
// 'window-created' is before the app holds its window, 'cookie-read' is after
// that and before the root window's first load.
const at = process.env.E2E_SECOND_LAUNCH_AT;
function secondLaunch() {
  globalThis.__secondLaunches = (globalThis.__secondLaunches ?? 0) + 1;
  const argv = JSON.parse(process.env.E2E_SECOND_LAUNCH_ARGV);
  app.emit('second-instance', { preventDefault() {} }, argv, process.cwd());
}

if (at === 'window-created') {
  app.once('browser-window-created', secondLaunch);
} else if (at === 'cookie-read') {
  app.once('ready', () => {
    const { cookies } = session.fromPartition('persist:teams-4-linux');
    const get = cookies.get.bind(cookies);
    cookies.get = (filter) => {
      cookies.get = get;
      secondLaunch();
      return get(filter);
    };
  });
}
