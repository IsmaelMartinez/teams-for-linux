import type {ReactNode} from 'react';
import useBaseUrl from '@docusaurus/useBaseUrl';

type Person = {
  x: number;
  y: number;
  wall: string;
  skin: string;
  hair: string;
  top: string;
  long?: boolean;
};

const TILE = {w: 218, h: 128};

const PEOPLE: Person[] = [
  {x: 172, y: 214, wall: '#ffc247', skin: '#8d5a3b', hair: '#2a1c1a', top: '#ffffff', long: true},
  {x: 402, y: 214, wall: '#8fd0ea', skin: '#f3c6a5', hair: '#b4532a', top: '#3f457b'},
  {x: 172, y: 352, wall: '#f08a7a', skin: '#e0a47c', hair: '#33233a', top: '#ffe3a3'},
  {x: 402, y: 352, wall: '#a9b1f2', skin: '#5f3b2a', hair: '#1d1a2c', top: '#ff7a66', long: true},
];

function CallTile({x, y, wall, skin, hair, top, long}: Readonly<Person>): ReactNode {
  return (
    <svg x={x} y={y} width={TILE.w} height={TILE.h} viewBox="0 0 218 128" aria-hidden="true">
      <rect width="218" height="128" rx="8" fill={wall} />
      {long && <path d="M75 62c0-52 68-52 68 0v44H75z" fill={hair} />}
      <path d="M50 128c2-30 26-38 59-38s57 8 59 38z" fill={top} />
      <path d="M97 78h24v16c-6 9-18 9-24 0z" fill={skin} />
      <ellipse cx="109" cy="60" rx="24" ry="28" fill={skin} />
      <path d="M84 57c-2-38 52-38 50 0-8-4-12-10-14-16-8 9-22 14-36 16z" fill={hair} />
      <path d="M101 71q8 7 16 0" fill="none" stroke="#20244a" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}

function MacWindow(): ReactNode {
  return (
    <g>
      <rect x="70" y="26" width="430" height="300" rx="14" fill="#fff" />
      <path d="M70 62V40a14 14 0 0 1 14-14h402a14 14 0 0 1 14 14v22z" fill="#e8eafc" />
      <circle cx="92" cy="44" r="6" fill="#f0665a" />
      <circle cx="112" cy="44" r="6" fill="#ffc247" />
      <circle cx="132" cy="44" r="6" fill="#4fb96f" />
      <text x="285" y="50" textAnchor="middle" fontSize="15" fontWeight="600" fill="#20244a">macOS</text>
      {[82, 122].map((y) => (
        <g key={y}>
          <circle cx="98" cy={y + 12} r="13" fill="#a9b1f2" />
          <rect x="122" y={y} width="150" height="9" rx="4.5" fill="#20244a" />
          <rect x="122" y={y + 16} width="220" height="8" rx="4" fill="#cfd4f5" />
        </g>
      ))}
    </g>
  );
}

function WindowsWindow(): ReactNode {
  return (
    <g>
      <rect x="396" y="74" width="380" height="300" rx="8" fill="#fff" />
      <path d="M396 110V82a8 8 0 0 1 8-8h364a8 8 0 0 1 8 8v28z" fill="#cdeaf6" />
      <text x="414" y="98" fontSize="15" fontWeight="600" fill="#20244a">Windows</text>
      <g stroke="#20244a" strokeWidth="1.6" fill="none">
        <path d="M684 92h11M746 87l10 10m0-10-10 10" />
        <rect x="715" y="87" width="10" height="10" />
      </g>
      {[0, 1, 2].map((row) => (
        <g key={row} transform={`translate(668 ${134 + row * 72})`}>
          <rect width="92" height="54" rx="6" fill={['#8fd0ea', '#ffc247', '#a9b1f2'][row]} />
          <rect x="10" y="13" width="58" height="8" rx="4" fill="#20244a" />
          <rect x="10" y="29" width="40" height="7" rx="3.5" fill="#20244a" opacity=".45" />
        </g>
      ))}
    </g>
  );
}

function CallControls(): ReactNode {
  return (
    <g transform="translate(282 492)" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
      <rect width="228" height="44" rx="22" fill="#3f457b" stroke="none" />
      <g transform="translate(26 10)">
        <rect x="8" y="1" width="8" height="13" rx="4" />
        <path d="M4 11c0 11 16 11 16 0M12 19v4" />
      </g>
      <g transform="translate(76 10)">
        <rect x="0" y="4" width="17" height="16" rx="3" />
        <path d="m17 11 8-5v12l-8-5" />
      </g>
      <g transform="translate(128 10)">
        <rect x="0" y="2" width="26" height="17" rx="3" />
        <path d="M13 14V7m-4 3 4-4 4 4M8 24h10" />
      </g>
      <rect x="172" y="6" width="50" height="32" rx="16" fill="#e5483f" stroke="none" />
      <path d="M186 25c-1-8 23-8 22 0l-5-1v-3c-4-1-8-1-12 0v3z" fill="#fff" strokeWidth="1" />
    </g>
  );
}

function LinuxWindow(): ReactNode {
  return (
    <g>
      <rect x="150" y="162" width="492" height="390" rx="14" fill="#20244a" />
      <text x="396" y="192" textAnchor="middle" fontSize="16" fontWeight="600" fill="#fff">Linux</text>
      <circle cx="616" cy="186" r="11" fill="#3f457b" />
      <path d="m612 182 8 8m0-8-8 8" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" />
      {PEOPLE.map((person) => (
        <CallTile key={`${person.x}-${person.y}`} {...person} />
      ))}
      <CallControls />
    </g>
  );
}

function IncomingCall(): ReactNode {
  return (
    <g transform="translate(536 398)">
      <rect x="5" y="8" width="244" height="84" rx="14" fill="#20244a" opacity=".35" />
      <rect width="244" height="84" rx="14" fill="#fff" />
      <circle cx="40" cy="42" r="22" fill="#ffc247" />
      <path d="M31 36c0-13 18-13 18 0v9l4 6H27l4-6zM36 55q4 4 8 0" fill="#20244a" />
      <text x="76" y="37" fontSize="17" fontWeight="700" fill="#20244a">Incoming call</text>
      <text x="76" y="59" fontSize="15" fill="#4f557f">Design review</text>
    </g>
  );
}

export default function HeroScene({className}: Readonly<{className?: string}>): ReactNode {
  const penguin = useBaseUrl('/img/penguin.webp');
  return (
    <svg
      className={className}
      viewBox="0 0 800 620"
      role="img"
      aria-label="Illustration: the app open in a macOS, a Windows and a Linux window, with a video call running, an incoming call notification and a penguin sitting in front">
      <MacWindow />
      <rect x="402" y="82" width="380" height="300" rx="8" fill="#20244a" opacity=".22" />
      <WindowsWindow />
      <rect x="158" y="172" width="492" height="390" rx="14" fill="#20244a" opacity=".3" />
      <LinuxWindow />
      <IncomingCall />
      <ellipse cx="128" cy="600" rx="122" ry="13" fill="#20244a" opacity=".22" />
      <image href={penguin} x="10" y="322" width="234" height="284" />
    </svg>
  );
}
