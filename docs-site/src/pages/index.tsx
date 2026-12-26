import type {ReactNode} from 'react';
import Layout from '@theme/Layout';
import Link from '@docusaurus/Link';
import useBaseUrl from '@docusaurus/useBaseUrl';
import HeroScene from '../components/home/HeroScene';
import PresenceDemo from '../components/home/PresenceDemo';
import CopyCommand from '../components/home/CopyCommand';
import useLatestRelease, {RELEASES_URL} from '../components/home/useLatestRelease';
import {ProfilesArt, SharingArt, TrayArt} from '../components/home/FeatureArt';
import styles from '../components/home/home.module.css';

const REPO_URL = 'https://github.com/IsmaelMartinez/teams-for-linux';

const FEATURES = [
  {
    Art: TrayArt,
    title: 'Messages find you',
    text: 'Unread counts sit on the tray icon or the macOS Dock, and new messages arrive as normal desktop notifications.',
    link: '/configuration#notification-system',
    linkText: 'Notification options',
  },
  {
    Art: ProfilesArt,
    title: 'Every account in one window',
    text: 'Turn on the profile switcher to keep work, client and personal accounts signed in, each with its own session.',
    link: '/multiple-instances',
    linkText: 'Use several accounts',
  },
  {
    Art: SharingArt,
    title: 'Share the right screen',
    text: 'Pick a screen or a window from live previews. A small floating preview then shows what everyone else can see.',
    link: '/screen-sharing',
    linkText: 'Screen sharing guide',
  },
];

const WORKPLACE = [
  {title: 'Security keys', text: 'Sign in with a YubiKey or another FIDO2 key.', to: '/configuration#webauthn--fido2-security-keys'},
  {title: 'Intune single sign-on', text: 'Uses the Microsoft Identity Broker on Linux.', to: '/intune-sso'},
  {title: 'Company certificates', text: 'Trust your own certificate authority.', to: '/certificate'},
  {title: 'Your own backgrounds', text: 'Serve approved call backgrounds to everyone.', to: '/custom-backgrounds'},
];

function Hero(): ReactNode {
  return (
    <header className={styles.hero}>
      <svg className={styles.bergs} viewBox="0 0 1600 500" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
        <path d="M0 500V300l130-110 90 60 110-140 170 190 120-60 150 160 180-210 130 90 120-150 200 210 100-70 100 90v140z" fill="#5a63c9" />
        <path d="M950 190l130 90-80-10-40 60zM1200 130l200 210-110-40-50 50z" fill="#6a73d6" />
      </svg>
      <div className={styles.heroInner}>
        <div className={styles.heroText}>
          <h1>Microsoft Teams as a proper desktop app</h1>
          <p>
            Teams for Linux is a free, open source app that wraps the Teams web client and adds what a
            browser tab can’t. Despite the name, it runs on Linux, Windows and macOS.
          </p>
          <div className={styles.actions}>
            <a className={styles.primary} href="#install">Get the app</a>
            <Link className={styles.secondary} to="/docs">Read the docs</Link>
          </div>
          <p className={styles.unofficial}>An independent project, not affiliated with Microsoft.</p>
        </div>
        <HeroScene className={styles.scene} />
      </div>
      <svg className={styles.ice} viewBox="0 0 1600 90" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0 34 210 12l240 20 260-18 300 22 250-24 340 18v90H0z" />
      </svg>
    </header>
  );
}

function Install(): ReactNode {
  const {version, windows, macArm, macIntel} = useLatestRelease();
  return (
    <section id="install" className={`${styles.band} ${styles.install}`}>
      <div className={styles.inner}>
        <h2>Install it on your computer</h2>
        <p className={styles.lead}>
          {version ? `The current version is ${version.replace(/^v/, '')}. ` : ''}
          You sign in with the Microsoft account you already use for Teams.
        </p>
        <div className={styles.platforms}>
          <div className={styles.linux}>
            <h3>Linux</h3>
            <dl>
              <dt>Debian, Ubuntu</dt>
              <dd><Link to="/installation#debianubuntu">Add the apt repository</Link></dd>
              <dt>Fedora, RHEL</dt>
              <dd><Link to="/installation#rhelfedoracentos">Add the rpm repository</Link></dd>
              <dt>Flathub</dt>
              <dd><CopyCommand command="flatpak install flathub com.github.IsmaelMartinez.teams_for_linux" /></dd>
              <dt>Snap</dt>
              <dd><CopyCommand command="sudo snap install teams-for-linux" /></dd>
              <dt>Arch</dt>
              <dd><CopyCommand command="yay -S teams-for-linux" /></dd>
            </dl>
            <p>
              AppImage, deb, rpm and tar.gz files for x86_64 and arm64 are on the{' '}
              <Link href={RELEASES_URL}>release page</Link>.
            </p>
          </div>
          <div className={styles.windows}>
            <h3>Windows</h3>
            <p>An installer for 64-bit PCs.</p>
            <a className={styles.download} href={windows}>Download the installer</a>
            <p><Link to="/installation#windows">Windows notes</Link></p>
          </div>
          <div className={styles.mac}>
            <h3>macOS</h3>
            <p>Native builds for both kinds of Mac. The first launch needs a one-time approval.</p>
            <a className={styles.download} href={macArm}>Download for Apple silicon</a>
            <a className={styles.download} href={macIntel}>Download for Intel</a>
            <p><Link to="/installation#macos">First launch on macOS</Link></p>
          </div>
        </div>
      </div>
    </section>
  );
}

