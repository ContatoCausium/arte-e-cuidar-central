import { LockSimple, PencilSimple, Plus, ShieldCheck, ShieldWarning } from '../../components/icons';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { State } from '../../components/Badges';
import { ReasonDialog } from '../../components/Drawer';
import { canEditRegistry, canSeeUnit } from '../../domain/access';
import { ENV_KIND_LABEL, PRIVACY_LABEL, RegistryError, currentPlacement, type PrivacyGate, type RegEnv } from '../../domain/registry';
import { fmtDateTime } from '../../lib/format';
import { useUser } from '../../state/auth';
import { useRegistry } from '../../state/registry';
import { EnvForm, ResidentForm, UnitForm } from './forms';
import { ResidentDrawer } from './ResidentDrawer';
import { FloorPlan } from './FloorPlan';
import { useToast } from './useToast';

const PRIVACY_ICON: Record<PrivacyGate, React.ReactNode> = {
  aprovado: <ShieldCheck size={16} weight="fill" aria-hidden="true" />,
  pendente: <ShieldWarning size={16} aria-hidden="true" />,
  bloqueado: <LockSimple size={16} weight="fill" aria-hidden="true" />,
};

export function UnitDetailPage() {
  const { id = '' } = useParams();
  const reg = useRegistry();
  const user = useUser();
  const { toast, show } = useToast();
  const [editUnit, setEditUnit] = useState(false);
  const [envForm, setEnvForm] = useState<RegEnv | 'new' | null>(null);
  const [resForm, setResForm] = useState(false);
  const [openRes, setOpenRes] = useState<string | null>(null);
  const [deactivating, setDeactivating] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const unit = reg.units.find((u) => u.id === id);
  if (!unit || !canSeeUnit(user, id)) {
    return (
      <div className="page">
        <nav className="crumbs" aria-label="Você está em"><Link to="/unidades">Unidades</Link></nav>
        <h1 className="display">Unidade não encontrada</h1>
        <p className="muted">Ela não existe ou não está no seu escopo de acesso.</p>
      </div>
    );
  }

  const canEdit = canEditRegistry(user, id) && unit.status === 'ativo';
  const envs = reg.envs.filter((e) => e.unitId === id).sort((a, b) => Number(a.status === 'inativo') - Number(b.status === 'inativo') || a.name.localeCompare(b.name, 'pt-BR', { numeric: true }));
  const residents = reg.residents.filter((r) => r.unitId === id && r.status === 'ativo');
  const inEnv = (envId: string) => residents.filter((r) => currentPlacement(r)?.envId === envId);
  const beds = envs.filter((e) => e.status === 'ativo').reduce((a, e) => a + e.beds, 0);
  const selected = reg.residents.find((r) => r.id === openRes);

  const toggleEnv = (e: RegEnv) => {
    try {
      reg.run({ type: 'env.status', id: e.id, status: e.status === 'ativo' ? 'inativo' : 'ativo' }, user.name);
      show(e.status === 'ativo' ? 'Ambiente desativado.' : 'Ambiente reativado.');
    } catch (x) {
      if (x instanceof RegistryError) show(x.message, 'error'); else throw x;
    }
  };

  return (
    <div className="page">
      <nav className="crumbs" aria-label="Você está em"><Link to="/unidades">Unidades</Link><span aria-hidden="true">/</span><span aria-current="page">{unit.name}</span></nav>
      <header className="page__head">
        <div>
          <div className="kicker"><span className="id">{unit.code}</span><State tone={unit.status === 'ativo' ? 'ok' : 'neutral'}>{unit.status === 'ativo' ? 'Ativa' : 'Inativa'}</State></div>
          <h1 className="display">{unit.name}</h1>
          <p className="page__sub">{unit.address}{unit.phone && <> · <a className="tel" href={`tel:${unit.phone.replace(/\D/g, '')}`}>{unit.phone}</a></>}</p>
        </div>
        {canEditRegistry(user, id) && (
          <div className="page__actions">
            {unit.status === 'ativo' ? (
              <>
                <button className="btn btn--quiet btn--danger-text" onClick={() => setDeactivating(true)}>Desativar unidade</button>
                <button className="btn btn--secondary" onClick={() => setEditUnit(true)}><PencilSimple size={16} aria-hidden="true" />Editar</button>
              </>
            ) : (
              <button className="btn btn--secondary" onClick={() => { reg.run({ type: 'unit.status', id, status: 'ativo', reason: '' }, user.name); show('Unidade reativada.'); }}>Reativar unidade</button>
            )}
          </div>
        )}
      </header>

      <dl className="figures figures--4">
        <div className="figure"><dt className="figure__label">Ambientes ativos</dt><dd className="figure__value">{envs.filter((e) => e.status === 'ativo').length}</dd></div>
        <div className="figure"><dt className="figure__label">Leitos</dt><dd className="figure__value">{beds}</dd></div>
        <div className="figure"><dt className="figure__label">Residentes ativos</dt><dd className="figure__value">{residents.length}<small>{beds ? `${beds - residents.length} leito${beds - residents.length === 1 ? '' : 's'} livre${beds - residents.length === 1 ? '' : 's'}` : ''}</small></dd></div>
        <div className="figure"><dt className="figure__label">Câmeras cadastradas</dt><dd className="figure__value">{envs.reduce((a, e) => a + e.cameras.length, 0)}</dd><dd className="figure__note">Cadastro não indica que estão online</dd></div>
      </dl>

      <section aria-labelledby="plan-t">
        <div className="block__head"><h2 id="plan-t" className="section-title">Planta e câmeras</h2></div>
        <FloorPlan envs={envs} />
      </section>

      <section aria-labelledby="env-t">
        <div className="block__head">
          <h2 id="env-t" className="section-title">Ambientes</h2>
          {canEdit && <button className="btn btn--secondary btn--sm" onClick={() => setEnvForm('new')}><Plus size={14} weight="bold" aria-hidden="true" />Novo ambiente</button>}
        </div>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th scope="col">Ambiente</th>
                <th scope="col">Tipo</th>
                <th scope="col">Residentes</th>
                <th scope="col">Câmeras</th>
                <th scope="col">Privacidade</th>
                {canEdit && <th scope="col"><span className="sr-only">Ações</span></th>}
              </tr>
            </thead>
            <tbody>
              {envs.map((e) => {
                const people = inEnv(e.id);
                return (
                  <tr key={e.id} className={e.status === 'inativo' ? 'is-muted' : undefined}>
                    <th scope="row" className="strong">{e.name}{e.status === 'inativo' && <span className="muted"> · desativado</span>}</th>
                    <td>{ENV_KIND_LABEL[e.kind]}</td>
                    <td>
                      {e.kind === 'quarto' ? (
                        <span className="occ">
                          <span className="occ__beds" aria-hidden="true">
                            {Array.from({ length: e.beds }, (_, i) => <i key={i} className={people.some((p) => currentPlacement(p)?.bed === i + 1) ? 'on' : undefined} />)}
                          </span>
                          {people.length}/{e.beds}
                          <span className="sr-only"> leitos ocupados</span>
                          {people.length > 0 && <span className="occ__names">{people.map((p, i) => <span key={p.id}>{i > 0 && ', '}<button className="link" onClick={() => setOpenRes(p.id)}>{p.name}</button></span>)}</span>}
                        </span>
                      ) : <span className="muted">—</span>}
                    </td>
                    <td>{e.cameras.length ? e.cameras.map((c) => <span key={c} className="id camcode">{c}</span>) : <span className="muted">Nenhuma</span>}</td>
                    <td><span className={`gate gate--${e.privacy}`}>{PRIVACY_ICON[e.privacy]}{PRIVACY_LABEL[e.privacy]}</span></td>
                    {canEdit && (
                      <td className="r actions">
                        {e.status === 'ativo' && <button className="link" onClick={() => setEnvForm(e)}>Editar</button>}
                        <button className="link link--quiet" onClick={() => toggleEnv(e)}>{e.status === 'ativo' ? 'Desativar' : 'Reativar'}</button>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="footnote">Privacidade: nenhum ambiente processa imagem real antes da aprovação. Banheiros ficam bloqueados nesta fase; uma liberação futura exige aprovação específica e máscara opaca nas partes íntimas, aplicada antes de a imagem sair da unidade.</p>
      </section>

      <div className="split split--even">
        <section aria-labelledby="res-t">
          <div className="block__head">
            <h2 id="res-t" className="section-title">Residentes ativos</h2>
            {canEdit && <button className="btn btn--secondary btn--sm" onClick={() => setResForm(true)}><Plus size={14} weight="bold" aria-hidden="true" />Novo residente</button>}
          </div>
          {residents.length === 0 ? <p className="muted empty-line">Nenhum residente ativo nesta unidade.</p> : (
            <ul className="plain">
              {residents.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')).map((r) => {
                const p = currentPlacement(r)!;
                return (
                  <li key={r.id}>
                    <button className="plain__row" onClick={() => setOpenRes(r.id)}>
                      <span><strong>{r.name}</strong><span className="id">{r.id}</span></span>
                      <span className="muted">{reg.envs.find((e) => e.id === p.envId)?.name}, leito {p.bed}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
        <section aria-labelledby="hist-t">
          <div className="block__head"><h2 id="hist-t" className="section-title">Histórico da unidade</h2><p>Não pode ser editado</p></div>
          <ol className="log">
            {[...unit.history].reverse().slice(0, 8).map((h, i) => (
              <li key={i}><span>{h.text}</span><span className="small">{h.actor} · {fmtDateTime(h.at)}</span></li>
            ))}
          </ol>
        </section>
      </div>

      {editUnit && <UnitForm unit={unit} onClose={() => setEditUnit(false)} onSaved={(m) => { setEditUnit(false); show(m); }} />}
      {envForm && <EnvForm unitId={id} env={envForm === 'new' ? undefined : envForm} onClose={() => setEnvForm(null)} onSaved={(m) => { setEnvForm(null); show(m); }} />}
      {resForm && <ResidentForm defaultUnitId={id} onClose={() => setResForm(false)} onSaved={(m) => { setResForm(false); show(m); }} />}
      {selected && <ResidentDrawer resident={selected} onClose={() => setOpenRes(null)} onSaved={show} />}
      {deactivating && (
        <ReasonDialog
          title={`Desativar ${unit.name}?`}
          body="A unidade sai das listas de operação, mas o histórico, os ambientes e os incidentes ficam guardados."
          confirmLabel="Desativar" error={err}
          onCancel={() => { setDeactivating(false); setErr(null); }}
          onConfirm={(reason) => {
            try {
              reg.run({ type: 'unit.status', id, status: 'inativo', reason }, user.name);
              setDeactivating(false);
              show('Unidade desativada.');
            } catch (x) {
              if (x instanceof RegistryError) setErr(x.message); else throw x;
            }
          }}
        />
      )}
      {toast}
    </div>
  );
}
