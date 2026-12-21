import { ArrowRight, CameraSlash, Moon, WarningOctagon } from '../../components/icons';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { State } from '../../components/Badges';
import { ChartCard } from '../../components/charts/ChartCard';
import { ColumnChart } from '../../components/charts/ColumnChart';
import { LineChart } from '../../components/charts/LineChart';
import { EVENT_LABEL } from '../../domain/catalog';
import { isFinal } from '../../domain/incidentMachine';
import { UNITS, roomById, unitById } from '../../domain/seed';
import { fmtMinutes, fmtNum, fmtWait } from '../../lib/format';
import { useIncidents } from '../../state/incidents';
import { useSettings } from '../../state/settings';
import { useRegistry } from '../../state/registry';
import { DAYS, buildHistory, type EventFilter, type Period } from './history';
import type { EventType } from '../../domain/types';

const PERIOD_LABEL: Record<Exclude<Period, 'custom'>, string> = { '24h': 'últimas 24 horas', '7d': 'últimos 7 dias', '30d': 'últimos 30 dias' };
const PREV_LABEL: Record<Exclude<Period, 'custom'>, string> = { '24h': '24h anteriores', '7d': '7 dias anteriores', '30d': '30 dias anteriores' };
const iso = (t: number) => new Date(t - 3 * 3_600_000).toISOString().slice(0, 10);
const br = (d: string) => d.split('-').reverse().slice(0, 2).join('/');