function Features(): ReactNode {
  return (
    <section className={styles.band}>
      <div className={styles.inner}>
        <h2>It behaves like the rest of your desktop</h2>
        <div className={styles.features}>
          {FEATURES.map(({Art, title, text, link, linkText}) => (
            <article key={title}>
              <Art />
              <h3>{title}</h3>
              <p>{text}</p>
              <Link to={link}>{linkText}</Link>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

function Automation(): ReactNode {
  return (
    <section className={`${styles.band} ${styles.dark}`}>
      <div className={`${styles.inner} ${styles.split}`}>
        <div>
          <h2>Let your desk know you’re in a call</h2>
          <p>
            Connect the app to an MQTT broker and it publishes your status, calls, camera and microphone.
            Turn a lamp red during meetings, or mute yourself from a button on the desk.
          </p>
          <p>
            Home Assistant finds it by itself. On Linux, your own scripts can use D-Bus instead. Both are
            off until you turn them on.
          </p>
          <div className={styles.links}>
            <Link to="/mqtt-integration">Set up MQTT</Link>
            <Link to="/development/dbus-control">Use D-Bus</Link>
          </div>
        </div>
        <PresenceDemo />
      </div>
    </section>
  );
}

function Workplace(): ReactNode {
  return (
    <section className={styles.band}>
      <div className={`${styles.inner} ${styles.split}`}>
        <div>
          <h2>Works with strict company sign-ins</h2>
          <p>
            If your employer controls how you sign in, the app has options for that. Most are off until you or
            your IT team turn them on.
          </p>
          <p>
            <strong>No telemetry.</strong> The project has no servers, collects nothing about you, and
            blocks a set of Microsoft’s own tracking hosts.
          </p>
          <div className={styles.links}>
            <Link to="/privacy">Privacy and data protection</Link>
            <Link to="/development/security-architecture">Security design</Link>
          </div>
        </div>
        <ul className={styles.workplace}>
          {WORKPLACE.map(({title, text, to}) => (
            <li key={title}>
              <Link to={to}>{title}</Link>
              <span>{text}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function Community(): ReactNode {
  return (
    <section className={`${styles.band} ${styles.community}`}>
      <div className={styles.inner}>
        <div className={styles.communityText}>
          <h2>Built in the open since 2018</h2>
          <p>
            More than 5,000 people have starred the project on GitHub, and it is free software under the
            GPL-3.0 licence. Bug reports, documentation fixes and first pull requests all help.
          </p>
          <div className={styles.actions}>
            <Link className={styles.primary} href={REPO_URL}>See the code on GitHub</Link>
            <Link className={styles.secondary} href={`${REPO_URL}/issues?q=is%3Aissue+is%3Aopen+label%3A%22good+first+issue%22`}>
              Find a first issue
            </Link>
          </div>
          <div className={styles.links}>
            <Link to="/development/contributing">Contributing guide</Link>
            <Link href="https://matrix.to/#/#teams-for-linux-space:matrix.org">Chat on Matrix</Link>
          </div>
        </div>
        <img src={useBaseUrl('/img/penguin.webp')} alt="" width="595" height="721" loading="lazy" />
      </div>
    </section>
  );
}

export default function Home(): ReactNode {
  return (
    <Layout
      title="Desktop app for Microsoft Teams"
      description="Teams for Linux is a free, open source desktop app for Microsoft Teams on Linux, Windows and macOS, with tray icon, notifications, several accounts and home automation.">
      <main className={styles.home}>
        <Hero />
        <Install />
        <Features />
        <Automation />
        <Workplace />
        <Community />
      </main>
    </Layout>
  );
}
