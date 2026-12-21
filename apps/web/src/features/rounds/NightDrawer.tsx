import { useId, useState } from 'react';
import { Drawer, Field } from '../../components/Drawer';
import { coverage, longestInterval, verdict, type Adjustment, type EnvNight, type Passage, type RoundParams } from '../../domain/rounds';
import { fmtDateTime, fmtDuration, fmtTime } from '../../lib/format';
import { VERDICT } from './verdict';

const VAL_LABEL: Record<Passage['validation'], string> = { pendente: 'Aguardando validação', confirmada: 'Confirmada', descartada: 'Descartada' };

export function NightDrawer({ night: n, start, unitName, params, adjustments, canEditRounds, onValidate, onAdjust, onClose }: {
  night: EnvNight; start: number; unitName: string; params: RoundParams; adjustments: Adjustment[]; canEditRounds: boolean;
  onValidate: (index: number, v: Passage['validation']) => void; onAdjust: (text: string) => void; onClose: () => void;
}) {
  const f = useId();
  const [text, setText] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const v = verdict(n, start, params);
  const li = longestInterval(n, start);

  return (
    <Drawer title={n.envName} kicker={unitName} onClose={onClose}>
      <p className={`verdict verdict--${VERDICT[v].tone} verdict--lg`}>{VERDICT[v].icon}{VERDICT[v].label}</p>
      <dl className="facts facts--3">
        <div><dt>Passagens</dt><dd className="num">{n.passages.filter((p) => p.validation !== 'descartada').length}{params.expected ? ` de ${params.expected}` : ''}</dd></div>
        <div><dt>Maior intervalo</dt><dd className="num">{fmtDuration(li.ms)}</dd></div>
        <div><dt>Cobertura útil</dt><dd className="num">{Math.round(coverage(n, start) * 100)}%</dd></div>
      </dl>
      <p className="small">Maior intervalo das {fmtTime(li.from)} às {fmtTime(li.to)}, contando do início e até o fim da janela.</p>

      {n.gaps.length > 0 && (
        <section className="dsec" aria-labelledby={`${f}-g`}>
          <h3 id={`${f}-g`} className="section-title">Sem cobertura</h3>
          <ol className="periods">
            {n.gaps.map((g, i) => <li key={i}><span className="periods__where">{g.reason}</span><span className="periods__when num">{fmtTime(g.start)}–{fmtTime(g.end)}</span></li>)}
          </ol>
          <p className="small">Nesses trechos não dá para saber se houve passagem. Não é o mesmo que ausência de ronda.</p>
        </section>
      )}

      <section className="dsec" aria-labelledby={`${f}-p`}>
        <h3 id={`${f}-p`} className="section-title">Passagens</h3>
        {n.passages.length === 0 ? <p className="small">Nenhuma passagem observada nesta noite.</p> : (
          <ol className="passages">
            {n.passages.map((p, i) => (
              <li key={i} className={p.validation === 'descartada' ? 'is-off' : undefined}>
                <time className="num">{fmtTime(p.at)}</time>
                <span className="passages__what">
                  <strong>Passagem observada</strong>
                  <span className="small">Colaborador não identificado · <span className="id">{p.camera}</span> · {VAL_LABEL[p.validation]}</span>
                </span>
                {canEditRounds && p.validation === 'pendente' && (
                  <span className="passages__act">
                    <button className="link" onClick={() => onValidate(i, 'confirmada')}>Confirmar</button>
                    <button className="link link--quiet" onClick={() => onValidate(i, 'descartada')}>Descartar</button>
                  </span>
                )}
              </li>
            ))}
          </ol>
        )}
      </section>

      <section className="dsec" aria-labelledby={`${f}-a`}>
        <h3 id={`${f}-a`} className="section-title">Ajustes justificados</h3>
        {adjustments.length === 0 ? <p className="small">Nenhum ajuste. Ajustes só somam informação; nada é apagado.</p> : (
          <ol className="log">{adjustments.map((a, i) => <li key={i}><span>{a.text}</span><span className="small">{a.actor} · {fmtDateTime(a.at)}</span></li>)}</ol>
        )}
        {canEditRounds && (
          <form className="note-row" noValidate onSubmit={(e) => {
            e.preventDefault();
            if (text.trim().length < 10) return setErr('Descreva o que aconteceu em pelo menos 10 caracteres.');
            onAdjust(text.trim());
            setText('');
            setErr(null);
          }}>
            <Field id={`${f}-t`} label="Novo ajuste" hint="Por exemplo: ronda feita às 03:10, câmera sem imagem no horário." error={err ?? undefined}>
              {(a) => <textarea {...a} className="input" rows={2} value={text} onChange={(e) => setText(e.target.value)} />}
            </Field>
            <button type="submit" className="btn btn--secondary">Registrar ajuste</button>
          </form>
        )}
      </section>
    </Drawer>
  );
}
