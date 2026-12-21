import { ArrowRight, CheckCircle, Play, XCircle } from '../../components/icons';
import { useEffect, useRef, useState } from 'react';
import { CameraView } from '../../components/CameraView';
import { fmtDateTime, fmtScore } from '../../lib/format';
import { useAuth, useUser } from '../../state/auth';
import { ANSWER_LABEL, pickScenarios, summarize, type Answer, type Attempt, type Scenario, type Session } from './scenarios';

const NIGHT_AT = Date.UTC(2026, 11, 20, 5, 12); // 02:12 em Brasília
const DAY_AT = Date.UTC(2026, 11, 20, 17, 40); // 14:40 em Brasília
const secs = (ms: number) => `${(ms / 1000).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} s`;

type Phase = { t: 'setup' } | { t: 'case'; i: number; start: number } | { t: 'feedback'; i: number } | { t: 'done' };

/**
 * Treino simulado: casos sintéticos, um de cada vez, com o tempo até a decisão medido.
 * Não entra na fila da Central nem nos indicadores. Sem nota de corte: a meta de treino não foi definida.
 */
export function TrainingPage() {
  const me = useUser();
  const { users } = useAuth();
  const operators = users.filter((u) => u.status === 'ativo' && ['operator', 'supervisor', 'admin', 'owner'].includes(u.role));
  const [trainee, setTrainee] = useState(me.name);
  const [size, setSize] = useState(5);
  const [cases, setCases] = useState<Scenario[]>([]);
  const [attempts, setAttempts] = useState<Attempt[]>([]);
  const [phase, setPhase] = useState<Phase>({ t: 'setup' });
  const [history, setHistory] = useState<Session[]>([]);
  const [tick, setTick] = useState(0);
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (phase.t !== 'case') return;
    const id = window.setInterval(() => setTick(Date.now()), 100);
    return () => window.clearInterval(id);
  }, [phase.t]);
  const step = phase.t === 'case' || phase.t === 'feedback' ? phase.i : -1;
  useEffect(() => { heading.current?.focus(); }, [phase.t, step]);

  const start = () => {
    setCases(pickScenarios(size));
    setAttempts([]);
    setPhase({ t: 'case', i: 0, start: Date.now() });
  };
  const answer = (a: Answer) => {
    if (phase.t !== 'case') return;
    setAttempts((xs) => [...xs, { scenario: cases[phase.i], answer: a, ms: Date.now() - phase.start }]);
    setPhase({ t: 'feedback', i: phase.i });
  };
  const next = () => {
    if (phase.t !== 'feedback') return;
    if (phase.i + 1 < cases.length) setPhase({ t: 'case', i: phase.i + 1, start: Date.now() });
    else {
      setHistory((h) => [{ id: `tr-${Date.now()}`, at: Date.now(), trainee, by: me.name, attempts: [...attempts] }, ...h]);
      setPhase({ t: 'done' });
    }
  };

  const current = phase.t === 'case' || phase.t === 'feedback' ? cases[phase.i] : null;
  const last = attempts[attempts.length - 1];

  return (
    <div className="page">
      <header className="page__head">
        <div>
          <h1 className="display">Treino da equipe</h1>
          <p className="page__sub">Casos simulados, um de cada vez, com o tempo até a decisão medido. O treino não entra na fila da Central nem nos indicadores.</p>
        </div>
      </header>

      {phase.t === 'setup' && (
        <section className="train__setup" aria-labelledby="tr-setup">
          <h2 id="tr-setup" className="section-title">Novo treino</h2>
          <div className="train__fields">
            <div className="field"><label htmlFor="tr-who">Quem vai treinar</label>
              <select id="tr-who" className="input" value={trainee} onChange={(e) => setTrainee(e.target.value)}>
                {operators.map((u) => <option key={u.id} value={u.name}>{u.name}</option>)}
              </select>
            </div>
            <div className="field"><label htmlFor="tr-n">Casos</label>
              <select id="tr-n" className="input" value={size} onChange={(e) => setSize(Number(e.target.value))}>
                {[3, 5, 7].map((n) => <option key={n} value={n}>{n} casos</option>)}
              </select>
            </div>
          </div>
          <ul className="train__rules small">
            <li>Cada caso mostra o alerta e a imagem simulada. O relógio começa quando o caso aparece.</li>
            <li>Escolha entre confirmar o evento, marcar falso alerta ou apontar problema técnico.</li>
            <li>Depois de cada resposta aparece o porquê. Não há nota de corte: a meta de treino ainda não foi definida.</li>
          </ul>
          <div><button type="button" className="btn btn--primary" onClick={start}><Play size={16} weight="fill" aria-hidden="true" />Começar treino</button></div>
        </section>
      )}

      {current && (
        <section className="train__case" aria-labelledby="tr-case">
          <div className="train__bar">
            <span className="small">Caso {(phase.t === 'case' || phase.t === 'feedback') ? phase.i + 1 : 0} de {cases.length} · {trainee}</span>
            <ol className="train__dots" aria-hidden="true">
              {cases.map((c, i) => {
                const a = attempts[i];
                return <li key={c.id} className={a ? (a.answer === c.truth ? 'is-right' : 'is-wrong') : i === (phase.t === 'case' ? phase.i : -1) ? 'is-now' : ''} />;
              })}
            </ol>
            <span className="train__clock num" aria-live="off">{phase.t === 'case' ? secs(Math.max(0, (tick || Date.now()) - phase.start)) : last ? secs(last.ms) : ''}</span>
          </div>
          <div className="train__grid">
            <CameraView code={current.code} kind={current.kind} at={current.night ? NIGHT_AT : DAY_AT} event={current.event}
              state={current.state} score={current.event ? current.score ?? undefined : undefined} size="lg" label={current.place}
              note={current.state === 'frozen' ? 'Último quadro há 18 min' : undefined} />
            <div className="train__side">
              <p className="small muted" style={{ margin: 0 }}>Alerta recebido · treino</p>
              <h2 id="tr-case" ref={heading} tabIndex={-1} className="train__alert">{current.alert}</h2>
              <p className="train__place">{current.place}{current.score !== null && <span className="small muted"> · score {fmtScore(current.score)}</span>}</p>
              {phase.t === 'case' ? (
                <div className="train__answers">
                  <button type="button" className="btn btn--danger btn--lg" onClick={() => answer('confirm')}>{ANSWER_LABEL.confirm}</button>
                  <button type="button" className="btn btn--secondary btn--lg" onClick={() => answer('false_alarm')}>{ANSWER_LABEL.false_alarm}</button>
                  <button type="button" className="btn btn--secondary btn--lg" onClick={() => answer('technical')}>{ANSWER_LABEL.technical}</button>
                </div>
              ) : last && (
                <div className={`train__fb ${last.answer === current.truth ? 'is-right' : 'is-wrong'}`} role="status">
                  <p className="train__verdict">
                    {last.answer === current.truth
                      ? <><CheckCircle size={20} weight="fill" aria-hidden="true" />Resposta esperada</>
                      : <><XCircle size={20} weight="fill" aria-hidden="true" />Resposta esperada: {ANSWER_LABEL[current.truth]}</>}
                  </p>
                  <p className="small" style={{ margin: 0 }}>Você escolheu {ANSWER_LABEL[last.answer].toLowerCase()} em {secs(last.ms)}.</p>
                  <p style={{ margin: 0 }}>{current.why}</p>
                  <div><button type="button" className="btn btn--primary" onClick={next}>{phase.t === 'feedback' && phase.i + 1 < cases.length ? 'Próximo caso' : 'Ver resultado'}<ArrowRight size={16} aria-hidden="true" /></button></div>
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {phase.t === 'done' && history[0] && <Result s={history[0]} onAgain={() => setPhase({ t: 'setup' })} />}

      <section aria-labelledby="tr-hist">
        <div className="block__head"><h2 id="tr-hist" className="section-title">Treinos desta sessão</h2></div>
        {history.length === 0 ? (
          <p className="small muted">Nenhum treino feito ainda. No laboratório, o histórico fica só nesta aba.</p>
        ) : (
          <div className="table-wrap">
            <table className="table table--rows">
              <thead><tr><th scope="col">Quando</th><th scope="col">Quem treinou</th><th scope="col" className="r">Respostas esperadas</th><th scope="col" className="r">Tempo mediano</th><th scope="col">Aplicado por</th></tr></thead>
              <tbody>{history.map((s) => { const r = summarize(s.attempts); return (
                <tr key={s.id}><td>{fmtDateTime(s.at)}</td><td>{s.trainee}</td><td className="r num">{r.right}/{r.total}</td><td className="r num">{r.median === null ? 'N/D' : secs(r.median)}</td><td>{s.by}</td></tr>
              ); })}</tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

function Result({ s, onAgain }: { s: Session; onAgain: () => void }) {
  const r = summarize(s.attempts);
  return (
    <section className="train__result" aria-labelledby="tr-res">
      <h2 id="tr-res" className="section-title">Resultado de {s.trainee}</h2>
      <dl className="figures figures--3">
        <div className="figure"><dt className="figure__label">Respostas esperadas</dt><dd className="figure__value">{r.right}<small>de {r.total}</small></dd></div>
        <div className="figure"><dt className="figure__label">Tempo mediano até decidir</dt><dd className="figure__value">{r.median === null ? 'N/D' : secs(r.median)}</dd><dd className="figure__note">Mais lento: {r.slowest === null ? 'N/D' : secs(r.slowest)}</dd></div>
        <div className="figure"><dt className="figure__label">Eventos reais não confirmados</dt><dd className="figure__value">{r.missedConfirm}</dd><dd className="figure__note">O erro que mais importa revisar</dd></div>
      </dl>
      <div className="table-wrap">
        <table className="table table--rows">
          <thead><tr><th scope="col">Caso</th><th scope="col">Esperado</th><th scope="col">Resposta</th><th scope="col" className="r">Tempo</th></tr></thead>
          <tbody>{s.attempts.map((a, i) => (
            <tr key={a.scenario.id}>
              <td>{i + 1}. {a.scenario.alert} <span className="small muted">· {a.scenario.place}</span></td>
              <td>{ANSWER_LABEL[a.scenario.truth]}</td>
              <td className={a.answer === a.scenario.truth ? 'train__ok' : 'train__bad'}>{a.answer === a.scenario.truth ? <CheckCircle size={15} weight="fill" aria-hidden="true" /> : <XCircle size={15} weight="fill" aria-hidden="true" />}{ANSWER_LABEL[a.answer]}</td>
              <td className="r num">{secs(a.ms)}</td>
            </tr>
          ))}</tbody>
        </table>
      </div>
      <div><button type="button" className="btn btn--secondary" onClick={onAgain}>Novo treino</button></div>
    </section>
  );
}
