import { ArrowRight, LockSimple } from '../../components/icons';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Severity } from '../../components/Badges';
import { EVENT_LABEL, SEVERITY_RANK } from '../../domain/catalog';
import { HEALTH_LABEL, type Device, type Health } from '../../domain/devices';
import { isFinal } from '../../domain/incidentMachine';
import type { RegEnv } from '../../domain/registry';
import type { Incident } from '../../domain/types';
import { useDevices } from '../../state/devices';
import { useIncidents } from '../../state/incidents';
import { DeviceFeed } from '../cameras/DeviceFeed';
import { HealthState } from '../cameras/health';

const SEV_GLYPH: Record<string, string> = { critical: '● ', high: '▲ ', medium: '◆ ', low: '○ ' };
const W = 720, H = 360, PAD = 12, CY = 150, CH = 56;

/** Forma de cada estado, para não depender só da cor. */
function Marker({ x, y, health }: { x: number; y: number; health: Health }) {
  const c = `plan__cam plan__cam--${health}`;
  if (health === 'online') return <circle className={c} cx={x} cy={y} r={7} />;
  if (health === 'unstable') return <path className={c} d={`M${x} ${y - 8} L${x + 8} ${y + 6} L${x - 8} ${y + 6} Z`} />;
  if (health === 'offline') return <g className={c}><rect x={x - 7} y={y - 7} width={14} height={14} rx={2} /><path d={`M${x - 4} ${y - 4} L${x + 4} ${y + 4} M${x + 4} ${y - 4} L${x - 4} ${y + 4}`} className="plan__x" /></g>;
  return <circle className={c} cx={x} cy={y} r={6.5} />;
}

interface Box { env: RegEnv; x: number; y: number; w: number; h: number; top: boolean }

/**
 * Planta esquemática da unidade montada a partir do cadastro: ambientes dos dois lados de um corredor,
 * cada câmera no canto com o campo de visão. Não é a planta arquitetônica.
 */
