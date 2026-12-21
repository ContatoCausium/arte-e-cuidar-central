import { Info, ShieldWarning } from '../../components/icons';
import { useId, useMemo, useState } from 'react';
import { Drawer, Field } from '../../components/Drawer';
import { canEditRegistry } from '../../domain/access';
import {
  ENV_KIND_LABEL, RegistryError, bedTaken, currentPlacement, validateEnv, validateResident, validateUnit,
  type EnvKind, type RegEnv, type RegResident, type RegUnit,
} from '../../domain/registry';
import { useUser } from '../../state/auth';
import { useRegistry, type RegistryCommand } from '../../state/registry';

type Errors = Record<string, string>;

/** Valida tudo de uma vez (para mostrar todos os erros) e depois aplica; foca o primeiro campo com erro. */
function useSubmit(formId: string, onSaved: (msg: string) => void) {
  const { run } = useRegistry();
  const user = useUser();
  const [errors, setErrors] = useState<Errors>({});
  const submit = (errs: Errors, cmd: RegistryCommand, msg: string) => {
    if (!Object.keys(errs).length) {
      try {
        run(cmd, user.name);
        setErrors({});
        onSaved(msg);
        return;
      } catch (e) {
        if (!(e instanceof RegistryError)) throw e;
        errs = { [e.field]: e.message };
      }
    }
    setErrors(errs);
    const first = Object.keys(errs)[0];
    requestAnimationFrame(() => document.getElementById(`${formId}-${first}`)?.focus());
  };
  return { errors, submit };
}

function Footer({ formId, label, onClose }: { formId: string; label: string; onClose: () => void }) {
  return (
    <>
      <button type="button" className="btn btn--secondary" onClick={onClose}>Cancelar</button>
      <button type="submit" form={formId} className="btn btn--primary">{label}</button>
    </>
  );
}

/* ——— Unidade ——— */

export function UnitForm({ unit, onClose, onSaved }: { unit?: RegUnit; onClose: () => void; onSaved: (msg: string) => void }) {
  const reg = useRegistry();
  const f = useId();
  const [v, setV] = useState({ code: unit?.code ?? '', name: unit?.name ?? '', address: unit?.address ?? '', phone: unit?.phone ?? '' });
  const { errors, submit } = useSubmit(f, onSaved);
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement>) => setV({ ...v, [k]: e.target.value });
  return (
    <Drawer
      title={unit ? `Editar ${unit.name}` : 'Nova unidade'} kicker={unit ? <span className="id">{unit.code}</span> : 'Cadastro'}
      onClose={onClose} footer={<Footer formId={f} label={unit ? 'Salvar alterações' : 'Cadastrar unidade'} onClose={onClose} />}
    >
      <form id={f} className="form" noValidate onSubmit={(e) => {
        e.preventDefault();
        submit(validateUnit(reg, v, unit?.id), { type: 'unit.save', id: unit?.id, input: v }, unit ? 'Unidade atualizada.' : 'Unidade cadastrada.');
      }}>
        <div className="form__row form__row--code">
          <Field id={`${f}-code`} label="Código" hint="2 a 6 letras ou números" error={errors.code}>
            {(a) => <input {...a} className="input input--mono" value={v.code} onChange={set('code')} maxLength={6} autoCapitalize="characters" />}
          </Field>
          <Field id={`${f}-name`} label="Nome" error={errors.name}>
            {(a) => <input {...a} className="input" value={v.name} onChange={set('name')} placeholder="Unidade Centro" />}
          </Field>
        </div>
        <Field id={`${f}-address`} label="Endereço operacional" hint="Onde a equipe atende. Usado para orientar o contato." error={errors.address}>
          {(a) => <input {...a} className="input" value={v.address} onChange={set('address')} />}
        </Field>
        <Field id={`${f}-phone`} label="Telefone da unidade" optional hint="A central liga para este número ao acionar a unidade." error={errors.phone}>
          {(a) => <input {...a} className="input" type="tel" value={v.phone} onChange={set('phone')} placeholder="(41) 3000-0000" />}
        </Field>
      </form>
    </Drawer>
  );
}

