# Installation Guide

Teams for Linux runs on Linux, [Windows](#windows) and [macOS](#macos). Linux has several installation methods, depending on your distribution.

:::info About Teams for Linux
**Unofficial Microsoft Teams desktop app** that wraps the Teams web version with desktop integration including system notifications, tray integration, custom backgrounds, screen sharing, and multiple account profiles.
:::

## Quick Installation

### Package Repositories (Recommended)

We maintain dedicated deb and rpm repositories hosted with ❤️ by [Nils Büchner](https://github.com/nbuechner).

#### Debian/Ubuntu

```bash
sudo mkdir -p /etc/apt/keyrings
sudo wget -qO /etc/apt/keyrings/teams-for-linux.asc https://repo.teamsforlinux.de/teams-for-linux.asc
sh -c 'echo "Types: deb
URIs: https://repo.teamsforlinux.de/debian/
Suites: stable
Components: main
Signed-By: /etc/apt/keyrings/teams-for-linux.asc
Architectures: amd64" | sudo tee /etc/apt/sources.list.d/teams-for-linux.sources'
sudo apt update && sudo apt install teams-for-linux
```

#### RHEL/Fedora/CentOS

```bash
curl -1sLf -o /tmp/teams-for-linux.asc https://repo.teamsforlinux.de/teams-for-linux.asc
sudo rpm --import /tmp/teams-for-linux.asc
sudo curl -1sLf -o /etc/yum.repos.d/teams-for-linux.repo https://repo.teamsforlinux.de/rpm/teams-for-linux.repo
sudo dnf install teams-for-linux
```

#### Beta Channel (Pre-releases)

New versions are published to a `beta` channel first and promoted to `stable` after a few days of testing. Follow the beta channel if you want pre-releases and want to help test them before promotion.

**Debian/Ubuntu** — same source as stable, with `Suites: beta`:

```bash
sudo mkdir -p /etc/apt/keyrings
sudo wget -qO /etc/apt/keyrings/teams-for-linux.asc https://repo.teamsforlinux.de/teams-for-linux.asc
sh -c 'echo "Types: deb
URIs: https://repo.teamsforlinux.de/debian/
Suites: beta
Components: main
Signed-By: /etc/apt/keyrings/teams-for-linux.asc
Architectures: amd64" | sudo tee /etc/apt/sources.list.d/teams-for-linux-beta.sources'
sudo apt update && sudo apt install teams-for-linux
```

**RHEL/Fedora/CentOS** — use the beta repository:

```bash
curl -1sLf -o /tmp/teams-for-linux.asc https://repo.teamsforlinux.de/teams-for-linux.asc
sudo rpm --import /tmp/teams-for-linux.asc
sudo curl -1sLf -o /etc/yum.repos.d/teams-for-linux-beta.repo https://repo.teamsforlinux.de/rpm-beta/teams-for-linux-beta.repo
sudo dnf install teams-for-linux
```

To return to stable releases, change `Suites: beta` back to `Suites: stable` (Debian/Ubuntu), or remove `/etc/yum.repos.d/teams-for-linux-beta.repo` and reinstall from the stable repository (RHEL/Fedora/CentOS).

## Distribution-Specific Packages

### Arch Linux (AUR)

```bash
# Using yay
yay -S teams-for-linux

# Using paru
paru -S teams-for-linux

# Manual AUR build
git clone https://aur.archlinux.org/teams-for-linux.git
cd teams-for-linux
makepkg -si
```

[![AUR: teams-for-linux](https://img.shields.io/badge/AUR-teams--for--linux-blue.svg)](https://aur.archlinux.org/packages/teams-for-linux)

### Ubuntu (Pacstall)

```bash
# Install Pacstall first (if not already installed)
sudo bash -c "$(curl -fsSL https://pacstall.dev/q/install)"

# Install Teams for Linux
pacstall -I teams-for-linux-deb
```

[![Pacstall: teams-for-linux-deb](https://img.shields.io/badge/Pacstall-teams--for--linux--deb-00958C)](https://github.com/pacstall/pacstall-programs/tree/master/packages/teams-for-linux-deb)

### Vylen Linux

```bash
sudo emerald install teams-for-linux
```

[![Vylen Linux: teams-for-linux](https://img.shields.io/badge/Vylen_Linux-teams--for--linux-green)](https://vylen.gitlab.io/packages/#teams-for-linux)

### Snap Store

```bash
sudo snap install teams-for-linux
```

:::tip Audio/Webcam Hotplug on Modern Distros
On Ubuntu 24.04+ or distributions with AppArmor 4.x, connect the `hardware-observe` interface to allow media device hotplug detection via netlink without AppArmor sandbox denial loops:

```bash
sudo snap connect teams-for-linux:hardware-observe
```
:::

:::tip Update Frequency
Flatpak is the slowest update channel — it only receives a new version after the release has reached 100% across all other channels. Snap stable is the next slowest, with manual promotion after testing. If you prefer fewer update notifications, these are good choices. See the [Release Cadence](development/manual-release-process.md#release-cadence) section for details.
:::

[![Get it from the Snap Store](https://snapcraft.io/static/images/badges/en/snap-store-black.svg)](https://snapcraft.io/teams-for-linux)

### Flathub

```bash
flatpak install flathub com.github.IsmaelMartinez.teams_for_linux
```

<a href='https://flathub.org/apps/details/com.github.IsmaelMartinez.teams_for_linux'><img width='170' alt='Download on Flathub' src='https://flathub.org/assets/badges/flathub-badge-en.png'/></a>

#### Flathub Beta Channel (Pre-releases)

Pre-releases are published to the Flathub beta remote before they reach the stable Flathub build. Following the beta remote is the most useful thing a Flatpak user can do for this project, because sandbox and permission changes can be built by the Flathub buildbot but cannot be tested by the maintainer, who has no Linux desktop available.

```bash
flatpak remote-add --if-not-exists flathub-beta https://flathub.org/beta-repo/flathub-beta.flatpakrepo
flatpak install flathub-beta com.github.IsmaelMartinez.teams_for_linux//beta
```

The beta build is a separate branch of the same application ID, so it installs alongside the stable one rather than replacing it. That matters when you launch it: the desktop launcher and a bare `flatpak run com.github.IsmaelMartinez.teams_for_linux` both keep starting the stable build, so run the beta explicitly, otherwise you will think you are testing the pre-release when you are not.

```bash
flatpak run com.github.IsmaelMartinez.teams_for_linux//beta
```

To go back to stable, remove the beta branch:

```bash
flatpak uninstall com.github.IsmaelMartinez.teams_for_linux//beta
```

If the install fails with the app not being found on `flathub-beta`, there is no beta build published at the moment. The beta remote only carries a build while a pre-release is being tested, so use the stable Flathub install above and try again after the next release.

:::note
The beta remote carries pre-release builds and packaging changes that are still being validated, so expect the occasional rough edge. If you hit one, please [open an issue](https://github.com/IsmaelMartinez/teams-for-linux/issues) and mention that you are on the beta remote.
:::

## Manual Installation

### Download from GitHub Releases

1. Go to [GitHub Releases](https://github.com/IsmaelMartinez/teams-for-linux/releases)
2. Download the appropriate package for your system:
   - **AppImage** - Universal Linux package
   - **deb** - Debian/Ubuntu package
   - **rpm** - Red Hat/Fedora package
   - **snap** - Universal snap package
   - **tar.gz** - Portable archive

Packages are built for x86_64 and arm64. 32-bit ARM (armv7l) builds ended with the move to Electron 44, which no longer ships 32-bit binaries; existing armv7l installs keep working but receive no further updates.

### Verify a Download

Each file on a release page shows its SHA-256 digest next to the file name, so you can compare it with the output of `sha256sum` on the file you downloaded. For a stronger check, the deb, rpm, AppImage, tar.gz, macOS and Windows files are also covered by a build provenance attestation. With the [GitHub CLI](https://cli.github.com/) installed, this command confirms the file was built by this repository's build workflow from the `main` branch and has not changed since:

```bash
gh attestation verify teams-for-linux_*.deb \
  --repo IsmaelMartinez/teams-for-linux \
  --signer-workflow IsmaelMartinez/teams-for-linux/.github/workflows/build.yml \
  --source-ref refs/heads/main
```

`--repo` alone would accept a file attested by any workflow or branch of the repository; the two extra flags tie the check to the release pipeline. The command exits with an error if no matching attestation is found. Attestations exist only for releases built after this check was added, so older releases will not verify. The snap package is built and published by a separate workflow and is not covered.

### Package Installation

#### Debian/Ubuntu (.deb)

```bash
sudo dpkg -i teams-for-linux_*.deb
sudo apt-get install -f  # Fix dependencies if needed
```

#### Red Hat/Fedora (.rpm)

From 2.39.0 the rpms on the release page are signed. RPM 6 (Fedora 45 and later) refuses a package it cannot verify, so import the signing key once before you install:

```bash
curl -fsSLo rpm-signing-key.asc https://ismaelmartinez.github.io/teams-for-linux/rpm-signing-key.asc
gpg --show-keys --with-fingerprint rpm-signing-key.asc
sudo rpm --import rpm-signing-key.asc
```

The second command should print this fingerprint: `266C 1C28 FEA2 4F2D BA70  3893 F678 0700 89E5 658A`.

This key is only for rpms downloaded from GitHub Releases. The [package repository](#rhelfedoracentos) has its own key.

Then install the package:

```bash
# Fedora
sudo dnf install teams-for-linux-*.rpm

# RHEL/CentOS
sudo rpm -i teams-for-linux-*.rpm
```

#### AppImage

```bash
# Make executable
chmod +x teams-for-linux-*.AppImage

# Run directly
./teams-for-linux-*.AppImage

# For better desktop integration, use AppImageLauncher
```

:::tip AppImage Integration
For AppImage files, install [`AppImageLauncher`](https://github.com/TheAssassin/AppImageLauncher) for better desktop integration, including automatic menu entries and file associations.
:::

:::note FUSE requirement
From 2.30.0 the AppImage uses the static AppImage runtime, so `libfuse2` is no longer needed. It still mounts itself through FUSE, which needs the `fusermount` or `fusermount3` command (the `fuse` or `fuse3` package; most desktop distributions install one). Where FUSE is not available at all, such as in some containers, run it with `./teams-for-linux-*.AppImage --appimage-extract-and-run`.
:::

#### Portable Installation (tar.gz)

```bash
# Extract (use the name of the file you downloaded; ARM64 names end in -arm64)
tar -xzf teams-for-linux-2.37.0.tar.gz

# Run (the folder has the same name, without .tar.gz)
cd teams-for-linux-2.37.0/
./teams-for-linux
```

## Windows

1. Go to the [latest release](https://github.com/IsmaelMartinez/teams-for-linux/releases/latest).
2. Download `teams-for-linux-Setup-<version>.exe`. It is built for 64-bit (x64) Windows.
3. Run the installer.

The installer is not signed with a Windows code-signing certificate, so Windows may warn about an unknown publisher. [Verify the download](#verify-a-download) first if you want to confirm where the file came from.

## macOS

1. Go to the [latest release](https://github.com/IsmaelMartinez/teams-for-linux/releases/latest).
2. Download the disk image for your Mac:
   - **Apple silicon** (M1 and later): `teams-for-linux-<version>-arm64.dmg`
   - **Intel**: `teams-for-linux-<version>.dmg`
3. Open it and copy the app to your Applications folder.

The builds are not notarized by Apple, so macOS blocks the first launch. Open **System Settings → Privacy & Security** and click **Open Anyway**. You do this once per installed version. If macOS says the app is damaged instead, see [macOS refuses to open the app](troubleshooting.md#issue-macos-refuses-to-open-the-app-unverified-developer-or-damaged).

## First Launch

### Quick Start

1. **Launch** the application:
   ```bash
   teams-for-linux
   ```

2. **Sign in** with your Microsoft Teams account

3. **Configure** if needed by creating `~/.config/teams-for-linux/config.json`

### Initial Configuration

For basic usage, no configuration is required. Teams for Linux will work out of the box.

For advanced features, create a configuration file:

```bash
mkdir -p ~/.config/teams-for-linux/
```

Example basic configuration:
```json
{
  "window": {
    "closeOnCross": false,
    "minimized": false
  },
  "notifications": {
    "enabled": true
  }
}
```

See the [Configuration Guide](configuration.md) for all available options.

## Command Line Options

### Basic Usage

```bash
# Standard launch
teams-for-linux

# Use custom config directory
teams-for-linux --user-data-dir=/path/to/custom/profile
```

### Multiple Instances

```bash
# Work profile
teams-for-linux --user-data-dir=~/.config/teams-work --window.class=teams-work

# Personal profile  
teams-for-linux --user-data-dir=~/.config/teams-personal --window.class=teams-personal
```

See [Multiple Instances](multiple-instances.md) for detailed setup.

### Debug Mode

```bash
# Enable debug logging
teams-for-linux --logConfig.transports.console.level=debug

# Show developer tools with Electron logging
ELECTRON_ENABLE_LOGGING=true teams-for-linux
```

## Troubleshooting Installation

### Common Issues

#### Package Dependencies

```bash
# Ubuntu/Debian - fix missing dependencies
sudo apt-get install -f

# Fedora - install missing packages
sudo dnf install missing-package-name
```

#### Audio Not Working

```bash
# Check PulseAudio status
pulseaudio --check

# Restart PulseAudio
pulseaudio --kill && pulseaudio --start
```

#### Permission Issues

```bash
# Add user to audio group
sudo usermod -a -G audio $USER

# Add user to video group (for webcam)
sudo usermod -a -G video $USER

# Log out and back in for changes to take effect
```

### Repository Issues

#### GPG Key Problems

```bash
# Re-import repository key
curl -1sLf -o /tmp/teams-for-linux.asc https://repo.teamsforlinux.de/teams-for-linux.asc
sudo rpm --import /tmp/teams-for-linux.asc  # For RPM systems
```

#### Network/Proxy Issues

```bash
# For corporate environments with proxies
export https_proxy=http://proxy.company.com:8080
```

## Next Steps

After installation:

1. **[Configuration](configuration.md)** - Customize Teams for Linux settings
2. **[Multiple Instances](multiple-instances.md)** - Set up work and personal profiles
3. **[Screen Sharing](screen-sharing.md)** - Configure screen capture
4. **[Troubleshooting](troubleshooting.md)** - Common issues and solutions
5. **[Uninstall Guide](uninstall.md)** - Remove Teams for Linux from your system

## Support

- **Documentation**: [Full documentation](index.md)
- **Issues**: [GitHub Issues](https://github.com/IsmaelMartinez/teams-for-linux/issues)
- **Community**: [Matrix Space](https://matrix.to/#/#teams-for-linux-space:matrix.org)
- **Discussions**: [GitHub Discussions](https://github.com/IsmaelMartinez/teams-for-linux/discussions)

## Related Documentation

- [Configuration Options](configuration.md) - Complete configuration reference
- [Multiple Instances](multiple-instances.md) - Running multiple profiles
- [Troubleshooting](troubleshooting.md) - Common issues and solutions
