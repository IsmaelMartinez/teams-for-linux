const { X509Certificate } = require("node:crypto");
const net = require("node:net");

/**
 * Handles certificate validation errors for corporate environments with custom CAs.
 * This allows Teams to work in enterprise networks with self-signed or custom
 * certificate authorities by checking against a user-configured whitelist.
 *
 * @param {Object} arg - Certificate error details
 * @param {string} arg.error - The certificate error type
 * @param {Electron.Certificate} arg.certificate - The failing certificate
 * @param {Object} arg.config - App configuration containing auth.customCACertificateFingerprints
 * @param {Electron.Event} arg.event - The certificate error event
 * @param {Function} arg.callback - Callback to accept/reject the certificate
 */
exports.onAppCertificateError = function onAppCertificateError(arg) {
  if (arg.error === "net::ERR_CERT_AUTHORITY_INVALID") {
    const fingerprints = arg.config.customCACertsFingerprints || [];
    const chain = getChain(arg.certificate);
    const refusal = checkAllowlistedChain(chain, fingerprints, hostnameOf(arg.url));
    if (refusal === null) {
      arg.event.preventDefault();
      arg.callback(true);
    } else if (refusal !== "not-allowlisted") {
      // The fingerprint is configured; asking for it again would mislead.
      reportRefusal(refusal);
      arg.callback(false);
    } else {
      console.error("[CERT] Certificate authority not in allowlist for request");
      console.error(
        "[CERT] To trust this certificate, add the following fingerprint to auth.customCACertificateFingerprints in config: " +
          getCertIssuer(arg.certificate).fingerprint
      );
      arg.callback(false);
    }
  } else {
    console.error("An unexpected SSL error has occurred: " + arg.error);
    arg.callback(false);
  }
};

// net::ERR_CERT_AUTHORITY_INVALID, the only failure we are willing to override.
// A revoked certificate reports ERR_CERT_REVOKED instead, which ranks higher in
// Chromium's MapCertStatusToNetError, so it never reaches the accept path.
const ERR_CERT_AUTHORITY_INVALID = -202;

// Special values accepted by the setCertificateVerifyProc callback.
const VERIFY_ACCEPT = 0;
const VERIFY_USE_CHROMIUM_RESULT = -3;

/**
 * Installs a session-level certificate verify proc so `customCACertsFingerprints`
 * also applies to connections that never surface a certificate error to a window.
 *
 * The `certificate-error` event only fires when a page load reports the error, so
 * behind a proxy that intercepts every TLS connection the allowlist never got a
 * chance to act (issue #2762). This proc runs on every server certificate
 * verification instead.
 *
 * Nothing is installed when no fingerprints are configured, so the default
 * behaviour is untouched. When a fingerprint is configured we still defer to
 * Chromium for anything that is not an untrusted-authority failure, so this can
 * only ever accept a certificate the user explicitly allowlisted.
 *
 * Accepting overrides Chromium's whole verification for that connection, and the
 * authority error masks the lower-ranked ones, so the proc repeats the checks an
 * accepted connection would otherwise skip: that the allowlisted certificate
 * really signed the chain, the validity window, and the host name. Trusting the
 * CA through the NSS database keeps every Chromium check in place and remains
 * the stricter option; see docs-site/docs/certificate.md.
 *
 * @param {Object} config - App configuration containing customCACertsFingerprints
 * @param {Electron.App} app - Electron app, used to catch sessions as they are created
 * @param {Electron.Session} defaultSession - Session that may already exist
 */
exports.installCertificateVerifyProc = function installCertificateVerifyProc(
  config,
  app,
  defaultSession,
) {
  const fingerprints = config.customCACertsFingerprints || [];
  if (fingerprints.length === 0) {
    return;
  }

  // This proc runs per handshake, and behind an intercepting proxy a misconfigured
  // fingerprint fails every one of them. Report each outcome once so a persistent
  // misconfiguration is still visible without flooding the log.
  let warnedNotInAllowlist = false;

  const verifyProc = (request, callback) => {
    if (request.verificationResult === "OK") {
      callback(VERIFY_USE_CHROMIUM_RESULT);
      return;
    }

    if (!isUntrustedAuthority(request)) {
      callback(VERIFY_USE_CHROMIUM_RESULT);
      return;
    }

    // validatedCertificate, not certificate: the latter is linked positionally
    // from whatever the server sent. Neither is proof of issuance, though. When
    // verification fails, Chromium still returns the path it assembled by issuer
    // name, and a certificate signed by a different key under the same name sits
    // in it next to the allowlisted CA's public certificate. findAllowlistedIssuer
    // therefore checks every signature up to the allowlisted entry itself.
    const chain = getChain(request.validatedCertificate);

    const refusal = checkAllowlistedChain(chain, fingerprints, request.hostname);
    if (refusal === null) {
      console.debug("[CERT] Accepting allowlisted certificate authority");
      callback(VERIFY_ACCEPT);
      return;
    }
    if (refusal !== "not-allowlisted") {
      reportRefusal(refusal);
      callback(VERIFY_USE_CHROMIUM_RESULT);
      return;
    }

    if (!warnedNotInAllowlist) {
      warnedNotInAllowlist = true;
      console.warn("[CERT] Certificate authority not in allowlist for request");
    }
    callback(VERIFY_USE_CHROMIUM_RESULT);
  };

  const applyTo = (targetSession) => {
    try {
      targetSession.setCertificateVerifyProc(verifyProc);
    } catch (error) {
      console.error("[CERT] Could not install certificate verify proc", {
        message: error.message,
      });
    }
  };

  if (defaultSession) {
    applyTo(defaultSession);
  }
  // Profile partitions get their own session, so catch them as they appear.
  app.on("session-created", applyTo);

  console.info("[CERT] Custom CA allowlist active", { count: fingerprints.length });
};

