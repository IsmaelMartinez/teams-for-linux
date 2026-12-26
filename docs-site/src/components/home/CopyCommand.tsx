import {useState, type ReactNode} from 'react';
import styles from './home.module.css';

export default function CopyCommand({command}: Readonly<{command: string}>): ReactNode {
  const [label, setLabel] = useState('Copy');

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(command);
      setLabel('Copied');
    } catch {
      setLabel('Select it');
    }
    setTimeout(() => setLabel('Copy'), 2000);
  };

  return (
    <div className={styles.command}>
      <code>{command}</code>
      <button type="button" onClick={copy} aria-label={`Copy: ${command}`}>
        <span aria-live="polite">{label}</span>
      </button>
    </div>
  );
}
