import { DownloadSimple, MagnifyingGlass } from '../../components/icons';
import { useMemo, useState } from 'react';
import { canSeeUnit } from '../../domain/access';
import { AREA_LABEL, PERIOD_MS, collectAudit, seedSessions, toCsv, type AuditArea, type AuditEntry, type Period } from '../../domain/audit';
import { fmtTime } from '../../lib/format';
import { useAuth, useUser } from '../../state/auth';
import { useDevices } from '../../state/devices';
import { useFalls } from '../../state/falls';
import { useIncidents } from '../../state/incidents';
import { useRegistry } from '../../state/registry';
import { useSettings } from '../../state/settings';
import { useToast } from '../registry/useToast';

const PAGE = 30;
const PERIODS: { id: Period; label: string }[] = [{ id: '24h', label: '24 h' }, { id: '7d', label: '7 dias' }, { id: '30d', label: '30 dias' }, { id: 'all', label: 'Tudo' }];
const dayKey = (t: number) => new Date(t).toDateString();

function dayLabel(t: number, now: number) {
  const d = new Date(t);
  const diff = Math.round((new Date(now).setHours(0, 0, 0, 0) - new Date(t).setHours(0, 0, 0, 0)) / 864e5);
  const long = d.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
  return diff === 0 ? `Hoje · ${long}` : diff === 1 ? `Ontem · ${long}` : long.charAt(0).toUpperCase() + long.slice(1);
}

