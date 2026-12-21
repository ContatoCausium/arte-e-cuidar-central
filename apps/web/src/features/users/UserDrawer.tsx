import { Info } from '../../components/icons';
import { useId, useState } from 'react';
import { Drawer, Field } from '../../components/Drawer';
import {
  ACCESS_LABEL, MODULES, ROLE_HINT, ROLE_LABEL, ROLE_PRESET, type Access, type Module, type Role, type User,
} from '../../domain/access';
import { UsersError, canManage, validateAccess, validateInvite } from '../../domain/users';
import { fmtDate, fmtDateTime } from '../../lib/format';
import { useAuth, useUser } from '../../state/auth';
import { useRegistry } from '../../state/registry';

const ROLES: Role[] = ['owner', 'admin', 'gestor', 'supervisor', 'operador', 'auditor'];
const VALIDITY = [1, 7, 15, 30];

export function UserDrawer({ target, onClose, onSaved }: { target?: User; onClose: () => void; onSaved: (msg: string) => void }) {
  const me = useUser();
  const { users, manage } = useAuth();
  const reg = useRegistry();
  const f = useId();
  const editable = target ? canManage(me, target) : canManage(me);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [days, setDays] = useState(7);
  const [role, setRole] = useState<Role>(target?.role ?? 'operador');
  const [unitIds, setUnitIds] = useState<string[] | null>(target ? target.unitIds : ROLE_PRESET.operador.allUnits ? null : []);
  const [modules, setModules] = useState<Record<Module, Access>>(target?.modules ?? { ...ROLE_PRESET.operador.modules });
  const [errors, setErrors] = useState<Record<string, string>>({});

  const roles = ROLES.filter((r) => me.role === 'owner' || r !== 'owner');
  const units = reg.units.filter((u) => u.status === 'ativo');
  const pickRole = (r: Role) => {
    setRole(r);
    setModules({ ...ROLE_PRESET[r].modules });
    setUnitIds(ROLE_PRESET[r].allUnits ? null : unitIds ?? []);
  };
  const toggleUnit = (id: string) => setUnitIds((cur) => {
    const list = cur ?? [];
    return list.includes(id) ? list.filter((x) => x !== id) : [...list, id];
  });

  const fail = (e: Record<string, string>) => {
    setErrors(e);
    const first = Object.keys(e)[0];
    requestAnimationFrame(() => document.getElementById(`${f}-${first}`)?.focus());
  };
  const tryRun = (fn: () => void, msg: string, close = false) => {
    try {
      fn();
      setErrors({});
      onSaved(msg);
      if (close) onClose();
    } catch (e) {
      if (e instanceof UsersError) fail({ [e.field]: e.message }); else throw e;
    }
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const access = { role, unitIds: role === 'owner' ? null : unitIds, modules };
    if (!target) {
      const input = { ...access, name, email, validDays: days };
      const errs = validateInvite(users, input);
      if (Object.keys(errs).length) return fail(errs);
      return tryRun(() => manage({ type: 'invite', input }), `Convite criado para ${email.trim()}. No laboratório nenhum e-mail é enviado.`);
    }
    const errs = validateAccess(access);
    if (Object.keys(errs).length) return fail(errs);
    tryRun(() => manage({ type: 'access', id: target.id, input: access }), 'Acesso atualizado. Vale a partir da próxima ação da pessoa.');
  };

  const footer = editable ? (
    <>
      {target?.status === 'ativo' && target.id !== me.id && (
        <button type="button" className="btn btn--quiet btn--danger-text" onClick={() => tryRun(() => manage({ type: 'status', id: target.id, status: 'desativado' }), 'Acesso desativado.', true)}>Desativar acesso</button>
      )}
      {target?.status === 'convidado' && (
        <button type="button" className="btn btn--quiet btn--danger-text" onClick={() => tryRun(() => manage({ type: 'revoke', id: target.id }), 'Convite cancelado.', true)}>Cancelar convite</button>
      )}
      {target?.status === 'desativado' && (
        <button type="button" className="btn btn--secondary" onClick={() => tryRun(() => manage({ type: 'status', id: target.id, status: 'ativo' }), 'Acesso reativado.')}>Reativar acesso</button>
      )}
      <span className="spacer" />
      {target?.status !== 'desativado' && <button type="submit" form={f} className="btn btn--primary">{target ? 'Salvar acesso' : 'Enviar convite'}</button>}
    </>
  ) : <p className="small">Seu acesso permite só ver esta pessoa.</p>;

  return (
    <Drawer title={target ? target.name : 'Convidar pessoa'} kicker={target ? target.email : 'Novo acesso'} onClose={onClose} footer={footer}>
      {errors.status && <p className="form-error" role="alert">{errors.status}</p>}
      {target?.status === 'convidado' && (
        <div className="callout">
          <Info size={18} aria-hidden="true" />
          <span>
            Convite enviado em {fmtDate(target.invitedAt ?? 0)}, válido até {fmtDate(target.inviteExpiresAt ?? 0)}.
            {' '}<button type="button" className="link" onClick={() => tryRun(() => manage({ type: 'accept', id: target.id }), `${target.name} agora tem acesso.`)}>Simular aceite (laboratório)</button>
          </span>
        </div>
      )}
      <form id={f} className="form" noValidate onSubmit={submit}>
        {!target && (
          <>
            <div className="form__row">
              <Field id={`${f}-name`} label="Nome" error={errors.name}>
                {(a) => <input {...a} className="input" value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" />}
              </Field>
              <Field id={`${f}-email`} label="E-mail" error={errors.email}>
                {(a) => <input {...a} className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="off" />}
              </Field>
            </div>
            <Field id={`${f}-validDays`} label="Validade do convite" hint="O link vale uma vez. Depois disso, a pessoa define a senha e ativa o MFA." error={errors.validDays}>
              {(a) => (
                <select {...a} className="input input--narrow-2" value={days} onChange={(e) => setDays(Number(e.target.value))}>
                  {VALIDITY.map((d) => <option key={d} value={d}>{d} dia{d > 1 ? 's' : ''}</option>)}
                </select>
              )}
            </Field>
          </>
        )}

        <fieldset className="field" disabled={!editable}>
          <legend>Perfil</legend>
          <p className="field__hint">O perfil preenche o acesso abaixo. Depois dá para ajustar módulo por módulo.</p>
          {errors.role && <p className="field__error" id={`${f}-role`} tabIndex={-1}>{errors.role}</p>}
          <div className="roles">
            {roles.map((r) => (
              <label key={r} className="role">
                <input type="radio" name={`${f}-role`} checked={role === r} onChange={() => pickRole(r)} />
                <span className="role__name">{ROLE_LABEL[r]}</span>
                <span className="role__hint">{ROLE_HINT[r]}</span>
              </label>
            ))}
          </div>
        </fieldset>

        {role !== 'owner' && (
          <fieldset className="field" disabled={!editable} aria-describedby={errors.units ? `${f}-units` : undefined}>
            <legend>Unidades</legend>
            <label className="check check--strong">
              <input type="checkbox" checked={unitIds === null} onChange={(e) => setUnitIds(e.target.checked ? null : [])} />
              Toda a rede, inclusive unidades novas
            </label>
            {unitIds !== null && (
              <div className="checks">
                {units.map((u) => (
                  <label key={u.id} className="check">
                    <input type="checkbox" checked={unitIds.includes(u.id)} onChange={() => toggleUnit(u.id)} />
                    {u.name}
                  </label>
                ))}
              </div>
            )}
            {errors.units && <p className="field__error" id={`${f}-units`} tabIndex={-1}>{errors.units}</p>}
          </fieldset>
        )}

        <fieldset className="field" disabled={!editable}>
          <legend>O que pode ver e fazer</legend>
          {errors.modules && <p className="field__error" id={`${f}-modules`} tabIndex={-1}>{errors.modules}</p>}
          <table className="matrix">
            <tbody>
              {MODULES.map((m) => (
                <tr key={m.id}>
                  <th scope="row">{m.label}</th>
                  <td>
                    <div className="seg seg--sm" role="radiogroup" aria-label={m.label}>
                      {(m.editable ? (['nenhum', 'ver', 'editar'] as Access[]) : (['nenhum', 'ver'] as Access[])).map((a) => (
                        <button
                          key={a} type="button" role="radio" aria-checked={modules[m.id] === a}
                          disabled={!editable || role === 'owner'} onClick={() => setModules({ ...modules, [m.id]: a })}
                        >{ACCESS_LABEL[a]}</button>
                      ))}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {role === 'owner' && <p className="field__hint">Proprietário tem acesso total. A rede precisa de ao menos um proprietário ativo.</p>}
        </fieldset>
      </form>

      {target && (
        <section className="dsec" aria-labelledby={`${f}-h`}>
          <h3 id={`${f}-h`} className="section-title">Histórico de acesso</h3>
          <ol className="log">
            {[...target.history].reverse().map((h, i) => (
              <li key={i}><span>{h.text}</span><span className="small">{h.actor} · {fmtDateTime(h.at)}</span></li>
            ))}
          </ol>
        </section>
      )}
    </Drawer>
  );
}
