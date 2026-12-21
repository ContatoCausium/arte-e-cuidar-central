import { Plus, Trash } from '../../components/icons';
import { useRef, useState } from 'react';
import { CameraView, sceneBeds, type SceneKind } from '../../components/CameraView';
import { ZONE_HINT, ZONE_LABEL, type Device, type Zone, type ZoneKind } from '../../domain/devices';

const MIN = 0.04;
const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));

/** Zonas sugeridas a partir da cena: camas desenhadas e o piso à frente. */
// eslint-disable-next-line react-refresh/only-export-components
export function suggestedZones(d: Device, kind: SceneKind): Zone[] {
  const beds = sceneBeds(d.code, kind).map((rect, i) => ({ id: `z-bed-${i}`, kind: 'cama' as const, label: `Cama ${i + 1}`, rect }));
  const floor: Zone = { id: 'z-floor', kind: 'piso', label: 'Piso', rect: [0.2, 0.74, 0.6, 0.24] };
  return kind === 'quarto' ? [...beds, floor] : kind === 'corredor' ? [{ id: 'z-floor', kind: 'piso', label: 'Piso do corredor', rect: [0.25, 0.6, 0.5, 0.38] }] : [floor];
}

type Drag = { id: string; mode: 'move' | 'resize'; x0: number; y0: number; rect: Zone['rect'] };

/**
 * Editor de zonas sobre a imagem (simulada). Arrastar move; o canto inferior direito redimensiona.
 * Também dá para ajustar pelo teclado: setas movem, Shift + setas redimensionam.
 */
export function ZoneEditor({ d, kind, editable, onSave }: { d: Device; kind: SceneKind; editable: boolean; onSave: (z: Zone[]) => void }) {
  const initial = d.zones ?? suggestedZones(d, kind);
  const [zones, setZones] = useState<Zone[]>(initial);
  const [editing, setEditing] = useState(false);
  const [sel, setSel] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  const reviewed = !!d.zones;

  const update = (id: string, rect: Zone['rect']) => setZones((zs) => zs.map((z) => (z.id === id ? { ...z, rect } : z)));
  const pos = (e: React.PointerEvent) => {
    const r = box.current!.getBoundingClientRect();
    return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height] as const;
  };
  const onDown = (e: React.PointerEvent, z: Zone, mode: Drag['mode']) => {
    if (!editing) return;
    e.stopPropagation();
    (e.target as Element).setPointerCapture?.(e.pointerId);
    const [x0, y0] = pos(e);
    drag.current = { id: z.id, mode, x0, y0, rect: z.rect };
    setSel(z.id);
  };
  const onMove = (e: React.PointerEvent) => {
    const g = drag.current;
    if (!g) return;
    const [x, y] = pos(e);
    const [rx, ry, rw, rh] = g.rect;
    const dx = x - g.x0, dy = y - g.y0;
    if (g.mode === 'move') update(g.id, [clamp(rx + dx, 0, 1 - rw), clamp(ry + dy, 0, 1 - rh), rw, rh]);
    else update(g.id, [rx, ry, clamp(rw + dx, MIN, 1 - rx), clamp(rh + dy, MIN, 1 - ry)]);
  };
  const onKey = (e: React.KeyboardEvent, z: Zone) => {
    if (!editing) return;
    const step = 0.01;
    const k = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
    if (!k) return;
    e.preventDefault();
    const [rx, ry, rw, rh] = z.rect;
    if (e.shiftKey) update(z.id, [rx, ry, clamp(rw + k[0], MIN, 1 - rx), clamp(rh + k[1], MIN, 1 - ry)]);
    else update(z.id, [clamp(rx + k[0], 0, 1 - rw), clamp(ry + k[1], 0, 1 - rh), rw, rh]);
  };
  const add = (kindZ: ZoneKind) => {
    const n = zones.filter((z) => z.kind === kindZ).length + 1;
    const z: Zone = { id: `z-${Date.now()}`, kind: kindZ, label: `${ZONE_LABEL[kindZ]} ${n}`, rect: [0.38, 0.4, 0.24, 0.2] };
    setZones((zs) => [...zs, z]);
    setSel(z.id);
  };
  const selected = zones.find((z) => z.id === sel);

  return (
    <div className="zones">
      <div ref={box} className={'zones__stage' + (editing ? ' is-editing' : '')} onPointerMove={onMove} onPointerUp={() => { drag.current = null; }} onPointerDown={() => editing && setSel(null)}>
        <CameraView code={d.code} kind={kind} size="lg" />
        <svg className="zones__svg" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden={!editing}>
          {zones.map((z) => {
            const [x, y, w, h] = z.rect.map((v) => v * 100);
            return (
              <g key={z.id} className={`zone zone--${z.kind}${sel === z.id ? ' is-sel' : ''}`}>
                <rect
                  x={x} y={y} width={w} height={h} vectorEffect="non-scaling-stroke"
                  tabIndex={editing ? 0 : -1} role={editing ? 'button' : undefined} aria-label={editing ? `${z.label}. Setas movem, Shift e setas redimensionam.` : undefined}
                  onPointerDown={(e) => onDown(e, z, 'move')} onKeyDown={(e) => onKey(e, z)} onFocus={() => editing && setSel(z.id)}
                />
                {editing && <rect className="zone__handle" x={x + w - 1.6} y={y + h - 2.8} width="3.2" height="5.6" onPointerDown={(e) => onDown(e, z, 'resize')} />}
              </g>
            );
          })}
        </svg>
        <div className="zones__labels" aria-hidden="true">
          {zones.map((z) => <span key={z.id} className={`zone__tag zone__tag--${z.kind}`} style={{ left: `${z.rect[0] * 100}%`, top: `${z.rect[1] * 100}%` }}>{z.label}</span>)}
        </div>
      </div>

      <div className="zones__bar">
        {!editing ? (
          <>
            <p className="small">{reviewed ? `${zones.length} zonas revisadas.` : 'Zonas sugeridas pela cena, ainda não revisadas por ninguém.'} As regras de detecção usam essas áreas.</p>
            {editable && <button type="button" className="btn btn--secondary btn--sm" onClick={() => setEditing(true)}>{reviewed ? 'Editar zonas' : 'Revisar zonas'}</button>}
          </>
        ) : (
          <>
            <div className="zones__add">
              {(['cama', 'piso', 'porta', 'exclusao'] as ZoneKind[]).map((k) => (
                <button key={k} type="button" className="btn btn--quiet btn--sm" onClick={() => add(k)}><Plus size={13} aria-hidden="true" />{ZONE_LABEL[k]}</button>
              ))}
            </div>
            <span className="spacer" />
            <button type="button" className="btn btn--quiet btn--sm" onClick={() => { setZones(initial); setEditing(false); setSel(null); }}>Cancelar</button>
            <button type="button" className="btn btn--primary btn--sm" onClick={() => { onSave(zones); setEditing(false); setSel(null); }}>Salvar zonas</button>
          </>
        )}
      </div>

      {editing && selected && (
        <div className="zones__sel">
          <span className={`zone__dot zone__dot--${selected.kind}`} aria-hidden="true" />
          <span><strong>{selected.label}</strong><span className="small muted block">{ZONE_HINT[selected.kind]}</span></span>
          <button type="button" className="btn btn--quiet btn--sm" onClick={() => { setZones((zs) => zs.filter((z) => z.id !== selected.id)); setSel(null); }}><Trash size={14} aria-hidden="true" />Remover</button>
        </div>
      )}
      {editing && !selected && <p className="small muted">Clique numa zona para selecionar. Arraste para mover; puxe o canto para mudar o tamanho.</p>}
    </div>
  );
}