export function AuditPage() {
  const user = useUser();
  const { users } = useAuth();
  const reg = useRegistry();
  const { devices } = useDevices();
  const { incidents, now } = useIncidents();
  const { settings } = useSettings();
  const { falls } = useFalls();
  const { toast, show } = useToast();
  const [seedAt] = useState(now);
  const [exports, setExports] = useState<AuditEntry[]>([]);
  const [q, setQ] = useState('');
  const [area, setArea] = useState<'all' | AuditArea>('all');
  const [actor, setActor] = useState('all');
  const [unit, setUnit] = useState('all');
  const [period, setPeriod] = useState<Period>('7d');
  const [page, setPage] = useState(0);

  const all = useMemo(() => collectAudit({
    users, registry: { units: reg.units, envs: reg.envs, residents: reg.residents }, devices, incidents,
    settings: settings.history, falls, extra: [...seedSessions(seedAt), ...exports],
  }).filter((e) => e.unitId === null ? user.unitIds === null : canSeeUnit(user, e.unitId)), [users, reg.units, reg.envs, reg.residents, devices, incidents, settings.history, falls, seedAt, exports, user]);

  const actors = useMemo(() => [...new Set(all.map((e) => e.actor))].sort((a, b) => a.localeCompare(b, 'pt-BR')), [all]);
  const units = reg.units.filter((u) => canSeeUnit(user, u.id));
  const needle = q.trim().toLowerCase();
  const rows = all.filter((e) =>
    now - e.at <= PERIOD_MS[period]
    && (area === 'all' || e.area === area)
    && (actor === 'all' || e.actor === actor)
    && (unit === 'all' || e.unitId === unit)
    && (!needle || `${e.entity} ${e.text} ${e.detail ?? ''}`.toLowerCase().includes(needle)));
  const pages = Math.max(1, Math.ceil(rows.length / PAGE));
  const p = Math.min(page, pages - 1);
  const slice = rows.slice(p * PAGE, p * PAGE + PAGE);
  const days: { key: string; at: number; items: AuditEntry[] }[] = [];
  for (const e of slice) {
    const k = dayKey(e.at);
    const last = days[days.length - 1];
    if (last && last.key === k) last.items.push(e); else days.push({ key: k, at: e.at, items: [e] });
  }
  const filtered = area !== 'all' || actor !== 'all' || unit !== 'all' || !!needle;
  const canExport = (user.role === 'owner' || user.role === 'admin') && settings.flags.find((f) => f.id === 'audit_export')?.on;
  const reset = (fn: () => void) => { fn(); setPage(0); };

  const exportCsv = () => {
    const blob = new Blob(['\ufeff' + toCsv(rows)], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL?.(blob);
    if (url) {
      const a = document.createElement('a');
      a.href = url; a.download = `auditoria-${new Date(now).toISOString().slice(0, 10)}.csv`; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
    setExports((x) => [...x, { id: `exp-${Date.now()}`, at: Date.now(), actor: user.name, area: 'exportacao', entity: 'Auditoria', unitId: null, text: `Exportou ${rows.length} registros em CSV`, detail: `Filtro: ${PERIODS.find((x) => x.id === period)!.label}${area !== 'all' ? `, ${AREA_LABEL[area]}` : ''}${actor !== 'all' ? `, ${actor}` : ''}` }]);
    show(`${rows.length} registros exportados. A exportação também ficou registrada aqui.`);
  };

  return (
    <div className="page">
      <header className="page__head">
        <div>
          <h1 className="display">Auditoria</h1>
          <p className="page__sub">Quem fez o quê, quando e onde. Somente leitura: nenhum registro pode ser editado ou apagado.</p>
        </div>
        {canExport && <div className="page__filters"><button className="btn btn--secondary" onClick={exportCsv} disabled={!rows.length}><DownloadSimple size={16} aria-hidden="true" />Exportar CSV</button></div>}
      </header>

      <section aria-label="Registros" className="audit">
        <div className="audit__filters">
          <div className="search">
            <MagnifyingGlass size={16} aria-hidden="true" />
            <label className="sr-only" htmlFor="a-q">Buscar</label>
            <input id="a-q" className="input" placeholder="Buscar por pessoa, câmera, alerta ou texto" value={q} onChange={(e) => reset(() => setQ(e.target.value))} />
          </div>
          <label className="sr-only" htmlFor="a-area">Área</label>
          <select id="a-area" className="input" value={area} onChange={(e) => reset(() => setArea(e.target.value as AuditArea | 'all'))}>
            <option value="all">Todas as áreas</option>
            {(Object.keys(AREA_LABEL) as AuditArea[]).map((k) => <option key={k} value={k}>{AREA_LABEL[k]}</option>)}
          </select>
          <label className="sr-only" htmlFor="a-actor">Quem</label>
          <select id="a-actor" className="input" value={actor} onChange={(e) => reset(() => setActor(e.target.value))}>
            <option value="all">Todas as pessoas</option>
            {actors.map((a) => <option key={a} value={a}>{a}</option>)}
          </select>
          {units.length > 1 && (
            <>
              <label className="sr-only" htmlFor="a-unit">Unidade</label>
              <select id="a-unit" className="input" value={unit} onChange={(e) => reset(() => setUnit(e.target.value))}>
                <option value="all">Todas as unidades</option>
                {units.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
              </select>
            </>
          )}
          <div className="seg" role="group" aria-label="Período">
            {PERIODS.map((x) => <button key={x.id} type="button" aria-pressed={period === x.id} onClick={() => reset(() => setPeriod(x.id))}>{x.label}</button>)}
          </div>
        </div>

        <div className="toolbar audit__count">
          <p className="small num">{rows.length ? `${p * PAGE + 1}–${Math.min(rows.length, (p + 1) * PAGE)} de ${rows.length} registros` : 'Nenhum registro'}{filtered && <> · <button className="link" onClick={() => reset(() => { setQ(''); setArea('all'); setActor('all'); setUnit('all'); })}>Limpar filtros</button></>}</p>
          {pages > 1 && (
            <div className="pager">
              <button className="btn btn--quiet btn--sm" disabled={p === 0} onClick={() => setPage(p - 1)}>Mais recentes</button>
              <span className="small num">Página {p + 1} de {pages}</span>
              <button className="btn btn--quiet btn--sm" disabled={p >= pages - 1} onClick={() => setPage(p + 1)}>Mais antigos</button>
            </div>
          )}
        </div>

        {rows.length === 0 ? <div className="empty"><p className="section-title">Nada neste filtro</p><p className="small">Tente um período maior.</p></div> : (
          <div className="audit__sheet">
            {days.map((d) => (
              <section key={d.key} aria-label={dayLabel(d.at, now)}>
                <h2 className="audit__day">{dayLabel(d.at, now)}</h2>
                <ol className="audit__list">
                  {d.items.map((e) => (
                    <li key={e.id} className="audit__row">
                      <time className="audit__time num" dateTime={new Date(e.at).toISOString()}>{fmtTime(e.at)}</time>
                      <span className="audit__who"><span className={'audit__initials' + (e.actor === 'Sistema' ? ' is-system' : '')} aria-hidden="true">{initials(e.actor)}</span>{e.actor}</span>
                      <span className="audit__what">
                        <span className="audit__entity">{e.entity}</span>
                        <span>{e.text}</span>
                        {e.detail && <span className="small muted block">{e.detail}</span>}
                      </span>
                      <span className="audit__area small">{AREA_LABEL[e.area]}</span>
                    </li>
                  ))}
                </ol>
              </section>
            ))}
          </div>
        )}
        <p className="footnote">Imagens, senhas e credenciais nunca entram na auditoria. Em produção, o registro fica no banco em modo só de inclusão, com retenção ainda a definir.</p>
      </section>
      {toast}
    </div>
  );
}

function initials(name: string) {
  if (name === 'Sistema') return '·';
  const parts = name.split(/\s+/).filter((x) => /^[A-ZÀ-Ú]/.test(x));
  return ((parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? '')).toUpperCase() || name[0];
}
