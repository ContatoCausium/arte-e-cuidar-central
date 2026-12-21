import { ArrowRight, CameraSlash, Moon, WarningOctagon } from '@phosphor-icons/react';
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
import { buildHistory, type Period } from './history';

const PERIOD_LABEL: Record<Period, string> = { '24h': 'últimas 24 horas', '7d': 'últimos 7 dias', '30d': 'últimos 30 dias' };
const PREV_LABEL: Record<Period, string> = { '24h': '24h anteriores', '7d': '7 dias anteriores', '30d': '30 dias anteriores' };

export function DashboardPage() {
  const SLA = useSettings().settings.slaSeconds;
  const { incidents, now } = useIncidents();
  const [period, setPeriod] = useState<Period>('7d');
  const [unit, setUnit] = useState('all');
  const h = useMemo(() => buildHistory(period, now - (now % 86_400_000)), [period, now]);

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
          <p className="page__sub">{unit === 'all' ? `${UNITS.length} unidades, ${residents} residentes cadastrados` : `${unitById(unit).name}, ${residents} residentes cadastrados`} · {PERIOD_LABEL[period]}</p>
        </div>
        <div className="page__filters">
          <div className="seg" role="group" aria-label="Período">
            {(['24h', '7d', '30d'] as Period[]).map((p) => (
              <button key={p} aria-pressed={period === p} onClick={() => setPeriod(p)}>{p === '24h' ? '24 h' : p === '7d' ? '7 dias' : '30 dias'}</button>
            ))}
          </div>
          <label className="sr-only" htmlFor="d-unit">Unidade</label>
          <select id="d-unit" className="input" value={unit} onChange={(e) => setUnit(e.target.value)}>
            <option value="all">Todas as unidades</option>
            {UNITS.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
          </select>
        </div>
      </header>

      <div className="figures">
        <div className={'figure' + (criticalOpen ? ' figure--alert' : '')}>
          <span className="figure__label">Abertos agora</span>
          <span className="figure__value">{open.length}</span>
          <span className="figure__note">{criticalOpen ? `${criticalOpen} crítico${criticalOpen > 1 ? 's' : ''} na fila` : 'Nenhum crítico na fila'}</span>
        </div>
        <div className="figure">
          <span className="figure__label">Eventos no período</span>
          <span className="figure__value">{fmtNum(h.total)}</span>
          <span className="figure__note"><span className={delta <= 0 ? 'down-good' : 'up-bad'}>{delta > 0 ? '+' : '−'}{fmtNum(Math.abs(delta))}</span> vs. {PREV_LABEL[period]}</span>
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
          <span className="figure__note">{h.previousFalseAlerts === 0 ? 'Sem comparação: período anterior sem dados' : <><span className="down-good">−{h.previousFalseAlerts - h.falseAlerts}</span> vs. {PREV_LABEL[period]}</>}</span>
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
        <div className="block__head"><h2 id="units-h" className="section-title">Por unidade</h2><p>{PERIOD_LABEL[period]}</p></div>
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

      <p className="footnote">Indicadores operacionais. Não medem qualidade assistencial nem garantem prevenção.</p>
    </div>
  );
}
