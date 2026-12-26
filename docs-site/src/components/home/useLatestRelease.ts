import {useEffect, useState} from 'react';

const REPO = 'IsmaelMartinez/teams-for-linux';
export const RELEASES_URL = `https://github.com/${REPO}/releases/latest`;

export type Downloads = {
  version: string | null;
  windows: string;
  macArm: string;
  macIntel: string;
};

// Until GitHub answers, or if it never does, every button opens the release page.
const FALLBACK: Downloads = {
  version: null,
  windows: RELEASES_URL,
  macArm: RELEASES_URL,
  macIntel: RELEASES_URL,
};

type Asset = {name: string; browser_download_url: string};

export default function useLatestRelease(): Downloads {
  const [downloads, setDownloads] = useState(FALLBACK);

  useEffect(() => {
    const controller = new AbortController();

    async function load() {
      try {
        const response = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, {
          signal: controller.signal,
        });
        if (!response.ok) return;
        const release = await response.json();
        const assets: Asset[] = release.assets ?? [];
        const link = (matches: (name: string) => boolean) =>
          assets.find(({name}) => matches(name))?.browser_download_url ?? RELEASES_URL;

        setDownloads({
          version: release.tag_name ?? null,
          windows: link((name) => name.endsWith('.exe')),
          macArm: link((name) => name.endsWith('-arm64.dmg')),
          macIntel: link((name) => name.endsWith('.dmg') && !name.endsWith('-arm64.dmg')),
        });
      } catch {
        // Offline, blocked or rate limited: the fallback links still work.
      }
    }

    void load();
    return () => controller.abort();
  }, []);

  return downloads;
}
