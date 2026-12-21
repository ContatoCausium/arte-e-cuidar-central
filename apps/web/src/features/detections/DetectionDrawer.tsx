import { ArrowSquareOut, Check, Minus, X } from '@phosphor-icons/react';
import { Link } from 'react-router-dom';
import { Drawer } from '../../components/Drawer';
import { State } from '../../components/Badges';
import { DET_STATE_HINT, DET_STATE_LABEL, DET_TYPE_LABEL, HUMAN_LABEL, type Detection, type Model, type Policy } from '../../domain/detections';
import { fmtAgo, fmtDateTime } from '../../lib/format';
import { Score } from './DetectionsPage';
import { STATE_TONE } from './tone';

type Step = { label: string; detail: string; result: 'pass' | 'stop' | 'skip' };

/** Caminho que a detecção percorreu, na ordem em que as regras rodam. */
function steps(d: Detection, p: Policy | undefined): Step[] {
  const v = p?.versions.find((x) => x.version === d.policyVersion);
  const out: Step[] = [];
  const valid = d.state !== 'REJECTED';
  out.push({ label: 'Validação do envio', detail: valid ? 'Assinatura, formato e horário conferem' : 'Horário fora da tolerância do relógio do edge', result: valid ? 'pass' : 'stop' });
  if (!valid) return out;
  if (d.state === 'RECEIVED') { out.push({ label: 'Regras da política', detail: 'Em avaliação', result: 'skip' }); return out; }
  const ok = v ? d.score >= v.minScore : false;
  out.push({ label: `Limiar da política v${d.policyVersion}`, detail: v ? `Score ${d.score.toLocaleString('pt-BR')} ${ok ? '≥' : '<'} ${v.minScore.toLocaleString('pt-BR')}` : 'Versão não encontrada', result: ok ? 'pass' : 'stop' });
  if (!ok) return out;
  if (d.state === 'LOGGED_ONLY') { out.push({ label: 'Janela de horário', detail: `Fora de ${v?.window}: só registra`, result: 'stop' }); return out; }
  out.push({ label: 'Janela de horário', detail: v?.window === '24 h' ? 'Vale o dia todo' : `Dentro de ${v?.window}`, result: 'pass' });
  if (d.state === 'CORRELATED') { out.push({ label: 'Alerta aberto no mesmo ambiente', detail: 'Agrupada ao alerta existente', result: 'stop' }); return out; }
  out.push({ label: 'Alerta aberto no mesmo ambiente', detail: 'Nenhum', result: 'pass' });
  if (d.state === 'SUPPRESSED') { out.push({ label: 'Janela de silêncio', detail: `Alerta parecido há menos de ${v?.cooldownMin} min`, result: 'stop' }); return out; }
  out.push({ label: 'Janela de silêncio', detail: `Nada parecido nos últimos ${v?.cooldownMin} min`, result: 'pass' });
  return out;
}

const ICON = { pass: <Check size={14} weight="bold" aria-hidden="true" />, stop: <X size={14} weight="bold" aria-hidden="true" />, skip: <Minus size={14} weight="bold" aria-hidden="true" /> };
const WORD = { pass: 'passou', stop: 'parou aqui', skip: 'pendente' };

export function DetectionDrawer({ d, model, policy, env, unit, now, onClose }: { d: Detection; model?: Model; policy?: Policy; env: string; unit: string; now: number; onClose: () => void }) {
  const v = policy?.versions.find((x) => x.version === d.policyVersion);
  return (
    <Drawer title={d.id} kicker={`${DET_TYPE_LABEL[d.type]} · ${env}, ${unit}`} onClose={onClose}>
      <div className="dev-head">
        <State tone={STATE_TONE[d.state]}>{DET_STATE_LABEL[d.state]}</State>
        <span className="small">{DET_STATE_HINT[d.state]}</span>
      </div>

      <figure className="frame">
        <div className="frame__img" role="img" aria-label={d.bbox ? 'Quadro sintético com a região apontada pelo modelo' : 'Sem região: envio rejeitado'}>
          <span className="frame__grid" aria-hidden="true" />
          {d.bbox && <span className="frame__box" style={{ left: `${d.bbox[0] * 100}%`, top: `${d.bbox[1] * 100}%`, width: `${d.bbox[2] * 100}%`, height: `${d.bbox[3] * 100}%` }}><span>{d.score.toLocaleString('pt-BR')}</span></span>}
          <span className="frame__stamp num">{d.camera} · {fmtDateTime(d.at)}</span>
        </div>
        <figcaption className="small">Quadro de laboratório sem pessoas reais. Em produção, a imagem só aparece para quem atende o alerta, pelo tempo da retenção.</figcaption>
      </figure>

      <dl className="facts facts--3">
        <div><dt>Score</dt><dd><Score value={d.score} min={v?.minScore ?? null} /></dd></div>
        <div><dt>Latência</dt><dd className="num">{d.state === 'REJECTED' ? '—' : `${d.latencyMs} ms`}</dd></div>
        <div><dt>Recebida</dt><dd>{fmtAgo(d.at, now)}</dd></div>
        <div><dt>Modelo</dt><dd>{model ? `${model.name} ${model.version}` : '—'}</dd></div>
        <div><dt>Política</dt><dd>{policy ? `${policy.name}, v${d.policyVersion}` : '—'}</dd></div>
        <div><dt>Câmera</dt><dd className="id">{d.camera}</dd></div>
      </dl>

      <section className="dsec" aria-labelledby="rules-t">
        <h3 id="rules-t" className="section-title">Regras aplicadas</h3>
        <ol className="rules">
          {steps(d, policy).map((s, i) => (
            <li key={i} className={`rules__step is-${s.result}`}>
              <span className="rules__mark">{ICON[s.result]}<span className="sr-only">{WORD[s.result]}</span></span>
              <span className="rules__label">{s.label}</span>
              <span className="rules__detail small">{s.detail}</span>
            </li>
          ))}
        </ol>
      </section>

      <section className="dsec" aria-labelledby="out-t">
        <h3 id="out-t" className="section-title">Resultado</h3>
        <dl className="kv kv--rows">
          <div><dt>Alerta</dt><dd>{d.incidentId ? <Link to="/central" className="link-inline"><span className="id">{d.incidentId}</span><ArrowSquareOut size={13} aria-hidden="true" /></Link> : 'Nenhum alerta aberto'}</dd></div>
          <div><dt>Avaliação humana</dt><dd>{HUMAN_LABEL[d.human]}</dd></div>
        </dl>
        <p className="small">O resultado humano serve para medir o modelo depois. Ele não muda o que aconteceu com esta detecção.</p>
      </section>
    </Drawer>
  );
}
