import { Key, LockSimple, Plus } from '../../components/icons';
import { useMemo, useState } from 'react';
import { State } from '../../components/Badges';
import { STATE_TONE } from './tone';
import { canEdit, canSeeUnit } from '../../domain/access';
import {
  DET_STATE_LABEL, DET_TYPE_LABEL, HUMAN_LABEL, activeVersion, seedDetections, seedModels, seedPolicies,
  type DetState, type DetType, type Detection, type Policy,
} from '../../domain/detections';
import { fmtAgo, fmtDate, fmtTime } from '../../lib/format';
import { useUser } from '../../state/auth';
import { useIncidents } from '../../state/incidents';
import { useRegistry } from '../../state/registry';
import { useToast } from '../registry/useToast';
import { DetectionDrawer } from './DetectionDrawer';
import { CredentialDialog, type Credential } from './CredentialDialog';
import { PolicyDrawer } from './PolicyDrawer';

type Tab = 'detections' | 'policies' | 'models' | 'integrations';
type Group = 'all' | 'alert' | 'below' | 'grouped' | 'rejected';

const GROUP: Record<Exclude<Group, 'all'>, DetState[]> = {
  alert: ['INCIDENT_CREATED'], below: ['BELOW_THRESHOLD', 'LOGGED_ONLY'], grouped: ['CORRELATED', 'SUPPRESSED'], rejected: ['REJECTED'],
};

