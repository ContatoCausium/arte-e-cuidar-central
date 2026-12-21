import { useState } from 'react';
import { State } from '../../components/Badges';
import { Drawer, ReasonDialog } from '../../components/Drawer';
import { canEditRegistry } from '../../domain/access';
import { RegistryError, currentPlacement, type RegResident } from '../../domain/registry';
import { fmtDate, fmtDateTime } from '../../lib/format';
import { useUser } from '../../state/auth';
import { useRegistry } from '../../state/registry';
import { ResidentForm } from './forms';

export function ResidentDrawer({ resident: r, onClose, onSaved }: { resident: RegResident; onClose: () => void; onSaved: (msg: string) => void }) {
  const reg = useRegistry();
  const user = useUser();
  const [editing, setEditing] = useState(false);
  const [deactivating, setDeactivating] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const canEdit = canEditRegistry(user, r.unitId);
  const cur = currentPlacement(r);
  const env = (id: string) => reg.envs.find((e) => e.id === id);
  const unit = reg.units.find((u) => u.id === r.unitId);

  if (editing) return <ResidentForm resident={r} onClose={() => setEditing(false)} onSaved={(m) => { setEditing(false); onSaved(m); }} />;

  const reactivate = () => {
    reg.run({ type: 'resident.status', id: r.id, status: 'ativo', reason: '' }, user.name);
    onSaved('Residente reativado. Escolha o leito pela edição.');
  };

  return (
    <>
      <Drawer
        title={r.name} kicker={<span className="id">{r.id}</span>} onClose={onClose}
        footer={canEdit ? (
          r.status === 'ativo' ? (
            <>
              <button className="btn btn--quiet btn--danger-text" onClick={() => setDeactivating(true)}>Desativar</button>
              <span className="spacer" />
              <button className="btn btn--primary" onClick={() => setEditing(true)}>Editar ou mudar de quarto</button>
            </>
          ) : <button className="btn btn--secondary" onClick={reactivate}>Reativar</button>
        ) : <p className="small">Somente leitura para o seu perfil.</p>}
      >
        <dl className="facts">
          <div><dt>Estado</dt><dd><State tone={r.status === 'ativo' ? 'ok' : 'neutral'}>{r.status === 'ativo' ? 'Ativo' : 'Inativo'}</State></dd></div>
          <div><dt>Unidade</dt><dd>{unit?.name}</dd></div>
          <div><dt>Quarto e leito</dt><dd>{cur ? `${env(cur.envId)?.name}, leito ${cur.bed}` : 'Sem leito'}</dd></div>
          <div><dt>Referência e-Senior</dt><dd>{r.externalRef ? <span className="id">{r.externalRef}</span> : '—'}</dd></div>
        </dl>

        <section className="dsec" aria-labelledby="pl-t">
          <h3 id="pl-t" className="section-title">Vínculos por vigência</h3>
          <p className="small">Cada troca de quarto fecha o vínculo anterior. Eventos ficam no ambiente até um humano confirmar a pessoa.</p>
          <ol className="periods">
            {[...r.placements].reverse().map((p, i) => (
              <li key={i} className={p.to === null ? 'is-current' : undefined}>
                <span className="periods__where">{env(p.envId)?.name ?? p.envId}{p.bed ? `, leito ${p.bed}` : ''}</span>
                <span className="periods__when num">{fmtDate(p.from)} – {p.to === null ? 'atual' : fmtDate(p.to)}</span>
              </li>
            ))}
          </ol>
        </section>

        <section className="dsec" aria-labelledby="h-t">
          <h3 id="h-t" className="section-title">Histórico</h3>
          <ol className="log">
            {[...r.history].reverse().map((h, i) => (
              <li key={i}><span>{h.text}</span><span className="small">{h.actor} · {fmtDateTime(h.at)}</span></li>
            ))}
          </ol>
        </section>
      </Drawer>
      {deactivating && (
        <ReasonDialog
          title={`Desativar ${r.name}?`}
          body="O leito fica livre e o histórico é mantido. Dá para reativar depois."
          confirmLabel="Desativar" error={err}
          onCancel={() => { setDeactivating(false); setErr(null); }}
          onConfirm={(reason) => {
            try {
              reg.run({ type: 'resident.status', id: r.id, status: 'inativo', reason }, user.name);
              setDeactivating(false);
              onSaved('Residente desativado.');
            } catch (e) {
              if (e instanceof RegistryError) setErr(e.message); else throw e;
            }
          }}
        />
      )}
    </>
  );
}