export function DashboardPage() {
  const SLA = useSettings().settings.slaSeconds;
  const { incidents, now } = useIncidents();
  const [period, setPeriod] = useState<Period>('7d');
  const [unit, setUnit] = useState('all');
  const [evt, setEvt] = useState<EventFilter>('all');
  const [source, setSource] = useState<'sim' | 'real'>('sim');
  const today = iso(now);
  const [from, setFrom] = useState(() => iso(now - 13 * 86_400_000));
  const [to, setTo] = useState(today);
  const customDays = Math.max(1, Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000) + 1);
  const days = period === 'custom' ? customDays : DAYS[period];
  const dayStart = now - (now % 86_400_000);
  const h = useMemo(() => buildHistory(days, dayStart, evt), [days, dayStart, evt]);
  const periodLabel: string = period === 'custom' ? `${br(from)} a ${br(to)}` : PERIOD_LABEL[period];
  const prevLabel: string = period === 'custom' ? `${customDays} dias anteriores` : PREV_LABEL[period];

  const open = incidents.filter((i) => !isFinal(i.status) && (unit === 'all' || i.unitId === unit));
  const units = unit === 'all' ? h.units : h.units.filter((u) => u.unitId === unit);
  const reg = useRegistry();
  // Residentes vêm do cadastro, não de projeção (PRD §6.2).
  const activeIn = (unitId: string) => reg.residents.filter((r) => r.unitId === unitId && r.status === 'ativo').length;
  const residents = units.reduce((a, u) => a + activeIn(u.unitId), 0);
  const p50 = h.daily[h.daily.length - 1].p50;
  const p50Prev = h.daily[h.daily.length - 8].p50;
  const delta = h.total - h.previousTotal;

  const attention = useMemo(() => {
    const items: { icon: React.ReactNode; title: string; detail: string; to: string }[] = [];
    open
      .filter((i) => i.severity === 'critical' && i.status === 'open')
      .forEach((i) => items.push({
        icon: <WarningOctagon size={16} weight="fill" className="t-critical" aria-hidden="true" />,
        title: `${EVENT_LABEL[i.type]} sem responsável há ${fmtWait((now - i.detectedAt) / 1000)}`,
        detail: `${unitById(i.unitId).name} · ${roomById(i.roomId).name}`, to: '/central',
      }));
    items.push({ icon: <CameraSlash size={16} className="t-high" aria-hidden="true" />, title: 'Cobertura visual indisponível neste ambiente', detail: 'Unidade Leste · Corredor A · há 42 min', to: '/cameras' });
    items.push({ icon: <Moon size={16} className="t-low" aria-hidden="true" />, title: 'Ronda não identificada no período esperado', detail: 'Unidade Sul · Quarto 3 · noite de ontem, 02:00–04:30', to: '/rondas' });
    return items.slice(0, 5);
  }, [open, now]);

  const camTotal = h.cameras.online + h.cameras.unstable + h.cameras.offline + h.cameras.unknown;
  const criticalOpen = open.filter((i) => i.severity === 'critical').length;
  return (
    <div className="page">
      <header className="page__head">
        <div>
          <h1 className="display">Visão da rede</h1>
          <p className="page__sub">{unit === 'all' ? `${UNITS.length} unidades, ${residents} residentes cadastrados` : `${unitById(unit).name}, ${residents} residentes cadastrados`} · {periodLabel}</p>
        </div>
        <div className="page__filters">
          <div className="seg" role="group" aria-label="Período">
            {(['24h', '7d', '30d', 'custom'] as Period[]).map((p) => (
              <button key={p} aria-pressed={period === p} onClick={() => setPeriod(p)}>{p === '24h' ? '24 h' : p === '7d' ? '7 dias' : p === '30d' ? '30 dias' : 'Intervalo'}</button>
            ))}
          </div>
          <label className="sr-only" htmlFor="d-unit">Unidade</label>
          <select id="d-unit" className="input" value={unit} onChange={(e) => setUnit(e.target.value)}>
            <option value="all">Todas as unidades</option>
            {UNITS.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
          </select>
        </div>
      </header>

      <div className="dash-filters">
        {period === 'custom' && (
          <span className="range">
            <label htmlFor="d-from">De</label>
            <input id="d-from" type="date" className="input input--date" value={from} max={to} onChange={(e) => e.target.value && setFrom(e.target.value)} />
            <label htmlFor="d-to">até</label>
            <input id="d-to" type="date" className="input input--date" value={to} min={from} max={today} onChange={(e) => e.target.value && setTo(e.target.value)} />
          </span>
        )}
        <label className="sr-only" htmlFor="d-evt">Tipo de evento</label>
        <select id="d-evt" className="input" value={evt} onChange={(e) => setEvt(e.target.value as EventFilter)}>
          <option value="all">Todos os eventos</option>
          <option value="assist">Só assistenciais</option>
          <option value="tech">Só técnicos</option>
          <optgroup label="Um tipo">
            {(Object.keys(EVENT_LABEL) as EventType[]).map((t) => <option key={t} value={t}>{EVENT_LABEL[t]}</option>)}
          </optgroup>
        </select>
        <div className="seg seg--sm" role="group" aria-label="Origem dos dados">
          <button type="button" aria-pressed={source === 'sim'} onClick={() => setSource('sim')}>Simulados</button>
          <button type="button" aria-pressed={source === 'real'} onClick={() => setSource('real')}>Reais</button>
        </div>
      </div>

      {source === 'real' ? (
        <div className="empty">
          <p className="section-title">Ainda não há dados reais</p>
          <p className="small">Nenhuma câmera real está conectada. Quando o piloto começar, os números reais aparecem aqui, sempre separados dos simulados.</p>
        </div>
      ) : (<>
      <div className="figures">
        <div className={'figure' + (criticalOpen ? ' figure--alert' : '')}>
          <span className="figure__label">Abertos agora</span>
          <span className="figure__value">{open.length}</span>
          <span className="figure__note">{criticalOpen ? `${criticalOpen} crítico${criticalOpen > 1 ? 's' : ''} na fila` : 'Nenhum crítico na fila'}</span>
        </div>
        <div className="figure">
          <span className="figure__label">Eventos no período</span>
          <span className="figure__value">{fmtNum(h.total)}</span>
          <span className="figure__note"><span className={delta <= 0 ? 'down-good' : 'up-bad'}>{delta > 0 ? '+' : '−'}{fmtNum(Math.abs(delta))}</span> vs. {prevLabel}</span>
        </div>
        <div className="figure">
          <span className="figure__label">Tempo até assumir, mediana</span>
          <span className="figure__value">{fmtMinutes(p50)}<small>min</small></span>
          <span className="figure__note"><span className={p50 <= p50Prev ? 'down-good' : 'up-bad'}>{p50 <= p50Prev ? '−' : '+'}{fmtMinutes(Math.abs(p50 - p50Prev))}</span> vs. semana anterior</span>
        </div>
        <div className="figure">
          <span className="figure__label">Câmeras com imagem</span>
          <span className="figure__value">{h.cameras.online}<small>de {camTotal}</small></span>
          <span className="figure__note">{h.cameras.unstable} instáveis, {h.cameras.offline} sem imagem, {h.cameras.unknown} sem dados</span>
        </div>
        <div className="figure">
          <span className="figure__label">Falsos alertas</span>
          <span className="figure__value">{h.falseAlerts}<small>de {fmtNum(h.total)}</small></span>
          <span className="figure__note">{h.previousFalseAlerts === 0 ? 'Sem comparação: período anterior sem dados' : <><span className="down-good">−{h.previousFalseAlerts - h.falseAlerts}</span> vs. {prevLabel}</>}</span>
        </div>
      </div>

      <div className="split">
        <section className="block" aria-labelledby="att-h">
          <div className="block__head"><h2 id="att-h" className="section-title">Precisa de atenção</h2><p>por urgência</p></div>
          <ul className="attn">
            {attention.map((a, i) => (
              <li key={i}>
                <Link to={a.to}>
                  {a.icon}
                  <div><strong>{a.title}</strong><span>{a.detail}</span></div>
                  <ArrowRight size={16} className="go" aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <ChartCard
          title="Eventos por hora do dia"
          sub={`${fmtNum(h.total)} eventos · horário de Brasília`}
          table={{ columns: ['Hora', 'Eventos'], rows: h.byHour.map((v, i) => [`${String(i).padStart(2, '0')}h`, v]) }}
        >
          <ColumnChart
            values={h.byHour}
            labels={h.byHour.map((_, i) => `${String(i).padStart(2, '0')}h`)}
            unit="Eventos"
            ariaLabel={`Colunas: eventos por hora, pico às ${h.byHour.indexOf(Math.max(...h.byHour))}h`}
            tipTitle={(i) => `${String(i).padStart(2, '0')}:00 – ${String(i).padStart(2, '0')}:59`}
          />
        </ChartCard>
      </div>

      <ChartCard
        title="Tempo até alguém assumir o alerta"
        sub="minutos · últimos 14 dias"
        foot="A meta vem de Configurações e ainda é provisória."
        table={{ columns: ['Dia', 'Mediana', '95% dos casos'], rows: h.daily.map((d) => [d.label, fmtMinutes(d.p50), fmtMinutes(d.p95)]) }}
      >
        <ul className="legend">
          <li><i style={{ background: 'var(--chart-1)' }} />Mediana</li>
          <li><i style={{ background: 'var(--chart-2)' }} />95% dos casos</li>
          <li><i style={{ background: 'repeating-linear-gradient(90deg,var(--ink-3) 0 4px,transparent 4px 7px)' }} />Meta provisória</li>
        </ul>
        <LineChart
          series={[{ name: '95% dos casos', color: 'var(--chart-2)', values: h.daily.map((d) => d.p95) }, { name: 'Mediana', color: 'var(--chart-1)', values: h.daily.map((d) => d.p50) }]}
          labels={h.daily.map((d) => d.label)}
          max={8}
          refLine={SLA === null ? undefined : { value: SLA / 60, label: `Meta ${fmtMinutes(SLA / 60)}` }}
          fmt={fmtMinutes}
          ariaLabel="Linhas: tempo até assumir, mediana e percentil 95, últimos 14 dias"
        />
      </ChartCard>

      <section className="block" aria-labelledby="units-h">
        <div className="block__head"><h2 id="units-h" className="section-title">Por unidade</h2><p>{periodLabel}</p></div>
        <table className="table">
          <thead><tr><th>Unidade</th><th className="r">Residentes</th><th className="r">Câmeras com imagem</th><th className="r">Incidentes</th><th className="r">Tempo até assumir</th><th>Rondas (conformidade operacional)</th></tr></thead>
          <tbody>
            {units.map((u) => (
              <tr key={u.unitId}>
                <td style={{ fontWeight: 500 }}>{u.name}</td>
                <td className="r">{activeIn(u.unitId)}</td>
                <td className="r">{u.camerasOnline} de {u.camerasTotal}</td>
                <td className="r">{u.incidents}</td>
                <td className="r">{u.p50 === null ? <span className="muted">sem dados</span> : fmtMinutes(u.p50)}</td>
                <td>
                  {u.roundNights === null
                    ? <State tone="unknown">Sem configuração</State>
                    : <State tone={u.roundNights.ok / u.roundNights.total >= 0.9 ? 'ok' : 'warn'}>{u.roundNights.ok} de {u.roundNights.total} noites</State>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <div className="split">
        <section className="block" aria-labelledby="health-h">
          <div className="block__head"><h2 id="health-h" className="section-title">Saúde da operação</h2><p>pontos · {periodLabel}</p></div>
          <HealthScore parts={h.health} />
        </section>
        <ChartCard
          title="Evolução mensal"
          sub="eventos por mês · últimos 12 meses"
          foot="O laboratório começou em outubro. Meses anteriores não têm dado e aparecem vazios, não como zero."
          table={{ columns: ['Mês', 'Eventos', 'Falsos alertas'], rows: h.monthly.map((m) => [m.label, m.events || 'sem dado', m.events ? m.falseAlerts : 'sem dado']) }}
        >
          <ColumnChart
            values={h.monthly.map((m) => m.events)} labels={h.monthly.map((m) => m.label)} tickEvery={1} unit="Eventos"
            ariaLabel="Colunas: eventos por mês nos últimos 12 meses"
            tipTitle={(i) => h.monthly[i].events ? `${h.monthly[i].label}: ${h.monthly[i].falseAlerts} falsos alertas` : `${h.monthly[i].label}: sem dado`}
          />
        </ChartCard>
      </div>

      <section className="block" aria-labelledby="env-h">
        <div className="block__head"><h2 id="env-h" className="section-title">Ambientes com mais eventos</h2><p>por 100 horas com imagem · {periodLabel}</p></div>
        <table className="table">
          <thead><tr><th>Ambiente</th><th>Unidade</th><th className="r">Eventos</th><th className="r">Horas com imagem</th><th className="r">Por 100 h</th><th><span className="sr-only">Proporção</span></th></tr></thead>
          <tbody>
            {h.envs.filter((e) => unit === 'all' || e.unitId === unit).slice(0, 8).map((e) => {
              const max = h.envs[0]?.per100h || 1;
              return (
                <tr key={e.envId}>
                  <td style={{ fontWeight: 500 }}>{e.name}</td>
                  <td className="muted">{unitById(e.unitId).name}</td>
                  <td className="r">{e.events}</td>
                  <td className="r">{e.hoursCovered}{e.hoursCovered < days * 24 * 0.9 && <span className="small block t-high">cobertura parcial</span>}</td>
                  <td className="r num">{e.per100h.toLocaleString('pt-BR')}</td>
                  <td className="bar-cell"><span className="hbar" style={{ width: `${(e.per100h / max) * 100}%` }} /></td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <p className="small muted">A taxa usa só as horas em que a câmera tinha imagem. Mais eventos não quer dizer ambiente inseguro nem cuidado pior.</p>
      </section>
      </>)}

      <p className="footnote">Indicadores operacionais. Não medem qualidade assistencial nem garantem prevenção.</p>
    </div>
  );
}

function HealthScore({ parts }: { parts: { id: string; label: string; weight: number; points: number | null; detail: string }[] }) {
  const used = parts.filter((p) => p.points !== null && p.weight > 0);
  const wsum = used.reduce((a, p) => a + p.weight, 0);
  const totalW = parts.reduce((a, p) => a + p.weight, 0);
  const score = wsum ? Math.round(used.reduce((a, p) => a + p.points! * p.weight, 0) / wsum) : null;
  return (
    <div className="health">
      <p className="health__score"><span className="num">{score ?? 'N/D'}</span><small>pontos de 100</small></p>
      <p className="small muted">Média ponderada só do que foi medido, com pesos provisórios (versão 0). {totalW === wsum ? 'Todos os itens com peso têm dado.' : `${wsum} de ${totalW} pontos de peso têm dado.`} Não é nota de segurança.</p>
      <ul className="health__parts">
        {parts.map((p) => (
          <li key={p.id}>
            <span className="health__label">{p.label}<span className="small muted block">{p.detail}</span></span>
            <span className="health__bar" aria-hidden="true"><span style={{ width: `${p.points ?? 0}%` }} /></span>
            <span className="num health__val">{p.points === null ? 'sem dado' : p.points}</span>
            <span className="small muted health__w">peso {p.weight}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
