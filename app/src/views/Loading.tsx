import { useSyncExternalStore } from 'react';
import { loading } from '../loading';

/** Black cover over the map while a skin is built for the first time, with what is being added (···Adding sea level ✓). */
export function Loading() {
  const steps = useSyncExternalStore(loading.subscribe, loading.steps);
  const on = steps.length > 0;
  const current = steps.findIndex((s) => !s.done);
  return (
    <div className="loading" data-on={on} aria-live="polite">
      <ul>
        {steps.map((s, i) => (
          <li key={s.id + s.text} data-state={s.done ? 'done' : i === current ? 'now' : 'next'}>
            <span className="dots">···</span>{s.text}{s.done && <span className="tick"> ✓</span>}
          </li>
        ))}
      </ul>
    </div>
  );
}
