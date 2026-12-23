# Build image for Anthropic's OSS Scanner (https://github.com/anthropics/oss-scanner). Not used to build releases.
#
# It follows the e2e_tests job in .github/workflows/build.yml: install without lifecycle scripts, unpack Electron's
# binary, run the unit tests. The app is not packaged; the scanner reads and runs the source.
# The scan that follows this build has no network, so everything it needs is fetched here.
FROM ubuntu:24.04
ENV DEBIAN_FRONTEND=noninteractive \
    LANG=C.UTF-8 \
    LC_ALL=C.UTF-8

# Electron's runtime libraries, xvfb for a display, dbus for the D-Bus features, unzip for the Electron step below.
RUN apt-get update && apt-get install -y --no-install-recommends \
      ca-certificates curl git python3 unzip xz-utils \
      libgtk-3-0t64 libnss3 libasound2t64 libgbm1 libxss1 libxtst6 libnotify4 libsecret-1-0 libatspi2.0-0t64 libuuid1 \
      xvfb xauth xdg-utils dbus dbus-x11 \
    && rm -rf /var/lib/apt/lists/*

# Scanner contract: the checkout lives inside the image, at /src.
COPY . /src
WORKDIR /src

# The newest release of the Node major that .nvmrc names, checked against nodejs.org's SHASUMS256.txt.
RUN set -eu; \
    base="https://nodejs.org/dist/latest-v$(tr -d 'v[:space:]' < .nvmrc | cut -d. -f1).x"; \
    cd /tmp; \
    curl --proto '=https' --tlsv1.2 -fsSL "$base/SHASUMS256.txt" | grep -E ' node-v[0-9.]+-linux-x64\.tar\.xz$' > node.sha256; \
    archive="$(awk '{print $2}' node.sha256)"; \
    curl --proto '=https' --tlsv1.2 -fsSLO "$base/$archive"; \
    sha256sum -c node.sha256; \
    tar -xJf "$archive" -C /usr/local --strip-components=1 --no-same-owner; \
    rm "$archive" node.sha256; \
    node --version

RUN npm ci --ignore-scripts

# Electron's own extraction has been unreliable in CI, so, as there, download the checksum-verified zip with Electron's
# installer and unpack it with the system unzip. The download sometimes drops, so it is tried up to five times.
RUN set -eu; \
    rm -rf node_modules/electron/dist node_modules/electron/path.txt "$HOME/.cache/electron"; \
    zip=""; \
    for attempt in 1 2 3 4 5; do \
      force_no_cache=true node node_modules/electron/install.js || true; \
      mkdir -p "$HOME/.cache/electron"; \
      zip="$(find "$HOME/.cache/electron" -name 'electron-*.zip' | head -1)"; \
      if [ -n "$zip" ]; then break; fi; \
      echo "Electron download attempt $attempt failed"; \
      sleep 3; \
    done; \
    test -n "$zip"; \
    rm -rf node_modules/electron/dist; \
    mkdir -p node_modules/electron/dist; \
    unzip -q -o "$zip" -d node_modules/electron/dist; \
    chmod +x node_modules/electron/dist/electron; \
    printf electron > node_modules/electron/path.txt; \
    rm -rf "$HOME/.cache/electron"; \
    test -x node_modules/electron/dist/electron

# Shows in the build log that the image works. A failing test does not stop the scan.
RUN npm run test:unit || echo "WARNING: unit tests reported failures"

# The scanner runs as root, and Chromium refuses to start as root with its sandbox on.
ENV ELECTRON_DISABLE_SANDBOX=1 \
    npm_config_offline=true
