import { LockSimple } from '../../components/icons';
import { useId, useState } from 'react';
import { Drawer, Field } from '../../components/Drawer';
import { canSeeUnit } from '../../domain/access';
import { validateDevice, type DeviceInput, type Source } from '../../domain/devices';
import { ENV_KIND_LABEL } from '../../domain/registry';
import { PRESET_LABEL, rtspPreview, type VendorPreset } from '../../domain/rtsp';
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
    source: 'RECORDER_CHANNEL', recorderId: null, channel: 1, codec: 'H.264', resolution: '640×480', fpsTarget: 5,
  });
  const [c, setCRaw] = useState<NonNullable<DeviceInput['conn']>>({ preset: 'intelbras', host: '', rtspPort: 554, stream: 'sub', credentialRef: 'gravador_unidade' });
  const setC = (patch: Partial<NonNullable<DeviceInput['conn']>>) => setCRaw((cur) => ({ ...cur, ...patch }));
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
        const input: DeviceInput = { ...v, code: v.code.trim().toLowerCase(), channel: v.source === 'DIRECT_IP' ? 1 : v.channel, conn: { ...c, host: c.host.trim() } };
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
            <Field id={`${f}-model`} label="Modelo" error={errors.model}>{(a) => <input {...a} className="input" value={v.model} onChange={(e) => set('model', e.target.value)} placeholder="Ex.: MHDX 1216 ou VIP 1130 D G2" />}</Field>
          </div>
          <Field id={`${f}-firmware`} label="Firmware" optional>{(a) => <input {...a} className="input input--narrow-2" value={v.firmware} onChange={(e) => set('firmware', e.target.value)} />}</Field>
        </div>
        <div className="form__group">
          <p className="section-title">Conexão na rede da unidade</p>
          <Field id={`${f}-preset`} label="Tipo de equipamento">
            {(a) => <select {...a} className="input" value={c.preset} onChange={(e) => setC({ preset: e.target.value as VendorPreset })}>{(Object.keys(PRESET_LABEL) as VendorPreset[]).map((k) => <option key={k} value={k}>{PRESET_LABEL[k]}</option>)}</select>}
          </Field>
          <div className="choice__opts" role="radiogroup" aria-label="Origem do vídeo">
            {(['RECORDER_CHANNEL', 'DIRECT_IP'] as Source[]).map((s) => (
              <label key={s} className="choice__opt"><input type="radio" name={`${f}-src`} checked={v.source === s} onChange={() => setV((cur) => ({ ...cur, source: s, channel: s === 'DIRECT_IP' ? 1 : cur.channel }))} />{s === 'DIRECT_IP' ? 'Câmera IP direto' : 'Canal do gravador (DVR/NVR)'}</label>
            ))}
          </div>
          <div className="form__row form__row--3">
            <Field id={`${f}-host`} label={v.source === 'DIRECT_IP' ? 'IP da câmera' : 'IP do gravador'} error={errors.host}>
              {(a) => <input {...a} className="input input--mono" inputMode="decimal" placeholder="192.168.1.108" value={c.host} onChange={(e) => setC({ host: e.target.value })} />}
            </Field>
            <Field id={`${f}-rtspPort`} label="Porta RTSP" error={errors.rtspPort}>
              {(a) => <input {...a} className="input input--mono" type="number" min={1} max={65535} value={c.rtspPort} onChange={(e) => setC({ rtspPort: Number(e.target.value) })} />}
            </Field>
            {v.source === 'RECORDER_CHANNEL' ? (
              <Field id={`${f}-channel`} label="Canal" error={errors.channel}>
                {(a) => <input {...a} className="input" type="number" min={1} max={64} value={v.channel ?? ''} onChange={(e) => set('channel', e.target.value ? Number(e.target.value) : null)} />}
              </Field>
            ) : <div />}
          </div>
          {v.source === 'RECORDER_CHANNEL' && recorders.length > 0 && (
            <Field id={`${f}-recorderId`} label="Gravador cadastrado" optional error={errors.recorderId}>
              {(a) => <select {...a} className="input" value={v.recorderId ?? ''} onChange={(e) => set('recorderId', e.target.value || null)}><option value="">Nenhum</option>{recorders.map((r) => <option key={r.id} value={r.id}>{r.code}</option>)}</select>}
            </Field>
          )}
          {c.preset === 'outro' && (
            <Field id={`${f}-customPath`} label="Caminho do stream" error={errors.customPath} hint="Está no manual do equipamento">
              {(a) => <input {...a} className="input input--mono" placeholder="/stream1" value={c.customPath ?? ''} onChange={(e) => setC({ customPath: e.target.value })} />}
            </Field>
          )}
          <div className="form__row">
            <Field id={`${f}-stream`} label="Qualidade usada na análise">
              {(a) => <select {...a} className="input" value={c.stream} onChange={(e) => setC({ stream: e.target.value as 'main' | 'sub' })}><option value="sub">Stream extra (mais leve, recomendado)</option><option value="main">Stream principal</option></select>}
            </Field>
            <Field id={`${f}-credentialRef`} label="Nome da credencial no edge" error={errors.credentialRef} hint="O usuário e a senha ficam no notebook com este nome">
              {(a) => <input {...a} className="input input--mono" value={c.credentialRef} onChange={(e) => setC({ credentialRef: e.target.value.toLowerCase() })} />}
            </Field>
          </div>
          <div className="rtsp">
            <span className="small muted">Endereço que o edge vai abrir</span>
            <code className="rtsp__url">{rtspPreview({ ...c, channel: v.source === 'DIRECT_IP' ? 1 : v.channel ?? 1 })}</code>
          </div>
          <div className="form__row form__row--3">
            <Field id={`${f}-codec`} label="Codec">{(a) => <select {...a} className="input" value={v.codec} onChange={(e) => set('codec', e.target.value)}>{['H.264', 'H.265'].map((x) => <option key={x}>{x}</option>)}</select>}</Field>
            <Field id={`${f}-res`} label="Resolução">{(a) => <select {...a} className="input" value={v.resolution} onChange={(e) => set('resolution', e.target.value)}>{['640×480', '1280×720', '1920×1080', '2560×1440'].map((x) => <option key={x}>{x}</option>)}</select>}</Field>
            <Field id={`${f}-fpsTarget`} label="Quadros analisados por segundo" error={errors.fpsTarget}>{(a) => <input {...a} className="input" type="number" min={1} max={30} value={v.fpsTarget} onChange={(e) => set('fpsTarget', Number(e.target.value))} />}</Field>
          </div>
          <p className="callout"><LockSimple size={18} weight="fill" aria-hidden="true" /><span>Usuário e senha da câmera nunca passam por aqui. Eles são digitados uma vez no notebook da unidade, que testa a conexão de dentro da rede.</span></p>
        </div>
      </form>
    </Drawer>
  );
}