/**
 * Whether a failed verification was caused by an untrusted issuing authority.
 * @param {Object} request - setCertificateVerifyProc request
 * @returns {boolean}
 */
function isUntrustedAuthority(request) {
  return (
    request.errorCode === ERR_CERT_AUTHORITY_INVALID ||
    (typeof request.verificationResult === "string" &&
      request.verificationResult.includes("CERT_AUTHORITY_INVALID"))
  );
}

/**
 * Collects every certificate in a chain.
 *
 * The links come from Electron as it assembled them, by issuer name, and prove
 * nothing about who signed what; findAllowlistedIssuer checks that. Matching any
 * entry rather than only the root matters because an intercepting proxy often
 * serves an incomplete chain, in which case the root is absent.
 *
 * @param {Electron.Certificate} cert - Leaf certificate
 * @returns {Electron.Certificate[]} Certificates, leaf first
 */
function getChain(cert) {
  const chain = [];
  let current = cert;
  while (current) {
    chain.push(current);
    current = current.issuerCert === current ? null : current.issuerCert;
  }
  return chain;
}

/**
 * Whether a certificate's validity window covers the current time. Returns false
 * when the dates are missing, so an unverifiable certificate is never accepted.
 * @param {Electron.Certificate} cert
 * @returns {boolean}
 */
function isCurrentlyValid(cert) {
  const nowInSeconds = Date.now() / 1000;
  return (
    typeof cert.validStart === "number" &&
    typeof cert.validExpiry === "number" &&
    nowInSeconds >= cert.validStart &&
    nowInSeconds <= cert.validExpiry
  );
}

/**
 * Position of the first allowlisted certificate in the chain, provided every
 * certificate below it was really issued by the one above, or -1.
 *
 * The chain Electron hands over is assembled by issuer name and is not proof of
 * issuance when verification failed: a certificate signed by another key under
 * the allowlisted CA's name is linked to that CA's genuine, public certificate.
 * So each link up to the match is checked here: issuer and subject agree, the
 * issuer is a CA, and its key made the signature. An allowlisted leaf (position
 * 0) needs no link.
 *
 * @param {Electron.Certificate[]} chain - Certificates, leaf first
 * @param {string[]} fingerprints - Allowlisted fingerprints
 * @returns {number}
 */
function findAllowlistedIssuer(chain, fingerprints) {
  const index = chain.findIndex((cert) => fingerprints.includes(cert.fingerprint));
  if (index === -1) return { index, reason: "not-allowlisted" };
  if (index === 0) return { index, reason: null };
  try {
    const parsed = chain.slice(0, index + 1).map((cert) => new X509Certificate(cert.data));
    for (let i = 0; i < index; i++) {
      const issuer = parsed[i + 1];
      // Signature first, so the message names what is really wrong: a key that
      // did not sign is a different problem from a signer not allowed to.
      if (!parsed[i].verify(issuer.publicKey)) {
        return { index: -1, reason: "not-issued" };
      }
      if (!issuer.ca) {
        return { index: -1, reason: "not-a-ca" };
      }
      // checkIssued adds the name link and the issuer's key usage (keyCertSign).
      if (!parsed[i].checkIssued(issuer)) {
        return { index: -1, reason: "cannot-sign" };
      }
    }
    return { index, reason: null };
  } catch {
    // Unparseable or missing certificate data cannot be checked, so it never matches.
    return { index: -1, reason: "unreadable" };
  }
}

