import type { Mode } from '../config';
import { LAYERS, type LayerState } from '../layers';

interface Props {
  mode: Mode;
  busy: boolean;
  layers: LayerState;
  onMode(m: Mode): void;
  onToggleLayer(id: string): void;
}

const VIEWS: [Mode, string][] = [
  ['globe', 'Globe'],
  ['flat', 'World map'],
];

export function Controls({ mode, busy, layers, onMode, onToggleLayer }: Props) {
  return (
    <>
      <div className="layer-switches" role="group" aria-label="Data layers">
        {LAYERS.map((l) => {
          const on = !!layers[l.id];
          return (
            <button
              key={l.id}
              type="button"
              role="switch"
              aria-checked={on}
              className="layer-switch"
              onClick={() => onToggleLayer(l.id)}
            >
              <span className="swatch" aria-hidden="true">
                {l.swatch.map((c, i) => (
                  <i key={i} style={{ background: on ? c : undefined }} />
                ))}
              </span>
              <span className="switch-label">{l.label}</span>
              <span className="knob" aria-hidden="true" />
            </button>
          );
        })}
      </div>

      <div className="panel modes" role="group" aria-label="View">
        {VIEWS.map(([id, text]) => (
          <button key={id} type="button" aria-pressed={mode === id} disabled={busy} onClick={() => onMode(id)}>
            {text}
          </button>
        ))}
      </div>

      <p className="credit">
        Land: Natural Earth via world-atlas
        {LAYERS.filter((l) => layers[l.id]).map((l) => (
          <span key={l.id}> · {l.attribution}</span>
        ))}
      </p>
    </>
  );
}