/* ——— Ambiente ——— */

const KINDS: EnvKind[] = ['quarto', 'banheiro', 'convivencia', 'corredor', 'outro'];

export function EnvForm({ unitId, env, onClose, onSaved }: { unitId: string; env?: RegEnv; onClose: () => void; onSaved: (msg: string) => void }) {
  const reg = useRegistry();
  const f = useId();
  const [name, setName] = useState(env?.name ?? '');
  const [kind, setKind] = useState<EnvKind>(env?.kind ?? 'quarto');
  const [beds, setBeds] = useState(String(env?.beds ?? 1));
  const [cams, setCams] = useState(env?.cameras.join(', ') ?? '');
  const { errors, submit } = useSubmit(f, onSaved);
  const isBath = kind === 'banheiro';
  const hasBeds = kind === 'quarto';
  return (
    <Drawer
      title={env ? `Editar ${env.name}` : 'Novo ambiente'} kicker={reg.units.find((u) => u.id === unitId)?.name}
      onClose={onClose} footer={<Footer formId={f} label={env ? 'Salvar alterações' : 'Criar ambiente'} onClose={onClose} />}
    >
      <form id={f} className="form" noValidate onSubmit={(e) => {
        e.preventDefault();
        const input = {
          unitId, name, kind, beds: hasBeds ? Number(beds) : 0,
          cameras: isBath ? [] : cams.split(/[\s,;]+/).map((c) => c.trim().toLowerCase()).filter(Boolean),
        };
        submit(validateEnv(reg, input, env?.id), { type: 'env.save', id: env?.id, input }, env ? 'Ambiente atualizado.' : 'Ambiente criado.');
      }}>
        <Field id={`${f}-name`} label="Nome" error={errors.name}>
          {(a) => <input {...a} className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Quarto 14" />}
        </Field>
        <fieldset className="field choice">
          <legend>Tipo</legend>
          <div className="choice__opts">
            {KINDS.map((k) => (
              <label key={k} className="choice__opt">
                <input type="radio" name={`${f}-kind`} value={k} checked={kind === k} onChange={() => setKind(k)} />
                {ENV_KIND_LABEL[k]}
              </label>
            ))}
          </div>
        </fieldset>
        {isBath && (
          <p className="callout callout--warn">
            <ShieldWarning size={18} weight="fill" aria-hidden="true" />
            <span>Banheiro fica <strong>bloqueado</strong>: sem câmera e sem tratamento de imagem até haver aprovação específica de privacidade.</span>
          </p>
        )}
        {hasBeds && (
          <Field id={`${f}-beds`} label="Leitos" hint="Número de leitos não é número de residentes." error={errors.beds}>
            {(a) => <input {...a} className="input input--narrow" type="number" min={0} max={12} value={beds} onChange={(e) => setBeds(e.target.value)} />}
          </Field>
        )}
        {!isBath && (
          <Field id={`${f}-cameras`} label="Câmeras" optional hint="Códigos separados por vírgula, como cam_un_14. Credenciais de stream ficam no edge, nunca aqui." error={errors.cameras}>
            {(a) => <input {...a} className="input input--mono" value={cams} onChange={(e) => setCams(e.target.value)} placeholder="cam_un_14" />}
          </Field>
        )}
      </form>
    </Drawer>
  );
}

/* ——— Residente ——— */

export function ResidentForm({ resident, defaultUnitId, onClose, onSaved }: {
  resident?: RegResident;
  defaultUnitId?: string;
  onClose: () => void;
  onSaved: (msg: string) => void;
}) {
  const reg = useRegistry();
  const user = useUser();
  const f = useId();
  const cur = resident ? currentPlacement(resident) : null;
  const units = reg.units.filter((u) => u.status === 'ativo' && canEditRegistry(user, u.id));
  const [v, setV] = useState({
    name: resident?.name ?? '',
    externalRef: resident?.externalRef ?? '',
    unitId: resident?.unitId ?? defaultUnitId ?? units[0]?.id ?? '',
    envId: cur?.envId ?? '',
    bed: cur?.bed ?? null as number | null,
  });
  const { errors, submit } = useSubmit(f, onSaved);
  const rooms = useMemo(() => reg.envs.filter((e) => e.unitId === v.unitId && e.kind === 'quarto' && e.status === 'ativo'), [reg.envs, v.unitId]);
  const room = rooms.find((r) => r.id === v.envId);
  const moving = !!cur && (cur.envId !== v.envId || cur.bed !== v.bed);

  return (
    <Drawer
      title={resident ? `Editar ${resident.name}` : 'Novo residente'} kicker={resident ? <span className="id">{resident.id}</span> : 'Cadastro'}
      onClose={onClose} footer={<Footer formId={f} label={resident ? 'Salvar alterações' : 'Cadastrar residente'} onClose={onClose} />}
    >
      <form id={f} className="form" noValidate onSubmit={(e) => {
        e.preventDefault();
        submit(validateResident(reg, v, resident?.id), { type: 'resident.save', id: resident?.id, input: v }, resident ? 'Residente atualizado.' : 'Residente cadastrado.');
      }}>
        <p className="callout">
          <Info size={18} aria-hidden="true" />
          <span>Somente dados mínimos para a operação. Não registre diagnóstico, documentos, fotos ou histórico clínico.</span>
        </p>
        <Field id={`${f}-name`} label="Nome autorizado" hint="Como a equipe identifica o residente. Use o mínimo necessário." error={errors.name}>
          {(a) => <input {...a} className="input" value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} maxLength={60} />}
        </Field>
        <Field id={`${f}-externalRef`} label="Referência e-Senior" optional error={errors.externalRef}>
          {(a) => <input {...a} className="input input--mono input--narrow-2" value={v.externalRef} onChange={(e) => setV({ ...v, externalRef: e.target.value })} placeholder="ES-10432" />}
        </Field>
        <div className="form__group">
          <p className="section-title">Onde está</p>
          <div className="form__row">
            <Field id={`${f}-unitId`} label="Unidade" error={errors.unitId}>
              {(a) => (
                <select {...a} className="input" value={v.unitId} onChange={(e) => setV({ ...v, unitId: e.target.value, envId: '', bed: null })}>
                  {units.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
                </select>
              )}
            </Field>
            <Field id={`${f}-envId`} label="Quarto" error={errors.envId}>
              {(a) => (
                <select {...a} className="input" value={v.envId} onChange={(e) => setV({ ...v, envId: e.target.value, bed: null })}>
                  <option value="">Escolha</option>
                  {rooms.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
                </select>
              )}
            </Field>
          </div>
          {room && (
            <fieldset className="field choice" aria-describedby={errors.bed ? `${f}-bed-e` : undefined}>
              <legend>Leito</legend>
              <div className="beds">
                {Array.from({ length: room.beds }, (_, i) => i + 1).map((b) => {
                  const other = bedTaken(reg, room.id, b, resident?.id);
                  return (
                    <label key={b} className={'bed' + (other ? ' is-taken' : '')}>
                      <input id={b === 1 ? `${f}-bed` : undefined} type="radio" name={`${f}-bed`} checked={v.bed === b} disabled={!!other} onChange={() => setV({ ...v, bed: b })} />
                      <span className="bed__n">Leito {b}</span>
                      <span className="bed__who">{other ? other.name : 'Livre'}</span>
                    </label>
                  );
                })}
              </div>
              {errors.bed && <p className="field__error" id={`${f}-bed-e`}>{errors.bed}</p>}
            </fieldset>
          )}
          {moving && <p className="field__hint">A mudança fecha o vínculo atual hoje e abre um novo. O histórico anterior é mantido.</p>}
        </div>
      </form>
    </Drawer>
  );
}
