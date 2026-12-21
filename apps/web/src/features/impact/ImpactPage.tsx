import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ReasonDialog } from '../../components/Drawer';
import { BeforeAfterChart } from '../../components/charts/BeforeAfterChart';
import { ChartCard } from '../../components/charts/ChartCard';
import { canEdit, canSeeUnit, canView } from '../../domain/access';
import { EVENT_LABEL } from '../../domain/catalog';
import { BASELINE_WEEKS, MIN_SAMPLE, compareArrival, compareFalls, median, simulateWeeks, summarize, type PhaseSummary, type Verdict } from '../../domain/impact';
import { milestones } from '../../domain/incidentMachine';
import { roomById } from '../../domain/seed';
import { SettingsError } from '../../domain/settings';
import { fmtDate, fmtTime, fmtWait } from '../../lib/format';
import { LIVE } from '../../lib/supabase';
import { useUser } from '../../state/auth';
import { useIncidents } from '../../state/incidents';
import { useRegistry } from '../../state/registry';
import { useSettings } from '../../state/settings';
import { useToast } from '../registry/useToast';

const BEFORE = 'var(--chart-other)';
const AFTER = 'var(--chart-1)';
const n1 = (v: number) => v.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const dayMonth = (ms: number) => fmtDate(ms).slice(0, 5);

const FALL_TEXT: Record<Verdict, string> = {
  sem_dado: 'Ainda não há as duas fases para comparar.',
  amostra_pequena: `Poucas quedas para concluir: o mínimo provisório é ${MIN_SAMPLE} em cada fase.`,
  pode_ser_acaso: 'A diferença entre as fases pode ser acaso.',
  diferenca: 'A diferença entre as fases é maior que a variação esperada por acaso. Isso não prova a causa.',
};
const ARRIVAL_TEXT: Record<Verdict, string> = {
  sem_dado: 'Ainda não há as duas fases para comparar.',
  amostra_pequena: `Poucas chegadas registradas: o mínimo provisório é ${MIN_SAMPLE} em cada fase.`,
  pode_ser_acaso: 'A diferença entre as fases pode ser acaso.',
  diferenca: 'Mediana das chegadas registradas em cada fase. Outras mudanças na casa também podem ter influenciado.',
};

