# Certificate Management

Configure custom CA certificates for corporate environments and self-signed certificates.

:::note
See [Configuration Documentation](configuration.md) for all available options.
:::

## Getting custom CA Certs fingerprints

The expected fingerprints are of the form `sha256/<base64 encoded sha256sum>`.
Tools like openssl usually deliver the sha256sum encoded in hexadecimal format.
If you have access to the nodejs console, the fingerprint of the CA that cannot
be validated will be printed out. You can then start teams-for-linux again with

```bash
teams-for-linux --auth.customCACertificateFingerprints sha256/YOUR-CERTIFICATE-FINGERPRINT [--auth.customCACertificateFingerprints ANOTHER-FINGERPRINT-IF-NEEDED]
```

If you already have the certificate in a file locally, you can calculate the
expected fingerprint with the following command:

```bash
echo sha256/$(openssl x509 -in /path/to/certificate -noout -fingerprint -sha256 | sed -e "s/^.*=//g" -e "s/://g" | xxd -r -p | base64)
```

To have your custom certs recognized on every run, add them to your
`~/.config/teams-for-linux/config.json`

```json
{
  "auth": {
    "customCACertificateFingerprints": [
      "sha256/YOUR-CERTIFICATE-FINGERPRINT-HERE",
      "sha256/ANOTHER-CERTIFICATE-FINGERPRINT-IF-NEEDED"
    ]
  }
}
```

## Linux: the system CA store is not enough

