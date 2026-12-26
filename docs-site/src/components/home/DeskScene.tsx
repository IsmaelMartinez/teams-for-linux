import type {ReactNode} from 'react';
import styles from './home.module.css';

export type Scene = 'available' | 'call' | 'focus' | 'away';

const INK = '#20244a';

// `lamp: null` is a lamp that is switched off.
const LOOK: Record<Scene, {wall: string; sky: string; lamp: string | null; desk: string}> = {
  available: {wall: '#3f4688', sky: '#8fd0ea', lamp: '#ffe08a', desk: '#e0a050'},
  call: {wall: '#54305f', sky: '#8fd0ea', lamp: '#ff5a4d', desk: '#cf7a55'},
  focus: {wall: '#3b3580', sky: '#f3a27c', lamp: '#b79bff', desk: '#a97a86'},
  away: {wall: '#262b57', sky: '#151938', lamp: null, desk: '#7d5f5c'},
};

function Sky({scene}: Readonly<{scene: Scene}>): ReactNode {
  return (
    <g transform="translate(376 26)">
      <rect className={styles.lit} width="112" height="92" rx="6" fill={LOOK[scene].sky} />
      {scene === 'away' ? (
        <>
          <path d="M74 18a20 20 0 1 0 14 34 24 24 0 0 1-14-34z" fill="#ffe9b0" />
          <path d="M20 26h.1M36 56h.1M22 74h.1M48 20h.1" stroke="#fff" strokeWidth="4" strokeLinecap="round" />
        </>
      ) : (
        <>
          <circle cx="82" cy={scene === 'focus' ? 70 : 28} r="14" fill={scene === 'focus' ? '#ffe08a' : '#ffc247'} />
          <path d="M12 56c0-12 16-14 20-5 12-4 18 11 8 15H18c-5 0-7-5-6-10z" fill="#fff" opacity=".85" />
        </>
      )}
      <path d="M0 92V76c24-16 40-10 58 0 18-12 36-12 54-2v18z" fill={INK} opacity=".45" />
      <path d="M56 0v92M0 46h112" stroke="#d9dcf5" strokeWidth="5" />
      <rect width="112" height="92" rx="6" fill="none" stroke="#d9dcf5" strokeWidth="7" />
    </g>
  );
}

function Screen({scene}: Readonly<{scene: Scene}>): ReactNode {
  switch (scene) {
    case 'call':
      return (
        <>
          {[
            {x: 10, wall: '#ffc247', skin: '#8d5a3b', top: '#fff'},
            {x: 80, wall: '#8fd0ea', skin: '#f3c6a5', top: '#3f457b'},
          ].map(({x, wall, skin, top}) => (
            <svg key={x} x={x} y="10" width="64" height="60" viewBox="0 0 64 60" aria-hidden="true">
              <rect width="64" height="60" rx="5" fill={wall} />
              <path d="M10 60c0-18 10-22 22-22s22 4 22 22z" fill={top} />
              <circle cx="32" cy="27" r="12" fill={skin} />
              <path d="M19 27c-2-20 28-20 26 0-8-1-11-4-13-8-3 5-7 7-13 8z" fill="#2a1c1a" />
            </svg>
          ))}
          <rect x="59" y="77" width="36" height="14" rx="7" fill="#e5483f" />
        </>
      );
    case 'focus':
      return (
        <>
          <circle cx="77" cy="42" r="23" fill="#e5483f" />
          <path d="M66 42h22" stroke="#fff" strokeWidth="7" strokeLinecap="round" />
          <rect x="42" y="76" width="70" height="8" rx="4" fill="#a9b1f2" />
        </>
      );
    case 'away':
      return (
        <>
          <circle cx="77" cy="44" r="20" fill="none" stroke="#6c74b8" strokeWidth="5" />
          <path d="M77 33v12l8 5" fill="none" stroke="#6c74b8" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
        </>
      );
    default:
      return (
        <>
          <rect x="12" y="13" width="80" height="19" rx="9" fill="#fff" />
          <rect x="62" y="40" width="80" height="19" rx="9" fill="#a9b1f2" />
          <rect x="12" y="67" width="58" height="19" rx="9" fill="#fff" />
          <circle cx="134" cy="22" r="10" fill="#4fb96f" />
          <path d="m129 22 4 4 6-8" fill="none" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        </>
      );
  }
}

