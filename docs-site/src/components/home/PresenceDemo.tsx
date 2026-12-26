import {useState, type ReactNode} from 'react';
import DeskScene, {type Scene} from './DeskScene';
import styles from './home.module.css';

type Example = {
  scene: Scene;
  label: string;
  note: string;
  alt: string;
  topic: string;
  payload: string;
};

// Topics and payloads match docs/mqtt-integration.md with the default names.
const EXAMPLES: Example[] = [
  {
    scene: 'available',
    label: 'Available',
    note: 'Warm light: come and say hello.',
    alt: 'A desk by day with a warm lamp and a chat open on the laptop',
    topic: 'teams/status',
    payload: '{"status":"available","statusCode":1, …}',
  },
  {
    scene: 'call',
    label: 'In a call',
    note: 'Red light: wait until the call is over.',
    alt: 'A desk with a red lamp and a video call on the laptop',
    topic: 'teams/in-call',
    payload: 'true',
  },
  {
    scene: 'focus',
    label: 'Do not disturb',
    note: 'Violet light: heads down, talk later.',
    alt: 'A desk at sunset with a violet lamp and a do not disturb sign on the laptop',
    topic: 'teams/status',
    payload: '{"status":"do_not_disturb","statusCode":3, …}',
  },
  {
    scene: 'away',
    label: 'Away',
    note: 'Light off: nobody at the desk.',
    alt: 'A dark desk at night with the lamp off and the laptop idle',
    topic: 'teams/status',
    payload: '{"status":"away","statusCode":4, …}',
  },
];

export default function PresenceDemo(): ReactNode {
  const [index, setIndex] = useState(1);
  const {scene, note, alt, topic, payload} = EXAMPLES[index];

  return (
    <div className={styles.demo}>
      <DeskScene scene={scene} label={alt} />
      <fieldset>
        <legend>Pick an example and watch the desk</legend>
        {EXAMPLES.map(({label}, i) => (
          <button key={label} type="button" aria-pressed={i === index} onClick={() => setIndex(i)}>
            {label}
          </button>
        ))}
      </fieldset>
      <div className={styles.message} aria-live="polite">
        <strong>{note}</strong>
        <span>{topic}</span>
        <code>{payload}</code>
      </div>
    </div>
  );
}
