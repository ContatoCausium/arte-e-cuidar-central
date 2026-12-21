import { CaretLeft, CaretRight, DownloadSimple } from '../../components/icons';
import { downloadCsv } from '../../lib/download';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { canEdit, canSeeUnit } from '../../domain/access';
import {
  WINDOW_HOURS, coverage, longestInterval, nightStart, synthNight, verdict, windowEnd,
  type Adjustment, type EnvNight, type Passage, type RoundParams,
} from '../../domain/rounds';
import { fmtDate, fmtDuration, fmtTime } from '../../lib/format';
import { useUser } from '../../state/auth';
import { useIncidents } from '../../state/incidents';
import { useSettings } from '../../state/settings';
import { useRegistry } from '../../state/registry';
import { useToast } from '../registry/useToast';
import { NightDrawer } from './NightDrawer';
import { VERDICT } from './verdict';

const HOUR = 3_600_000;
const pct = (t: number, start: number) => `${((t - start) / (WINDOW_HOURS * HOUR)) * 100}%`;

export function RoundsPage() {
  const { rounds } = useSettings().settings;
  const user = useUser();
  const reg = useRegistry();
  const { now } = useIncidents();
  const { toast, show } = useToast();
  const [offset, setOffset] = useState(0);
  const [unit, setUnit] = useState('all');
  const [open, setOpen] = useState<string | null>(null);
  const [overrides, setOverrides] = useState<Record<string, Passage['validation']>>({});
  const [adjustments, setAdjustments] = useState<Record<string, Adjustment[]>>({});

  const start = nightStart(now, offset);
  const units = reg.units.filter((u) => u.status === 'ativo' && canSeeUnit(user, u.id));
  const envs = useMemo(() => reg.envs
    .filter((e) => e.status === 'ativo' && e.kind !== 'banheiro' && canSeeUnit(user, e.unitId))
    .map((e) => ({ id: e.id, unitId: e.unitId, name: e.name, camera: e.cameras[0] ?? null })), [reg.envs, user]);

  const nights = useMemo(() => synthNight(envs, start).map((n) => ({
    ...n,
    passages: n.passages.map((p, i) => ({ ...p, validation: overrides[`${start}-${n.envId}-${i}`] ?? p.validation })),
    // Casos especiais só existem na noite mais recente.
    gaps: offset === 0 ? n.gaps : [] as typeof n.gaps,
  })), [envs, start, overrides, offset]);

  const shown = nights.filter((n) => unit === 'all' || n.unitId === unit);
  const params = (unitId: string): RoundParams => rounds[unitId] ?? { expected: null, maxGapMin: null, status: 'sem_parametro' };
  const valid = (n: EnvNight) => n.passages.filter((p) => p.validation !== 'descartada');
  const total = shown.reduce((a, n) => a + valid(n).length, 0);
  const confirmed = shown.reduce((a, n) => a + n.passages.filter((p) => p.validation === 'confirmada').length, 0);
  const withoutPassage = shown.filter((n) => valid(n).length === 0).length;
  const longest = shown.filter((n) => valid(n).length > 0).map((n) => ({ n, li: longestInterval(n, start) })).sort((a, b) => b.li.ms - a.li.ms)[0];
  const cov = shown.length ? shown.reduce((a, n) => a + coverage(n, start), 0) / shown.length : 1;
  const assessed = shown.filter((n) => ['ok', 'gap'].includes(verdict(n, start, params(n.unitId))));
  const conform = assessed.length ? assessed.filter((n) => verdict(n, start, params(n.unitId)) === 'ok').length / assessed.length : null;

  const unitName = (id: string) => reg.units.find((u) => u.id === id)?.name ?? id;
  const canExport = ['owner', 'admin', 'gestor', 'supervisor', 'auditor'].includes(user.role);
  const exportNight = () => {
    downloadCsv(`rondas-${fmtDate(start).split('/').reverse().join('-')}.csv`,
      ['noite', 'unidade', 'ambiente', 'passagens_observadas', 'passagens_confirmadas', 'esperadas', 'maior_intervalo_min', 'cobertura_pct', 'resultado'],
      shown.map((n) => {
        const p = params(n.unitId);
        const li = longestInterval(n, start);
        return [fmtDate(start), unitName(n.unitId), n.envName, valid(n).length, n.passages.filter((x) => x.validation === 'confirmada').length,
          p.expected ?? 'sem parâmetro', valid(n).length ? Math.round(li.ms / 60000) : '', Math.round(coverage(n, start) * 100), VERDICT[verdict(n, start, p)].label];
      }));
    show(`Resumo da noite exportado: ${shown.length} ambientes, sem nomes de residentes nem de colaboradores.`);
  };
  const grouped = units.filter((u) => unit === 'all' || u.id === unit).map((u) => ({ u, rows: shown.filter((n) => n.unitId === u.id) })).filter((g) => g.rows.length);
  const selected = shown.find((n) => n.envId === open);
  const end = windowEnd(start);

  return (
    <div className="page">
      <header className="page__head">
        <div>
          <h1 className="display">Rondas noturnas</h1>
          <p className="page__sub">Noite de {fmtDate(start).slice(0, 5)} para {fmtDate(end).slice(0, 5)} · 23:00 às 06:00 · passagens observadas pelas câmeras</p>
        </div>
        <div className="page__filters">
          <div className="stepper" role="group" aria-label="Noite">
            <button className="btn btn--quiet btn--icon" onClick={() => setOffset(offset + 1)} disabled={offset >= 6} aria-label="Noite anterior"><CaretLeft size={16} aria-hidden="true" /></button>
            <span className="stepper__label">{offset === 0 ? 'Última noite' : `${fmtDate(start).slice(0, 5)}`}</span>
            <button className="btn btn--quiet btn--icon" onClick={() => setOffset(offset - 1)} disabled={offset === 0} aria-label="Noite seguinte"><CaretRight size={16} aria-hidden="true" /></button>
          </div>
          <label className="sr-only" htmlFor="r-unit">Unidade</label>
          <select id="r-unit" className="input" value={unit} onChange={(e) => setUnit(e.target.value)}>
            <option value="all">Todas as unidades</option>
            {units.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
          </select>
          {canExport && <button className="btn btn--secondary" onClick={exportNight}><DownloadSimple size={16} aria-hidden="true" />Exportar resumo</button>}
        </div>
      </header>

      <div className="figures">
        <div className="figure"><span className="figure__label">Passagens observadas</span><span className="figure__value">{total}</span><span className="figure__note">{confirmed} confirmadas por pessoa da equipe</span></div>
        <div className={'figure' + (withoutPassage ? ' figure--warn' : '')}><span className="figure__label">Ambientes sem passagem</span><span className="figure__value">{withoutPassage}<small>de {shown.length}</small></span><span className="figure__note">Inclui ambientes sem cobertura</span></div>
        <div className="figure"><span className="figure__label">Maior intervalo</span><span className="figure__value">{longest ? fmtDuration(longest.li.ms) : '—'}</span><span className="figure__note">{longest ? `${longest.n.envName}, ${fmtTime(longest.li.from)}–${fmtTime(longest.li.to)} · entre ambientes com passagem` : ''}</span></div>
        <div className="figure"><span className="figure__label">Cobertura útil</span><span className="figure__value">{Math.round(cov * 100)}<small>%</small></span><span className="figure__note">Tempo com câmera funcionando</span></div>
        <div className="figure"><span className="figure__label">Conformidade operacional</span><span className="figure__value">{conform === null ? 'N/D' : <>{Math.round(conform * 100)}<small>%</small></>}</span><span className="figure__note">{assessed.length ? `${assessed.length} ambientes com parâmetro provisório` : 'Sem parâmetro aprovado'}</span></div>
      </div>

      <section aria-labelledby="tl-t">
        <div className="block__head">
          <h2 id="tl-t" className="section-title">Linha do tempo da noite</h2>
          <p className="tl-legend"><span><i className="mk mk--ok" />Passagem confirmada</span><span><i className="mk" />Passagem observada</span><span><i className="gp" />Sem cobertura</span><span><i className="lg" />Intervalo acima do parâmetro</span></p>
        </div>
        <div className="night">
          <div className="night__axis" aria-hidden="true">
            <span />
            <div className="night__hours">{Array.from({ length: WINDOW_HOURS + 1 }, (_, i) => <span key={i} style={{ left: `${(i / WINDOW_HOURS) * 100}%` }}>{String((23 + i) % 24).padStart(2, '0')}h</span>)}</div>
            <span />
          </div>
          {grouped.map(({ u, rows }) => {
            const p = params(u.id);
            return (
              <div key={u.id} className="night__group">
                <div className="night__unit">
                  <strong>{u.name}</strong>
                  <span className="small">{p.status === 'sem_parametro' ? 'Sem parâmetro: conformidade N/D' : `Parâmetro ${p.status === 'provisorio' ? 'provisório' : 'aprovado'}: ${p.expected} passagens, intervalo de até ${fmtDuration(p.maxGapMin! * 60_000)}`}</span>
                </div>
                {rows.map((n) => {
                  const v = verdict(n, start, p);
                  const li = longestInterval(n, start);
                  const over = p.maxGapMin !== null && li.ms > p.maxGapMin * 60_000 && v !== 'inconclusive';
                  return (
                    <button key={n.envId} className="night__row" onClick={() => setOpen(n.envId)} aria-label={`${n.envName}: ${valid(n).length} passagens, ${VERDICT[v].label}`}>
                      <span className="night__env"><span>{n.envName}</span><span className={`verdict verdict--${VERDICT[v].tone}`}>{VERDICT[v].icon}{v === 'nd' ? `${valid(n).length} passagens` : VERDICT[v].label}</span></span>
                      <span className="night__track" aria-hidden="true">
                        {Array.from({ length: WINDOW_HOURS - 1 }, (_, i) => <i key={i} className="night__grid" style={{ left: `${((i + 1) / WINDOW_HOURS) * 100}%` }} />)}
                        {over && <i className="night__long" style={{ left: pct(li.from, start), width: `calc(${pct(li.to, start)} - ${pct(li.from, start)})` }} />}
                        {n.gaps.map((g, i) => <i key={i} className="night__gap" style={{ left: pct(g.start, start), width: `calc(${pct(Math.min(g.end, end), start)} - ${pct(g.start, start)})` }} />)}
                        {n.passages.filter((x) => x.validation !== 'descartada').map((x, i) => <i key={i} className={'night__mark' + (x.validation === 'confirmada' ? ' is-ok' : '')} style={{ left: pct(x.at, start) }} />)}
                      </span>
                      <span className="night__num num">{valid(n).length}<span className="small"> · {fmtDuration(li.ms)}</span></span>
                    </button>
                  );
                })}
              </div>
            );
          })}
        </div>
        <p className="footnote">
          Indicador operacional: mostra passagens que as câmeras observaram, não avalia qualidade do cuidado nem pessoas. Sem identificação verificada, ninguém é nomeado.
          {canEdit(user, 'rondas') && <> Os parâmetros ficam em <Link to="/configuracoes" className="link">Configurações</Link>.</>}
        </p>
      </section>

      {selected && (
        <NightDrawer
          night={selected} start={start} unitName={unitName(selected.unitId)} params={params(selected.unitId)}
          adjustments={adjustments[`${start}-${selected.envId}`] ?? []}
          canEditRounds={canEdit(user, 'rondas')}
          onValidate={(i, val) => { setOverrides({ ...overrides, [`${start}-${selected.envId}-${i}`]: val }); show(val === 'confirmada' ? 'Passagem confirmada.' : 'Passagem descartada; continua no histórico.'); }}
          onAdjust={(text) => { const k = `${start}-${selected.envId}`; setAdjustments({ ...adjustments, [k]: [...(adjustments[k] ?? []), { at: Date.now(), actor: user.name, text }] }); show('Ajuste registrado.'); }}
          onClose={() => setOpen(null)}
        />
      )}
      {toast}
    </div>
  );
}
