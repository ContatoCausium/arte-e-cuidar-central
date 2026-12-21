import { LockSimple } from '../../components/icons';
import { useId, useState } from 'react';
import { Drawer, Field } from '../../components/Drawer';
import { canSeeUnit } from '../../domain/access';
import { validateDevice, type DeviceInput, type Source } from '../../domain/devices';
import { ENV_KIND_LABEL } from '../../domain/registry';
import { useUser } from '../../state/auth';
import { useDevices } from '../../state/devices';
import { useRegistry } from '../../state/registry';

export function DeviceForm({ onClose, onSaved }: { onClose: () => void; onSaved: (msg: string, id: string) => void }) {
  const user = useUser();
  const reg = useRegistry();
  const { devices, add } = useDevices();
  const f = useId();
  const units = reg.units.filter((u) => u.status === 'ativo' && canSeeUnit(user, u.id));
  const [v, setV] = useState<DeviceInput>({
    code: 'cam_', unitId: units[0]?.id ?? '', envId: '', vendor: 'Intelbras', model: '', firmware: '',
    source: 'RECORDER_CHANNEL', recorderId: null, channel: null, codec: 'H.264', resolution: '1920×1080', fpsTarget: 15,
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const envs = reg.envs.filter((e) => e.unitId === v.unitId && e.status === 'ativo');
  const recorders = devices.filter((d) => (d.kind === 'DVR' || d.kind === 'NVR') && d.unitId === v.unitId);
  const set = <K extends keyof DeviceInput>(k: K, val: DeviceInput[K]) => setV((cur) => ({ ...cur, [k]: val }));

  return (
    <Drawer
      title="Nova câmera" kicker="Dispositivo" onClose={onClose}
      footer={<><button type="button" className="btn btn--secondary" onClick={onClose}>Cancelar</button><button type="submit" form={f} className="btn btn--primary">Cadastrar câmera</button></>}
    >
      <form id={f} className="form" noValidate onSubmit={(e) => {
        e.preventDefault();
        const input = { ...v, code: v.code.trim().toLowerCase() };
        const errs = validateDevice(devices, input, reg.envs.find((x) => x.id === v.envId)?.kind);
        setErrors(errs);
        const first = Object.keys(errs)[0];
        if (first) return requestAnimationFrame(() => document.getElementById(`${f}-${first}`)?.focus());
        const d = add(input, user.name);
        onSaved('Câmera cadastrada. Fica “Sem dados” até o edge mandar o primeiro sinal.', d.id);
      }}>
        <div className="form__row">
          <Field id={`${f}-code`} label="Código" hint="Como aparece nos alertas" error={errors.code}>
            {(a) => <input {...a} className="input input--mono" value={v.code} onChange={(e) => set('code', e.target.value)} />}
          </Field>
          <Field id={`${f}-unitId`} label="Unidade">
            {(a) => <select {...a} className="input" value={v.unitId} onChange={(e) => setV({ ...v, unitId: e.target.value, envId: '', recorderId: null })}>{units.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select>}
          </Field>
        </div>
        <Field id={`${f}-envId`} label="Ambiente" error={errors.envId}>
          {(a) => (
            <select {...a} className="input" value={v.envId} onChange={(e) => set('envId', e.target.value)}>
              <option value="">Escolha</option>
              {envs.map((e) => <option key={e.id} value={e.id}>{e.name} · {ENV_KIND_LABEL[e.kind]}</option>)}
            </select>
          )}
        </Field>
        <div className="form__group">
          <p className="section-title">Equipamento</p>
          <div className="form__row">
            <Field id={`${f}-vendor`} label="Fabricante" error={errors.vendor}>{(a) => <input {...a} className="input" value={v.vendor} onChange={(e) => set('vendor', e.target.value)} />}</Field>
            <Field id={`${f}-model`} label="Modelo" error={errors.model}>{(a) => <input {...a} className="input" value={v.model} onChange={(e) => set('model', e.target.value)} placeholder="Confira na etiqueta" />}</Field>
          </div>
          <Field id={`${f}-firmware`} label="Firmware" optional>{(a) => <input {...a} className="input input--narrow-2" value={v.firmware} onChange={(e) => set('firmware', e.target.value)} />}</Field>
        </div>
        <div className="form__group">
          <p className="section-title">Origem do vídeo</p>
          <div className="choice__opts" role="radiogroup" aria-label="Origem do vídeo">
            {(['RECORDER_CHANNEL', 'DIRECT_IP'] as Source[]).map((s) => (
              <label key={s} className="choice__opt"><input type="radio" name={`${f}-src`} checked={v.source === s} onChange={() => set('source', s)} />{s === 'DIRECT_IP' ? 'IP direto' : 'Canal do gravador'}</label>
            ))}
          </div>
          {v.source === 'RECORDER_CHANNEL' && (
            <div className="form__row">
              <Field id={`${f}-recorderId`} label="Gravador" error={errors.recorderId}>
                {(a) => <select {...a} className="input" value={v.recorderId ?? ''} onChange={(e) => set('recorderId', e.target.value || null)}><option value="">Escolha</option>{recorders.map((r) => <option key={r.id} value={r.id}>{r.code}</option>)}</select>}
              </Field>
              <Field id={`${f}-channel`} label="Canal" error={errors.channel}>
                {(a) => <input {...a} className="input input--narrow" type="number" min={1} max={64} value={v.channel ?? ''} onChange={(e) => set('channel', e.target.value ? Number(e.target.value) : null)} />}
              </Field>
            </div>
          )}
          <div className="form__row form__row--3">
            <Field id={`${f}-codec`} label="Codec">{(a) => <select {...a} className="input" value={v.codec} onChange={(e) => set('codec', e.target.value)}>{['H.264', 'H.265'].map((c) => <option key={c}>{c}</option>)}</select>}</Field>
            <Field id={`${f}-res`} label="Resolução">{(a) => <select {...a} className="input" value={v.resolution} onChange={(e) => set('resolution', e.target.value)}>{['1280×720', '1920×1080', '2560×1440'].map((c) => <option key={c}>{c}</option>)}</select>}</Field>
            <Field id={`${f}-fpsTarget`} label="FPS" error={errors.fpsTarget}>{(a) => <input {...a} className="input" type="number" min={1} max={30} value={v.fpsTarget} onChange={(e) => set('fpsTarget', Number(e.target.value))} />}</Field>
          </div>
          <p className="callout"><LockSimple size={18} weight="fill" aria-hidden="true" /><span>Endereço IP, usuário e senha do stream são configurados direto no edge da unidade. Esta tela não pede nem guarda credenciais.</span></p>
        </div>
      </form>
    </Drawer>
  );
}
