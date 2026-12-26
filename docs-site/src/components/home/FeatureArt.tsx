import type {ReactNode} from 'react';

const INK = '#20244a';

export function TrayArt(): ReactNode {
  return (
    <svg viewBox="0 0 380 240" aria-hidden="true">
      <rect width="380" height="240" fill="#ffc247" />
      <path d="M60 0h320v52H60z" fill={INK} />
      <text x="352" y="33" textAnchor="end" fontSize="17" fontWeight="600" fill="#fff">09:41</text>
      <path d="M250 32v-7m8 7V20m8 12V15" stroke="#fff" strokeWidth="4" strokeLinecap="round" />
      <rect x="192" y="12" width="28" height="28" rx="6" fill="#4b53bc" />
      <path d="M199 20h14m-7 0v14" stroke="#fff" strokeWidth="4" />
      <circle cx="221" cy="14" r="10" fill="#e5483f" />
      <text x="221" y="19" textAnchor="middle" fontSize="14" fontWeight="700" fill="#fff">3</text>
      <rect x="66" y="92" width="290" height="96" rx="14" fill="#d99a1f" />
      <rect x="60" y="84" width="290" height="96" rx="14" fill="#fff" />
      <circle cx="104" cy="132" r="24" fill="#8fd0ea" />
      <path d="M94 126c0-15 20-15 20 0v10l5 7H89l5-7zM99 147q5 5 10 0" fill={INK} />
      <text x="142" y="126" fontSize="18" fontWeight="700" fill={INK}>New message</text>
      <text x="142" y="151" fontSize="16" fill="#4f557f">Lunch at one?</text>
    </svg>
  );
}

export function ProfilesArt(): ReactNode {
  const profiles = [
    {name: 'Work', color: '#4b53bc', unread: false},
    {name: 'Client', color: '#e5483f', unread: true},
    {name: 'Personal', color: '#2a7f9e', unread: false},
  ];
  return (
    <svg viewBox="0 0 380 240" aria-hidden="true">
      <rect width="380" height="240" fill="#8fd0ea" />
      <rect x="58" y="34" width="276" height="180" rx="14" fill="#5aa9c9" />
      <rect x="50" y="26" width="276" height="180" rx="14" fill="#fff" />
      {profiles.map(({name, color, unread}, i) => (
        <g key={name} transform={`translate(66 ${40 + i * 52})`}>
          {i === 0 && <rect x="-6" y="-3" width="256" height="50" rx="10" fill="#e8eafc" />}
          <circle cx="24" cy="22" r="17" fill={color} />
          <text x="24" y="28" textAnchor="middle" fontSize="16" fontWeight="700" fill="#fff">{name[0]}</text>
          <text x="56" y="28" fontSize="18" fontWeight="600" fill={INK}>{name}</text>
          {i === 0 && <path d="m216 22 7 7 13-14" fill="none" stroke="#4b53bc" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />}
          {unread && <circle cx="226" cy="22" r="7" fill="#e5483f" />}
        </g>
      ))}
    </svg>
  );
}

export function SharingArt(): ReactNode {
  return (
    <svg viewBox="0 0 380 240" aria-hidden="true">
      <rect width="380" height="240" fill="#f08a7a" />
      <rect x="38" y="36" width="320" height="188" rx="14" fill="#c65f50" />
      <rect x="30" y="28" width="320" height="188" rx="14" fill={INK} />
      <text x="50" y="58" fontSize="17" fontWeight="600" fill="#fff">Choose what to share</text>
      <rect x="46" y="72" width="140" height="92" rx="10" fill="none" stroke="#ffc247" strokeWidth="4" />
      <rect x="53" y="79" width="126" height="78" rx="5" fill="#a9b1f2" />
      <path d="M53 140c30-40 52-20 70-2 16-26 34-26 56-4v18a5 5 0 0 1-5 5H58a5 5 0 0 1-5-5z" fill="#4b53bc" />
      <circle cx="154" cy="98" r="9" fill="#ffc247" />
      <rect x="201" y="79" width="126" height="78" rx="5" fill="#fff" />
      <path d="M215 145v-22h16v22zm26 0v-40h16v40zm26 0v-30h16v30zm26 0V93h16v52z" fill="#8fd0ea" />
      <text x="116" y="190" textAnchor="middle" fontSize="15" fill="#fff">Entire screen</text>
      <text x="264" y="190" textAnchor="middle" fontSize="15" fill="#fff">Budget</text>
    </svg>
  );
}
