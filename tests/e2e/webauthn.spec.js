import { test, expect } from '@playwright/test';
import {
  startApp,
  findMainTeamsWindow,
  waitForLoginRedirect,
  closeAndCleanup,
} from './helpers/electronApp.js';
import backendStatus from '../../app/webauthn/backendStatus.js';

test.describe("WebAuthn FIDO2 Support", () => {
  // Checked on the Microsoft sign-in page, where a security key is used.
  // `firstWindow()` used to pick the hidden incoming-call toast, a file://
  // page with no preload, so this never looked at Teams.
  //
  // The page must match what the app decides: with no security-key backend
  // the preload hides WebAuthn so sign-in offers another method (#3204); with
  // one, the API stays. Which case runs depends on the machine (fido2-tools,
  // a plugged-in key), so the same decision is computed here, on the same
  // machine and with the same (default) config, rather than assumed.
  test("the sign-in page shows WebAuthn exactly when a backend can answer", async () => {
    const hidden = backendStatus
      .rendererArguments({})
      .includes(backendStatus.NO_BACKEND_ARG);
    const ctx = await startApp({ prefix: 't4l-webauthn-test-' });

    try {
      const page = findMainTeamsWindow(ctx.electronApp);
      expect(page).toBeTruthy();
      await waitForLoginRedirect(page);
      await page.waitForLoadState("domcontentloaded");

      const api = await page.evaluate(() => ({
        hasPKC: globalThis.PublicKeyCredential !== undefined,
        hasCreate: typeof navigator.credentials?.create === "function",
        hasGet: typeof navigator.credentials?.get === "function",
      }));
      // get/create stay as functions either way: only public-key requests are refused.
      expect(api).toEqual({ hasPKC: !hidden, hasCreate: true, hasGet: true });
    } finally {
      await closeAndCleanup(ctx);
    }
  });
});
