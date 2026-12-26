// app/webauthn/pinDialog.js

const { showSecurePrompt, SECURE_PROMPT_CANCELLED } = require("../_shared/securePrompt");

async function requestPin(parent) {
  try {
    return await showSecurePrompt({
      title: "Security Key PIN",
      heading: "Security Key PIN",
      message: "Enter the PIN for your FIDO2 security key to continue signing in.",
      parent,
    });
  } catch (error) {
    // Keep the WebAuthn cancellation result distinct from a prompt load failure.
    if (error.message === SECURE_PROMPT_CANCELLED) {
      throw new Error("PIN entry cancelled", { cause: error });
    }
    throw error;
  }
}

function requestPinPreCollect() {
  return requestPin(null);
}

function requestPinModal(parentWindow) {
  return requestPin(parentWindow);
}

module.exports = { requestPinPreCollect, requestPinModal };