/** Antes e depois da Central, por unidade: primeiro só observar, depois comparar. */
export function ImpactPage() {
  const user = useUser();
  const reg = useRegistry();
  const { settings, run } = useSettings();
  const { incidents, now } = useIncidents();
  const { toast, show } = useToast();
  const [seedAt] = useState(now);
  const units = reg.units.filter((u) => u.status === 'ativo' && canSeeUnit(user, u.id));
  const [picked, setPicked] = useState<string | null>(null);
  const unit = units.find((u) => u.id === picked) ?? units[0];
  const [step, setStep] = useState<'start' | 'activate' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const plan = unit ? settings.observation[unit.id] : undefined;
  const weeks = useMemo(() => (LIVE || !unit ? [] : simulateWeeks(unit.id, plan, seedAt)), [unit, plan, seedAt]);
  if (!unit) return <div className="page"><h1 className="display">Antes e depois</h1><p>Nenhuma unidade liberada para o seu usuário.</p></div>;

  const before = summarize(weeks, 'before');
  const after = summarize(weeks, 'after');
  const phase = LIVE || !plan?.startedAt ? 'none' : plan.activeAt === null ? 'observing' : 'active';
  const manage = !LIVE && canEdit(user, 'config');
  const today = incidents.filter((i) => i.unitId === unit.id && i.timeline.some((t) => t.kind === 'escalate')).sort((a, b) => b.detectedAt - a.detectedAt);

  const labels = weeks.map((w) => dayMonth(w.start));
  const spans = (ref: (s: PhaseSummary) => number | null, text: (s: PhaseSummary) => string) => [
    { name: 'Só observação', color: BEFORE, from: 0, to: before.weeks, ref: ref(before), refLabel: text(before) },
    { name: 'Central ativa', color: AFTER, from: before.weeks, to: weeks.length, ref: ref(after), refLabel: text(after) },
  ].filter((p) => p.to > p.from);
  const arrivals = weeks.map((w) => median(w.arrivals));
  const top = (vals: (number | null)[]) => Math.max(4, Math.ceil(Math.max(0, ...vals.map((v) => v ?? 0)) / 4) * 4);
  const phaseName = (i: number) => (weeks[i].phase === 'before' ? 'Só observação' : 'Central ativa');

  return (
    <div className="page">
      <header className="page__head">
        <div>
          <h1 className="display">Antes e depois</h1>
          <p className="page__sub">Primeiro a unidade só é observada. Depois a Central começa a avisar, e as duas fases são comparadas.</p>
        </div>
        <div className="page__filters">
          <label className="sr-only" htmlFor="i-unit">Unidade</label>
          <select id="i-unit" className="input" value={unit.id} onChange={(e) => setPicked(e.target.value)}>
            {units.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
          </select>
        </div>
      </header>

      <section className="phase" aria-label="Fase da unidade">
        <div>
          <p className="section-title">
            {phase === 'none' ? 'Medição não iniciada' : phase === 'observing' ? `Só observação desde ${fmtDate(plan!.startedAt!)}` : `Central ativa desde ${fmtDate(plan!.activeAt!)}`}
          </p>
          <p className="small">
            {phase === 'none' && (LIVE ? 'Este ambiente ainda não guarda as semanas de medição. Nada aqui é estimado.' : 'Sem observação não existe o “antes”. Comece por ela, antes de a Central passar a avisar a casa.')}
            {phase === 'observing' && `A casa segue a rotina de sempre e os eventos são só registrados. O sugerido é observar ${BASELINE_WEEKS} semanas; ${before.weeks === 1 ? 'passou 1' : `passaram ${before.weeks}`}.`}
            {phase === 'active' && `Observação de ${fmtDate(plan!.startedAt!)} a ${fmtDate(plan!.activeAt!)}.`}
          </p>
        </div>
        {manage && phase === 'none' && <button type="button" className="btn btn--primary" onClick={() => setStep('start')}>Começar observação</button>}
        {manage && phase === 'observing' && <button type="button" className="btn btn--primary" onClick={() => setStep('activate')}>Ativar a Central</button>}
      </section>

      <section className="compare" aria-label="Comparação das fases">
        <Compare
          title="Tempo até alguém chegar" unit="min" before={before.medianArrival} after={after.medianArrival}
          noteBefore={before.arrivals ? `mediana de ${plural(before.arrivals, 'chegada', 'chegadas')}` : 'Sem dados'}
          noteAfter={after.arrivals ? `mediana de ${plural(after.arrivals, 'chegada', 'chegadas')}` : 'Sem dados'}
          text={ARRIVAL_TEXT[compareArrival(before, after)]}
        />
        <Compare
          title="Quedas por mil dias de residente" before={before.per1000} after={after.per1000}
          noteBefore={before.weeks ? `${plural(before.falls, 'queda', 'quedas')} em ${plural(before.weeks, 'semana', 'semanas')}` : 'Sem dados'}
          noteAfter={after.weeks ? `${plural(after.falls, 'queda', 'quedas')} em ${plural(after.weeks, 'semana', 'semanas')}` : 'Sem dados'}
          text={FALL_TEXT[compareFalls(before, after)]}
        />
      </section>

      {weeks.length > 0 && (
        <div className="split split--even">
          <ChartCard
            title="Tempo até alguém chegar, por semana" sub="Minutos, mediana da semana" foot="Números simulados"
            table={{ columns: ['Semana de', 'Fase', 'Mediana (min)', 'Chegadas'], rows: weeks.map((w, i) => [labels[i], phaseName(i), arrivals[i] === null ? 'Sem dados' : n1(arrivals[i]!), w.arrivals.length]) }}
          >
            <BeforeAfterChart values={arrivals} labels={labels} max={top(arrivals)} unit="Mediana" fmt={(v) => `${n1(v)} min`} ariaLabel={`Colunas: tempo até alguém chegar por semana, ${unit.name}`}
              phases={spans((s) => s.medianArrival, (s) => (s.medianArrival === null ? 'Sem dados' : `mediana ${n1(s.medianArrival)} min`))} />
          </ChartCard>
          <ChartCard
            title="Quedas confirmadas, por semana" sub="Quantidade" foot="Números simulados"
            table={{ columns: ['Semana de', 'Fase', 'Quedas', 'Dias de residente'], rows: weeks.map((w, i) => [labels[i], phaseName(i), w.falls, w.residentDays]) }}
          >
            <BeforeAfterChart values={weeks.map((w) => w.falls)} labels={labels} max={top(weeks.map((w) => w.falls))} unit="Quedas" fmt={String} ariaLabel={`Colunas: quedas confirmadas por semana, ${unit.name}`}
              phases={spans((s) => s.falls / s.weeks, (s) => `média ${n1(s.falls / s.weeks)} por semana`)} />
          </ChartCard>
        </div>
      )}

      <section aria-labelledby="i-today">
        <div className="block__head"><h2 id="i-today" className="section-title">Atendimentos desta unidade na Central</h2><p>Tempo desde a detecção</p></div>
        {today.length === 0 ? <p className="empty-line muted">Nenhum acionamento registrado agora. {canView(user, 'central') && <>Quando a Central aciona a unidade e registra a chegada, os tempos aparecem aqui. <Link className="link" to="/central">Abrir a Central</Link></>}</p> : (
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th scope="col">Alerta</th><th scope="col" className="r">Alguém assumiu</th><th scope="col" className="r">Casa avisada</th><th scope="col" className="r">Equipe chegou</th></tr></thead>
              <tbody>
                {today.map((i) => {
                  const m = milestones(i);
                  const cell = (v: number | null) => (v === null ? <span className="muted">Sem registro</span> : fmtWait(v));
                  return (
                    <tr key={i.id}>
                      <th scope="row">{EVENT_LABEL[i.type]}<span className="small block">{roomById(i.roomId).name} · {fmtTime(i.detectedAt)}</span></th>
                      <td className="r">{cell(m.assigned)}</td><td className="r">{cell(m.called)}</td><td className="r">{cell(m.arrived)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="sset" aria-labelledby="i-how">
        <h2 id="i-how" className="section-title">Como ler</h2>
        <ul className="report__list">
          <li>Na observação ninguém fica sem ajuda: se a Central vir uma queda, liga para a casa na hora, e esse caso sai da conta.</li>
          <li>A comparação mostra o que foi medido. Ela não prova que a Central causou a diferença nem promete menos quedas.</li>
          <li>Chegada sem registro fica de fora. Não vira zero e não conta como atraso de ninguém.</li>
          <li>Mede a unidade, não pessoas. Não use para avaliar quem estava no plantão.</li>
        </ul>
      </section>

      {step && (
        <ReasonDialog
          title={step === 'start' ? `Começar a observar ${unit.name}?` : `Ativar a Central em ${unit.name}?`} confirmLabel={step === 'start' ? 'Começar' : 'Ativar'} error={error}
          body={step === 'start' ? 'As semanas passam a contar como “antes”. A mudança fica no histórico.'
            : before.weeks < BASELINE_WEEKS ? `Só ${before.weeks === 1 ? 'passou 1 semana' : `passaram ${before.weeks} semanas`} de observação. Com menos de ${BASELINE_WEEKS}, o “antes” fica fraco e não dá para voltar atrás.`
              : 'A observação termina aqui e não dá para voltar atrás. As próximas semanas contam como “depois”.'}
          onCancel={() => { setStep(null); setError(null); }}
          onConfirm={(reason) => {
            try {
              run({ type: 'observation', unitId: unit.id, unitName: unit.name, step, reason }, user.name);
              setStep(null); setError(null);
              show(step === 'start' ? 'Observação iniciada.' : 'Central ativa registrada.');
            } catch (x) { if (x instanceof SettingsError) setError(x.message); else throw x; }
          }}
        />
      )}
      {toast}
    </div>
  );
}

function Compare({ title, unit, before, after, noteBefore, noteAfter, text }: {
  title: string; unit?: string; before: number | null; after: number | null; noteBefore: string; noteAfter: string; text: string;
}) {
  const val = (v: number | null) => (v === null ? 'N/D' : <>{n1(v)}{unit && <small>{unit}</small>}</>);
  return (
    <div className="compare__item">
      <h2 className="section-title">{title}</h2>
      <dl className="compare__pair">
        <div><dt><i style={{ background: BEFORE }} />Só observação</dt><dd className="figure__value">{val(before)}</dd><dd className="figure__note">{noteBefore}</dd></div>
        <div><dt><i style={{ background: AFTER }} />Central ativa</dt><dd className="figure__value">{val(after)}</dd><dd className="figure__note">{noteAfter}</dd></div>
      </dl>
      <p className="small">{text}</p>
    </div>
  );
}