On Linux, Chromium (and therefore Electron, and therefore this app) does not read the
system OpenSSL trust store. It reads a per-user [NSS shared database](https://wiki.mozilla.org/NSS_Shared_DB_And_LINUX)
plus a single PKCS#11 module loaded by filename, `libnssckbi.so`.

The practical consequence differs by distribution:

*   **Debian and Ubuntu** ship the stock NSS built-in roots module. Installing a CA into
    `/usr/local/share/ca-certificates/` and running `update-ca-certificates` has **no effect**
    on this app. You must import the certificate into the NSS database yourself, as below.
    ([Debian bug 704180](https://bugs.debian.org/704180) tracks changing this, open since 2013.)
*   **Fedora, RHEL and openSUSE** replace `libnssckbi.so` with `p11-kit-trust` through
    `update-alternatives`, so certificates added with `update-ca-trust` are picked up
    automatically for every user and no extra step is needed.

:::note
`auth.customCACertificateFingerprints` is checked on every TLS verification, so it also covers a proxy
that intercepts every connection. Before accepting a connection the app checks that the
allowlisted certificate really signed the presented chain, that every certificate in it is within
its validity period, and that the server certificate is for the host being contacted. An allowlisted
authority that signs other certificates must be marked as a CA (`basicConstraints CA:TRUE`), as
every TLS-inspecting proxy root is; a certificate without that flag is only accepted as the
server certificate itself. Importing the
CA into NSS, as below, is still the stricter option: the allowlist replaces Chromium's verdict for
that connection, whereas a CA trusted through NSS keeps every Chromium check in place. Prefer the
NSS import where you can, and use the allowlist when you cannot modify the trust store.
:::

### Importing a corporate CA into the NSS database

Install the NSS tools first: `libnss3-tools` on Debian/Ubuntu, `nss-tools` on Fedora,
`mozilla-nss-tools` on openSUSE.

If you already have the CA certificate as a file, skip to the import in step 4 and point
`-i` at your own file. Otherwise capture the chain the proxy presents:

```bash
# 1. Capture the chain (any HTTPS host works)
openssl s_client -connect teams.cloud.microsoft:443 -servername teams.cloud.microsoft \
  -showcerts </dev/null 2>/dev/null > raw.txt

# 2. Split it into individual PEM files
awk 'BEGIN{n=-1} /-----BEGIN CERTIFICATE-----/{n++} n>=0{print > sprintf("chain-%02d.pem",n)}' raw.txt

# 3. Identify them (the self-signed one, where subject equals issuer, is the root)
for f in chain-*.pem; do printf "%s : " "$f"; openssl x509 -in "$f" -noout -subject -issuer; done

# 4. Import the root as a trusted SSL CA, and any intermediate untrusted
certutil -d sql:$HOME/.pki/nssdb -A -n "CorpRootCA"  -t "C,,"  -a -i chain-02.pem
certutil -d sql:$HOME/.pki/nssdb -A -n "CorpProxyCA" -t ",,"   -a -i chain-01.pem
```

The trust flags matter. `C,,` marks the root as trusted for issuing SSL server certificates,
which is the minimum this needs. An intermediate is imported with `,,` so it can be used to
build the chain without itself becoming a trust anchor. Avoid broader flags such as `CT,C,C`,
which would additionally trust the certificate for email and object signing.

Restart Teams for Linux afterwards. You can confirm what is trusted with
`certutil -d sql:$HOME/.pki/nssdb -L`.

Importing the intermediate as well as the root matters when the proxy serves an incomplete
chain. Chromium only follows plain `http` AIA URLs to fetch a missing issuer, so a proxy
that publishes an `https` AIA URL (or none) leaves the chain unbuildable unless the
intermediate is present locally.

#### Which database path to use

Since Chromium 146 the default database is `${XDG_DATA_HOME:-$HOME/.local/share}/pki/nssdb`.
The legacy `~/.pki/nssdb` is still preferred when that directory already exists, which is why
the commands above work: `certutil` creates it, and the app then uses it on the next start.
On a profile where `~/.pki/nssdb` was never created, the app reads the newer location, so
adjust the `-d sql:` path if you want to import there instead.

#### Confined packages

Snap and Flatpak remap `HOME`, so the database lives inside the app's own directory. Both
candidate paths above still apply, just relative to the remapped home:

*   **Snap:** `~/snap/teams-for-linux/current/.pki/nssdb`, or
    `~/snap/teams-for-linux/current/.local/share/pki/nssdb`
*   **Flatpak:** `~/.var/app/com.github.IsmaelMartinez.teams_for_linux/.pki/nssdb`, or
    `~/.var/app/com.github.IsmaelMartinez.teams_for_linux/data/pki/nssdb`

The config file is remapped the same way, which is a common reason
`auth.customCACertificateFingerprints` looks like it is being ignored on these packages. See
[Configuration](configuration.md) for the config locations.

## Corporate Certificate Scenarios

### Self-signed and internal certificates

A certificate you made yourself works with `auth.customCACertificateFingerprints`, in either of
two shapes. The app checks each against the same rules as a proxy certificate, so the
certificate has to meet them:

*   **One self-signed certificate used directly by the server.** Allowlist the certificate's own
    fingerprint. It must name the host the app connects to in its Subject Alternative Name, and
    be within its validity period.
*   **Your own CA that signs the server certificates.** Allowlist the CA. The CA must be marked
    as one (`basicConstraints CA:TRUE`), and each server certificate it signs must name its host
    in its Subject Alternative Name. One CA then covers every server it signs for.

A certificate that names another host, has expired, or was not really signed by the
allowlisted CA is refused, and the log says which (see
[log messages](#log-messages-from-the-certificate-check) below).

#### Check an existing certificate

```bash
openssl x509 -in certificate.pem -noout -subject -dates -ext basicConstraints,subjectAltName
```

For a CA, look for `CA:TRUE`. For a server certificate, look for the host name under
`X509v3 Subject Alternative Name`. Chromium ignores the `CN` when the certificate has a
Subject Alternative Name, and expects one.

#### Create a CA and sign a server certificate

Replace `teams-proxy.example.internal` with your server's host name.

```bash
# The CA, valid for five years, marked as a CA
openssl req -x509 -new -newkey rsa:3072 -nodes -keyout internal-ca.key -out internal-ca.pem \
  -days 1825 -subj "/CN=Example Internal CA" \
  -addext "basicConstraints=critical,CA:TRUE" -addext "keyUsage=critical,keyCertSign,cRLSign"

# A key and signing request for the server
openssl req -new -newkey rsa:2048 -nodes -keyout server.key -out server.csr \
  -subj "/CN=teams-proxy.example.internal"

# The server certificate, signed by the CA, naming its host
cat > server.ext <<'EXT'
basicConstraints=CA:FALSE
keyUsage=critical,digitalSignature,keyEncipherment
extendedKeyUsage=serverAuth
subjectAltName=DNS:teams-proxy.example.internal
EXT
openssl x509 -req -in server.csr -CA internal-ca.pem -CAkey internal-ca.key -CAcreateserial \
  -out server.pem -days 397 -extfile server.ext

# Check that the CA really signed it
openssl verify -CAfile internal-ca.pem server.pem
```

Configure the server with `server.key` and a certificate file that holds the server
certificate followed by the CA:

```bash
cat server.pem internal-ca.pem > fullchain.pem
```

The app can only match an allowlisted fingerprint against certificates the server sends, so with
the fingerprint allowlist the server must send `internal-ca.pem` too. With the NSS import it is
optional, but harmless. Keep `internal-ca.key` private: anyone who has it can issue certificates
the app will accept.

For a single self-signed server certificate instead:

```bash
openssl req -x509 -newkey rsa:2048 -nodes -keyout server.key -out server.pem -days 397 \
  -subj "/CN=intranet.example.internal" -addext "subjectAltName=DNS:intranet.example.internal"
```

#### Register it with the app

1.  **Preferred: import it into the NSS database**, as described in
    [Importing a corporate CA into the NSS database](#importing-a-corporate-ca-into-the-nss-database),
    with `-i internal-ca.pem` (or `-i server.pem` for a single self-signed certificate). Chromium
    then trusts it with all of its own checks in place, and nothing needs to be configured in
    the app.
2.  **Or allowlist its fingerprint.** The server must then send the CA certificate along with
    its own (the `fullchain.pem` above), since the app has no other copy of it. Compute the
    fingerprint from the CA (or the single self-signed certificate) and add it to
    `auth.customCACertificateFingerprints` as shown [above](#getting-custom-ca-certs-fingerprints):

    ```bash
    echo sha256/$(openssl x509 -in internal-ca.pem -outform der | openssl dgst -sha256 -binary | base64)
    ```

Restart Teams for Linux after either change.

#### A proxy root without `CA:TRUE`

Since 2.35.1 an allowlisted certificate that signs other certificates must be marked as a CA.
Roots generated by TLS-inspecting proxies carry that flag. An old or hand-made root may not:
the log then shows `Allowlisted authority did not issue the presented certificate`. Reissue the
root with `basicConstraints=critical,CA:TRUE` (most proxy products can regenerate their root),
then update the fingerprint or the NSS import.

### Corporate Proxy Certificates

Many corporate environments use proxy servers with custom certificates:

```json
{
  "auth": {
    "customCACertificateFingerprints": [
      "sha256/YOUR-CORPORATE-PROXY-CERT-FINGERPRINT"
    ]
  },
  "network": {
    "proxyServer": "proxy.company.com:8080"
  }
}
```

### Multiple Certificate Authorities

For environments with multiple custom CAs:

```json
{
  "auth": {
    "customCACertificateFingerprints": [
      "sha256/YOUR-ROOT-CA-FINGERPRINT",
      "sha256/YOUR-INTERMEDIATE-CA-FINGERPRINT",
      "sha256/YOUR-PROXY-CA-FINGERPRINT"
    ]
  }
}
```

## Troubleshooting Certificate Issues

### Common Certificate Errors

#### SSL Certificate Verification Failed
```
Error: certificate verify failed: self signed certificate in certificate chain
```

**Solution**: Add the self-signed certificate fingerprint to `auth.customCACertificateFingerprints`.

#### Unknown Certificate Authority
```
Error: certificate verify failed: unable to get local issuer certificate
```

**Solution**: Add your corporate CA certificate fingerprint to the configuration.

### Log messages from the certificate check

These appear in the app's log when `auth.customCACertificateFingerprints` is set:

| Message | Meaning |
|---|---|
| `Certificate authority not in allowlist for request` | No certificate the server sent matches a configured fingerprint. Check the fingerprint, that the server sends the CA certificate, and the config file location on Snap and Flatpak. When a configured certificate is found but fails a check, one of the messages below appears instead. |
| `Allowlisted authority did not issue the presented certificate` | The chain names your CA but was not signed by it, or the CA is not marked `CA:TRUE`. A forged chain is refused this way too. |
| `Allowlisted authority presented a certificate for another host` | The server certificate does not name the host being contacted in its Subject Alternative Name. |
| `Allowlisted authority presented an out-of-date certificate` | A certificate in the chain has expired or is not valid yet. |

### Debugging Certificate Issues

1. **Enable debug logging** to see certificate details:
   ```bash
   ELECTRON_ENABLE_LOGGING=true teams-for-linux
   ```

2. **Check the certificate chain** with openssl:
   ```bash
   openssl s_client -connect teams.cloud.microsoft:443 -showcerts
   ```

3. **Verify your fingerprint calculation** matches the expected format.

### Security Considerations

:::warning Security Notice
- Only add certificate fingerprints from trusted sources
- Regularly review and update certificate fingerprints
- Remove fingerprints for expired or revoked certificates
- Consider using corporate certificate management tools
:::

## Related Documentation

- [Configuration Options](configuration.md) - Complete configuration reference
- [Troubleshooting](troubleshooting.md) - General troubleshooting guide