/**
 * Why an allowlisted chain is refused, or null when it is accepted: the
 * issuance checks of findAllowlistedIssuer, then the validity window, then the
 * host name. "not-allowlisted" means no certificate in it is configured.
 *
 * @param {Electron.Certificate[]} chain - Certificates, leaf first
 * @param {string[]} fingerprints - Allowlisted fingerprints
 * @param {string} hostname - Host being connected to
 * @returns {null|"not-allowlisted"|"not-issued"|"not-a-ca"|"cannot-sign"|"unreadable"|"out-of-date"|"wrong-host"}
 */
function checkAllowlistedChain(chain, fingerprints, hostname) {
  const { reason } = findAllowlistedIssuer(chain, fingerprints);
  if (reason) return reason;
  // Chromium reports only the most serious error, and CERT_STATUS_DATE_INVALID
  // ranks below CERT_STATUS_AUTHORITY_INVALID (net/cert/cert_status_flags.cc),
  // so an untrusted *and* expired certificate arrives here as -202. Check the
  // validity window ourselves rather than letting the expiry pass unnoticed.
  if (!chain.every(isCurrentlyValid)) return "out-of-date";
  // CERT_STATUS_COMMON_NAME_INVALID ranks below the authority error too, and
  // accepting replaces Chromium's whole verdict, so the name is ours to check.
  if (!matchesHostname(chain[0], hostname)) return "wrong-host";
  return null;
}

const CERTIFICATE_DOCS = "https://ismaelmartinez.github.io/teams-for-linux/certificate";

// What to tell the user for each refusal. Each starts with the message the
// documentation's log table lists, then says how to fix it. No host names or
// fingerprints: the docs explain how to inspect the chain locally.
const REFUSAL_MESSAGES = {
  "not-issued":
    "[CERT] Allowlisted authority did not issue the presented certificate: the chain names it, " +
    "but its key did not sign the certificate below it. If this is your own proxy or server, " +
    "check that it serves certificates signed by the allowlisted CA.",
  "not-a-ca":
    "[CERT] Allowlisted authority did not issue the presented certificate: it signed it, but is " +
    "not marked as a CA (basicConstraints CA:TRUE). Reissue it as a CA, or import it into the " +
    "NSS database instead of allowlisting it.",
  "cannot-sign":
    "[CERT] Allowlisted authority did not issue the presented certificate: it signed it, but its " +
    "key usage does not allow signing certificates (keyCertSign), or the server certificate's " +
    "issuer name does not match it. Reissue the CA with keyUsage keyCertSign.",
  unreadable:
    "[CERT] Allowlisted authority did not issue the presented certificate: the chain could not " +
    "be read, so it was not checked.",
  "out-of-date":
    "[CERT] Allowlisted authority presented an out-of-date certificate: a certificate in the " +
    "chain has expired or is not valid yet. Renew it, and check the system clock.",
  "wrong-host":
    "[CERT] Allowlisted authority presented a certificate for another host: the server " +
    "certificate must name the host being contacted in its Subject Alternative Name. Reissue it " +
    "with that name.",
};

// Each refusal reason is logged once per run: the verify proc runs on every
// handshake, and behind an intercepting proxy every one of them fails the same way.
const reportedRefusals = new Set();

function reportRefusal(reason) {
  if (reportedRefusals.has(reason)) return;
  reportedRefusals.add(reason);
  console.error(`${REFUSAL_MESSAGES[reason] ?? "[CERT] Allowlisted certificate refused."} See ${CERTIFICATE_DOCS}`);
}

/**
 * Whether the leaf certificate is valid for the host the connection is for.
 * Returns false when either is missing or unparseable.
 * @param {Electron.Certificate} cert - Leaf certificate
 * @param {string} hostname - Host being connected to
 * @returns {boolean}
 */
function matchesHostname(cert, hostname) {
  if (typeof hostname !== "string" || hostname === "" || typeof cert?.data !== "string") return false;
  try {
    const x509 = new X509Certificate(cert.data);
    const host = hostname.replace(/^\[|\]$/g, "");
    return (net.isIP(host) ? x509.checkIP(host) : x509.checkHost(host)) !== undefined;
  } catch {
    return false;
  }
}

/**
 * Host name of a URL, or an empty string when it cannot be parsed.
 * @param {string} url
 * @returns {string}
 */
function hostnameOf(url) {
  try {
    return new URL(url).hostname;
  } catch {
    return "";
  }
}

/**
 * Recursively traverses the certificate chain to find the root issuer.
 * This is necessary because certificates can have intermediate CAs,
 * and we need to validate against the actual root certificate authority.
 *
 * @param {Electron.Certificate} cert - Certificate to examine
 * @returns {Electron.Certificate} The root issuer certificate
 */
function getCertIssuer(cert) {
  if ("issuerCert" in cert && cert.issuerCert === cert) {
    return cert;
  }
  if ("issuerCert" in cert) {
    return getCertIssuer(cert.issuerCert);
  }
  return cert;
}