function Lamp({color}: Readonly<{color: string | null}>): ReactNode {
  return (
    <g>
      <g fill="none" strokeLinecap="round">
        <path d="M100 252 66 160 176 84" stroke="#c6cbee" strokeWidth="9" strokeLinejoin="round" />
        <path d="M91 222 74 176M84 148l70-48" stroke="#8b93d8" strokeWidth="3" />
      </g>
      <circle cx="66" cy="160" r="10" fill="#ffc247" />
      <circle cx="66" cy="160" r="4" fill={INK} />
      <path d="M58 264c0-18 84-18 84 0z" fill="#c6cbee" />
      <path d="M100 250c24 0 42 5 42 14h-26c0-7-6-12-16-14z" fill="#8b93d8" />
      <g transform="translate(196 84) rotate(-20)">
        {color && <circle cy="42" r="17" fill="#fff6d8" />}
        <rect x="-12" y="-42" width="24" height="18" rx="6" fill="#8b93d8" />
        <path d="M-48 40C-46-8-24-30 0-30S46-8 48 40z" fill="#fff" />
        <path d="M8-30C28-26 46-6 48 40H22C26 8 20-16 8-30z" fill="#c6cbee" />
        <path d="M-32 22c3-20 10-30 20-36" fill="none" stroke="#e9ebfb" strokeWidth="5" strokeLinecap="round" />
        <ellipse className={styles.lit} cy="40" rx="48" ry="8" fill={color ?? '#4a5191'} />
      </g>
    </g>
  );
}

export default function DeskScene({scene, label}: Readonly<{scene: Scene; label: string}>): ReactNode {
  const {wall, lamp, desk} = LOOK[scene];
  return (
    <svg viewBox="0 0 520 320" role="img" aria-label={label}>
      <defs>
        <linearGradient id="lamp-beam" x1="0" y1="0" x2="0.35" y2="1">
          <stop offset="0" stopColor={lamp ?? wall} stopOpacity=".85" />
          <stop offset="1" stopColor={lamp ?? wall} stopOpacity=".18" />
        </linearGradient>
      </defs>
      <rect className={styles.lit} width="520" height="320" fill={wall} />
      <Sky scene={scene} />
      <rect className={styles.lit} y="262" width="520" height="58" fill={desk} />
      <rect y="306" width="520" height="14" fill={INK} opacity=".25" />
      {lamp && <ellipse cx="300" cy="280" rx="190" ry="15" fill={lamp} opacity=".55" />}

      <rect x="226" y="146" width="174" height="114" rx="9" fill="#14172f" />
      <g transform="translate(236 154)">
        <rect className={styles.lit} width="154" height="98" rx="4" fill={scene === 'away' ? '#1c2047' : '#4b53bc'} />
        <Screen scene={scene} />
      </g>
      <path d="M208 260h210l10 12c1 4-2 6-6 6H204c-4 0-7-2-6-6z" fill="#c6cbee" />
      <path d="M288 260h50l-4 6h-42z" fill="#8b93d8" />

      <path d="M478 246c18-3 18 20-2 18" fill="none" stroke="#f08a7a" strokeWidth="6" />
      <path d="M444 236h36v32c0 6-4 10-10 10h-16c-6 0-10-4-10-10z" fill="#f08a7a" />
      <path d="M468 236h12v32c0 6-4 10-10 10h-6c4-10 5-26 4-42z" fill="#d06d5f" />
      {scene !== 'away' && (
        <path d="M455 226c-6-8 6-12 0-21m15 21c-6-8 6-12 0-21" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" opacity=".6" />
      )}

      {lamp && <path d="M165 138 128 270h352L253 105z" fill="url(#lamp-beam)" opacity=".55" />}
      <Lamp color={lamp} />
    </svg>
  );
}
