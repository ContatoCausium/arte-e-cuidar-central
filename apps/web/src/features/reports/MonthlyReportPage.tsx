import { Printer } from '../../components/icons';
import { useMemo, useState } from 'react';
import logo from '../../assets/arte-e-cuidar-horizontal.svg';
import { ColumnChart } from '../../components/charts/ColumnChart';
import { canSeeUnit } from '../../domain/access';
import { UNITS } from '../../domain/seed';
import { fmtDateTime, fmtMinutes, fmtNum } from '../../lib/format';
import { useUser } from '../../state/auth';
import { useSettings } from '../../state/settings';
import { buildMonthly, monthName, reportMonths } from './monthly';

const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : 'N/D');

/** Relatório mensal por unidade, pensado para impressão (salvar como PDF pelo navegador). */
export function MonthlyReportPage() {
  const user = useUser();
  const sla = useSettings().settings.slaSeconds;
  const units = UNITS.filter((u) => canSeeUnit(user, u.id));
  const months = useMemo(() => reportMonths(), []);
  const [unitId, setUnitId] = useState(units[0]?.id ?? '');
  const [key, setKey] = useState(`${months[0].year}-${months[0].month}`);
  const [y, m] = key.split('-').map(Number);
  const rep = useMemo(() => buildMonthly(unitId, y, m), [unitId, y, m]);
  const unit = UNITS.find((u) => u.id === unitId);
  const [generatedAt] = useState(() => Date.now());

  if (!unit) return <div className="page"><h1 className="display">Relatório mensal</h1><p>Nenhuma unidade liberada para o seu usuário.</p></div>;
  const delta = rep.previousTotal === null ? null : Math.round(((rep.total - rep.previousTotal) / rep.previousTotal) * 100);
  const assistTypes = rep.types.filter((t) => !t.technical);
  const techTypes = rep.types.filter((t) => t.technical);

  return (
    <div className="page report-page">
      <header className="page__head no-print">
        <div>
          <h1 className="display">Relatório mensal</h1>
          <p className="page__sub">Um relatório por unidade e por mês. Para gerar o PDF, use Imprimir e escolha “Salvar como PDF”.</p>
        </div>
        <div className="page__actions">
          <select className="input" aria-label="Unidade" value={unitId} onChange={(e) => setUnitId(e.target.value)}>
            {units.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
          </select>
          <select className="input" style={{ minWidth: 200 }} aria-label="Mês" value={key} onChange={(e) => setKey(e.target.value)}>
            {months.map((mo) => <option key={`${mo.year}-${mo.month}`} value={`${mo.year}-${mo.month}`}>{monthName(mo.year, mo.month)}</option>)}
          </select>
          <button type="button" className="btn btn--primary" onClick={() => window.print()}><Printer size={16} aria-hidden="true" />Imprimir ou salvar PDF</button>
        </div>
      </header>

      <article className="report" aria-label={`Relatório de ${unit.name}, ${monthName(y, m)}`}>
        <header className="report__head">
          <img src={logo} alt="Arte & Cuidar" width={170} height={45} />
          <div className="report__title">
            <p className="report__kicker">Relatório mensal da Central de Monitoramento</p>
            <h2 className="report__h">{unit.name}</h2>
            <p className="report__period">{monthName(y, m)}{rep.partial ? ` · parcial, ${rep.daysCovered} de ${rep.daysInMonth} dias` : ''}</p>
          </div>
        </header>
        <p className="report__lab">Laboratório: todos os números deste relatório são sintéticos. Nenhuma câmera real nem residente real.</p>

        <section className="report__sec">
          <h3 className="report__sh">Resumo</h3>
          <dl className="report__figs">
            <div><dt>Eventos</dt><dd className="num">{fmtNum(rep.total)}</dd><dd className="report__note">{delta === null ? 'Primeiro mês com dado' : `${delta > 0 ? '+' : ''}${delta}% vs. mês anterior`}</dd></div>
            <div><dt>Assistenciais</dt><dd className="num">{fmtNum(rep.assist)}</dd><dd className="report__note">{fmtNum(rep.tech)} técnicos (câmera e rede)</dd></div>
            <div><dt>Confirmados pela Central</dt><dd className="num">{fmtNum(rep.confirmed)}</dd><dd className="report__note">Unidade acionada {fmtNum(rep.unitCalls)} vezes, com contato registrado</dd></div>
            <div><dt>Falsos alertas</dt><dd className="num">{pct(rep.falseAlerts, rep.assist)}</dd><dd className="report__note">{fmtNum(rep.falseAlerts)} de {fmtNum(rep.assist)} assistenciais</dd></div>
            <div><dt>Tempo até assumir</dt><dd className="num">{fmtMinutes(rep.p50)}</dd><dd className="report__note">mediana · 95% em até {fmtMinutes(rep.p95)}</dd></div>
            <div><dt>Dentro da meta provisória</dt><dd className="num">{rep.withinTarget === null || sla === null ? 'N/D' : `${rep.withinTarget}%`}</dd><dd className="report__note">{sla === null ? 'Sem meta definida em Configurações' : rep.withinTarget === null ? 'Sem dado suficiente nesta unidade' : 'Meta ainda não validada'}</dd></div>
            <div><dt>Câmeras com imagem</dt><dd className="num">{rep.availability.toLocaleString('pt-BR')}%</dd><dd className="report__note">das horas medidas · {rep.hoursNoData} h sem dado ficam fora</dd></div>
            <div><dt>Rondas</dt><dd className="num">{rep.rounds ? `${rep.rounds.ok}/${rep.rounds.total}` : 'N/D'}</dd><dd className="report__note">{rep.rounds ? 'noites com rondas identificadas no período esperado' : 'Unidade sem parâmetro de ronda: não entra'}</dd></div>
          </dl>
        </section>

        <section className="report__sec report__keep">
          <h3 className="report__sh">Eventos por dia</h3>
          <ColumnChart
            values={rep.daily}
            labels={rep.daily.map((_, i) => String(i + 1).padStart(2, '0'))}
            tickEvery={5}
            unit="Eventos"
            ariaLabel={`Colunas: eventos por dia em ${monthName(y, m)}`}
            tipTitle={(i) => `${String(i + 1).padStart(2, '0')}/${String(m + 1).padStart(2, '0')}`}
          />
          {rep.partial && <p className="report__note">Dias depois de hoje ficam vazios: ainda não aconteceram.</p>}
        </section>

        <div className="report__cols">
          <section className="report__sec report__keep">
            <h3 className="report__sh">Eventos assistenciais</h3>
            <table className="report__table">
              <thead><tr><th scope="col">Tipo</th><th scope="col" className="r">Total</th><th scope="col" className="r">Confirmados</th><th scope="col" className="r">Falsos alertas</th></tr></thead>
              <tbody>{assistTypes.map((t) => <tr key={t.type}><td>{t.label}</td><td className="r num">{t.total}</td><td className="r num">{t.confirmed}</td><td className="r num">{t.falseAlerts}</td></tr>)}</tbody>
            </table>
          </section>
          <section className="report__sec report__keep">
            <h3 className="report__sh">Eventos técnicos</h3>
            <table className="report__table">
              <thead><tr><th scope="col">Tipo</th><th scope="col" className="r">Total</th></tr></thead>
              <tbody>{techTypes.map((t) => <tr key={t.type}><td>{t.label}</td><td className="r num">{t.total}</td></tr>)}</tbody>
            </table>
          </section>
        </div>

        <section className="report__sec report__keep">
          <h3 className="report__sh">Ambientes</h3>
          <table className="report__table">
            <thead><tr><th scope="col">Ambiente</th><th scope="col" className="r">Eventos</th><th scope="col" className="r">Horas com imagem</th><th scope="col" className="r">Por 100 h</th></tr></thead>
            <tbody>{rep.envs.map((e) => <tr key={e.name}><td>{e.name}</td><td className="r num">{e.events}</td><td className="r num">{fmtNum(e.hoursCovered)}</td><td className="r num">{e.per100h.toLocaleString('pt-BR')}</td></tr>)}</tbody>
          </table>
          <p className="report__note">Por 100 horas com imagem, para comparar ambientes com cobertura diferente. Banheiros não têm câmera.</p>
        </section>

        <section className="report__sec report__keep">
          <h3 className="report__sh">Como ler</h3>
          <ul className="report__list">
            <li>Os eventos vêm da detecção automática e foram revisados por um operador. O sistema não diagnostica e não chama ambulância.</li>
            <li>Metas de tempo e de ronda ainda são provisórias e não valem como regra.</li>
            <li>Hora sem dado medido fica fora das contas; não vira zero nem 100%.</li>
          </ul>
        </section>

        <footer className="report__foot">
          <span>Gerado em {fmtDateTime(generatedAt)} por {user.name}</span>
          <span>Central Inteligente de Monitoramento · uso interno</span>
        </footer>
      </article>
    </div>
  );
}
