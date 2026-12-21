import { Plus } from '../../components/icons';
import { useState } from 'react';
import { State } from '../../components/Badges';
import { MODULES, ROLE_LABEL, canView, type User } from '../../domain/access';
import { canManage } from '../../domain/users';
import { fmtDate } from '../../lib/format';
import { useAuth, useUser } from '../../state/auth';
import { useRegistry } from '../../state/registry';
import { useToast } from '../registry/useToast';
import { UserDrawer } from './UserDrawer';

const DAY = 86_400_000;

export function UsersPage() {
  const me = useUser();
  const { users } = useAuth();
  const reg = useRegistry();
  const { toast, show } = useToast();
  const [open, setOpen] = useState<string | 'new' | null>(null);
  const [filter, setFilter] = useState<'ativos' | 'convites' | 'desativados'>('ativos');

  const active = users.filter((u) => u.status === 'ativo');
  const pending = users.filter((u) => u.status === 'convidado');
  const off = users.filter((u) => u.status === 'desativado');
  const rows = filter === 'ativos' ? active : filter === 'convites' ? pending : off;
  const unitName = (id: string) => reg.units.find((u) => u.id === id)?.name.replace('Unidade ', '') ?? id;
  const selected = users.find((u) => u.id === open);

  return (
    <div className="page">
      <header className="page__head">
        <div>
          <h1 className="display">Usuários e acessos</h1>
          <p className="page__sub">Quem entra no sistema, em quais unidades e o que cada pessoa pode ver ou editar.</p>
        </div>
        {canManage(me) && <button className="btn btn--primary" onClick={() => setOpen('new')}><Plus size={16} weight="bold" aria-hidden="true" />Convidar pessoa</button>}
      </header>

      <div className="tabs" role="group" aria-label="Situação">
        <button aria-pressed={filter === 'ativos'} onClick={() => setFilter('ativos')}>Com acesso <span className="count">{active.length}</span></button>
        <button aria-pressed={filter === 'convites'} onClick={() => setFilter('convites')}>Convites pendentes <span className="count">{pending.length}</span></button>
        <button aria-pressed={filter === 'desativados'} onClick={() => setFilter('desativados')}>Desativados <span className="count">{off.length}</span></button>
      </div>

      <section aria-label="Pessoas">
        <div className="toolbar">
          <p className="small">Não há cadastro público: só entra quem for convidado aqui. Desativar encerra as sessões na hora.</p>
        </div>
        {rows.length === 0 ? (
          <div className="empty"><p className="section-title">Ninguém nesta lista</p></div>
        ) : (
          <div className="table-wrap">
            <table className="table table--rows">
              <thead>
                <tr>
                  <th scope="col">Pessoa</th>
                  <th scope="col">Perfil</th>
                  <th scope="col">Unidades</th>
                  <th scope="col">Módulos</th>
                  <th scope="col">{filter === 'convites' ? 'Convite' : 'Estado'}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((u) => (
                  <tr key={u.id} onClick={() => setOpen(u.id)}>
                    <th scope="row">
                      <button className="rowlink" onClick={(e) => { e.stopPropagation(); setOpen(u.id); }}>{u.name}{u.id === me.id && <span className="muted"> · você</span>}</button>
                      <span className="small block">{u.email}</span>
                    </th>
                    <td>{ROLE_LABEL[u.role]}</td>
                    <td>{u.unitIds === null ? 'Toda a rede' : u.unitIds.map(unitName).join(', ')}</td>
                    <td><ModuleStrip user={u} /></td>
                    <td><Status user={u} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {open === 'new' && <UserDrawer onClose={() => setOpen(null)} onSaved={(m) => { setOpen(null); show(m); }} />}
      {selected && <UserDrawer target={selected} onClose={() => setOpen(null)} onSaved={show} />}
      {toast}
    </div>
  );
}

/** Uma marca por módulo: cheia = edita, contorno = vê, vazia = sem acesso. Texto para leitor de tela. */
function ModuleStrip({ user }: { user: User }) {
  const seen = MODULES.filter((m) => canView(user, m.id));
  return (
    <span className="modstrip" title={MODULES.map((m) => `${m.label}: ${user.modules[m.id] === 'editar' ? 'edita' : user.modules[m.id] === 'ver' ? 'vê' : 'sem acesso'}`).join('\n')}>
      <span className="modstrip__marks" aria-hidden="true">
        {MODULES.map((m) => <i key={m.id} className={`is-${user.modules[m.id]}`} />)}
      </span>
      <span className="small">{seen.length} de {MODULES.length}</span>
      <span className="sr-only">{seen.map((m) => m.label).join(', ')}</span>
    </span>
  );
}

function Status({ user }: { user: User }) {
  if (user.status === 'ativo') return <State tone="ok">Ativo</State>;
  if (user.status === 'desativado') return <State tone="neutral">Desativado</State>;
  const left = Math.ceil(((user.inviteExpiresAt ?? 0) - Date.now()) / DAY);
  return left > 0
    ? <State tone="warn">Expira em {left} dia{left > 1 ? 's' : ''}</State>
    : <State tone="bad">Expirou em {fmtDate(user.inviteExpiresAt ?? 0)}</State>;
}
