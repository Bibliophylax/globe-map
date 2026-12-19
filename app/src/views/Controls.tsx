import type { ReactNode } from 'react';
import { activeLayer, LAYERS, type LayerFlags } from '../layers';
import type { Mode } from '../lib';
import { SKINS, skinById, type SkinId } from '../skins';

function Seg<T extends string>({ label, value, options, disabled, locked, onChange }: {
  label: string; value: T; options: [T, string][]; disabled?: boolean; locked?: { ids: T[]; why: string }; onChange(v: T): void;
}) {
  return (
    <div className="panel seg" role="group" aria-label={label}>
      {options.map(([id, text]) => (
        <button key={id} type="button" aria-pressed={value === id} disabled={disabled || !!locked?.ids.includes(id)} title={locked?.ids.includes(id) ? locked.why : undefined} onClick={() => onChange(id)}>{text}</button>
      ))}
    </div>
  );
}

/** A titled pair: a small heading with a line running through it, then the buttons. */
const Group = ({ title, children }: { title: string; children: ReactNode }) => (
  <div className="group"><div className="group-title"><span>{title}</span></div>{children}</div>
);

interface Props {
  mode: Mode; busy: boolean; skin: SkinId; layers: LayerFlags;
  onMode(m: Mode): void; onSkin(s: SkinId): void; onToggleLayer(id: string): void;
}

export function Controls({ mode, busy, skin, layers, onMode, onSkin, onToggleLayer }: Props) {
  const layer = activeLayer(layers);
  const locked = layer?.skins ? { ids: SKINS.map((s) => s.id).filter((id) => !layer.skins!.includes(id)), why: `Not available for ${layer.label}` } : undefined;
  return (
    <>
      <div className="layer-switches" role="group" aria-label="Data layers">
        {LAYERS.map((l) => {
          const on = !!layers[l.id];
          return (
            <button key={l.id} type="button" role="switch" aria-checked={on} className="layer-switch" onClick={() => onToggleLayer(l.id)}>
              <span className="swatch" aria-hidden="true">{l.swatch.map((c, i) => <i key={i} style={{ background: on ? c : undefined }} />)}</span>
              <span className="switch-label">{l.label}</span>
              <span className="knob" aria-hidden="true" />
            </button>
          );
        })}
      </div>

      <div className="bottom-bar">
        <Group title="View">
          <Seg label="View" value={mode} disabled={busy} onChange={onMode} options={[['globe', 'Globe'], ['flat', 'Map']]} />
        </Group>
        <Group title="Skin">
          <Seg label="Skin" value={skin} locked={locked} onChange={onSkin} options={SKINS.map((s) => [s.id, s.label])} />
        </Group>
      </div>

      <p className="credit">
        {skinById(skin).attribution}
        {LAYERS.filter((l) => layers[l.id]).map((l) => <span key={l.id}> · {l.attribution}</span>)}
      </p>
    </>
  );
}