export function FloorPlan({ envs }: { envs: RegEnv[] }) {
  const { devices } = useDevices();
  const { incidents, now } = useIncidents();
  const [sel, setSel] = useState<string | null>(null);

  const active = envs.filter((e) => e.status === 'ativo');
  const corridor = active.filter((e) => e.kind === 'corredor');
  const rooms = active.filter((e) => e.kind !== 'corredor');
  const boxes = useMemo<Box[]>(() => {
    const top = rooms.filter((_, i) => i % 2 === 0), bottom = rooms.filter((_, i) => i % 2 === 1);
    const lay = (list: RegEnv[], isTop: boolean) => {
      const n = Math.max(top.length, bottom.length, 1), w = (W - PAD * 2) / n;
      return list.map((env, i) => ({ env, x: PAD + i * w, y: isTop ? PAD : CY + CH, w, h: isTop ? CY - PAD : H - PAD - CY - CH, top: isTop }));
    };
    return [...lay(top, true), ...lay(bottom, false)];
  }, [rooms]);

  const camOf = (env: RegEnv): Device[] => devices.filter((d) => d.kind === 'CAMERA' && d.envId === env.id);
  const incOf = (env: RegEnv): Incident | null =>
    incidents.filter((i) => i.roomId === env.id && !isFinal(i.status)).sort((a, b) => SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity])[0] ?? null;
  const selEnv = active.find((e) => e.id === sel) ?? null;
  const selCams = selEnv ? camOf(selEnv) : [];
  const selInc = selEnv ? incOf(selEnv) : null;
  const corridorCams = corridor.flatMap(camOf);
  const allCams = active.flatMap(camOf);
  const count = (h: Health) => allCams.filter((d) => d.health === h).length;

  const pick = (id: string) => setSel((s) => (s === id ? null : id));
  const keyPick = (id: string) => (e: React.KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(id); } };

  return (
    <div className="plan">
      <div className="plan__stage">
        <svg viewBox={`0 0 ${W} ${H}`} className="plan__svg" role="group" aria-label="Planta esquemática da unidade">
          <defs>
            <pattern id="plan-hatch" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="8" className="plan__hatch" /></pattern>
          </defs>
          <rect x={PAD} y={CY} width={W - PAD * 2} height={CH} className={`plan__corridor${corridor.some((c) => c.id === sel) ? ' is-sel' : ''}${corridor[0] && incOf(corridor[0]) ? ` plan__room--${incOf(corridor[0])!.severity}` : ''}`} />
          {corridor[0]
            ? <g role="button" tabIndex={0} aria-pressed={sel === corridor[0].id} aria-label={`${corridor[0].name}, ${corridorCams.length} câmera`} className="plan__hit" onClick={() => pick(corridor[0].id)} onKeyDown={keyPick(corridor[0].id)}>
                <rect x={PAD} y={CY} width={W - PAD * 2} height={CH} fill="transparent" />
                <text x={W / 2} y={CY + CH / 2 + (incOf(corridor[0]) ? -3 : 5)} textAnchor="middle" className="plan__label">{corridor[0].name}</text>
                {incOf(corridor[0]) && <text x={W / 2} y={CY + CH / 2 + 15} textAnchor="middle" className={`plan__sev plan__sev--${incOf(corridor[0])!.severity}`}>{SEV_GLYPH[incOf(corridor[0])!.severity]}{EVENT_LABEL[incOf(corridor[0])!.type]}</text>}
              </g>
            : <text x={W / 2} y={CY + CH / 2 + 5} textAnchor="middle" className="plan__label plan__label--muted">Circulação</text>}
          {corridorCams.map((d, i) => {
            const x = i % 2 === 0 ? PAD + 22 : W - PAD - 22, y = CY + CH / 2;
            const dir = i % 2 === 0 ? 1 : -1;
            return <g key={d.id}><path className="plan__fov" d={`M${x} ${y} L${x + dir * 170} ${CY + 6} L${x + dir * 170} ${CY + CH - 6} Z`} /><Marker x={x} y={y} health={d.health} /></g>;
          })}

          {boxes.map((b) => {
            const cams = camOf(b.env), inc = incOf(b.env);
            const blocked = b.env.kind === 'banheiro' || b.env.privacy === 'bloqueado';
            const doorX = b.x + b.w / 2 - 22, doorY = b.top ? b.y + b.h : b.y;
            const cx = b.x + 20, cy = b.top ? b.y + 20 : b.y + b.h - 20;
            const fy = b.top ? b.y + b.h - 10 : b.y + 10;
            return (
              <g key={b.env.id} role="button" tabIndex={0} aria-pressed={sel === b.env.id} className="plan__hit"
                aria-label={`${b.env.name}${blocked ? ', sem câmera por privacidade' : cams.length ? `, câmera ${HEALTH_LABEL[cams[0].health]}` : ', sem câmera cadastrada'}${inc ? `, evento aberto: ${EVENT_LABEL[inc.type]}` : ''}`}
                onClick={() => pick(b.env.id)} onKeyDown={keyPick(b.env.id)}>
                <rect x={b.x + 4} y={b.y} width={b.w - 8} height={b.h} className={`plan__room${sel === b.env.id ? ' is-sel' : ''}${inc ? ` plan__room--${inc.severity}` : ''}`} style={blocked ? { fill: 'url(#plan-hatch)' } : undefined} />
                <line x1={doorX} x2={doorX + 44} y1={doorY} y2={doorY} className="plan__door" />
                {!blocked && cams.map((d) => (
                  <g key={d.id}><path className="plan__fov" d={`M${cx} ${cy} L${b.x + b.w - 14} ${fy} L${b.x + b.w * 0.35} ${fy} Z`} /><Marker x={cx} y={cy} health={d.health} /></g>
                ))}
                <text x={b.x + b.w / 2} y={b.top ? b.y + b.h / 2 - 4 : b.y + b.h / 2 + 2} textAnchor="middle" className="plan__label">{b.env.name}</text>
                <text x={b.x + b.w / 2} y={b.top ? b.y + b.h / 2 + 16 : b.y + b.h / 2 + 22} textAnchor="middle" className="plan__sub">
                  {blocked ? 'Sem câmera · privacidade' : cams.length ? HEALTH_LABEL[cams[0].health] : 'Sem câmera cadastrada'}{b.env.beds ? ` · ${b.env.beds} leito${b.env.beds > 1 ? 's' : ''}` : ''}
                </text>
                {inc && <text x={b.x + b.w / 2} y={b.top ? b.y + b.h / 2 + 36 : b.y + b.h / 2 + 42} textAnchor="middle" className={`plan__sev plan__sev--${inc.severity}`}>{SEV_GLYPH[inc.severity]}{EVENT_LABEL[inc.type]}</text>}
              </g>
            );
          })}
        </svg>
        <ul className="plan__legend small" aria-label="Legenda">
          {(['online', 'unstable', 'offline', 'unknown'] as Health[]).map((h) => (
            <li key={h}><svg width="18" height="18" viewBox="-9 -9 18 18" aria-hidden="true"><Marker x={0} y={0} health={h} /></svg>{HEALTH_LABEL[h]} <span className="num muted">{count(h)}</span></li>
          ))}
          <li><svg width="18" height="18" aria-hidden="true"><rect x="1" y="1" width="16" height="16" className="plan__room" style={{ fill: 'url(#plan-hatch)' }} /></svg>Sem câmera por privacidade</li>
          <li className="muted">Planta esquemática feita a partir do cadastro. A planta real da unidade entra quando for enviada.</li>
        </ul>
      </div>

      <aside className="plan__side" aria-live="polite">
        {selEnv ? (
          <>
            <p className="section-title" style={{ margin: 0 }}>{selEnv.name}</p>
            {selEnv.kind === 'banheiro' || selEnv.privacy === 'bloqueado'
              ? <p className="small plan__note"><LockSimple size={16} aria-hidden="true" />Ambiente sem câmera por privacidade. Nenhuma imagem é captada aqui. Se um dia for liberado, toda imagem chega com máscara nas partes íntimas, em cima e embaixo.</p>
              : selCams.length === 0
                ? <p className="small muted">Nenhuma câmera cadastrada neste ambiente.</p>
                : selCams.map((d) => (
                  <div key={d.id} className="plan__feed">
                    <DeviceFeed d={d} now={now} size="sm" />
                    <div className="plan__feedmeta"><span className="id">{d.code}</span><HealthState d={d} now={now} /></div>
                  </div>
                ))}
            {selInc && <p className="plan__inc"><Severity level={selInc.severity} /><span>{EVENT_LABEL[selInc.type]}</span><Link to="/central" state={{ open: selInc.id }} className="link small">Abrir na Central<ArrowRight size={13} aria-hidden="true" /></Link></p>}
            {selCams.length > 0 && <Link to="/cameras" className="link small">Ver em Câmeras</Link>}
          </>
        ) : (
          <p className="small muted">Escolha um ambiente na planta para ver a imagem da câmera e o estado dela.</p>
        )}
      </aside>
    </div>
  );
}
