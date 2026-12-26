import {useState, type ReactNode} from 'react';
import styles from './home.module.css';

// Topics and payloads match docs/mqtt-integration.md with the default names.
const STATES = [
  {label: 'Available', lamp: '#ffe3a3', topic: 'teams/status', payload: '{"status":"available","statusCode":1, …}'},
  {label: 'In a call', lamp: '#ff6b5b', topic: 'teams/in-call', payload: 'true'},
  {label: 'Away', lamp: null, topic: 'teams/status', payload: '{"status":"away","statusCode":4, …}'},
];

export default function PresenceDemo(): ReactNode {
  const [index, setIndex] = useState(1);
  const {lamp, topic, payload} = STATES[index];

  return (
    <div className={styles.demo}>
      <svg viewBox="0 0 520 300" role="img" aria-label={lamp ? 'A desk lamp, switched on' : 'A desk lamp, switched off'}>
        {lamp && <path d="M170 118 60 272h300L256 118z" fill={lamp} opacity=".9" />}
        <rect y="270" width="520" height="30" fill="#ffc247" />
        <path d="M388 262 408 150 262 62" fill="none" stroke="#a9b1f2" strokeWidth="11" strokeLinejoin="round" strokeLinecap="round" />
        <path d="M344 270c0-20 88-20 88 0z" fill="#a9b1f2" />
        <circle cx="408" cy="150" r="12" fill="#fff" />
        <path d="M166 120c4-52 32-74 62-74 26 0 44 26 34 74z" fill="#fff" />
        <path d="M232 46c22 4 38 30 30 74h-26c8-34 6-58-4-74z" fill="#cfd4f5" />
        <ellipse cx="213" cy="120" rx="48" ry="8" fill={lamp ?? '#3f457b'} />
        <path d="M462 270v-40h36v40zM498 238c18-2 18 22 0 20" fill="#f08a7a" stroke="#f08a7a" strokeWidth="5" />
      </svg>
      <fieldset>
        <legend>Set a status and watch the lamp</legend>
        {STATES.map(({label}, i) => (
          <button key={label} type="button" aria-pressed={i === index} onClick={() => setIndex(i)}>
            {label}
          </button>
        ))}
      </fieldset>
      <p className={styles.message} aria-live="polite">
        <span>{topic}</span>
        <code>{payload}</code>
      </p>
    </div>
  );
}