export function DetectionsPage() {
  const user = useUser();
  const reg = useRegistry();
  const { now } = useIncidents();
  const { toast, show } = useToast();
  const [seedAt] = useState(now);
  const [detections] = useState(() => seedDetections(seedAt));
  const [models] = useState(() => seedModels(seedAt));
  const [policies, setPolicies] = useState<Policy[]>(() => seedPolicies(seedAt));
  const [creds, setCreds] = useState<Credential[]>(() => [
    { id: 'crd-1', name: 'Edge Unidade Norte', scope: 'Enviar detecções · u-norte', prefix: 'aec_lab_7Kq2', createdAt: seedAt - 12 * 864e5, expiresAt: seedAt + 78 * 864e5, lastUsedAt: seedAt - 40_000, revoked: false },
    { id: 'crd-2', name: 'Edge Unidade Sul', scope: 'Enviar detecções · u-sul', prefix: 'aec_lab_Pz81', createdAt: seedAt - 84 * 864e5, expiresAt: seedAt + 6 * 864e5, lastUsedAt: seedAt - 95_000, revoked: false },
  ]);
  const [tab, setTab] = useState<Tab>('detections');
  const [unit, setUnit] = useState('all');
  const [type, setType] = useState<'all' | DetType>('all');
  const [group, setGroup] = useState<Group>('all');
  const [open, setOpen] = useState<string | null>(null);
  const [policyOpen, setPolicyOpen] = useState<string | null>(null);
  const [issuing, setIssuing] = useState(false);

  const isAdmin = user.role === 'owner' || user.role === 'admin';
  const editable = canEdit(user, 'deteccoes');
  const units = reg.units.filter((u) => canSeeUnit(user, u.id));
  const unitName = (id: string) => reg.units.find((u) => u.id === id)?.name ?? id;
  const envName = (id: string) => reg.envs.find((e) => e.id === id)?.name ?? id;
  const model = (id: string) => models.find((m) => m.id === id);

  const scoped = detections.filter((d) => canSeeUnit(user, d.unitId) && (unit === 'all' || d.unitId === unit) && (type === 'all' || d.type === type));
  const n = (g: Exclude<Group, 'all'>) => scoped.filter((d) => GROUP[g].includes(d.state)).length;
  const rows = useMemo(() => scoped.filter((d) => group === 'all' || GROUP[group].includes(d.state)).sort((a, b) => b.at - a.at), [scoped, group]);
  const latencies = scoped.filter((d) => d.state !== 'REJECTED').map((d) => d.latencyMs).sort((a, b) => a - b);
  const p95 = latencies.length ? latencies[Math.min(latencies.length - 1, Math.floor(latencies.length * 0.95))] : null;
  const minScore = (d: Detection) => policies.find((p) => p.id === d.policyId)?.versions.find((v) => v.version === d.policyVersion)?.minScore ?? null;

  const selected = detections.find((d) => d.id === open);
  const selPolicy = policies.find((p) => p.id === policyOpen);

  return (
    <div className="page">
      <header className="page__head">
        <div>
          <h1 className="display">Detecções de IA</h1>
          <p className="page__sub">Tudo o que os modelos do edge enviaram, e o que as regras fizeram com cada envio. A IA sugere; quem decide é a equipe da Central.</p>
        </div>
        {tab === 'detections' && (
          <div className="page__filters">
            <label className="sr-only" htmlFor="d-unit">Unidade</label>
            <select id="d-unit" className="input" value={unit} onChange={(e) => setUnit(e.target.value)}>
              <option value="all">Todas as unidades</option>
              {units.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
            </select>
            <label className="sr-only" htmlFor="d-type">Tipo</label>
            <select id="d-type" className="input" value={type} onChange={(e) => setType(e.target.value as DetType | 'all')}>
              <option value="all">Todos os tipos</option>
              {(Object.keys(DET_TYPE_LABEL) as DetType[]).map((t) => <option key={t} value={t}>{DET_TYPE_LABEL[t]}</option>)}
            </select>
          </div>
        )}
        {tab === 'integrations' && isAdmin && (
          <div className="page__filters"><button className="btn btn--primary" onClick={() => setIssuing(true)}><Plus size={16} weight="bold" aria-hidden="true" />Nova credencial</button></div>
        )}
      </header>

      <div className="tabs tabs--page" role="group" aria-label="Seção">
        <button aria-pressed={tab === 'detections'} onClick={() => setTab('detections')}>Detecções <span className="count">{scoped.length}</span></button>
        <button aria-pressed={tab === 'policies'} onClick={() => setTab('policies')}>Políticas <span className="count">{policies.length}</span></button>
        <button aria-pressed={tab === 'models'} onClick={() => setTab('models')}>Modelos <span className="count">{models.length}</span></button>
        {isAdmin && <button aria-pressed={tab === 'integrations'} onClick={() => setTab('integrations')}>Integrações</button>}
      </div>

      {tab === 'detections' && (
        <section aria-label="Detecções" className="det">
          <div className="figures">
            <Fig label="Viraram alerta" value={n('alert')} of={scoped.length} active={group === 'alert'} onClick={() => setGroup(group === 'alert' ? 'all' : 'alert')} />
            <Fig label="Abaixo do limiar" value={n('below')} note="Inclui só registradas pela política" active={group === 'below'} onClick={() => setGroup(group === 'below' ? 'all' : 'below')} />
            <Fig label="Agrupadas ou suprimidas" value={n('grouped')} note="Evitam alerta repetido" active={group === 'grouped'} onClick={() => setGroup(group === 'grouped' ? 'all' : 'grouped')} />
            <Fig label="Rejeitadas" value={n('rejected')} tone="warn" note="Dado inválido do edge" active={group === 'rejected'} onClick={() => setGroup(group === 'rejected' ? 'all' : 'rejected')} />
            <div className="figure">
              <span className="figure__label">Latência p95</span>
              <span className="figure__value">{p95 === null ? 'N/D' : <>{p95}<small>ms</small></>}</span>
              <span className="figure__note">Do quadro ao recebimento</span>
            </div>
          </div>

          <div className="toolbar">
            <p className="small">{group === 'all' ? 'Mais recentes primeiro.' : <>Filtrando por estado. <button className="link" onClick={() => setGroup('all')}>Ver todas</button></>}</p>
            <p className="small">Score com <span className="legend-inline"><i className="tick-legend" />limiar da política na época</span></p>
          </div>

          {rows.length === 0 ? <div className="empty"><p className="section-title">Nada neste filtro</p></div> : (
            <div className="table-wrap">
              <table className="table table--rows">
                <thead>
                  <tr>
                    <th scope="col">Detecção</th>
                    <th scope="col">Tipo</th>
                    <th scope="col">Ambiente</th>
                    <th scope="col">Score</th>
                    <th scope="col" className="r">Latência</th>
                    <th scope="col">Estado</th>
                    <th scope="col">Resultado humano</th>
                    <th scope="col">Modelo</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((d) => {
                    const m = model(d.modelId);
                    return (
                      <tr key={d.id} onClick={() => setOpen(d.id)}>
                        <th scope="row">
                          <button className="rowlink rowlink--mono" onClick={(e) => { e.stopPropagation(); setOpen(d.id); }}>{d.id}</button>
                          <span className="small block num nowrap">{fmtTime(d.at)} · {fmtAgo(d.at, now)}</span>
                        </th>
                        <td>{DET_TYPE_LABEL[d.type]}</td>
                        <td>{envName(d.envId)}<span className="small block">{unitName(d.unitId)}</span></td>
                        <td className="nowrap"><Score value={d.score} min={minScore(d)} /></td>
                        <td className="r num">{d.state === 'REJECTED' ? <span className="muted">—</span> : `${d.latencyMs} ms`}</td>
                        <td><State tone={STATE_TONE[d.state]}>{DET_STATE_LABEL[d.state]}</State></td>
                        <td className={d.human === 'nao_se_aplica' ? 'muted' : undefined}>{d.human === 'nao_se_aplica' ? '—' : HUMAN_LABEL[d.human]}</td>
                        <td className="muted nowrap">{m?.name}<span className="small block num">v{m?.version}</span></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          <p className="footnote">Dados sintéticos de laboratório. Score não é probabilidade de queda e não substitui a avaliação da equipe. Limiares são provisórios até validação em campo.</p>
        </section>
      )}

      {tab === 'policies' && (
        <section aria-label="Políticas">
          <div className="toolbar toolbar--after-tabs">
            <p className="small">Cada mudança vira uma nova versão. Quem propõe não aprova a própria versão.</p>
          </div>
          <div className="table-wrap">
            <table className="table table--rows">
              <thead>
                <tr>
                  <th scope="col">Política</th>
                  <th scope="col">Abrangência</th>
                  <th scope="col">Versão vigente</th>
                  <th scope="col" className="r">Limiar</th>
                  <th scope="col">Janela</th>
                  <th scope="col" className="r">Silêncio</th>
                  <th scope="col">Aprovação</th>
                </tr>
              </thead>
              <tbody>
                {policies.map((p) => {
                  const v = activeVersion(p);
                  const draft = p.versions.find((x) => x.status === 'rascunho');
                  return (
                    <tr key={p.id} onClick={() => setPolicyOpen(p.id)}>
                      <th scope="row">
                        <button className="rowlink" onClick={(e) => { e.stopPropagation(); setPolicyOpen(p.id); }}>{p.name}</button>
                        {draft && <span className="small block">Rascunho v{draft.version} aguardando aprovação</span>}
                      </th>
                      <td>{p.scope}</td>
                      <td>{p.blocked ? <span className="locked-inline"><LockSimple size={14} aria-hidden="true" />Bloqueada por privacidade</span> : v ? <span className="num">v{v.version} · desde {fmtDate(v.approvedAt ?? v.createdAt)}</span> : '—'}</td>
                      <td className="r num">{v ? v.minScore.toLocaleString('pt-BR', { minimumFractionDigits: 2 }) : '—'}</td>
                      <td className="num">{v?.window ?? '—'}</td>
                      <td className="r num">{v ? `${v.cooldownMin} min` : '—'}</td>
                      <td className="muted">{v ? `${v.author} → ${v.approver}` : '—'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="footnote">Os limiares mostrados são parâmetros de laboratório, não metas validadas. Banheiros seguem sem câmera e sem tratamento de imagem.</p>
        </section>
      )}

      {tab === 'models' && (
        <section aria-label="Modelos">
          <div className="toolbar toolbar--after-tabs"><p className="small">Catálogo do que roda no edge. Trocar de versão sempre deixa a anterior pronta para voltar.</p></div>
          <div className="table-wrap">
            <table className="table table--rows">
              <thead>
                <tr>
                  <th scope="col">Modelo</th>
                  <th scope="col">Origem e licença</th>
                  <th scope="col">Hash</th>
                  <th scope="col">Validação</th>
                  <th scope="col">Estado</th>
                  <th scope="col">Implantado</th>
                  <th scope="col"><span className="sr-only">Ações</span></th>
                </tr>
              </thead>
              <tbody>
                {models.map((m) => (
                  <tr key={m.id}>
                    <th scope="row" className="nowrap">{m.name}<span className="small block id">{m.id} · v{m.version}</span></th>
                    <td>{m.provider}<span className="small block">{m.license}</span></td>
                    <td><span className="id">{m.hash}</span></td>
                    <td className="small">{m.metric}</td>
                    <td><State tone={m.state === 'ativo_lab' ? 'ok' : m.state === 'em_validacao' ? 'warn' : 'neutral'}>{m.state === 'ativo_lab' ? 'Ativo no laboratório' : m.state === 'em_validacao' ? 'Em validação' : 'Aposentado'}</State></td>
                    <td className="num">{m.deployedAt ? fmtDate(m.deployedAt) : '—'}<span className="small block">{m.env}</span></td>
                    <td className="r">{m.state === 'aposentado' && editable && <button className="btn btn--quiet btn--sm" onClick={() => show(`Rollback simulado: ${m.name} ${m.version} ficaria ativo após aprovação.`)}>Voltar para esta</button>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="footnote">Nenhum modelo tem métrica de campo ainda. Licenças marcadas "a confirmar" precisam de revisão antes de qualquer uso fora do laboratório.</p>
        </section>
      )}

      {tab === 'integrations' && isAdmin && (
        <section aria-label="Integrações">
          <div className="toolbar toolbar--after-tabs"><p className="small">Credenciais que o edge usa para enviar detecções. O segredo aparece uma única vez, na criação.</p></div>
          <div className="table-wrap">
            <table className="table table--rows">
              <thead><tr><th scope="col">Credencial</th><th scope="col">Permissão</th><th scope="col">Identificador</th><th scope="col">Criada</th><th scope="col">Validade</th><th scope="col">Último uso</th><th scope="col"><span className="sr-only">Ações</span></th></tr></thead>
              <tbody>
                {creds.map((c) => (
                  <tr key={c.id}>
                    <th scope="row"><span className="cred-name"><Key size={15} aria-hidden="true" />{c.name}</span></th>
                    <td>{c.scope}</td>
                    <td><span className="id">{c.prefix}…</span></td>
                    <td className="num">{fmtDate(c.createdAt)}</td>
                    <td>{c.revoked ? <span className="muted">—</span> : <Validity at={c.expiresAt} now={now} />}</td>
                    <td>{c.revoked ? <State tone="neutral">Revogada</State> : c.lastUsedAt ? fmtAgo(c.lastUsedAt, now) : <span className="muted">Nunca</span>}</td>
                    <td className="r">{!c.revoked && <button className="btn btn--quiet btn--sm" onClick={() => { setCreds((all) => all.map((x) => x.id === c.id ? { ...x, revoked: true } : x)); show(`${c.name}: credencial revogada. O edge deixa de enviar até receber outra.`); }}>Revogar</button>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="footnote">Somente administradores veem esta aba. Segredos não ficam salvos nesta tela, em logs ou em capturas.</p>
        </section>
      )}

      {selected && <DetectionDrawer d={selected} model={model(selected.modelId)} policy={policies.find((p) => p.id === selected.policyId)} env={envName(selected.envId)} unit={unitName(selected.unitId)} now={now} onClose={() => setOpen(null)} />}
      {selPolicy && (
        <PolicyDrawer
          policy={selPolicy} editable={editable} userName={user.name} onClose={() => setPolicyOpen(null)}
          onChange={(p, msg) => { setPolicies((all) => all.map((x) => x.id === p.id ? p : x)); show(msg); }}
        />
      )}
      {issuing && <CredentialDialog onClose={() => setIssuing(false)} onCreate={(c) => { setCreds((all) => [c, ...all]); }} />}
      {toast}
    </div>
  );
}

export function Score({ value, min }: { value: number; min: number | null }) {
  const below = min !== null && value < min;
  return (
    <span className="score" title={min !== null ? `Limiar ${min.toLocaleString('pt-BR')}` : undefined}>
      <span className="score__track" aria-hidden="true">
        <span className={'score__fill' + (below ? ' is-below' : '')} style={{ width: `${value * 100}%` }} />
        {min !== null && <span className="score__tick" style={{ left: `${min * 100}%` }} />}
      </span>
      <span className="num">{value.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</span>
    </span>
  );
}

function Validity({ at, now }: { at: number; now: number }) {
  const days = Math.ceil((at - now) / 864e5);
  if (days <= 0) return <State tone="bad">Vencida em {fmtDate(at)}</State>;
  return <State tone={days <= 14 ? 'warn' : 'ok'}>{days <= 14 ? `Vence em ${days} dia${days > 1 ? 's' : ''}` : `Até ${fmtDate(at)}`}</State>;
}

function Fig({ label, value, of, note, tone, active, onClick }: { label: string; value: number; of?: number; note?: string; tone?: 'warn' | 'bad'; active: boolean; onClick: () => void }) {
  return (
    <button type="button" className={'figure figure--btn' + (tone && value ? ` figure--${tone}` : '')} aria-pressed={active} onClick={onClick}>
      <span className="figure__label">{label}</span>
      <span className="figure__value">{value}{of !== undefined && <small>de {of}</small>}</span>
      {note && <span className="figure__note">{note}</span>}
    </button>
  );
}
